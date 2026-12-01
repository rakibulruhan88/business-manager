import test from 'node:test';
import assert from 'node:assert/strict';
import type { AccountDetails, AuthUser } from '@versity/contracts';
import { accountEmail, ownProfile, passwordFailure, passwordInput, sameAccount } from './account-draft';
const account: AccountDetails = { name: 'Account Name', username: 'account-name', email: 'old@example.test' };
test('login email normalizes exactly to own-account PATCH and never carries admin fields', () => {
  assert.deepEqual(accountEmail(' New@Example.test ', account), { email: 'new@example.test' });
  assert.deepEqual(accountEmail(' ', account), { email: '' });
  assert.equal('username' in accountEmail('new@example.test', account), false);
});
test('invalid email and clearing the only available login identifier are rejected', () => {
  for (const email of ['bad', 'bad @example.test', 'a@']) assert.throws(() => accountEmail(email, account));
  assert.throws(() => accountEmail('', { ...account, username: null }), /no username/);
  assert.equal(accountEmail('new@example.test', { ...account, username: null }).email, 'new@example.test');
});
test('current account comparison detects concurrent own-profile changes', () => {
  assert.equal(sameAccount(account, { ...account }), true);
  for (const change of [{ name: 'Renamed' }, { username: 'new-name' }, { email: null }]) assert.equal(sameAccount(account, { ...account, ...change }), false);
});
test('updating session display preserves identity, role, access and version even with extra account fields', () => {
  const user: AuthUser = { id: 'actor', name: 'Old name', username: 'old-name', email: null, role: 'STAFF', permissions: ['inventory.view'], sessionVersion: 3 };
  const merged = ownProfile(user, { ...account, role: 'OWNER', id: 'other', permissions: [] } as AccountDetails);
  assert.equal(merged.id, user.id); assert.equal(merged.role, 'STAFF'); assert.deepEqual(merged.permissions, ['inventory.view']); assert.equal(merged.sessionVersion, 3); assert.equal(merged.email, account.email);
});
test('password review enforces minimum length/match while preserving significant whitespace', () => {
  assert.throws(() => passwordInput('short', 'next-password', 'next-password'));
  assert.throws(() => passwordInput('current-password', 'short', 'short'));
  assert.throws(() => passwordInput('current-password', 'new-password', 'different'));
  assert.deepEqual(passwordInput(' current-password ', ' new-password ', ' new-password '), { currentPassword: ' current-password ', newPassword: ' new-password ' });
});
test('confirmation never enters password request payload', () => {
  const input = passwordInput('current-password', 'new-password', 'new-password');
  assert.deepEqual(Object.keys(input), ['currentPassword', 'newPassword']);
  assert.equal('confirmation' in input, false); assert.equal('userId' in input, false);
});
test('wrong-current-password 401 keeps a valid session after one read-only check', async () => {
  let checks = 0;
  assert.equal(await passwordFailure(401, async () => { checks++; return { user: account }; }), 'reenter');
  assert.equal(checks, 1);
});
test('expired session 401 is distinguished from unreachable session verification', async () => {
  assert.equal(await passwordFailure(401, async () => { throw { status: 401 }; }), 'expired');
  assert.equal(await passwordFailure(401, async () => { throw new Error('Offline'); }), 'uncertain');
});
test('validation failure can re-enter; other uncertain outcomes never prompt an automatic password POST', async () => {
  let checks = 0; const check = async () => { checks++; };
  assert.equal(await passwordFailure(400, check), 'reenter');
  for (const status of [undefined, 403, 409, 500, 503]) assert.equal(await passwordFailure(status, check), 'uncertain');
  assert.equal(checks, 0);
});
test('own-account transport uses only /auth/account, bearer and exact email body', async () => {
  process.env.EXPO_PUBLIC_API_URL = 'http://127.0.0.1:3100/api'; Object.assign(globalThis, { __DEV__: true });
  const { createApi, ApiError } = await import('./api'); const original = globalThis.fetch; const calls: string[] = [];
  globalThis.fetch = async (url, init) => {
    assert.equal(url, 'http://127.0.0.1:3100/api/auth/account'); assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer account-token');
    calls.push(init?.method || 'GET');
    if (!init?.method) return new Response(JSON.stringify(account), { status: 200 });
    assert.equal(init.method, 'PATCH'); assert.equal(init.credentials, 'omit'); assert.deepEqual(JSON.parse(init.body as string), { email: 'new@example.test' });
    return new Response(JSON.stringify({ message: 'Email already used' }), { status: 409 });
  };
  try { const api = createApi('account-token'); assert.deepEqual(await api.account(), account); await assert.rejects(api.updateAccount({ email: 'new@example.test' }), (e: unknown) => e instanceof ApiError && e.status === 409); assert.deepEqual(calls, ['GET', 'PATCH']); }
  finally { globalThis.fetch = original; }
});
test('password 401 does not fire generic logout, but normal /me 401 still expires the session', async () => {
  const { createApi, ApiError } = await import('./api'); const original = globalThis.fetch; let invalidations = 0, calls = 0;
  globalThis.fetch = async (url, init) => {
    calls++; assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer account-token');
    if (String(url).endsWith('/change-password')) { assert.equal(init?.method, 'POST'); assert.deepEqual(JSON.parse(init!.body as string), { currentPassword: 'current-password', newPassword: 'new-password' }); }
    else assert.ok(String(url).endsWith('/me'));
    return new Response(JSON.stringify({ message: 'Not accepted' }), { status: 401 });
  };
  try {
    const api = createApi('account-token', () => { invalidations++; });
    await assert.rejects(api.changePassword(passwordInput('current-password', 'new-password', 'new-password')), (e: unknown) => e instanceof ApiError && e.status === 401);
    assert.equal(invalidations, 0); assert.equal(calls, 1);
    await assert.rejects(api.me()); assert.equal(invalidations, 1); assert.equal(calls, 2);
  } finally { globalThis.fetch = original; }
});
test('successful password transport returns only acknowledgement without automatic login or retry', async () => {
  const { createApi } = await import('./api'); const original = globalThis.fetch; let calls = 0;
  globalThis.fetch = async (url, init) => { calls++; assert.ok(String(url).endsWith('/auth/change-password')); assert.equal(init?.method, 'POST'); return new Response(JSON.stringify({ passwordChanged: true }), { status: 200 }); };
  try { assert.deepEqual(await createApi('account-token').changePassword({ currentPassword: 'current-password', newPassword: 'new-password' }), { passwordChanged: true }); assert.equal(calls, 1); }
  finally { globalThis.fetch = original; }
});
