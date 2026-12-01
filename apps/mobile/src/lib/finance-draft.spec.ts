import test from 'node:test';
import assert from 'node:assert/strict';
import type { CreateFinanceEntry, FinanceEntryDetail, SupplierDetails } from '@versity/contracts';
import { dhakaDay, financeOccurredAt, financeRelations, financeRequest, financeRequestStore, FinancePostError, postStoredFinance, type FinanceDraft, type FinanceSubmission } from './finance-draft';
import { paymentStore, type PaymentStorage } from './pending-payment';
const key = '4acaf484-5cd1-4a43-8a11-cfcbf71de001';
const now = new Date('2026-10-24T20:17:23.000Z');
const draft: FinanceDraft = { amount: '125.50', date: '2026-10-20', method: 'CASH', expenseType: 'Transport', reference: ' REF ', note: ' Note ', supplierId: 'supplier-1', purchaseId: 'purchase-1', containerId: 'container-1' };
const supplier: SupplierDetails = { id: 'supplier-1', name: 'Same name', archivedAt: null, phone: null, email: null, address: null, notes: null, purchaseCount: 1, totalPurchases: 1000, recentPurchases: [], purchaseHistory: [{ id: 'purchase-1', purchaseNumber: 'PO-1', containerId: 'container-1', containerNumber: 'BATCH-1', status: 'RECEIVED', purchasedAt: now.toISOString(), totalAmount: 1000, totalQuantity: 10, totalMeters: 0 }], shipments: [{ id: 'container-1', containerNumber: 'BATCH-1', status: 'RECEIVED', shippedAt: null, receivedAt: now.toISOString(), purchaseId: 'purchase-1' }] };
function submission(): FinanceSubmission { return { request: financeRequest('SUPPLIER_PAYMENT', draft, key, now), ...financeRelations(supplier, draft.purchaseId, draft.containerId) }; }
function entry(r: CreateFinanceEntry): FinanceEntryDetail { return { ...r, amount: r.amount.toFixed(2), id: 'saved-entry', direction: r.type === 'OTHER_IN' ? 'IN' : 'OUT', createdAt: now.toISOString(), createdBy: 'actor', creatorName: 'Actor', supplierName: 'Same name', purchaseNumber: 'PO-1', containerNumber: 'BATCH-1', voidedAt: null, voidReason: null, voiderName: null }; }
function memory() {
  const data = new Map<string, string>();
  const storage: PaymentStorage = { getItemAsync: async k => data.get(k) ?? null, setItemAsync: async (k, v) => { assert.ok(Buffer.byteLength(v) < 2048); data.set(k, v); }, deleteItemAsync: async k => { data.delete(k); } };
  return { data, storage };
}
test('selected date uses the current Dhaka clock at confirmation, including UTC day rollover', () => {
  assert.equal(dhakaDay(now), '2026-10-25');
  assert.equal(financeOccurredAt('2026-10-20', now), '2026-10-19T20:17:23.000Z');
  assert.throws(() => financeOccurredAt('2026-02-29', now));
  assert.throws(() => financeOccurredAt('1899-12-31', now));
});
test('manual request permits four financial types only and does not carry stock/customer/extra links', () => {
  for (const type of ['OTHER_IN', 'EXPENSE', 'OTHER_OUT'] as const) {
    const r = financeRequest(type, draft, key, now);
    assert.equal(r.amount, 125.5); assert.equal(r.reference, 'REF');
    assert.equal('supplierId' in r, false); assert.equal('purchaseId' in r, false); assert.equal('containerId' in r, false);
    assert.equal('expenseType' in r, type === 'EXPENSE'); assert.equal('direction' in r, false);
  }
  assert.throws(() => financeRequest('SALE_PAYMENT' as 'OTHER_IN', draft, key, now));
});
test('money, key, note limits and Other expense validation reject invalid submissions', () => {
  for (const amount of ['', '0', '-1', '1.001', 'NaN', '1e3', '1000000000000']) assert.throws(() => financeRequest('OTHER_IN', { ...draft, amount }, key, now));
  assert.equal(financeRequest('OTHER_IN', { ...draft, amount: '999999999999.99' }, key, now).amount, 999999999999.99);
  assert.throws(() => financeRequest('EXPENSE', { ...draft, expenseType: 'Other', note: ' ' }, key, now));
  assert.throws(() => financeRequest('OTHER_OUT', { ...draft, reference: 'x'.repeat(201) }, key, now));
  assert.throws(() => financeRequest('OTHER_OUT', { ...draft, note: 'x'.repeat(2001) }, key, now));
  assert.throws(() => financeRequest('OTHER_IN', draft, 'not-uuid', now));
  assert.throws(() => financeRequest('SUPPLIER_PAYMENT', { ...draft, supplierId: '' }, key, now));
});
test('supplier links match actual IDs, reject reversed/foreign/archived relations, and remain optional', () => {
  assert.deepEqual(financeRelations(supplier, '', ''), { supplierName: 'Same name' });
  assert.equal(financeRelations(supplier, 'purchase-1', 'container-1').purchaseNumber, 'PO-1');
  assert.throws(() => financeRelations(supplier, 'foreign-purchase', ''));
  assert.throws(() => financeRelations(supplier, '', 'foreign-container'));
  assert.throws(() => financeRelations({ ...supplier, archivedAt: now.toISOString() }, '', ''));
  assert.throws(() => financeRelations({ ...supplier, purchaseHistory: [{ ...supplier.purchaseHistory[0], status: 'CANCELLED' }] }, 'purchase-1', ''));
  assert.throws(() => financeRelations({ ...supplier, purchaseHistory: [{ ...supplier.purchaseHistory[0], containerId: 'other-container' }] }, 'purchase-1', 'container-1'));
});
test('exact supplier request and labels survive restart; another type cannot overwrite its slot', async () => {
  const { storage } = memory(); const original = submission();
  await financeRequestStore(storage, 'actor', 'store').save(original);
  const restored = financeRequestStore(storage, 'actor', 'store');
  assert.deepEqual((await restored.read())?.request, original);
  await assert.rejects(restored.save({ request: financeRequest('EXPENSE', draft, key, now) }), /Resolve/);
  await assert.rejects(financeRequestStore(storage, 'actor', 'different-store').read(), /another store/);
  assert.equal(await financeRequestStore(storage, 'another-actor', 'store').read(), null);
  assert.equal(await paymentStore(storage, 'actor', 'all', 'store').read(), null);
});
test('failed phone persistence blocks the POST and retains the caller exact request', async () => {
  const { storage } = memory(); let sent = 0;
  const store = financeRequestStore({ ...storage, setItemAsync: async () => { throw new Error('Storage locked'); } }, 'actor', 'store');
  await assert.rejects(postStoredFinance(store, submission(), async r => { sent++; return entry(r); }), (e: unknown) => e instanceof FinancePostError && e.stage === 'storage');
  assert.equal(sent, 0);
});
test('lost response resumes the same payload/key/timestamp and retrieves one server entry', async () => {
  const { storage } = memory(); const input = submission(); const saved = new Map<string, FinanceEntryDetail>();
  let attempts = 0;
  async function server(r: CreateFinanceEntry) {
    attempts++; assert.deepEqual(r, input.request);
    if (!saved.has(r.idempotencyKey)) saved.set(r.idempotencyKey, entry(r));
    if (attempts === 1) throw new Error('Response lost');
    return saved.get(r.idempotencyKey)!;
  }
  await assert.rejects(postStoredFinance(financeRequestStore(storage, 'actor', 'store'), input, server));
  const resumed = financeRequestStore(storage, 'actor', 'store'); const pending = (await resumed.read())!.request;
  const result = await postStoredFinance(resumed, pending, server);
  assert.equal(saved.size, 1); assert.equal(result.entry.id, 'saved-entry'); assert.equal(result.cleanupProblem, false);
  assert.equal(await resumed.read(), null);
});
test('conflict/permission failures keep pending key; no automatic new-key retry or clearing', async () => {
  const { storage } = memory(); const store = financeRequestStore(storage, 'actor', 'store'); const input = submission();
  for (const status of [409, 403, 401, 503]) {
    const failure = Object.assign(new Error('Rejected or uncertain'), { status });
    await assert.rejects(postStoredFinance(store, input, async () => { throw failure; }), (e: unknown) => e instanceof FinancePostError && e.stage === 'post' && e.original === failure);
    assert.deepEqual((await store.read())?.request, input);
  }
});
test('successful save with failed phone cleanup returns authoritative entry and leaves recoverable request', async () => {
  const { storage } = memory(); const store = financeRequestStore({ ...storage, deleteItemAsync: async () => { throw new Error('Storage locked'); } }, 'actor', 'store');
  const result = await postStoredFinance(store, submission(), async r => entry(r));
  assert.equal(result.entry.id, 'saved-entry'); assert.equal(result.cleanupProblem, true); assert.deepEqual((await store.read())?.request, submission());
});
test('a corrupt saved financial request blocks recovery instead of enabling another entry', async () => {
  const { storage, data } = memory(); const store = financeRequestStore(storage, 'actor', 'store');
  await store.save(submission());
  const chunk = `versity.finance.actor.all.${key}.0`;
  data.set(chunk, data.get(chunk)!.replace('SUPPLIER_PAYMENT', 'SALE_PAYMENT'));
  await assert.rejects(store.read(), /another store/);
});
test('mobile write sends exact JSON with bearer/custom header and preserves server conflict details', async () => {
  process.env.EXPO_PUBLIC_API_URL = 'http://127.0.0.1:3100/api'; Object.assign(globalThis, { __DEV__: true });
  const { createApi, ApiError } = await import('./api');
  const originalFetch = globalThis.fetch; const input = submission().request; let calls = 0;
  globalThis.fetch = async (url, init) => {
    calls++; assert.equal(url, 'http://127.0.0.1:3100/api/finance/entries');
    assert.equal(init?.method, 'POST'); assert.equal(init?.credentials, 'omit');
    const headers = new Headers(init?.headers); assert.equal(headers.get('authorization'), 'Bearer test-token'); assert.equal(headers.get('x-versity-finance'), '1');
    assert.deepEqual(JSON.parse(init!.body as string), input);
    return calls === 1 ? new Response(JSON.stringify(entry(input)), { status: 201 }) : new Response(JSON.stringify({ message: 'Different details' }), { status: 409 });
  };
  try { assert.equal((await createApi('test-token').createFinanceEntry(input)).id, 'saved-entry'); await assert.rejects(createApi('test-token').createFinanceEntry(input), (e: unknown) => e instanceof ApiError && e.status === 409); assert.equal(calls, 2); }
  finally { globalThis.fetch = originalFetch; }
});
