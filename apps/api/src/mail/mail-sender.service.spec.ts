import { MailSenderService } from './mail-sender.service.js';
import { openSecret, secretKey } from './secret-box.js';

describe('invoice email sender settings', () => {
  const config = { get: vi.fn((_key: string, fallback?: unknown) => fallback) };
  let row: Record<string, unknown> | null;
  const tx = {
    mailSender: {
      upsert: vi.fn(async ({ create, update }: { create: Record<string, unknown>; update: Record<string, unknown> }) => (row = { ...(row ?? create), ...update, updatedAt: new Date('2026-11-16T10:00:00Z') })),
      deleteMany: vi.fn(async () => { const count = row ? 1 : 0; row = null; return { count }; }),
    },
    user: { findUnique: vi.fn().mockResolvedValue(null) },
    auditLog: { create: vi.fn().mockResolvedValue({}) },
  };
  const prisma = { mailSender: { findUnique: vi.fn(async () => row) }, $transaction: vi.fn((fn: (client: typeof tx) => Promise<unknown>) => fn(tx)) };
  const service = () => new MailSenderService(config as never, prisma as never);
  beforeEach(() => { vi.clearAllMocks(); row = null; });

  it('stores only an encrypted password and never returns it or logs it', async () => {
    const result = await service().save({ fromEmail: ' Shop@Gmail.com ', appPassword: 'abcd efgh ijkl mnop' }, 'owner');
    expect(result).toEqual({ source: 'store', fromEmail: 'shop@gmail.com', smtpHost: 'smtp.gmail.com', smtpPort: 465, updatedAt: '2026-11-16T10:00:00.000Z' });
    expect(JSON.stringify(result)).not.toContain('abcd');
    expect(String(row!.encryptedPassword)).not.toContain('abcd');
    expect(openSecret(String(row!.encryptedPassword), secretKey(undefined, 'development-only-change-me'))).toBe('abcdefghijklmnop');
    expect(JSON.stringify(tx.auditLog.create.mock.calls)).not.toMatch(/abcd|encrypted/);
  });
  it('requires a password for a new or changed address, and keeps it for other edits', async () => {
    await expect(service().save({ fromEmail: 'shop@gmail.com' })).rejects.toThrow(/app password/);
    await service().save({ fromEmail: 'shop@gmail.com', appPassword: 'first-password' });
    const before = row!.encryptedPassword;
    await service().save({ fromEmail: 'shop@gmail.com', smtpPort: 587 });
    expect(row!.encryptedPassword).toBe(before);
    expect(row!.smtpPort).toBe(587);
    await expect(service().save({ fromEmail: 'other@gmail.com' })).rejects.toThrow(/app password/);
  });
  it('rejects a bad address, server or port', async () => {
    await expect(service().save({ fromEmail: 'not-an-email', appPassword: 'x' })).rejects.toThrow(/sender email/);
    await expect(service().save({ fromEmail: 'a@b.com', appPassword: 'x', smtpHost: 'bad host' })).rejects.toThrow(/mail server name/);
    await expect(service().save({ fromEmail: 'a@b.com', appPassword: 'x', smtpPort: 70000 })).rejects.toThrow(/port/);
  });
  it('falls back to the .env sender after removal', async () => {
    await service().save({ fromEmail: 'shop@gmail.com', appPassword: 'pw' });
    expect((await service().remove('owner')).source).toBe('none');
    expect(await service().transport()).toBeNull();
  });
});
