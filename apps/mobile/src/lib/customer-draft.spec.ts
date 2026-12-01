import assert from 'node:assert/strict';
import { test } from 'node:test';
import { customerInput, customerRequestStore, customerSubmission, phoneConflictDetails, submissionKey, type CustomerDraft } from './customer-draft';
import type { PaymentStorage } from './pending-payment';
const key = '4acaf484-5cd1-4a43-8a11-cfcbf71de001';
const draft: CustomerDraft = { name: '  Test   Customer  ', phone: '+8801712345678', email: 'USER@EXAMPLE.COM', address: 'Dhaka', withOpening: false, amount: '100.25', balanceDate: '2026-10-22', note: 'Opening record' };
function memory() {
  const data = new Map<string, string>();
  const storage: PaymentStorage = { getItemAsync: async key => data.get(key) ?? null, setItemAsync: async (key, value) => { data.set(key, value); }, deleteItemAsync: async key => { data.delete(key); } };
  return storage;
}
test('plain customer request trims contact fields and keeps local tracking separate from API input', () => {
  const request = customerSubmission(draft, key);
  assert.equal(request.kind, 'CUSTOMER'); if (request.kind !== 'CUSTOMER') return;
  assert.equal(request.customer.name, 'Test Customer'); assert.equal(request.customer.email, 'user@example.com');
  assert.equal('idempotencyKey' in request.customer, false); assert.equal('openingDue' in request.customer, false);
  assert.equal(submissionKey(request), key);
});
test('new customer plus opening due uses the actual atomic contract', () => {
  const request = customerSubmission({ ...draft, withOpening: true }, key);
  assert.equal(request.kind, 'NEW_OPENING'); if (request.kind !== 'NEW_OPENING') return;
  assert.deepEqual(request.customer.openingDue, { amount: 100.25, balanceAsOf: '2026-10-22', note: 'Opening record', idempotencyKey: key });
  assert.equal(submissionKey(request), key);
});
test('existing customer opening request contains no replacement identity details', () => {
  const request = customerSubmission({ ...draft, name: '', phone: 'legacy-invalid-phone' }, key, 'existing-customer');
  assert.equal(request.kind, 'OPENING'); if (request.kind !== 'OPENING') return;
  assert.equal(request.customerId, 'existing-customer'); assert.equal('customer' in request, false); assert.equal(submissionKey(request), key);
});
test('optional phone stays optional but invalid supplied numbers cannot pass', () => {
  assert.equal(customerInput({ ...draft, phone: '' }).phone, undefined);
  assert.throws(() => customerInput({ ...draft, phone: '1234' }), /Bangladesh/);
  assert.throws(() => customerInput({ ...draft, name: '  ' }), /customer name/);
  assert.throws(() => customerInput({ ...draft, email: 'invalid' }), /email/);
});
test('opening date remains a calendar date, rejects rollovers and ignores no invalid amounts', () => {
  for (const balanceDate of ['2026-02-30', '22/10/2026', '1899-12-31']) assert.throws(() => customerSubmission({ ...draft, withOpening: true, balanceDate }, key), /Balance Date/);
  for (const amount of ['', '0', '-1', '1.001', '1000000000000']) assert.throws(() => customerSubmission({ ...draft, withOpening: true, amount }, key));
  assert.throws(() => customerSubmission({ ...draft, withOpening: true, note: 'x'.repeat(2001) }, key), /2,000/);
});
test('structured phone conflict preserves active/archived account identity without trusting malformed data', () => {
  for (const archived of [true, false]) {
    const owner = { id: 'existing', name: 'Existing', phone: '01712345678', archived };
    assert.deepEqual(phoneConflictDetails({ code: 'CUSTOMER_PHONE_CONFLICT', existingCustomer: owner }), owner);
  }
  for (const value of [null, 'unsafe', { code: 'OTHER' }, { code: 'CUSTOMER_PHONE_CONFLICT', existingCustomer: { id: 12 } }]) assert.equal(phoneConflictDetails(value), null);
});
test('new-customer opening request survives restart with the exact retry identity even without a phone', async () => {
  const storage = memory(); const request = customerSubmission({ ...draft, withOpening: true, phone: '' }, key);
  await customerRequestStore(storage, 'owner', 'new', 'api').save(request);
  const restored = customerRequestStore(storage, 'owner', 'new', 'api'); assert.deepEqual((await restored.read())?.request, request);
  await restored.save(request); assert.equal(submissionKey((await restored.read())!.request), key);
});
test('plain customer uncertain request is kept for checking rather than silently becoming a new request', async () => {
  const storage = memory(); const store = customerRequestStore(storage, 'owner', 'new', 'api'); const request = customerSubmission(draft, key);
  await store.save(request); assert.equal((await store.read())?.request.kind, 'CUSTOMER');
  await assert.rejects(store.save(customerSubmission(draft, '4acaf484-5cd1-4a43-8a11-cfcbf71de002')), /Resolve/);
});
test('opening recovery is scoped by actor, customer slot and API and separated from pending payments', async () => {
  const storage = memory(); const request = customerSubmission(draft, key, 'existing');
  await customerRequestStore(storage, 'owner', 'existing', 'api').save(request);
  assert.equal(await customerRequestStore(storage, 'another', 'existing', 'api').read(), null);
  assert.equal(await customerRequestStore(storage, 'owner', 'new', 'api').read(), null);
  await assert.rejects(customerRequestStore(storage, 'owner', 'existing', 'other-api').read(), /another store/);
});
