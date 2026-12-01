import { expenseTypes, validPurchaseDate, saleMoneyCents, type CreateFinanceEntry, type FinanceEntryDetail, type ManualFinanceType, type SupplierDetails } from '@versity/contracts';
import { moneyInput } from './purchase-draft';
import { scopedRequestStore, type PaymentStorage } from './pending-payment';
export const manualFinanceTypes = ['OTHER_IN', 'EXPENSE', 'SUPPLIER_PAYMENT', 'OTHER_OUT'] as const;
export const financeDocuments: Record<ManualFinanceType, string> = { OTHER_IN: 'Money In Receipt', EXPENSE: 'Expense Voucher', SUPPLIER_PAYMENT: 'Supplier Payment', OTHER_OUT: 'Payment Voucher' };
export type FinanceDraft = { amount: string; date: string; method: CreateFinanceEntry['method']; expenseType: NonNullable<CreateFinanceEntry['expenseType']>; reference: string; note: string; supplierId: string; purchaseId: string; containerId: string };
export type FinanceSubmission = { request: CreateFinanceEntry; supplierName?: string; purchaseNumber?: string; containerNumber?: string };
export function dhakaDay(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
export function financeOccurredAt(day: string, now = new Date()) {
  if (!validPurchaseDate(day)) throw new Error('Enter a real date as YYYY-MM-DD (1900 or later).');
  const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(now);
  return new Date(`${day}T${clock}+06:00`).toISOString();
}
export function financeRequest(type: ManualFinanceType, draft: FinanceDraft, key: string, now = new Date()): CreateFinanceEntry {
  if (!manualFinanceTypes.includes(type)) throw new Error('Choose a supported financial entry type.');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key)) throw new Error('Could not prepare the entry reference.');
  const amount = moneyInput(draft.amount, 'Amount');
  if (saleMoneyCents(amount) <= 0n) throw new Error('Amount must be above zero.');
  if (!['CASH', 'BANK', 'MOBILE_BANKING', 'OTHER'].includes(draft.method)) throw new Error('Choose a payment method.');
  if (draft.reference.length > 200 || draft.note.length > 2000) throw new Error('Reference supports 200 characters; note supports 2,000.');
  if (type === 'EXPENSE' && (!expenseTypes.includes(draft.expenseType) || (draft.expenseType === 'Other' && !draft.note.trim()))) throw new Error('Choose an expense type and add a note for Other.');
  if (type === 'SUPPLIER_PAYMENT' && !draft.supplierId) throw new Error('Choose an active supplier.');
  for (const id of type === 'SUPPLIER_PAYMENT' ? [draft.supplierId, draft.purchaseId, draft.containerId] : []) if (id.length > 100) throw new Error('Invalid supplier link. Please select again.');
  return { type, amount, method: draft.method, occurredAt: financeOccurredAt(draft.date, now), idempotencyKey: key,
    ...(draft.reference.trim() ? { reference: draft.reference.trim() } : {}), ...(draft.note.trim() ? { note: draft.note.trim() } : {}),
    ...(type === 'EXPENSE' ? { expenseType: draft.expenseType } : {}),
    ...(type === 'SUPPLIER_PAYMENT' ? { supplierId: draft.supplierId, ...(draft.purchaseId ? { purchaseId: draft.purchaseId } : {}), ...(draft.containerId ? { containerId: draft.containerId } : {}) } : {}),
  };
}
export function financeRelations(supplier: SupplierDetails, purchaseId: string, containerId: string) {
  if (supplier.archivedAt) throw new Error('This supplier is archived. Choose an active supplier.');
  const purchase = purchaseId ? supplier.purchaseHistory.find(row => row.id === purchaseId) : undefined;
  const container = containerId ? supplier.shipments.find(row => row.id === containerId) : undefined;
  if (purchaseId && (!purchase || purchase.status === 'CANCELLED')) throw new Error('Choose a received purchase belonging to this supplier.');
  if (containerId && (!container || (purchase && purchase.containerId !== containerId))) throw new Error('Container does not match this supplier or purchase.');
  return { supplierName: supplier.name, ...(purchase ? { purchaseNumber: purchase.purchaseNumber } : {}), ...(container ? { containerNumber: container.containerNumber } : {}) };
}
function validSubmission(value: FinanceSubmission) {
  try {
    const r = value.request;
    if (!r || typeof r.amount !== 'number' || typeof r.occurredAt !== 'string' || !r.occurredAt.endsWith('Z') || !Number.isFinite(new Date(r.occurredAt).getTime())) return false;
    const result = financeRequest(r.type, { amount: String(r.amount), date: dhakaDay(new Date(r.occurredAt)), method: r.method, expenseType: r.expenseType!, reference: r.reference ?? '', note: r.note ?? '', supplierId: r.supplierId ?? '', purchaseId: r.purchaseId ?? '', containerId: r.containerId ?? '' }, r.idempotencyKey, new Date(r.occurredAt));
    // Recovery must not silently drop incompatible links, expense fields or unknown payload keys.
    return Object.keys(r).every(key => key in result) && Object.entries(result).every(([key, v]) => r[key as keyof CreateFinanceEntry] === v)
      && [value.supplierName, value.purchaseNumber, value.containerNumber].every(label => label === undefined || typeof label === 'string');
  } catch { return false; }
}
export function financeRequestStore(storage: PaymentStorage, actorId: string, apiScope: string) {
  return scopedRequestStore<FinanceSubmission>(storage, actorId, 'all', apiScope, 'finance', value => value.request?.idempotencyKey, validSubmission);
}
export class FinancePostError extends Error {
  constructor(public stage: 'storage' | 'post', public original: unknown) { super(original instanceof Error ? original.message : 'The entry could not be confirmed.'); }
}
export async function postStoredFinance(store: ReturnType<typeof financeRequestStore>, submission: FinanceSubmission, post: (request: CreateFinanceEntry) => Promise<FinanceEntryDetail>) {
  try { await store.save(submission); } catch (e) { throw new FinancePostError('storage', e); }
  let entry: FinanceEntryDetail;
  try { entry = await post(submission.request); } catch (e) { throw new FinancePostError('post', e); }
  let cleanupProblem = false;
  try { await store.clear(); } catch { cleanupProblem = true; }
  return { entry, cleanupProblem };
}
