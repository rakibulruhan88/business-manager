import { saleMoneyCents, type PaymentContext, type PaymentDueSource, type ReceivePaymentRequest } from '@versity/contracts';
import { moneyInput, receiptDate } from './purchase-draft';
export type PaymentDraft = { amount: string; date: string; mode: 'AUTO' | 'MANUAL'; method: NonNullable<ReceivePaymentRequest['method']>; reference: string; notes: string; manual: Record<string, string> };
export function dueSources(context: PaymentContext): PaymentDueSource[] {
  return context.sources ?? context.invoices.map(invoice => ({ ...invoice, sourceKind: 'SALE', saleId: invoice.id, openingBalanceId: null }));
}
function sourceName(source: PaymentDueSource) { return source.sourceKind === 'OPENING' ? 'Opening Due' : source.invoiceNumber || 'Invoice'; }
/** Sum of the "Pay now" amounts, for showing as the payment amount. Entries still being typed are skipped; paymentPlan rejects them. */
export function manualTotal(context: PaymentContext, draft: PaymentDraft): string {
  let cents = 0n;
  let entered = false;
  for (const source of dueSources(context)) {
    const value = draft.manual[source.id]?.trim();
    if (!value) continue;
    try { cents += saleMoneyCents(moneyInput(value, 'Pay now')); entered = true; } catch { /* Incomplete entry. */ }
  }
  return entered ? String(Number(cents) / 100) : '';
}
/** In manual mode the payment amount always follows the "Pay now" amounts. */
export function withManualTotal(context: PaymentContext, draft: PaymentDraft): PaymentDraft {
  return draft.mode === 'MANUAL' ? { ...draft, amount: manualTotal(context, draft) } : draft;
}
export function paymentPlan(context: PaymentContext, draft: PaymentDraft) {
  // Check each row first so a mistyped row is named instead of blaming the total.
  const manual = new Map(draft.mode === 'MANUAL' ? dueSources(context).map(source => [source.id, saleMoneyCents(moneyInput(draft.manual[source.id]?.trim() || '0', `${sourceName(source)}, Pay now`))]) : []);
  if (!draft.amount.trim()) throw new Error(draft.mode === 'MANUAL' ? 'Enter a Pay now amount for at least one invoice.' : 'Enter the payment amount.');
  const amount = moneyInput(draft.amount, 'Payment amount');
  const cents = saleMoneyCents(amount);
  const outstanding = saleMoneyCents(context.outstanding);
  if (cents <= 0n || cents > outstanding) throw new Error('Enter a payment above zero and within the total due.');
  let remaining = cents;
  const rows = dueSources(context).map(source => {
    const due = saleMoneyCents(source.dueAmount);
    const applied = draft.mode === 'AUTO' ? (remaining > due ? due : remaining) : manual.get(source.id) ?? 0n;
    if (applied > due) throw new Error(`${sourceName(source)}: Pay now exceeds the due.`);
    if (draft.mode === 'AUTO') remaining -= applied;
    return { source, amount: Number(applied) / 100, remainingDue: Number(due - applied) / 100 };
  });
  const allocated = rows.reduce((sum, row) => sum + saleMoneyCents(row.amount), 0n);
  if (allocated !== cents) throw new Error('Amounts paid against invoices must add up to the payment amount.');
  return { rows, amount, outstandingAfter: Number(outstanding - cents) / 100 };
}
export function paymentRequest(context: PaymentContext, draft: PaymentDraft, key: string): ReceivePaymentRequest {
  const plan = paymentPlan(context, draft);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key)) throw new Error('Could not prepare a payment reference.');
  if (draft.reference.length > 200 || draft.notes.length > 2000) throw new Error('Reference supports 200 characters; notes support 2,000.');
  return { idempotencyKey: key, paidAt: receiptDate(draft.date), allocationMode: draft.mode, amount: plan.amount, method: draft.method,
    expectedOutstanding: context.outstanding, reference: draft.reference.trim() || undefined, notes: draft.notes.trim() || undefined,
    ...(draft.mode === 'MANUAL' ? { allocations: plan.rows.filter(row => row.amount > 0).map(row => ({
      ...(row.source.sourceKind === 'OPENING' ? { openingBalanceId: row.source.openingBalanceId || row.source.id } : { saleId: row.source.saleId || row.source.id }),
      amount: row.amount, expectedDue: row.source.dueAmount,
    })) } : {}),
  };
}
