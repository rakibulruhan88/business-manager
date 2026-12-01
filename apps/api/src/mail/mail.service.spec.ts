import type { SaleInvoice } from '@versity/contracts';
import nodemailer from 'nodemailer';
import { MailSenderService } from './mail-sender.service.js';
import { MailService } from './mail.service.js';
import { sealSecret, secretKey } from './secret-box.js';

vi.mock('nodemailer', () => ({
  default: { createTransport: vi.fn(() => ({ sendMail: vi.fn().mockResolvedValue({}) })) },
}));

const invoice = (logoUrl: string | null = null) =>
  ({
    id: 'sale', invoiceNumber: 'AF-1', soldAt: new Date().toISOString(), status: 'COMPLETED',
    voidedAt: null, voidReason: null, customerId: 'customer', currentCustomerEmail: 'buyer@example.com',
    customer: { name: 'Buyer', phone: null, email: 'buyer@example.com', address: null }, lines: [],
    subtotal: 10, discountAmount: 0, totalAmount: 10, receivedAmount: 10, paidAmount: 10,
    dueAmount: 0, changeAmount: 0, notes: null, payments: [], lastEmailedAt: null,
    settings: {
      storeName: 'Versity Business Management', logoUrl, faviconUrl: null, storePhone: null, storeEmail: null,
      storeAddress: null, currency: 'BDT', currencySymbol: '৳', invoicePrefix: 'AF-',
      defaultPaymentMethod: 'CASH', lowStockQuantityThreshold: 3, lowStockMeterThreshold: 500,
      brandAccent: '#2563EB',
    },
  }) satisfies SaleInvoice;

describe('invoice email', () => {
  const config = {
    get: vi.fn((key: string, fallback?: unknown) =>
      ({ MAIL_HOST: 'smtp.example.com', MAIL_USER: 'user', MAIL_APP_PASSWORD: 'pass', MAIL_FROM_EMAIL: 'shop@example.com' })[key] ?? fallback,
    ),
  };
  const tx = { invoiceEmailLog: { create: vi.fn().mockResolvedValue({}) }, auditLog: { create: vi.fn().mockResolvedValue({ id: 'audit' }) } };
  const saved = { findUnique: vi.fn().mockResolvedValue(null) };
  const prisma = { ...tx, mailSender: saved, $transaction: vi.fn((fn: (client: typeof tx) => Promise<unknown>) => fn(tx)) };
  const mail = () => new MailService(config as never, prisma as never, new MailSenderService(config as never, prisma as never));

  beforeEach(() => vi.clearAllMocks());

  it('remains sendable without a logo and attaches the canonical PDF', async () => {
    const service = mail();
    await expect(service.sendInvoice(invoice())).resolves.toMatchObject({ sent: true });
    const transport = vi.mocked(nodemailer.createTransport).mock.results[0].value;
    const message = vi.mocked(transport.sendMail).mock.calls[0][0];
    expect(message.attachments).toHaveLength(1);
    expect(message.attachments?.[0]).toMatchObject({ contentType: 'application/pdf' });
    expect(message.html).not.toContain('cid:versity-store-logo');
  });

  it('embeds a supported logo as a hidden inline CID attachment', async () => {
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const service = mail();
    await service.sendInvoice(invoice(png));
    const transport = vi.mocked(nodemailer.createTransport).mock.results[0].value;
    const message = vi.mocked(transport.sendMail).mock.calls[0][0];
    expect(message.html).toContain('src="cid:versity-store-logo"');
    expect(message.attachments?.[1]).toMatchObject({
      cid: 'versity-store-logo', contentDisposition: 'inline', contentType: 'image/png',
    });
  });

  it('sends from the Owner-saved sender before the .env sender', async () => {
    const key = secretKey(undefined, 'development-only-change-me');
    saved.findUnique.mockResolvedValue({ fromEmail: 'owner@example.com', smtpHost: 'smtp.gmail.com', smtpPort: 465, encryptedPassword: sealSecret('apppassword16ch', key) });
    await mail().sendInvoice(invoice());
    expect(vi.mocked(nodemailer.createTransport).mock.calls[0][0]).toMatchObject({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: 'owner@example.com', pass: 'apppassword16ch' } });
    const transport = vi.mocked(nodemailer.createTransport).mock.results[0].value;
    expect(vi.mocked(transport.sendMail).mock.calls[0][0].from).toMatchObject({ address: 'owner@example.com' });
  });

  it('asks the Owner to re-enter a saved password it cannot read', async () => {
    saved.findUnique.mockResolvedValue({ fromEmail: 'owner@example.com', smtpHost: 'smtp.gmail.com', smtpPort: 465, encryptedPassword: 'v1:broken:value:here' });
    await expect(mail().sendInvoice(invoice())).rejects.toThrow(/Enter the app password again in Settings/);
    expect(tx.invoiceEmailLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'FAILED' }) }));
    expect(nodemailer.createTransport).not.toHaveBeenCalled();
  });
});

