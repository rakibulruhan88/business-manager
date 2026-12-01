import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ProductSearchResult } from '@versity/contracts';
import { pickedSaleRow, salePreview, saleRequest, saleRows, type CheckoutDraft, type SaleRowDraft } from './sale-draft';
const product: ProductSearchResult = { productId: 'test-product', variantId: 'test-variant', itemCode: 'TEST', name: 'Test product', description: null, color: 'Standard', availableQuantity: 10, availableMeter: 0, defaultPrice: 25 };
const row = (change: Partial<SaleRowDraft> = {}): SaleRowDraft => ({ key: 1, product, quantity: '3', price: '0.10', ...change });
const checkout: CheckoutDraft = { customerName: 'Test Customer', phone: '', email: '', address: '', discount: '0', received: '0', method: 'CASH', notes: '' };
test('exact cents produce the sale subtotal and due, independent of the product default', () => {
  const preview = salePreview([row()]);
  assert.equal(preview.subtotal, 0.30); assert.equal(preview.due, 0.30);
  const request = saleRequest([row()], checkout, '2026-10-22T06:00:00Z');
  assert.equal(request.lines[0].unitPrice, 0.10); assert.equal(request.lines[0].mode, 'BY_UNIT');
  assert.equal('lineTotal' in request.lines[0], false); assert.equal(product.defaultPrice, 25);
});
test('repeated variant rows keep separate prices but aggregate their stock requirement', () => {
  const lines = saleRows([row({ quantity: '4' }), row({ key: 2, quantity: '6', price: '1.20' })]);
  assert.equal(lines.length, 2); assert.equal(lines[1].unitPrice, 1.20);
  assert.throws(() => saleRows([row({ quantity: '5' }), row({ key: 2, quantity: '6' })]), /combined quantity/);
});
test('repeated rows use the lower stock snapshot when product results have changed', () => {
  assert.throws(() => saleRows([row(), row({ key: 2, quantity: '3', product: { ...product, availableQuantity: 5 } })]), /combined quantity/);
});
test('fractional, empty and overflowing unit quantities are invalid', () => {
  for (const quantity of ['', '0', '-1', '1.5', '1e2', '2147483648']) assert.throws(() => saleRows([row({ quantity })]), /whole quantity/);
});
test('unit price must be explicitly positive and have at most two decimals', () => {
  for (const price of ['', '0', '-1', '1.001', 'Infinity']) assert.throws(() => saleRows([row({ price })]));
});
test('discount is clamped at zero total like the server and excess receipt becomes change', () => {
  assert.deepEqual(salePreview([row({ quantity: '1', price: '100' })], '10', '110'), { subtotal: 100, discount: 10, total: 90, paid: 90, due: 0, change: 20 });
  assert.equal(salePreview([row()], '1', '0').total, 0);
});
test('subtotal limit is enforced across separate individually valid rows', () => {
  const expensive = row({ quantity: '1', price: '600000000000' });
  assert.throws(() => salePreview([expensive, { ...expensive, key: 2 }]), /subtotal exceeds/);
});
test('existing customer is linked by ID without rewriting contact details', () => {
  const request = saleRequest([row()], { ...checkout, customerId: 'saved-customer', phone: 'legacy invalid phone' }, '2026-10-22T06:00:00Z');
  assert.equal(request.customerId, 'saved-customer'); assert.equal('customer' in request, false);
  assert.equal(request.emailInvoice, false);
});
test('inline customers require a name and use existing Bangladesh phone rules', () => {
  assert.throws(() => saleRequest([row()], { ...checkout, customerName: '' }, '2026-10-22'), /customer name/);
  assert.throws(() => saleRequest([row()], { ...checkout, phone: '1234' }, '2026-10-22'), /Bangladesh/);
  const request = saleRequest([row()], { ...checkout, phone: '+8801712345678' }, '2026-10-22');
  assert.equal(request.customer?.phone, '+8801712345678'); assert.equal('customerId' in request, false);
});
test('negative payments, extra decimals and invalid dates do not reach submission', () => {
  assert.throws(() => salePreview([row()], '0', '-1'));
  assert.throws(() => salePreview([row()], '0', '1.001'));
  assert.throws(() => saleRequest([row()], checkout, 'invalid'), /date/);
});

test('a picked product joins the draft as its own row after its own checks', () => {
  const next = pickedSaleRow([row()], row({ key: 2, quantity: '4' }));
  assert.equal(next.length, 2); assert.equal(next[1].key, 2);
  assert.throws(() => pickedSaleRow([], row({ quantity: '0' })), /Error: Enter a positive whole quantity/);
  assert.throws(() => pickedSaleRow([], row({ price: '' })), /Error: Selling price/);
});
test('a picked product counts stock already taken by earlier rows of the same variant', () => {
  assert.throws(() => pickedSaleRow([row({ quantity: '8' })], row({ key: 2, quantity: '3' })), /exceeds its last loaded stock/);
  const other = { ...product, variantId: 'other-variant', availableQuantity: 5 };
  assert.equal(pickedSaleRow([row({ quantity: '8' })], row({ key: 2, product: other, quantity: '3' })).length, 2);
  assert.equal(pickedSaleRow([row({ quantity: 'x' })], row({ key: 2, product: other, quantity: '1' })).length, 2);
});
