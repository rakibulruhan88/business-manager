import test from 'node:test';
import assert from 'node:assert/strict';
import type { MailSenderSettings } from '@versity/contracts';
import { mailSenderRequest } from './mail-sender';
const draft = { fromEmail: ' Shop@Gmail.com ', appPassword: 'abcd efgh ijkl mnop', smtpHost: '', smtpPort: '465' };
const saved: MailSenderSettings = { source: 'store', fromEmail: 'shop@gmail.com', smtpHost: 'smtp.gmail.com', smtpPort: 465, updatedAt: '2026-11-16T10:00:00Z' };
test('request trims the address, removes app password spaces and defaults to Gmail', () => {
  assert.deepEqual(mailSenderRequest(draft, null), { fromEmail: 'shop@gmail.com', appPassword: 'abcdefghijklmnop', smtpHost: 'smtp.gmail.com', smtpPort: 465 });
});
test('a blank password keeps the saved one only for the same address', () => {
  assert.deepEqual(mailSenderRequest({ ...draft, appPassword: '' }, saved), { fromEmail: 'shop@gmail.com', smtpHost: 'smtp.gmail.com', smtpPort: 465 });
  assert.throws(() => mailSenderRequest({ ...draft, fromEmail: 'other@gmail.com', appPassword: '' }, saved), /app password/);
  assert.throws(() => mailSenderRequest({ ...draft, appPassword: '' }, { ...saved, source: 'environment' }), /app password/);
});
test('bad address or port is rejected before sending', () => {
  assert.throws(() => mailSenderRequest({ ...draft, fromEmail: 'shop' }, null), /email address/);
  assert.throws(() => mailSenderRequest({ ...draft, smtpPort: '0' }, null), /port/);
  assert.throws(() => mailSenderRequest({ ...draft, smtpPort: 'abc' }, null), /port/);
});
