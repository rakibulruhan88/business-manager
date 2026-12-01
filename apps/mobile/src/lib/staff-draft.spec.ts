import test from 'node:test';
import assert from 'node:assert/strict';
import { expandPermissions, staffPresets, type Permission, type StaffAccount } from '@versity/contracts';
import { passwordBytes, requiredAccess, sameStaff, saveStaff, staffAccess, staffDetails, staffDraft, staffMatches, staffRequest, toggleStaffAccess, usernameMatch } from './staff-draft';
const account: StaffAccount = { id: 'staff-1', name: 'Staff Member', username: 'member', email: 'member@example.test', isActive: false, permissions: ['inventory.view'], createdAt: '2026-10-24T04:00:00Z', updatedAt: '2026-10-24T04:00:00Z' };
const createDraft = () => ({ ...staffDraft(), name: ' New Member ', username: ' MEMBER.NEW ', permissions: ['sales.create'] as Permission[] });
const createReview = () => ({ base: null, next: staffDetails(createDraft(), null) });
const editReview = () => ({ base: account, next: staffDetails({ ...staffDraft(account), name: 'Updated Member' }, account) });
const created = (): StaffAccount => ({ ...account, id: 'new-staff', ...createReview().next });
test('shared permission closure includes required views without granting unrelated actions', () => {
  const access = staffAccess(['sales.create']); assert.deepEqual(access, expandPermissions(['sales.create']));
  for (const key of ['sales.view', 'inventory.view', 'customers.view']) assert.ok(access.includes(key as Permission));
  assert.equal(access.includes('sales.email'), false); assert.equal(access.includes('customers.manage'), false);
  assert.throws(() => staffAccess(['owner.manage' as Permission]));
});
test('required viewing permissions remain enabled until related actions are removed', () => {
  const access = toggleStaffAccess([], 'finance.create');
  assert.equal(requiredAccess(access, 'finance.view'), true);
  assert.deepEqual(toggleStaffAccess(access, 'finance.view'), access);
  const withoutAction = toggleStaffAccess(access, 'finance.create');
  assert.equal(requiredAccess(withoutAction, 'finance.view'), false);
  assert.equal(toggleStaffAccess(withoutAction, 'finance.view').includes('finance.view'), false);
});
test('presets remain the shared editable allowlist without mutating their source', () => {
  for (const preset of staffPresets) { const copy = [...preset.permissions]; assert.deepEqual(staffAccess(copy), preset.permissions); toggleStaffAccess(copy, 'finance.void'); assert.deepEqual(copy, preset.permissions); }
  assert.deepEqual(staffAccess([]), []);
});
test('name/username bounds normalize correctly and reject unsupported names', () => {
  const details = createReview().next; assert.equal(details.name, 'New Member'); assert.equal(details.username, 'member.new'); assert.equal(details.isActive, true);
  for (const username of ['ab', '_member', 'member@store', 'a'.repeat(51)]) assert.throws(() => staffDetails({ ...createDraft(), username }, null));
  for (const name of [' ', 'x'.repeat(101)]) assert.throws(() => staffDetails({ ...createDraft(), name }, null));
});
test('initial password preserves whitespace, checks confirmation and actual UTF-8 byte limit', () => {
  assert.deepEqual(staffRequest(createReview(), ' new-password ', ' new-password ').password, ' new-password ');
  assert.equal(passwordBytes('বাংলা🙂'), Buffer.byteLength('বাংলা🙂'));
  for (const password of ['short', 'a'.repeat(73), '🙂'.repeat(19), '🙂'.repeat(7)]) assert.throws(() => staffRequest(createReview(), password, password));
  assert.throws(() => staffRequest(createReview(), 'new-password', 'different-password'));
  assert.equal(staffRequest(createReview(), 'a'.repeat(72), 'a'.repeat(72)).password?.length, 72);
});
test('editing preserves actual inactive status and never sends password/email/role/session fields', () => {
  const input = staffRequest(editReview(), 'should-not-send', 'should-not-send');
  assert.equal(input.isActive, false); assert.equal(input.name, 'Updated Member');
  assert.deepEqual(Object.keys(input).sort(), ['isActive', 'name', 'permissions', 'username']);
  assert.equal(staffDraft(account).password, ''); assert.equal(staffDraft(account).confirmation, '');
});
test('snapshot matching detects access/profile/status/version changes before write', () => {
  assert.equal(sameStaff(account, { ...account }), true);
  for (const change of [{ name: 'Changed' }, { username: 'changed' }, { email: null }, { isActive: true }, { updatedAt: 'new' }, { permissions: [] }]) assert.equal(sameStaff(account, { ...account, ...change }), false);
});
test('stale, deleted/missing staff and existing usernames stop writes before POST/PATCH', async () => {
  let writes = 0; const put = async () => { writes++; return account; };
  for (const rows of [[], [{ ...account, name: 'Concurrent change' }]]) assert.equal((await saveStaff(editReview(), staffRequest(editReview(), '', ''), async () => rows, put, put)).status, 'stale');
  const result = await saveStaff(createReview(), staffRequest(createReview(), 'new-password', 'new-password'), async () => [created()], put, put);
  assert.equal(result.status, 'exists'); assert.equal(writes, 0);
  assert.equal(usernameMatch([created()], ' MEMBER.NEW ')?.id, 'new-staff');
});
test('explicit create/update send one reviewed payload after directory preflight', async () => {
  const calls: string[] = [];
  const createInput = staffRequest(createReview(), 'new-password', 'new-password');
  const result = await saveStaff(createReview(), createInput, async () => { calls.push('GET'); return []; }, async input => { calls.push('POST'); assert.deepEqual(input, createInput); return created(); }, async () => { assert.fail('Unexpected PATCH'); });
  assert.equal(result.status, 'saved'); assert.deepEqual(calls, ['GET', 'POST']);
  const updated = await saveStaff(editReview(), staffRequest(editReview(), '', ''), async () => [account], async () => { assert.fail('Unexpected POST'); }, async (id, input) => { assert.equal(id, account.id); assert.equal('password' in input, false); return { ...account, ...input }; });
  assert.equal(updated.status, 'saved');
});
test('lost creation response does not retry or verify secret; directory lookup exposes only actual account', async () => {
  let posts = 0; const rows: StaffAccount[] = [];
  const result = await saveStaff(createReview(), staffRequest(createReview(), 'new-password', 'new-password'), async () => rows, async input => { posts++; rows.push(created()); assert.equal(input.password, 'new-password'); throw new Error('Response lost'); }, async () => { assert.fail(); });
  assert.equal(result.status, 'uncertain'); assert.equal(posts, 1);
  const found = usernameMatch(rows, createReview().next.username)!; assert.equal(staffMatches(found, createReview().next), true); assert.equal('password' in found, false);
});
test('preflight access failure blocks write and unexpected saved identity never yields success', async () => {
  let writes = 0;
  await assert.rejects(saveStaff(createReview(), staffRequest(createReview(), 'new-password', 'new-password'), async () => { throw new Error('Owner required'); }, async () => { writes++; return created(); }, async () => account));
  assert.equal(writes, 0);
  const result = await saveStaff(editReview(), staffRequest(editReview(), '', ''), async () => [account], async () => created(), async () => ({ ...account, ...editReview().next, id: 'wrong-staff' }));
  assert.equal(result.status, 'uncertain');
});
test('staff transport uses Owner bearer and exact dedicated POST/PATCH routes, never self-service', async () => {
  process.env.EXPO_PUBLIC_API_URL = 'http://127.0.0.1:3100/api'; Object.assign(globalThis, { __DEV__: true });
  const { createApi, ApiError } = await import('./api'); const original = globalThis.fetch; const calls: string[] = [];
  globalThis.fetch = async (url, init) => {
    const path = String(url).replace('http://127.0.0.1:3100/api', ''); calls.push(`${init?.method || 'GET'} ${path}`);
    assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer owner-token'); assert.equal(init?.credentials, 'omit');
    if (!init?.method) return new Response(JSON.stringify([account]), { status: 200 });
    const body = JSON.parse(init!.body as string); assert.equal('role' in body, false); assert.equal('idempotencyKey' in body, false);
    if (init.method === 'POST') { assert.equal(body.password, 'new-password'); return new Response(JSON.stringify(created()), { status: 201 }); }
    assert.equal('password' in body, false); return new Response(JSON.stringify({ message: 'Only Owner' }), { status: 403 });
  };
  try { const api = createApi('owner-token'); assert.deepEqual(await api.staff(), [account]); await api.createStaff(staffRequest(createReview(), 'new-password', 'new-password')); await assert.rejects(api.updateStaff('staff/id', staffRequest(editReview(), '', '')), (e: unknown) => e instanceof ApiError && e.status === 403); assert.deepEqual(calls, ['GET /staff', 'POST /staff', 'PATCH /staff/staff%2Fid']); }
  finally { globalThis.fetch = original; }
});
