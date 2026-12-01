import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SaleInvoiceLine } from '@versity/contracts';
import { linePricing, saleDate, saleState } from './sales-display';

const line: SaleInvoiceLine = { id: 'legacy-line', itemCode: 'TEST', itemName: null, description: null, color: 'Standard', quantity: 2, meterSold: null, unitPrice: null, lineTotal: 1000 };
test('voided invoices never become payable due based on their retained original balance', () => {
  assert.equal(saleState({ status: 'VOIDED', dueAmount: 900 }), 'voided');
});
test('unknown invoice statuses are not represented as paid', () => {
  assert.equal(saleState({ status: 'UNKNOWN', dueAmount: 0 }), 'other');
});
test('legacy manual totals do not invent a per-unit price', () => {
  assert.equal(linePricing(line, '৳'), '2 units · Unit price not recorded');
});
test('meter billing reads its own saved rate rather than the unit price', () => {
  assert.equal(linePricing({ ...line, mode: 'BY_METER', meterSold: 2.5, unitPrice: 800, unitPricePerMeter: 120 }, '৳'), '2.5 m × ৳120 / m');
});
test('missing meter rates stay unknown even when totals and unit prices exist', () => {
  assert.equal(linePricing({ ...line, mode: 'BY_METER', meterSold: 2.5, unitPrice: 800 }, '৳'), '2.5 m · Rate not recorded');
});
test('a recorded zero unit price is displayed rather than treated as missing', () => {
  assert.equal(linePricing({ ...line, unitPrice: 0 }, '৳'), '2 units × ৳0');
});
test('sale dates cross midnight using the Dhaka business day', () => {
  assert.match(saleDate('2026-10-21T20:00:00Z'), /22 Oct 2026/);
});
