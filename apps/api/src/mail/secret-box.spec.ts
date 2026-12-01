import { openSecret, sealSecret, secretKey } from './secret-box.js';

describe('stored mail secret', () => {
  const key = secretKey(undefined, 'jwt-secret-for-tests');
  it('round-trips without keeping the plain text', () => {
    const sealed = sealSecret('abcd efgh ijkl mnop', key);
    expect(sealed).not.toContain('abcd');
    expect(sealed.startsWith('v1:')).toBe(true);
    expect(openSecret(sealed, key)).toBe('abcd efgh ijkl mnop');
  });
  it('uses a fresh IV for each seal', () => {
    expect(sealSecret('same', key)).not.toBe(sealSecret('same', key));
  });
  it('rejects a changed key or tampered value', () => {
    const sealed = sealSecret('secret', key);
    expect(() => openSecret(sealed, secretKey(undefined, 'another-jwt-secret'))).toThrow();
    const [v, iv, tag, body] = sealed.split(':');
    const flipped = Buffer.from(body, 'base64');
    flipped[0] ^= 1;
    expect(() => openSecret([v, iv, tag, flipped.toString('base64')].join(':'), key)).toThrow();
    expect(() => openSecret('plain-text', key)).toThrow();
  });
  it('accepts only a 32-byte MAIL_SECRET_KEY', () => {
    const explicit = Buffer.alloc(32, 7).toString('base64');
    expect(secretKey(explicit, 'ignored')).toHaveLength(32);
    expect(() => secretKey(Buffer.alloc(16).toString('base64'), 'ignored')).toThrow(/32 bytes/);
  });
});
