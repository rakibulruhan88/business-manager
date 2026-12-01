import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PaymentContext } from '@versity/contracts';
import { dueSources, paymentPlan, paymentRequest, withManualTotal, type PaymentDraft } from './payment-draft';
const key = '4acaf484-5cd1-4a43-8a11-cfcbf71de001';
const context: PaymentContext = { customerId: 'customer', customerName: 'Test', customerPhone: null, outstanding: 100.30, invoices: [], sources: [
  { id: 'old-sale', sourceKind: 'SALE', saleId: 'old-sale', openingBalanceId: null, invoiceNumber: 'TEST-1', soldAt: '2026-10-01', totalAmount: 50.10, paidAmount: 0, dueAmount: 50.10 },
  { id: 'opening', sourceKind: 'OPENING', saleId: null, openingBalanceId: 'opening', invoiceNumber: null, soldAt: '2026-10-02', totalAmount: 50.20, paidAmount: 0, dueAmount: 50.20 },
] };
const draft: PaymentDraft = { amount: '75.25', date: '2026-10-22', mode: 'AUTO', method: 'CASH', reference: '', notes: '', manual: {} };
test('automatic allocation preserves server source order and exact cents', () => {
  const plan = paymentPlan(context, draft);
  assert.deepEqual(plan.rows.map(row => row.amount), [50.10, 25.15]); assert.equal(plan.outstandingAfter, 25.05);
  const request = paymentRequest(context, draft, key);
  assert.equal(request.expectedOutstanding, 100.30); assert.equal(request.idempotencyKey, key);
  assert.equal('allocations' in request, false); assert.equal(request.paidAt, '2026-10-22T06:00:00.000Z');
});
test('manual allocations identify opening and sales separately, omitting zero rows', () => {
  const request = paymentRequest(context, { ...draft, amount: '25.15', mode: 'MANUAL', manual: { opening: '25.15' } }, key);
  assert.deepEqual(request.allocations, [{ openingBalanceId: 'opening', amount: 25.15, expectedDue: 50.20 }]);
  const sale = paymentRequest(context, { ...draft, amount: '10', mode: 'MANUAL', manual: { 'old-sale': '10' } }, key);
  assert.deepEqual(sale.allocations, [{ saleId: 'old-sale', amount: 10, expectedDue: 50.10 }]);
});
test('manual splitting may skip chronological sources but must equal received amount', () => {
  const plan = paymentPlan(context, { ...draft, amount: '30', mode: 'MANUAL', manual: { opening: '20', 'old-sale': '10' } });
  assert.equal(plan.outstandingAfter, 70.30);
  assert.throws(() => paymentPlan(context, { ...draft, mode: 'MANUAL', manual: { opening: '10' } }), /add up/);
});
test('overpayment, zero, excess decimals and per-source over-allocation are rejected', () => {
  for (const amount of ['0', '-1', '100.31', '0.001', '']) assert.throws(() => paymentPlan(context, { ...draft, amount }));
  assert.throws(() => paymentPlan(context, { ...draft, amount: '60', mode: 'MANUAL', manual: { opening: '60' } }), /exceeds/);
});
test('a context without sources falls back to actual invoice identities', () => {
  const legacy: PaymentContext = { ...context, sources: undefined, outstanding: 10, invoices: [{ id: 'sale', invoiceNumber: 'TEST-2', customerName: 'Test', status: 'COMPLETED', soldAt: '2026-10-01', totalAmount: 10, paidAmount: 0, dueAmount: 10 }] };
  assert.equal(dueSources(legacy)[0].saleId, 'sale'); assert.equal(paymentPlan(legacy, { ...draft, amount: '10' }).outstandingAfter, 0);
});
test('invalid date, reference lengths and non-UUID retry identities cannot be submitted', () => {
  assert.throws(() => paymentRequest(context, { ...draft, date: '2026-02-30' }, key), /date/);
  assert.throws(() => paymentRequest(context, { ...draft, reference: 'x'.repeat(201) }, key), /200/);
  assert.throws(() => paymentRequest(context, draft, 'fake-key'), /reference/);
});
test('manual mode fills the payment amount from Pay now amounts in exact cents', () => {
  const manual: PaymentDraft = { ...draft, amount: '', mode: 'MANUAL', manual: { opening: '10.10', 'old-sale': '20.20', gone: '99' } };
  const filled = withManualTotal(context, manual);
  assert.equal(filled.amount, '30.3'); assert.equal(paymentPlan(context, filled).outstandingAfter, 70);
  assert.equal(paymentRequest(context, filled, key).amount, 30.3);
  assert.equal(withManualTotal(context, draft).amount, '75.25');
});
test('blank and mistyped amounts say what to fix', () => {
  const blank: PaymentDraft = { ...draft, amount: '', mode: 'MANUAL', manual: {} };
  assert.throws(() => paymentPlan(context, withManualTotal(context, blank)), /at least one invoice/);
  assert.throws(() => paymentPlan(context, withManualTotal(context, { ...blank, manual: { 'old-sale': '1,0', opening: '5' } })), /TEST-1, Pay now/);
  assert.throws(() => paymentPlan(context, { ...draft, amount: '' }), /^Error: Enter the payment amount\.$/);
});
