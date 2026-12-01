import { TakeoverPushService } from './takeover-push.service.js';
import { auditMutation, appendActivity } from '../activity/activity-write.js';
import {
  ConflictException,
  Inject,
  Injectable,
  OnModuleInit,
  Optional,
  BadRequestException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { AuthUser } from '@versity/contracts';
import { compare, hash } from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class AuthService implements OnModuleInit {
  constructor(
    @Inject(PrismaService) private prisma: PrismaService,
    @Inject(ConfigService) private config: ConfigService,
    @Inject(JwtService) private jwt: JwtService,
    @Optional() @Inject(TakeoverPushService) private push?: TakeoverPushService,
  ) {}
  async onModuleInit() {
    const password = this.config.get<string>('OWNER_BOOTSTRAP_PASSWORD');
    const username = this.config.get<string>('OWNER_BOOTSTRAP_USERNAME');
    if (!password || !username || (await this.prisma.user.count())) return;
    await this.prisma.user.create({
      data: {
        name: this.config.get('OWNER_NAME', 'Store Owner'),
        username: username.toLowerCase(),
        email: this.config.get<string>('OWNER_EMAIL')?.toLowerCase() || null,
        passwordHash: await hash(password, 12),
        role: 'OWNER',
      },
    });
  }
  async login(identifier: string, password: string) {
    const normalized = identifier.trim().toLowerCase();
    const user = await this.prisma.user.findFirst({
      where: {
        isActive: true,
        deletedAt: null,
        OR: [
          { username: { equals: normalized, mode: 'insensitive' } },
          { email: { equals: normalized, mode: 'insensitive' } },
        ],
      },
    });
    if (!user || !(await compare(password, user.passwordHash)))
      throw new UnauthorizedException('Incorrect username or password.');
    // Increment and sign under the same row lock/transaction. Concurrent logins
    // receive distinct versions; only the last committed version remains valid.
    // Recheck the hash/activity so an in-flight old password cannot bypass a reset.
    const result = await this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR UPDATE`;
      const previous = await tx.user.findUnique({ where: { id: user.id } });
      if (!previous?.isActive || previous.deletedAt || previous.passwordHash !== user.passwordHash) throw new UnauthorizedException('Account access changed. Please sign in again.');
      const changed = await tx.user.updateMany({
        where: { id: user.id, passwordHash: user.passwordHash, isActive: true, deletedAt: null },
        data: { sessionVersion: { increment: 1 }, sessionPushToken: null },
      });
      if (changed.count !== 1) throw new UnauthorizedException('Account access changed. Please sign in again.');
      const current = await tx.user.findUnique({ where: { id: user.id } });
      if (!current?.isActive || current.deletedAt) throw new UnauthorizedException('Please sign in with an active account.');
      const payload: AuthUser = {
        id: current.id, name: current.name, username: current.username,
        email: current.email, role: current.role,
        permissions: current.permissions as AuthUser['permissions'],
        sessionVersion: current.sessionVersion,
      };
      const token = await this.jwt.signAsync(payload);
      await appendActivity(tx, { action: 'SIGNED_IN', entityType: 'User', entityId: current.id, actorId: current.id, metadata: { label: current.name, sessionVersion: current.sessionVersion } });
      return { user: payload, token, previousPushToken: previous.sessionPushToken, previousVersion: previous.sessionVersion };
    });
    // Never keep the login row lock while talking to an external push service.
    // Push failure must not roll back or mask a successfully committed login.
    try { await this.push?.send(result.previousPushToken, result.user.id, result.previousVersion); } catch { /* Delivery cannot undo a committed login. */ }
    return { user: result.user, token: result.token };
  }

  async registerPush(user: AuthUser, token: string, projectId: string) {
    const expected = this.config.get<string>('EXPO_PUSH_PROJECT_ID');
    if (!expected) throw new ServiceUnavailableException('Push notifications need the university Expo project configuration.');
    if (projectId !== expected || !/^(ExpoPushToken|ExponentPushToken)\[[A-Za-z0-9_-]{10,200}\]$/.test(token)) throw new BadRequestException('Invalid push registration for this store app.');
    await this.prisma.$transaction(async tx => {
      // Serialize ownership of a device token when different accounts use one phone.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${token}))::text`;
      const saved = await tx.user.updateMany({ where: { id: user.id, isActive: true, deletedAt: null, sessionVersion: user.sessionVersion ?? 0 }, data: { sessionPushToken: token } });
      if (saved.count !== 1) throw new UnauthorizedException('Your session was replaced. Please sign in again.');
      await tx.user.updateMany({ where: { id: { not: user.id }, sessionPushToken: token }, data: { sessionPushToken: null } });
    });
    return { registered: true };
  }

  async recordSignOut(userId: string, sessionVersion = 0) {
    await this.prisma.$transaction(async tx => { const changed = await tx.user.updateMany({ where: { id: userId, sessionVersion }, data: { sessionVersion: { increment: 1 }, sessionPushToken: null } }); if (!changed.count) throw new UnauthorizedException('Please sign in again.'); await appendActivity(tx, { action: 'SIGNED_OUT', entityType: 'User', entityId: userId, actorId: userId }); });
  }
  async account(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, username: true, email: true },
    });
    if (!user) throw new UnauthorizedException('Please sign in again.');
    return user;
  }

  async updateAccount(userId: string, email?: string) {
    const normalizedEmail = email?.trim().toLowerCase() || null;
    if (normalizedEmail) {
      const conflict = await this.prisma.user.findFirst({
        where: {
          email: { equals: normalizedEmail, mode: 'insensitive' },
          id: { not: userId },
        },
        select: { id: true },
      });
      if (conflict)
        throw new ConflictException(
          'That email is already used by another account.',
        );
    }
    return auditMutation(this.prisma, { action: 'RECORD_UPDATED', entityType: 'User', entityId: userId, actorId: userId }, async (tx) => {
    return tx.user.update({
      where: { id: userId },
      data: { email: normalizedEmail },
      select: { name: true, username: true, email: true },
    })
    });;
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !(await compare(currentPassword, user.passwordHash)))
      throw new UnauthorizedException('Current password is incorrect.');
    await auditMutation(this.prisma, { action: 'PASSWORD_CHANGED', entityType: 'User', entityId: userId, actorId: userId }, async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: { passwordHash: await hash(newPassword, 12), sessionVersion: { increment: 1 }, sessionPushToken: null },
    })
      return { passwordChanged: true };
    });;
    return { passwordChanged: true as const };
  }
}
