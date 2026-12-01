import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { InventoryItemSummary } from '@versity/contracts';
import { refreshStockItem, stockItem } from './purchase-draft';
import { findProduct, masterUnchanged, matchesProductUpdate, productEditDraft, productUpdate, variantUpdate } from './product-edit';
const product: InventoryItemSummary = { productId: 'product', itemCode: 'TEST', name: 'Test product', category: 'Items', description: 'Description', defaultPrice: 150, totalQuantity: 5, totalMeters: 0, colorCount: 2, containerCount: 1, variants: [
  { variantId: 'one', color: 'Black / M', totalQuantity: 3, totalMeters: 0, openUnits: 0, quantity: [], batches: [] },
  { variantId: 'two', color: 'Black / L', totalQuantity: 2, totalMeters: 0, openUnits: 0, quantity: [], batches: [] },
] };
test('product edits use only the actual master contract and never include stock or variant writes', () => {
  const request = productUpdate({ ...productEditDraft(product), price: '175.25' });
  assert.deepEqual(request, { itemCode: 'TEST', name: 'Test product', category: 'Items', description: 'Description', defaultPrice: 175.25 });
  assert.equal('quantity' in request, false); assert.equal('variants' in request, false); assert.equal(product.defaultPrice, 150);
});
test('blank price omits a change rather than clearing or zeroing the saved default', () => {
  const request = productUpdate({ ...productEditDraft(product), price: '  ' });
  assert.equal('defaultPrice' in request, false); assert.equal(matchesProductUpdate(product, request), true);
  assert.equal(productUpdate({ ...productEditDraft(product), price: '0' }).defaultPrice, 0);
});
test('unknown price remains unknown and recorded zero is distinct from missing', () => {
  const unknown = { ...product, defaultPrice: null };
  assert.equal(productEditDraft(unknown).price, '');
  assert.equal(matchesProductUpdate(unknown, { ...productUpdate(productEditDraft(product)), defaultPrice: 0 }), false);
});
test('blank optional text clears explicitly while SKU and decimal bounds are validated', () => {
  const request = productUpdate({ ...productEditDraft(product), name: ' ', category: '', description: '' });
  assert.equal(request.name, ''); assert.equal(request.category, ''); assert.equal(request.description, '');
  assert.throws(() => productUpdate({ ...productEditDraft(product), itemCode: ' ' }), /SKU/);
  for (const price of ['-1', '1.001', '1000000000000', 'invalid']) assert.throws(() => productUpdate({ ...productEditDraft(product), price }));
});
test('stock changes do not block an edit but changed master fields do', () => {
  assert.equal(masterUnchanged(product, { ...product, totalQuantity: 0, totalMeters: 10, variants: [] }), true);
  for (const change of [{ itemCode: 'NEW' }, { name: 'Other' }, { description: 'Other' }, { category: 'Other' }, { defaultPrice: 151 }]) assert.equal(masterUnchanged(product, { ...product, ...change }), false);
});
test('variant rename keeps its identity and rejects normalized duplicate sibling labels', () => {
  assert.deepEqual(variantUpdate(product, 'one', ' Blue / M '), { color: 'Blue / M' });
  assert.throws(() => variantUpdate(product, 'one', ' b l a c k / l '), /already exists/);
  assert.throws(() => variantUpdate(product, 'missing', 'Blue'), /no longer/);
  assert.throws(() => variantUpdate(product, 'one', ''), /variant label/);
});
test('saved-value matching does not confuse another price or product metadata with the requested state', () => {
  const update = productUpdate({ ...productEditDraft(product), itemCode: 'NEW', price: '175.25' });
  assert.equal(matchesProductUpdate(product, update), false);
  assert.equal(matchesProductUpdate({ ...product, itemCode: 'NEW', defaultPrice: 175.25 }, update), true);
});
test('lookup tries real SKU hints but matches the requested immutable product ID', async () => {
  const queries: string[] = [];
  const result = await findProduct(async search => { queries.push(search); return search === 'NEW' ? [{ ...product, productId: 'wrong' }] : [product]; }, 'product', ['NEW', 'TEST']);
  assert.equal(result.productId, 'product'); assert.deepEqual(queries, ['NEW', 'TEST']);
  await assert.rejects(findProduct(async () => [{ ...product, productId: 'wrong' }], 'product', ['TEST']), /not found/);
});

test('refreshing receipt master details after editing preserves draft quantities, costs and variant labels', () => {
  const draft = stockItem(7, product); draft.variants = [{ color: 'Black / M', quantity: '9', cost: '80', meter: '' }];
  const refreshed = refreshStockItem(draft, { ...product, defaultPrice: 175.25, name: 'Updated name' });
  assert.equal(refreshed.sellingPrice, '175.25'); assert.equal(refreshed.name, 'Updated name');
  assert.deepEqual(refreshed.variants, draft.variants); assert.equal(refreshed.key, 7);
});
