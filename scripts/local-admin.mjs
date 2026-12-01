import { config } from 'dotenv';
import { fileURLToPath } from 'node:url';
import { compare, hash } from 'bcryptjs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../apps/api/src/generated/prisma/client.ts';
import { requireVersityDatabase } from '../apps/api/src/prisma/database-safety.ts';
import { auditMutation, appendActivity } from '../apps/api/src/activity/activity-write.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
config({ path: `${root}.env`, quiet: true });
const url = new URL(requireVersityDatabase(process.env.DATABASE_URL));
if (process.env.NODE_ENV === 'production' || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.port !== '5443') {
  throw new Error('Local admin setup only supports this copy’s loopback university database on port 5443.');
}
const username = process.env.OWNER_BOOTSTRAP_USERNAME?.trim().toLowerCase();
const password = process.env.OWNER_BOOTSTRAP_PASSWORD;
if (username !== 'admin' || !password || password.length < 8) throw new Error('Set the local admin bootstrap values in the ignored root .env first.');
if (!process.argv.includes('--apply')) throw new Error('Use --apply to provision the explicitly requested local admin account.');
const db = new PrismaClient({ adapter: new PrismaPg(url.toString()) });
try {
  const admin = await db.user.findFirst({ where: { username: { equals: username, mode: 'insensitive' } } });
  if (admin && (admin.role !== 'OWNER' || admin.deletedAt || !admin.isActive)) throw new Error('An inactive, archived or staff account already uses admin. Resolve its identity explicitly before changing access.');
  const actor = admin ?? await db.user.findFirst({ where: { role: 'OWNER', isActive: true, deletedAt: null }, orderBy: { createdAt: 'asc' } });
  if (admin && await compare(password, admin.passwordHash)) {
    console.log('Local admin is already ready; no password, session or audit changes were made.');
  } else if (admin) {
    const passwordHash = await hash(password, 12);
    await db.$transaction(async tx => {
      await tx.user.update({ where: { id: admin.id }, data: { passwordHash, sessionVersion: { increment: 1 } } });
      await appendActivity(tx, { action: 'PASSWORD_CHANGED', entityType: 'User', entityId: admin.id, actorId: admin.id, reason: 'User-requested university local admin setup' });
    });
    console.log('Local admin password updated; previous sessions revoked and change audited.');
  } else {
    const passwordHash = await hash(password, 12);
    await auditMutation(db, { action: 'RECORD_CREATED', entityType: 'User', actorId: actor?.id, reason: 'User-requested university local admin setup' }, tx => tx.user.create({ data: { name: 'Admin', username, passwordHash, role: 'OWNER' } }));
    console.log('Local admin created with audited Owner access. Existing accounts and business records were preserved.');
  }
} finally { await db.$disconnect(); }
