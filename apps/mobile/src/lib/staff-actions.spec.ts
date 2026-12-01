import test from 'node:test';
import assert from 'node:assert/strict';
import type { StaffAccount } from '@versity/contracts';
import { confirmStaffAction, reviewStaffAction, staffActionRequest } from './staff-actions';
const account: StaffAccount = { id: 'staff-1', name: 'Staff Member', username: 'member', email: 'member@example.test', isActive: true, permissions: ['inventory.view'], createdAt: '2026-10-24T04:00:00Z', updatedAt: '2026-10-24T04:00:00Z' };
const review = () => reviewStaffAction(account, 'deactivate', 'owner');
const inactive = { ...account, isActive: false, updatedAt: '2026-10-24T05:00:00Z' };
test('status request changes only active flag and never sends password, email or privilege metadata', () => {
  const input = staffActionRequest(review(), 'must-not-send', 'must-not-send');
  assert.deepEqual(input, { name: account.name, username: account.username, permissions: account.permissions, isActive: false });
  assert.equal(staffActionRequest(reviewStaffAction(inactive, 'activate', 'owner')).isActive, true);
  assert.equal('password' in input, false); assert.equal('email' in input, false); assert.equal('role' in input, false);
});
test('reset preserves active/inactive state and the reviewed identity/access with exact password whitespace', () => {
  for (const base of [account, inactive]) {
    const input = staffActionRequest(reviewStaffAction(base, 'reset', 'owner'), ' new-password ', ' new-password ');
    assert.equal(input.password, ' new-password '); assert.equal(input.isActive, base.isActive); assert.equal(input.username, base.username); assert.deepEqual(input.permissions, base.permissions);
    assert.equal('confirmation' in input, false); assert.equal('sessionVersion' in input, false);
  }
});
test('reset requires confirmation, minimum Unicode length and 72-byte storage bound', () => {
  const reset = reviewStaffAction(account, 'reset', 'owner');
  for (const value of ['', 'short', '🙂'.repeat(7), '🙂'.repeat(19), 'a'.repeat(73)]) assert.throws(() => staffActionRequest(reset, value, value));
  assert.throws(() => staffActionRequest(reset, 'new-password', 'different-password'));
  assert.equal(staffActionRequest(reset, 'a'.repeat(72), 'a'.repeat(72)).password?.length, 72);
});
test('Owner/self, unknown action and already-target state cannot form a new review', () => {
  assert.throws(() => reviewStaffAction(account, 'reset', account.id));
  assert.throws(() => reviewStaffAction(account, 'delete' as 'reset', 'owner'));
  assert.throws(() => reviewStaffAction(account, 'activate', 'owner'));
  assert.throws(() => reviewStaffAction(inactive, 'deactivate', 'owner'));
});
test('legacy invalid identity or incomplete permission closure must be reviewed in editor first', () => {
  for (const change of [{ username: null }, { name: ' Staff Member ' }, { username: 'UPPER' }, { permissions: ['sales.create'] as StaffAccount['permissions'] }]) assert.throws(() => reviewStaffAction({ ...account, ...change }, 'reset', 'owner'));
});
test('missing/deleted or concurrently edited Staff blocks PATCH before changing status/password', async () => {
  let patches = 0; const patch = async () => { patches++; return inactive; };
  for (const rows of [[], [{ ...account, name: 'Concurrent name' }], [{ ...account, permissions: [] }], [{ ...account, updatedAt: 'new timestamp' }]]) assert.equal((await confirmStaffAction(review(), '', '', async () => rows, patch)).status, 'stale');
  assert.equal(patches, 0);
  await assert.rejects(confirmStaffAction(review(), '', '', async () => { throw new Error('Owner access revoked'); }, patch)); assert.equal(patches, 0);
});
test('already-target status is observed without another PATCH or claiming the requester changed it', async () => {
  let patches = 0;
  const outcome = await confirmStaffAction(review(), '', '', async () => [inactive], async () => { patches++; return inactive; });
  assert.equal(outcome.status, 'observed'); assert.equal(patches, 0); assert.deepEqual(outcome.current, inactive);
});
test('explicit status confirmation rereads first then sends one exact existing Staff PATCH', async () => {
  const calls: string[] = [];
  const outcome = await confirmStaffAction(review(), '', '', async () => { calls.push('GET'); return [account]; }, async (id, input) => { calls.push('PATCH'); assert.equal(id, account.id); assert.deepEqual(input, staffActionRequest(review())); return inactive; });
  assert.equal(outcome.status, 'saved'); assert.deepEqual(calls, ['GET', 'PATCH']);
});
test('lost status response can resolve by actual target state with no automatic second PATCH', async () => {
  let reads = 0, patches = 0;
  const outcome = await confirmStaffAction(review(), '', '', async () => [++reads === 1 ? account : inactive], async () => { patches++; throw new Error('Response lost'); });
  assert.equal(outcome.status, 'observed'); assert.equal(patches, 1); assert.equal(reads, 2);
});
test('wrong status or offline recovery stays uncertain, never assumes rollback', async () => {
  for (const offline of [false, true]) {
    let reads = 0, patches = 0;
    const outcome = await confirmStaffAction(review(), '', '', async () => { if (++reads > 1 && offline) throw new Error('Offline'); return [account]; }, async () => { patches++; throw new Error('Timeout'); });
    assert.equal(outcome.status, 'uncertain'); assert.equal(patches, 1);
  }
});
test('reset uncertainty never reads updatedAt to verify the password, retries or probes credentials', async () => {
  let reads = 0, patches = 0;
  const reset = reviewStaffAction(account, 'reset', 'owner');
  const outcome = await confirmStaffAction(reset, 'new-password', 'new-password', async () => { reads++; return [account]; }, async () => { patches++; throw new Error('Response lost after possible save'); });
  assert.equal(outcome.status, 'uncertain'); assert.equal(reads, 1); assert.equal(patches, 1);
});
test('reset success trusts direct matching acknowledgement only; changed identity response is uncertain', async () => {
  const reset = reviewStaffAction(inactive, 'reset', 'owner');
  const saved = await confirmStaffAction(reset, 'new-password', 'new-password', async () => [inactive], async () => ({ ...inactive, updatedAt: 'new' }));
  assert.equal(saved.status, 'saved');
  const mismatch = await confirmStaffAction(reset, 'new-password', 'new-password', async () => [inactive], async () => ({ ...inactive, id: 'another-staff' }));
  assert.equal(mismatch.status, 'uncertain');
});
test('status/reset transport reuses full dedicated Staff PATCH with bearer, no fake key or self-service/logout', async () => {
  process.env.EXPO_PUBLIC_API_URL = 'http://127.0.0.1:3100/api'; Object.assign(globalThis, { __DEV__: true });
  const { createApi } = await import('./api'); const original = globalThis.fetch; const bodies: unknown[] = [];
  globalThis.fetch = async (url, init) => {
    assert.equal(url, 'http://127.0.0.1:3100/api/staff/staff-1'); assert.equal(init?.method, 'PATCH'); assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer owner-token');
    const body = JSON.parse(init!.body as string); bodies.push(body); assert.equal('idempotencyKey' in body, false); assert.equal('confirmation' in body, false); assert.equal('email' in body, false);
    return new Response(JSON.stringify({ ...account, isActive: body.isActive }), { status: 200 });
  };
  try { const api = createApi('owner-token'); await api.updateStaff(account.id, staffActionRequest(review())); await api.updateStaff(account.id, staffActionRequest(reviewStaffAction(account, 'reset', 'owner'), 'new-password', 'new-password')); assert.equal(bodies.length, 2); assert.equal('password' in (bodies[0] as object), false); assert.equal((bodies[1] as { password: string }).password, 'new-password'); }
  finally { globalThis.fetch = original; }
});
