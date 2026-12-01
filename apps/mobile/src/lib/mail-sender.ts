import type { MailSenderInput, MailSenderSettings } from '@versity/contracts';
export type MailSenderDraft = { fromEmail: string; appPassword: string; smtpHost: string; smtpPort: string };
export function mailSenderRequest(draft: MailSenderDraft, saved: MailSenderSettings | null): MailSenderInput {
  const fromEmail = draft.fromEmail.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fromEmail)) throw new Error('Enter the email address that sends invoices.');
  // App passwords are shown in groups of four; the spaces are not part of the password.
  const appPassword = draft.appPassword.replace(/\s+/g, '');
  const keeps = saved?.source === 'store' && saved.fromEmail === fromEmail;
  if (!appPassword && !keeps) throw new Error('Enter the app password for this email account.');
  const smtpHost = draft.smtpHost.trim().toLowerCase() || 'smtp.gmail.com';
  const port = draft.smtpPort.trim();
  if (!/^\d{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535) throw new Error('Enter a mail server port, such as 465.');
  return { fromEmail, ...(appPassword ? { appPassword } : {}), smtpHost, smtpPort: Number(port) };
}
