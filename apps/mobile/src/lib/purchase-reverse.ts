import type { PurchaseDetails } from '@versity/contracts';
export type PurchaseReverseReview = { purchase: PurchaseDetails; reason: string };
export type PurchaseReverseOutcome =
  | { status: 'reversed'; purchase: PurchaseDetails; confirmation: 'response' | 'observed' }
  | { status: 'changed'; purchase: PurchaseDetails }
  | { status: 'unconfirmed'; purchase?: PurchaseDetails; error: unknown };
export function purchaseReverseBlock(purchase: PurchaseDetails) {
  if (purchase.status === 'CANCELLED') return 'This purchase has already been reversed.';
  if (purchase.status !== 'RECEIVED') return 'Only received purchases can be reversed.';
  return null;
}
export function reviewPurchaseReverse(purchase: PurchaseDetails, reason: string): PurchaseReverseReview {
  const block = purchaseReverseBlock(purchase);
  if (block) throw new Error(block);
  const text = reason.trim();
  if (text.length < 2) throw new Error('Add a reason for reversing this purchase.');
  if (text.length > 2000) throw new Error('Reason supports up to 2,000 characters.');
  return { purchase: { ...purchase }, reason: text };
}
function samePurchase(a: PurchaseDetails, b: PurchaseDetails) {
  return a.id === b.id && a.status === b.status && a.purchaseNumber === b.purchaseNumber && a.totalQuantity === b.totalQuantity && a.lines.length === b.lines.length;
}
// No automatic POST retry: an ambiguous result is resolved only by reading the saved purchase.
export async function confirmPurchaseReverse(review: PurchaseReverseReview, read: (id: string) => Promise<PurchaseDetails>, post: (id: string, reason: string) => Promise<unknown>): Promise<PurchaseReverseOutcome> {
  const id = review.purchase.id;
  const current = await read(id);
  if (current.status === 'CANCELLED') return { status: 'reversed', purchase: current, confirmation: 'observed' };
  if (!samePurchase(review.purchase, current)) return { status: 'changed', purchase: current };
  try { await post(id, review.reason); }
  catch (error) {
    // A definite refusal (for example, stock already sold) is shown as is; anything else is checked by reading.
    if (typeof error === 'object' && error !== null && 'status' in error && Number((error as { status: unknown }).status) < 500) throw error;
    try {
      const saved = await read(id);
      if (saved.status === 'CANCELLED') return { status: 'reversed', purchase: saved, confirmation: 'observed' };
      return { status: 'unconfirmed', purchase: saved, error };
    } catch { return { status: 'unconfirmed', error }; }
  }
  try {
    const saved = await read(id);
    if (saved.status === 'CANCELLED') return { status: 'reversed', purchase: saved, confirmation: 'response' };
    return { status: 'unconfirmed', purchase: saved, error: new Error('The store did not confirm the reversal.') };
  } catch (error) { return { status: 'unconfirmed', error }; }
}
