import { MAX_SALE_AMOUNT, normalizeCustomerPhone, saleLineAmount, saleMoneyCents, type CreateSaleRequest, type ProductSearchResult } from '@versity/contracts';
import { moneyInput } from './purchase-draft';
export type SaleRowDraft = { key: number; product: ProductSearchResult; quantity: string; price: string };
export type CheckoutDraft = { customerId?: string; customerName: string; phone: string; email: string; address: string; discount: string; received: string; method: NonNullable<CreateSaleRequest['paymentMethod']>; notes: string };
export function saleRows(rows: SaleRowDraft[]): CreateSaleRequest['lines'] {
  if (!rows.length) throw new Error('Add at least one product.');
  const quantities = new Map<string, { quantity: number; available: number }>();
  const lines = rows.map((row, index) => {
    const quantity = Number(row.quantity);
    if (!/^\d+$/.test(row.quantity.trim()) || !Number.isInteger(quantity) || quantity < 1 || quantity > 2147483647) throw new Error(`Item ${index + 1}: enter a positive whole quantity.`);
    const unitPrice = moneyInput(row.price, `Item ${index + 1} selling price`);
    saleLineAmount(quantity, unitPrice);
    const current = quantities.get(row.product.variantId);
    quantities.set(row.product.variantId, { quantity: (current?.quantity ?? 0) + quantity, available: Math.min(current?.available ?? Infinity, row.product.availableQuantity) });
    return { mode: 'BY_UNIT' as const, variantId: row.product.variantId, quantity, unitPrice };
  });
  for (const { quantity, available } of quantities.values()) if (quantity > available) throw new Error('The combined quantity of a variant exceeds its last loaded stock. Reduce quantity or refresh products.');
  return lines;
}
export function salePreview(rows: SaleRowDraft[], discount = '0', received = '0') {
  const lines = saleRows(rows);
  const subtotalCents = lines.reduce((sum, row) => sum + saleMoneyCents(saleLineAmount(row.quantity, row.unitPrice!)), 0n);
  if (subtotalCents > saleMoneyCents(MAX_SALE_AMOUNT)) throw new Error('Sale subtotal exceeds the supported limit.');
  const discountCents = saleMoneyCents(moneyInput(discount, 'Discount'));
  const receivedCents = saleMoneyCents(moneyInput(received, 'Received amount'));
  const total = subtotalCents > discountCents ? subtotalCents - discountCents : 0n;
  return { subtotal: Number(subtotalCents) / 100, discount: Number(discountCents) / 100, total: Number(total) / 100,
    paid: Number(receivedCents < total ? receivedCents : total) / 100,
    due: Number(total > receivedCents ? total - receivedCents : 0n) / 100,
    change: Number(receivedCents > total ? receivedCents - total : 0n) / 100 };
}
export function saleRequest(rows: SaleRowDraft[], checkout: CheckoutDraft, soldAt: string): CreateSaleRequest {
  salePreview(rows, checkout.discount, checkout.received);
  if (!checkout.customerId && !checkout.customerName.trim()) throw new Error('Select a customer or enter a customer name.');
  if (!checkout.customerId) {
    normalizeCustomerPhone(checkout.phone);
    if (checkout.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(checkout.email.trim())) throw new Error('Enter a valid customer email.');
  }
  if (!Number.isFinite(new Date(soldAt).getTime())) throw new Error('The sale date is invalid.');
  return { ...(checkout.customerId ? { customerId: checkout.customerId } : { customer: { name: checkout.customerName.trim(), phone: checkout.phone.trim() || undefined, email: checkout.email.trim() || undefined, address: checkout.address.trim() || undefined } }),
    soldAt, discountAmount: moneyInput(checkout.discount, 'Discount'), receivedAmount: moneyInput(checkout.received, 'Received amount'),
    paymentMethod: checkout.method, emailInvoice: false, notes: checkout.notes.trim() || undefined, lines: saleRows(rows) };
}
// Checks one picked product before it joins the draft, including stock already taken by
// earlier rows of the same variant. Repeated variants stay separate rows.
export function pickedSaleRow(rows: SaleRowDraft[], row: SaleRowDraft) {
  try { saleRows([...rows.filter(other => other.product.variantId === row.product.variantId), row]); }
  catch (error) {
    const message = error instanceof Error ? error.message.replace(/^Item \d+: /, '').replace(/^Item \d+ selling price/, 'Selling price') : 'Check the quantity and price.';
    throw new Error(message.charAt(0).toUpperCase() + message.slice(1));
  }
  return [...rows, row];
}
