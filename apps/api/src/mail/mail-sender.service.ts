import { BadRequestException, Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { MailSenderInput, MailSenderSettings } from '@versity/contracts';
import nodemailer from 'nodemailer';
import { appendActivity } from '../activity/activity-write.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { openSecret, sealSecret, secretKey } from './secret-box.js';

export type MailTransportConfig = { host: string; port: number; secure: boolean; user: string; pass: string; fromEmail: string };
const HOST = /^(?=.{1,253}$)[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Injectable()
export class MailSenderService {
  constructor(
    @Inject(ConfigService) private readonly config: ConfigService,
    @Inject(PrismaService) private readonly prisma: PrismaService,
  ) {}
  private key() {
    return secretKey(this.config.get<string>('MAIL_SECRET_KEY'), this.config.get<string>('JWT_SECRET', 'development-only-change-me'));
  }
  private environment(): MailTransportConfig | null {
    const host = this.config.get<string>('MAIL_HOST');
    const user = this.config.get<string>('MAIL_USER');
    const pass = this.config.get<string>('MAIL_APP_PASSWORD');
    const fromEmail = this.config.get<string>('MAIL_FROM_EMAIL') || user;
    if (!host || !user || !pass || !fromEmail) return null;
    return { host, port: Number(this.config.get('MAIL_PORT', 587)), secure: this.config.get<string>('MAIL_SECURE', 'false') === 'true', user, pass, fromEmail };
  }
  async get(): Promise<MailSenderSettings> {
    const saved = await this.prisma.mailSender.findUnique({ where: { id: 'default' } });
    if (saved) return { source: 'store', fromEmail: saved.fromEmail, smtpHost: saved.smtpHost, smtpPort: saved.smtpPort, updatedAt: saved.updatedAt.toISOString() };
    const env = this.environment();
    return { source: env ? 'environment' : 'none', fromEmail: env?.fromEmail ?? null, smtpHost: env?.host ?? 'smtp.gmail.com', smtpPort: env?.port ?? 465, updatedAt: null };
  }
  // The Owner's saved sender wins; the .env sender remains the fallback.
  async transport(): Promise<MailTransportConfig | null> {
    const saved = await this.prisma.mailSender.findUnique({ where: { id: 'default' } });
    if (!saved) return this.environment();
    let pass: string;
    try { pass = openSecret(saved.encryptedPassword, this.key()); }
    catch { throw new ServiceUnavailableException('The saved invoice email password can no longer be read. Enter the app password again in Settings.'); }
    return { host: saved.smtpHost, port: saved.smtpPort, secure: saved.smtpPort === 465, user: saved.fromEmail, pass, fromEmail: saved.fromEmail };
  }
  async save(input: MailSenderInput, actorId?: string): Promise<MailSenderSettings> {
    const fromEmail = input.fromEmail.trim().toLowerCase();
    if (!EMAIL.test(fromEmail) || fromEmail.length > 254) throw new BadRequestException('Enter a valid sender email address.');
    const smtpHost = (input.smtpHost ?? 'smtp.gmail.com').trim().toLowerCase();
    if (!HOST.test(smtpHost)) throw new BadRequestException('Enter a valid mail server name, such as smtp.gmail.com.');
    const smtpPort = input.smtpPort ?? 465;
    if (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535) throw new BadRequestException('Enter a valid mail server port, such as 465.');
    // App passwords are shown in groups; the spaces are not part of the password.
    const password = (input.appPassword ?? '').replace(/\s+/g, '');
    if (password.length > 200) throw new BadRequestException('The app password is too long.');
    const existing = await this.prisma.mailSender.findUnique({ where: { id: 'default' } });
    if (!password && (!existing || existing.fromEmail !== fromEmail))
      throw new BadRequestException('Enter the app password for this email account.');
    const encryptedPassword = password ? sealSecret(password, this.key()) : existing!.encryptedPassword;
    const saved = await this.prisma.$transaction(async (tx) => {
      const row = await tx.mailSender.upsert({
        where: { id: 'default' },
        create: { fromEmail, smtpHost, smtpPort, encryptedPassword, updatedById: actorId },
        update: { fromEmail, smtpHost, smtpPort, encryptedPassword, updatedById: actorId },
      });
      await appendActivity(tx, { action: 'RECORD_UPDATED', entityType: 'StoreSettings', entityId: 'default', actorId,
        metadata: { label: 'Invoice email sender', fromEmail, smtpHost, smtpPort, passwordChanged: !!password } });
      return row;
    });
    return { source: 'store', fromEmail: saved.fromEmail, smtpHost: saved.smtpHost, smtpPort: saved.smtpPort, updatedAt: saved.updatedAt.toISOString() };
  }
  async remove(actorId?: string): Promise<MailSenderSettings> {
    await this.prisma.$transaction(async (tx) => {
      const removed = await tx.mailSender.deleteMany({ where: { id: 'default' } });
      if (removed.count)
        await appendActivity(tx, { action: 'RECORD_UPDATED', entityType: 'StoreSettings', entityId: 'default', actorId, metadata: { label: 'Invoice email sender removed' } });
    });
    return this.get();
  }
  // Logs in with the saved sender and sends a short message to that same address.
  async test(): Promise<{ sent: true; recipient: string }> {
    const config = await this.transport();
    if (!config) throw new BadRequestException('Save an invoice email sender first.');
    try {
      const transport = nodemailer.createTransport({ host: config.host, port: config.port, secure: config.secure, auth: { user: config.user, pass: config.pass } });
      await transport.verify();
      await transport.sendMail({ from: config.fromEmail, to: config.fromEmail, subject: 'Versity invoice email test', text: 'Invoice emails from your store will be sent from this address.' });
    } catch (error) {
      const code = typeof error === 'object' && error !== null && 'responseCode' in error ? Number((error as { responseCode: unknown }).responseCode) : 0;
      throw new BadRequestException(code === 535 || code === 534
        ? 'The mail server rejected the email or app password. Check them and try again.'
        : 'Could not connect to the mail server. Check the server name, port and internet connection.');
    }
    return { sent: true, recipient: config.fromEmail };
  }
}
