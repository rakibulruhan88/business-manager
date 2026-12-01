import type { SaleInvoice } from '@versity/contracts';
export type SaleVoidReview = { invoice: SaleInvoice; reason: string };
export type SaleVoidOutcome =
  | { status: 'voided'; invoice: SaleInvoice; confirmation: 'response' | 'observed' }
  | { status: 'changed'; invoice: SaleInvoice }
  | { status: 'unconfirmed'; invoice?: SaleInvoice; error: unknown };
// The API refuses invoices that receipt allocations have paid; say so before any request.
export function saleVoidBlock(invoice: SaleInvoice) {
  if (invoice.status === 'VOIDED') return 'This invoice is already voided.';
  if (invoice.status !== 'COMPLETED') return 'Only completed invoices can be voided.';
  if (invoice.payments.some(payment => payment.receiptId)) return 'This invoice has customer payment receipts, so it cannot be voided.';
  return null;
}
export function saleVoidReason(value: string) {
  const reason = value.trim();
  if (reason.length < 2) throw new Error('Add a reason for voiding this invoice.');
  if (reason.length > 2000) throw new Error('Reason supports up to 2,000 characters.');
  return reason;
}
export function reviewSaleVoid(invoice: SaleInvoice, reason: string): SaleVoidReview {
  const block = saleVoidBlock(invoice);
  if (block) throw new Error(block);
  return { invoice: { ...invoice }, reason: saleVoidReason(reason) };
}
function sameInvoice(before: SaleInvoice, current: SaleInvoice) {
  return before.id === current.id && before.invoiceNumber === current.invoiceNumber && before.status === current.status
    && before.totalAmount === current.totalAmount && before.paidAmount === current.paidAmount && before.dueAmount === current.dueAmount
    && before.payments.length === current.payments.length && before.lines.length === current.lines.length;
}
// No automatic POST retry: an ambiguous result is resolved only by reading the saved invoice.
export async function confirmSaleVoid(review: SaleVoidReview, read: (id: string) => Promise<SaleInvoice>, post: (id: string, reason: string) => Promise<unknown>): Promise<SaleVoidOutcome> {
  const id = review.invoice.id;
  const current = await read(id);
  if (current.status === 'VOIDED') return { status: 'voided', invoice: current, confirmation: 'observed' };
  if (!sameInvoice(review.invoice, current) || saleVoidBlock(current)) return { status: 'changed', invoice: current };
  try {
    await post(id, saleVoidReason(review.reason));
  } catch (error) {
    try {
      const saved = await read(id);
      if (saved.status === 'VOIDED') return { status: 'voided', invoice: saved, confirmation: 'observed' };
      // Completed at read time is not proof that the earlier request rolled back.
      return { status: 'unconfirmed', invoice: saved, error };
    } catch { return { status: 'unconfirmed', error }; }
  }
  try {
    const saved = await read(id);
    if (saved.status === 'VOIDED') return { status: 'voided', invoice: saved, confirmation: 'response' };
    return { status: 'unconfirmed', invoice: saved, error: new Error('The store did not confirm the voided state.') };
  } catch (error) { return { status: 'unconfirmed', error }; }
}
