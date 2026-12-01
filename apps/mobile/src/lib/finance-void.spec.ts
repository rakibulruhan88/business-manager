import test from 'node:test';
import assert from 'node:assert/strict';
import type { FinanceEntryDetail } from '@versity/contracts';
import { confirmFinanceVoid, manualEntry, reviewFinanceVoid, voidReason } from './finance-void';
const entry: FinanceEntryDetail = { id: 'entry-1', type: 'EXPENSE', amount: '125.50', direction: 'OUT', method: 'CASH', occurredAt: '2026-10-24T04:00:00.000Z', expenseType: 'Transport', reference: 'REF', note: 'Original note', createdAt: '2026-10-24T04:01:00.000Z', createdBy: 'original-actor', creatorName: 'Original Actor', supplierName: null, purchaseNumber: null, containerNumber: null, voidedAt: null, voidReason: null, voiderName: null };
const voided: FinanceEntryDetail = { ...entry, voidedAt: '2026-10-24T05:00:00.000Z', voidReason: 'Duplicate expense', voiderName: 'Saved Voider' };
const review = () => reviewFinanceVoid(entry, ' Duplicate expense ');
test('reason must be explicit, bounded and trimmed without changing the original entry', () => {
  for (const reason of ['', '  ', 'x'.repeat(2001)]) assert.throws(() => voidReason(reason));
  assert.equal(voidReason(' Correcting a duplicate '), 'Correcting a duplicate');
  assert.equal(voidReason('x'.repeat(2000)).length, 2000);
  const before = structuredClone(entry); const prepared = review();
  assert.deepEqual(entry, before); assert.equal(prepared.reason, 'Duplicate expense'); assert.notEqual(prepared.entry, entry);
});
test('payment/receipt sources and mismatched manual identity cannot enter this flow', () => {
  assert.throws(() => manualEntry(entry, 'another-entry'));
  for (const type of ['SALE_PAYMENT', 'DUE_PAYMENT', 'LEGACY_PAYMENT']) assert.throws(() => reviewFinanceVoid({ ...entry, type } as FinanceEntryDetail, 'Reason'));
  assert.throws(() => reviewFinanceVoid(voided, 'Reason'), /already voided/);
});
test('explicit confirmation rereads the exact entry before one POST and preserves original snapshots', async () => {
  const calls: string[] = [];
  const result = await confirmFinanceVoid(review(), async id => { calls.push(`GET ${id}`); return entry; }, async (id, reason) => { calls.push(`POST ${id}`); assert.equal(reason, 'Duplicate expense'); return voided; });
  assert.deepEqual(calls, ['GET entry-1', 'POST entry-1']);
  assert.equal(result.status, 'voided'); if (result.status !== 'voided') assert.fail();
  assert.equal(result.confirmation, 'response'); assert.equal(result.entry.note, entry.note); assert.equal(result.entry.amount, entry.amount); assert.equal(result.entry.creatorName, entry.creatorName);
});
test('failed preflight, including access loss, blocks any POST', async () => {
  let posts = 0;
  const error = Object.assign(new Error('Access unavailable'), { status: 403 });
  await assert.rejects(confirmFinanceVoid(review(), async () => { throw error; }, async () => { posts++; return voided; }), error);
  assert.equal(posts, 0);
});
test('an entry already voided by another actor is observed without overwriting its reason or actor', async () => {
  let posts = 0;
  const saved = { ...voided, voiderName: 'Another Actor', voidReason: 'Already corrected' };
  const result = await confirmFinanceVoid(review(), async () => saved, async () => { posts++; return voided; });
  assert.equal(posts, 0); assert.equal(result.status, 'voided'); if (result.status !== 'voided') assert.fail();
  assert.equal(result.confirmation, 'observed'); assert.equal(result.entry.voiderName, 'Another Actor'); assert.equal(result.entry.voidReason, 'Already corrected');
});
test('changed saved amount, links or document metadata requires a fresh review before posting', async () => {
  for (const change of [{ amount: '126.00' }, { supplierId: 'new-supplier' }, { method: 'BANK' as const }, { note: 'Changed note' }, { creatorName: 'Changed name' }]) {
    let posts = 0;
    const current = { ...entry, ...change };
    const result = await confirmFinanceVoid(review(), async () => current, async () => { posts++; return voided; });
    assert.equal(result.status, 'changed'); assert.equal(posts, 0);
  }
});
test('lost response followed by saved void reads authoritative audit; no second POST', async () => {
  let reads = 0, posts = 0;
  const result = await confirmFinanceVoid(review(), async () => ++reads === 1 ? entry : voided, async () => { posts++; throw new Error('Response lost'); });
  assert.equal(reads, 2); assert.equal(posts, 1); assert.equal(result.status, 'voided');
  if (result.status !== 'voided') assert.fail(); assert.equal(result.confirmation, 'observed'); assert.equal(result.entry.voidedAt, voided.voidedAt);
});
test('Active after an ambiguous POST remains unconfirmed and never triggers an automatic retry', async () => {
  let posts = 0;
  const result = await confirmFinanceVoid(review(), async () => entry, async () => { posts++; throw new Error('Connection lost'); });
  assert.equal(result.status, 'unconfirmed'); assert.equal(posts, 1);
  if (result.status !== 'unconfirmed') assert.fail(); assert.equal(result.entry?.voidedAt, null);
});
test('unreachable recovery read never fabricates a successful void or an Active current status', async () => {
  let reads = 0, posts = 0;
  const result = await confirmFinanceVoid(review(), async () => { if (++reads === 1) return entry; throw new Error('Offline'); }, async () => { posts++; throw new Error('Timeout'); });
  assert.equal(result.status, 'unconfirmed'); assert.equal(posts, 1);
  if (result.status !== 'unconfirmed') assert.fail(); assert.equal(result.entry, undefined);
});
test('conflict resolves from saved state rather than assuming the requester performed the void', async () => {
  let reads = 0;
  const result = await confirmFinanceVoid(review(), async () => ++reads === 1 ? entry : voided, async () => { throw Object.assign(new Error('Already voided'), { status: 409 }); });
  assert.equal(result.status, 'voided'); if (result.status !== 'voided') assert.fail();
  assert.equal(result.confirmation, 'observed'); assert.equal(result.entry.voiderName, 'Saved Voider');
});
test('conflict, forbidden or missing-record POST without saved void stays unconfirmed', async () => {
  for (const status of [400, 401, 403, 404, 409, 503]) {
    let posts = 0;
    const result = await confirmFinanceVoid(review(), async () => entry, async () => { posts++; throw Object.assign(new Error('Not confirmed'), { status }); });
    assert.equal(result.status, 'unconfirmed'); assert.equal(posts, 1);
  }
});
test('a success-shaped response without void metadata must be checked rather than announced as saved', async () => {
  let reads = 0;
  const result = await confirmFinanceVoid(review(), async () => { reads++; return entry; }, async () => entry);
  assert.equal(reads, 2); assert.equal(result.status, 'unconfirmed');
});
test('native void transport sends only reason, bearer and required custom header, with no key or automatic retry', async () => {
  process.env.EXPO_PUBLIC_API_URL = 'http://127.0.0.1:3100/api'; Object.assign(globalThis, { __DEV__: true });
  const { createApi, ApiError } = await import('./api');
  const original = globalThis.fetch; let calls = 0;
  globalThis.fetch = async (url, init) => {
    calls++; assert.equal(url, 'http://127.0.0.1:3100/api/finance/entries/id%2Fwith%20space/void'); assert.equal(init?.method, 'POST'); assert.equal(init?.credentials, 'omit');
    const headers = new Headers(init?.headers); assert.equal(headers.get('authorization'), 'Bearer void-token'); assert.equal(headers.get('x-versity-finance'), '1');
    assert.deepEqual(JSON.parse(init!.body as string), { reason: 'Duplicate expense' });
    return new Response(JSON.stringify({ message: 'Already voided' }), { status: 409 });
  };
  try { await assert.rejects(createApi('void-token').voidFinanceEntry('id/with space', 'Duplicate expense'), (e: unknown) => e instanceof ApiError && e.status === 409); assert.equal(calls, 1); }
  finally { globalThis.fetch = original; }
});
