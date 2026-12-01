import test from 'node:test';
import assert from 'node:assert/strict';
import type { SaleInvoice } from '@versity/contracts';
import { canTakeReturn, returnPreview, returnRequest, returnableQuantity } from './sale-return-draft';
const line = (id: string, quantity: number, lineTotal: number, returnedQuantity = 0) => ({ id, itemCode: id, itemName: id, description: null, color: 'Standard', quantity, meterSold: null, unitPrice: lineTotal / quantity, lineTotal, mode: 'BY_UNIT' as const, returnedQuantity });
const invoice = (change: Partial<SaleInvoice> = {}) => ({
  id: 's1', status: 'COMPLETED', lines: [line('a', 3, 3000), line('b', 1, 500)], subtotal: 3500, discountAmount: 0, totalAmount: 3500, paidAmount: 1000, dueAmount: 2500, ...change,
}) as unknown as SaleInvoice;
test('returnable quantity leaves out earlier returns and meter lines', () => {
  assert.equal(returnableQuantity(line('a', 3, 3000, 1)), 2);
  assert.equal(returnableQuantity({ ...line('m', 1, 10), mode: 'BY_METER' }), 0);
  assert.equal(canTakeReturn(invoice()), true);
  assert.equal(canTakeReturn(invoice({ status: 'VOIDED' })), false);
  assert.equal(canTakeReturn(invoice({ lines: [line('a', 3, 3000, 3)] })), false);
});
test('preview matches the settlement options', () => {
  const picks = { a: { quantity: 2, restock: true }, b: { quantity: 1, restock: false } };
  assert.deepEqual(returnPreview(invoice(), picks, 'DUE_THEN_CASH'), { amount: 2500, lines: [2000, 500], dueReduced: 2500, cashRefunded: 0 });
  assert.deepEqual(returnPreview(invoice(), picks, 'CASH'), { amount: 2500, lines: [2000, 500], dueReduced: 1500, cashRefunded: 1000 });
  assert.throws(() => returnPreview(invoice({ dueAmount: 100 }), picks, 'DUE_ONLY'), /worth more/);
});
test('request carries only chosen items, a trimmed reason and the reviewed amount', () => {
  const request = returnRequest(invoice({ paidAmount: 3500, dueAmount: 0 }), { a: { quantity: 1, restock: true }, b: { quantity: 0, restock: true } }, 'DUE_THEN_CASH', 'BANK', ' Broken box ', 'key-1');
  assert.deepEqual(request, { idempotencyKey: 'key-1', reason: 'Broken box', refundMode: 'DUE_THEN_CASH', refundMethod: 'BANK', expectedAmount: 1000, lines: [{ saleLineId: 'a', quantity: 1, restock: true }] });
  assert.equal(returnRequest(invoice(), { a: { quantity: 1, restock: true } }, 'DUE_THEN_CASH', 'BANK', 'Fit', 'k').refundMethod, undefined);
  assert.throws(() => returnRequest(invoice(), {}, 'CASH', 'CASH', 'Reason', 'k'), /at least one item/);
  assert.throws(() => returnRequest(invoice(), { a: { quantity: 1, restock: true } }, 'CASH', 'CASH', ' ', 'k'), /reason/);
});
