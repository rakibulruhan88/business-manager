import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

// AES-256-GCM for small stored secrets. MAIL_SECRET_KEY (32 bytes, base64) is used when set;
// otherwise a key is derived from JWT_SECRET, so changing that secret means re-entering the password.
export function secretKey(mailKey: string | undefined, jwtSecret: string) {
  if (mailKey) {
    const key = Buffer.from(mailKey, 'base64');
    if (key.length !== 32) throw new Error('MAIL_SECRET_KEY must be 32 bytes, base64 encoded.');
    return key;
  }
  return Buffer.from(hkdfSync('sha256', jwtSecret, 'versity-mail-sender', 'mail-app-password', 32));
}
export function sealSecret(value: string, key: Buffer) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const sealed = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64'), cipher.getAuthTag().toString('base64'), sealed.toString('base64')].join(':');
}
export function openSecret(value: string, key: Buffer) {
  const [version, iv, tag, sealed] = value.split(':');
  if (version !== 'v1' || !iv || !tag || !sealed) throw new Error('Unsupported stored secret.');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(sealed, 'base64')), decipher.final()]).toString('utf8');
}
