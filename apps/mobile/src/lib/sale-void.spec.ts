import test from 'node:test';
import assert from 'node:assert/strict';
import type { SaleInvoice } from '@versity/contracts';
import { confirmSaleVoid, reviewSaleVoid, saleVoidBlock, saleVoidReason } from './sale-void';
const invoice = {
  id: 'sale-1', invoiceNumber: 'VBM-1001', soldAt: '2026-11-01T04:00:00.000Z', status: 'COMPLETED', voidedAt: null, voidReason: null,
  customerId: 'c1', currentCustomerEmail: null, customer: { name: 'Rahim', phone: null, email: null, address: null }, lines: [],
  subtotal: 500, discountAmount: 0, totalAmount: 500, receivedAmount: 500, paidAmount: 500, dueAmount: 0, changeAmount: 0, notes: null,
  payments: [], lastEmailedAt: null,
} as unknown as SaleInvoice;
const voided = { ...invoice, status: 'VOIDED', voidedAt: '2026-11-01T05:00:00.000Z', voidReason: 'Wrong customer' } as SaleInvoice;
const review = () => reviewSaleVoid(invoice, ' Wrong customer ');
test('reason is required, bounded and trimmed', () => {
  for (const reason of ['', ' x ', 'x'.repeat(2001)]) assert.throws(() => saleVoidReason(reason));
  assert.equal(saleVoidReason(' Wrong customer '), 'Wrong customer');
  assert.equal(review().reason, 'Wrong customer');
});
test('voided, non-completed and receipt-paid invoices cannot start a void', () => {
  assert.equal(saleVoidBlock(invoice), null);
  assert.match(saleVoidBlock(voided)!, /already voided/);
  assert.match(saleVoidBlock({ ...invoice, status: 'DRAFT' } as SaleInvoice)!, /completed/);
  const receipt = { ...invoice, payments: [{ receiptId: 'r1' }] } as unknown as SaleInvoice;
  assert.match(saleVoidBlock(receipt)!, /receipts/);
  assert.throws(() => reviewSaleVoid(receipt, 'Reason'));
});
test('confirmation rereads the invoice before one POST and trusts only the saved state', async () => {
  const calls: string[] = [];
  let reads = 0;
  const result = await confirmSaleVoid(review(), async id => { calls.push(`GET ${id}`); return reads++ ? voided : invoice; }, async (id, reason) => { calls.push(`POST ${id} ${reason}`); return { voided: true }; });
  assert.deepEqual(calls, ['GET sale-1', 'POST sale-1 Wrong customer', 'GET sale-1']);
  assert.equal(result.status, 'voided');
  if (result.status === 'voided') assert.equal(result.confirmation, 'response');
});
test('an already voided or changed invoice sends nothing', async () => {
  let posts = 0;
  const post = async () => { posts++; };
  assert.equal((await confirmSaleVoid(review(), async () => voided, post)).status, 'voided');
  assert.equal((await confirmSaleVoid(review(), async () => ({ ...invoice, paidAmount: 300, dueAmount: 200 }), post)).status, 'changed');
  assert.equal((await confirmSaleVoid(review(), async () => ({ ...invoice, payments: [{ receiptId: 'r1' }] }) as unknown as SaleInvoice, post)).status, 'changed');
  assert.equal(posts, 0);
});
test('a failed POST is resolved by reading, never by a second POST', async () => {
  let posts = 0;
  let reads = 0;
  const lost = await confirmSaleVoid(review(), async () => (reads++ ? voided : invoice), async () => { posts++; throw new Error('Network lost'); });
  assert.equal(lost.status, 'voided');
  if (lost.status === 'voided') assert.equal(lost.confirmation, 'observed');
  const unknown = await confirmSaleVoid(review(), async () => invoice, async () => { posts++; throw new Error('Network lost'); });
  assert.equal(unknown.status, 'unconfirmed');
  assert.equal(posts, 2);
});
test('failed preflight blocks any POST', async () => {
  let posts = 0;
  await assert.rejects(confirmSaleVoid(review(), async () => { throw new Error('Access unavailable'); }, async () => { posts++; }));
  assert.equal(posts, 0);
});
