import test from 'node:test';
import assert from 'node:assert/strict';
import type { PurchaseDetails } from '@versity/contracts';
import { confirmPurchaseReverse, purchaseReverseBlock, reviewPurchaseReverse } from './purchase-reverse';
const purchase = { id: 'p1', purchaseNumber: 'PUR-1', supplierName: 'Supplier', containerId: 'c1', containerNumber: 'C-1', purchasedAt: '2026-11-01T00:00:00Z', totalQuantity: 10, totalMeters: 0, status: 'RECEIVED', documents: [], lines: [] } as unknown as PurchaseDetails;
const reversed = { ...purchase, status: 'CANCELLED' } as PurchaseDetails;
const review = () => reviewPurchaseReverse(purchase, ' Wrong supplier ');
test('only received purchases with a reason can be reviewed', () => {
  assert.equal(purchaseReverseBlock(purchase), null);
  assert.match(purchaseReverseBlock(reversed)!, /already been reversed/);
  assert.equal(review().reason, 'Wrong supplier');
  assert.throws(() => reviewPurchaseReverse(purchase, ' '), /reason/);
  assert.throws(() => reviewPurchaseReverse(reversed, 'Reason'), /already/);
});
test('confirmation rereads before one POST and trusts only the saved state', async () => {
  const calls: string[] = []; let reads = 0;
  const result = await confirmPurchaseReverse(review(), async id => { calls.push(`GET ${id}`); return reads++ ? reversed : purchase; }, async (id, reason) => { calls.push(`POST ${id} ${reason}`); });
  assert.deepEqual(calls, ['GET p1', 'POST p1 Wrong supplier', 'GET p1']);
  assert.equal(result.status, 'reversed');
});
test('already reversed or changed purchases send nothing', async () => {
  let posts = 0; const post = async () => { posts++; };
  assert.equal((await confirmPurchaseReverse(review(), async () => reversed, post)).status, 'reversed');
  assert.equal((await confirmPurchaseReverse(review(), async () => ({ ...purchase, totalQuantity: 9 }), post)).status, 'changed');
  assert.equal(posts, 0);
});
test('a refusal is shown as is; a lost reply is checked by reading', async () => {
  const refused = Object.assign(new Error('Stock from this purchase has already changed.'), { status: 409 });
  await assert.rejects(confirmPurchaseReverse(review(), async () => purchase, async () => { throw refused; }), /already changed/);
  let reads = 0;
  const lost = await confirmPurchaseReverse(review(), async () => (reads++ ? reversed : purchase), async () => { throw new Error('Network lost'); });
  assert.equal(lost.status, 'reversed');
  const unknown = await confirmPurchaseReverse(review(), async () => purchase, async () => { throw new Error('Network lost'); });
  assert.equal(unknown.status, 'unconfirmed');
});
