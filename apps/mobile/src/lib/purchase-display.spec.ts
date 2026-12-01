import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ContainerSummary, InventoryItemSummary, PurchaseSummary } from '@versity/contracts';
import { containerMatch, containerPurchases, containerStock, purchaseStatus } from './purchase-display';
const container: ContainerSummary = { id: 'batch-id', containerNumber: 'BATCH-1', supplierName: 'Supplier', status: 'RECEIVED', receivedAt: null, totalItems: 1, totalQuantity: 5, totalMeters: 0, notes: null };
const item: InventoryItemSummary = { productId: 'product', itemCode: 'TEST', name: 'Test product', description: null, totalQuantity: 105, totalMeters: 2, colorCount: 1, containerCount: 2, variants: [{ variantId: 'variant', color: 'Standard', totalQuantity: 105, totalMeters: 2, openUnits: 0, quantity: [], batches: [
  { batchId: 'own', containerNumber: 'BATCH-1', availableQuantity: 5, availableMeter: 0 },
  { batchId: 'other', containerNumber: 'BATCH-10', availableQuantity: 100, availableMeter: 2 },
] }] };
test('container detail identity is relational ID, never the first matching name', () => {
  assert.equal(containerMatch([{ ...container, id: 'wrong', supplierName: 'Same name' }, container], 'batch-id')?.id, 'batch-id');
  assert.equal(containerMatch([container], 'missing'), undefined);
});
test('batch stock excludes other containers even when product totals include them', () => {
  const rows = containerStock([item], 'BATCH-1');
  assert.equal(rows.length, 1); assert.equal(rows[0].quantity, 5); assert.equal(rows[0].meter, 0);
  assert.equal(rows[0].variantId, 'variant'); assert.equal(rows[0].productId, 'product');
  assert.equal(item.totalQuantity, 105);
});
test('zero-stock received batches are preserved and unrelated variants stay separate', () => {
  const zero = { ...item, variants: [{ ...item.variants[0], batches: [{ batchId: 'zero', containerNumber: 'BATCH-1', availableQuantity: 0, availableMeter: 0 }] }] };
  assert.equal(containerStock([zero], 'BATCH-1')[0].quantity, 0);
  assert.deepEqual(containerStock([zero], 'NOT-RETURNED'), []);
});
test('purchase links require the exact batch number instead of a partial search hit', () => {
  const receipt: PurchaseSummary = { id: 'receipt', purchaseNumber: 'PUR-1', supplierName: 'Supplier', containerNumber: 'BATCH-1', purchasedAt: '2026-10-23', totalQuantity: 5, totalMeters: 0, status: 'RECEIVED' };
  assert.deepEqual(containerPurchases([receipt, { ...receipt, id: 'other', containerNumber: 'BATCH-10' }], 'BATCH-1').map(row => row.id), ['receipt']);
});
test('reversed receipts remain visibly reversed and unknown statuses are not marked received', () => {
  assert.equal(purchaseStatus('CANCELLED'), 'Reversed'); assert.equal(purchaseStatus('IN_TRANSIT'), 'IN TRANSIT');
});
