import assert from 'node:assert/strict';
import { test } from 'node:test';
import { purchaseItems, purchasePreview, purchaseRequest, receiptDate, stockItem, type StockReceiptDraft } from './purchase-draft';
import type { InventoryItemSummary } from '@versity/contracts';
const existingProduct: InventoryItemSummary = { productId: 'test-product', itemCode: 'TEST', name: 'Existing item', description: null, defaultPrice: 50, totalQuantity: 2, totalMeters: 0, colorCount: 0, containerCount: 0, variants: [] };
const receipt: StockReceiptDraft = { purchaseNumber: ' REC-10 ', containerNumber: ' BATCH-10 ', date: '2026-10-22', supplierName: 'Supplier', supplierPhone: '', notes: '' };
function item() { return { ...stockItem(1), itemCode: 'NEW-10', name: 'Test item', sellingPrice: '25.50', variants: [{ color: 'Standard', quantity: '3', cost: '0.10', meter: '' }] }; }
test('purchase cost uses quantity and purchase price with exact cents, independent of selling price', () => {
  const payload = purchaseRequest([item()], receipt);
  assert.equal(payload.items[0].defaultPrice, 25.50);
  assert.equal(payload.items[0].colors[0].unitCost, 0.10);
  assert.equal(purchasePreview(payload.items).cost, 0.30);
  assert.equal(purchasePreview(purchaseItems([{ ...item(), sellingPrice: '999' }])).cost, 0.30);
});
test('each variant keeps its purchase price while selling price belongs to the product', () => {
  const draft = item(); draft.variants.push({ color: 'Black / M', quantity: '2', cost: '12.25', meter: '1.50' });
  const payload = purchaseRequest([draft], receipt);
  assert.deepEqual(purchasePreview(payload.items), { cost: 24.8, quantity: 5, variants: 2 });
  assert.equal(payload.items[0].colors[1].totalMeter, 1.50);
});
test('receiving an existing product omits master price changes, including unknown historical defaults', () => {
  const existing = { ...stockItem(1, existingProduct), variants: item().variants, sellingPrice: '999' };
  assert.equal('defaultPrice' in purchaseItems([existing])[0], false);
  const unknown = stockItem(2, { ...existingProduct, defaultPrice: null });
  assert.equal(unknown.sellingPrice, '');
  assert.equal('defaultPrice' in purchaseItems([{ ...unknown, variants: item().variants }])[0], false);
});
test('empty amounts are distinct from explicitly recorded zero', () => {
  assert.throws(() => purchaseItems([{ ...item(), sellingPrice: '' }]), /selling price/);
  assert.throws(() => purchaseItems([{ ...item(), variants: [{ ...item().variants[0], cost: '' }] }]), /purchase price/);
  const zero = purchaseItems([{ ...item(), sellingPrice: '0', variants: [{ ...item().variants[0], cost: '0' }] }]);
  assert.equal(zero[0].defaultPrice, 0); assert.equal(purchasePreview(zero).cost, 0);
});
test('fractional units, excess money decimals and overflowing purchase amounts are rejected', () => {
  for (const quantity of ['0', '-1', '1.5', '2147483648']) assert.throws(() => purchaseItems([{ ...item(), variants: [{ ...item().variants[0], quantity }] }]), /whole units/);
  assert.throws(() => purchaseItems([{ ...item(), sellingPrice: '1.001' }]), /2 decimal/);
  assert.throws(() => purchasePreview(purchaseItems([{ ...item(), variants: [{ color: 'Standard', quantity: '101', cost: '9999999999.99', meter: '' }] }])), /Total purchase cost/);
  assert.throws(() => purchaseItems([{ ...item(), variants: [{ ...item().variants[0], cost: '10000000000' }] }]), /storage limit/);
});
test('SKU and variant duplicate validation matches server whitespace normalization', () => {
  assert.throws(() => purchaseItems([item(), { ...item(), key: 2, itemCode: ' new - 10 ' }]), /SKU is already/);
  const duplicate = item(); duplicate.variants.push({ ...duplicate.variants[0], color: ' s t a n d a r d ' });
  assert.throws(() => purchaseItems([duplicate]), /distinct variant/);
});
test('receipt dates reject calendar rollover and retain the Dhaka business day', () => {
  assert.throws(() => receiptDate('2026-02-30'), /valid receipt date/);
  assert.throws(() => receiptDate('22/10/2026'), /YYYY-MM-DD/);
  assert.equal(receiptDate('2026-10-22'), '2026-10-22T06:00:00.000Z');
});
test('existing supplier IDs and new supplier inputs are mutually exclusive in the request', () => {
  const existing = purchaseRequest([item()], { ...receipt, supplierId: 'saved-supplier' });
  assert.equal(existing.supplierId, 'saved-supplier'); assert.equal('supplier' in existing, false);
  const fresh = purchaseRequest([item()], receipt);
  assert.equal(fresh.supplier?.name, 'Supplier'); assert.equal('supplierId' in fresh, false);
  assert.equal(fresh.containerNumber, 'BATCH-10');
});
