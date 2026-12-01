import { saleReturnAmount, saleReturnSettlement, type CreateSaleReturnRequest, type SaleInvoice, type SaleReturnPaymentMethod, type SaleReturnRefundMode } from '@versity/contracts';
export type ReturnPick = { quantity: number; restock: boolean };
export type ReturnPicks = Record<string, ReturnPick>;
export function returnableQuantity(line: SaleInvoice['lines'][number]) {
  return line.mode === 'BY_METER' ? 0 : Math.max(line.quantity - (line.returnedQuantity ?? 0), 0);
}
export function canTakeReturn(invoice: SaleInvoice) {
  return invoice.status === 'COMPLETED' && invoice.lines.some(line => returnableQuantity(line) > 0);
}
// The same calculation the API runs, so the review shows what will be saved.
export function returnPreview(invoice: SaleInvoice, picks: ReturnPicks, mode: SaleReturnRefundMode) {
  const value = saleReturnAmount(invoice.lines.map(line => ({
    lineTotal: line.lineTotal, quantity: line.quantity, returnedBefore: line.returnedQuantity ?? 0, returningNow: picks[line.id]?.quantity ?? 0,
  })), invoice.totalAmount);
  return { ...value, ...saleReturnSettlement(mode, value.amount, invoice.dueAmount, invoice.paidAmount) };
}
export function returnRequest(invoice: SaleInvoice, picks: ReturnPicks, mode: SaleReturnRefundMode, method: SaleReturnPaymentMethod, reason: string, key: string): CreateSaleReturnRequest {
  const lines = invoice.lines.filter(line => (picks[line.id]?.quantity ?? 0) > 0)
    .map(line => ({ saleLineId: line.id, quantity: picks[line.id].quantity, restock: picks[line.id].restock }));
  if (!lines.length) throw new Error('Choose at least one item to return.');
  const text = reason.trim();
  if (text.length < 2) throw new Error('Add a reason for this return.');
  if (text.length > 2000) throw new Error('Reason supports up to 2,000 characters.');
  const preview = returnPreview(invoice, picks, mode);
  return { idempotencyKey: key, reason: text, refundMode: mode, ...(preview.cashRefunded > 0 ? { refundMethod: method } : {}), expectedAmount: preview.amount, lines };
}
