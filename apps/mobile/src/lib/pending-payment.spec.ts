import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ReceivePaymentRequest } from '@versity/contracts';
import { paymentStore, type PaymentStorage } from './pending-payment';
const request: ReceivePaymentRequest = { idempotencyKey: '4acaf484-5cd1-4a43-8a11-cfcbf71de001', paidAt: '2026-10-22T06:00:00.000Z', allocationMode: 'AUTO', expectedOutstanding: 100, amount: 25, method: 'CASH' };
function memory() {
  const data = new Map<string, string>();
  const storage: PaymentStorage = { getItemAsync: async key => data.get(key) ?? null, setItemAsync: async (key, value) => { assert.ok(Buffer.byteLength(value) < 2048); data.set(key, value); }, deleteItemAsync: async key => { data.delete(key); } };
  return { data, storage };
}
test('the exact request survives store recreation and same-request retry without a new identity', async () => {
  const { storage } = memory();
  await paymentStore(storage, 'owner', 'customer', 'test-api').save(request);
  const restored = paymentStore(storage, 'owner', 'customer', 'test-api');
  assert.deepEqual((await restored.read())?.request, request);
  await restored.save(request); assert.deepEqual((await restored.read())?.request, request);
});
test('a pending request cannot be overwritten with changed money or a new reference', async () => {
  const { storage } = memory(); const store = paymentStore(storage, 'owner', 'customer', 'test-api');
  await store.save(request);
  await assert.rejects(store.save({ ...request, amount: 30 }), /Resolve/);
  await assert.rejects(store.save({ ...request, idempotencyKey: '4acaf484-5cd1-4a43-8a11-cfcbf71de002' }), /Resolve/);
  assert.deepEqual((await store.read())?.request, request);
});
test('storage is separated by owner and customer; changed API scope blocks recovery', async () => {
  const { storage } = memory(); await paymentStore(storage, 'owner', 'customer', 'test-api').save(request);
  assert.equal(await paymentStore(storage, 'another-owner', 'customer', 'test-api').read(), null);
  assert.equal(await paymentStore(storage, 'owner', 'another-customer', 'test-api').read(), null);
  await assert.rejects(paymentStore(storage, 'owner', 'customer', 'other-api').read(), /another store/);
});
test('large multilingual notes are chunked and restored exactly below native value limits', async () => {
  const { storage } = memory(); const store = paymentStore(storage, 'owner', 'customer', 'test-api');
  const input = { ...request, notes: 'বাংলা🙂'.repeat(300) };
  await store.save(input); assert.deepEqual((await store.read())?.request, input);
});
test('failed chunk writes never publish a request manifest or allow a partial restore', async () => {
  const { storage, data } = memory(); let writes = 0;
  const failing = { ...storage, setItemAsync: async (key: string, value: string) => { if (++writes === 2) throw new Error('Disk full'); await storage.setItemAsync(key, value); } };
  const store = paymentStore(failing, 'owner', 'customer', 'test-api');
  await assert.rejects(store.save({ ...request, notes: 'x'.repeat(1800) }), /Disk full/);
  assert.equal(data.has('versity.payment.owner.customer'), false); assert.equal(await store.read(), null);
});
test('missing chunks in a published request are an error rather than a new payment opportunity', async () => {
  const { storage, data } = memory(); const store = paymentStore(storage, 'owner', 'customer', 'test-api');
  await store.save(request); data.delete(`versity.payment.owner.customer.${request.idempotencyKey}.0`);
  await assert.rejects(store.read(), /incomplete/);
});
test('clear removes the published marker and a cleanup error leaves no recoverable payment', async () => {
  const { storage, data } = memory(); const store = paymentStore(storage, 'owner', 'customer', 'test-api');
  await store.save(request); await store.clear(); assert.equal(await store.read(), null); assert.equal(data.size, 0);
});
test('failed manifest deletion retains the exact pending request for recovery', async () => {
  const { storage } = memory();
  await paymentStore(storage, 'owner', 'customer', 'test-api').save(request);
  const failing = { ...storage, deleteItemAsync: async () => { throw new Error('Storage locked'); } };
  const store = paymentStore(failing, 'owner', 'customer', 'test-api');
  await assert.rejects(store.clear(), /Storage locked/);
  assert.deepEqual((await store.read())?.request, request);
});
test('orphan chunk cleanup failure cannot resurrect a successfully removed manifest', async () => {
  const { storage } = memory(); await paymentStore(storage, 'owner', 'customer', 'test-api').save(request);
  const failing = { ...storage, deleteItemAsync: async (key: string) => {
    if (key !== 'versity.payment.owner.customer') throw new Error('Chunk cleanup failed');
    await storage.deleteItemAsync(key);
  } };
  const store = paymentStore(failing, 'owner', 'customer', 'test-api'); await store.clear(); assert.equal(await store.read(), null);
});
