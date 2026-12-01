import { normalizeCustomerPhone, validPurchaseDate, type CustomerInput, type CustomerWithOpeningDueRequest, type OpeningDueRequest, type CustomerPhoneConflict } from '@versity/contracts';
import { moneyInput } from './purchase-draft';
import { scopedRequestStore, type PaymentStorage } from './pending-payment';
export type CustomerDraft = { name: string; phone: string; email: string; address: string; withOpening: boolean; amount: string; balanceDate: string; note: string };
export type CustomerSubmission = { kind: 'CUSTOMER'; requestId: string; customer: CustomerInput }
  | { kind: 'NEW_OPENING'; customer: CustomerWithOpeningDueRequest }
  | { kind: 'OPENING'; customerId: string; openingDue: OpeningDueRequest };
export function submissionKey(input: CustomerSubmission) {
  return input.kind === 'CUSTOMER' ? input.requestId : input.kind === 'NEW_OPENING' ? input.customer.openingDue.idempotencyKey : input.openingDue.idempotencyKey;
}
export function customerInput(draft: CustomerDraft): CustomerInput {
  const name = draft.name.trim().replace(/\s+/g, ' ');
  if (!name) throw new Error('Enter a customer name.');
  normalizeCustomerPhone(draft.phone);
  const email = draft.email.trim().toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.');
  return { name, ...(draft.phone.trim() ? { phone: draft.phone.trim() } : {}), ...(email ? { email } : {}), ...(draft.address.trim() ? { address: draft.address.trim() } : {}) };
}
export function openingInput(draft: CustomerDraft, key: string): OpeningDueRequest {
  const amount = moneyInput(draft.amount, 'Opening Due');
  if (amount <= 0) throw new Error('Opening Due must be above zero.');
  if (!validPurchaseDate(draft.balanceDate)) throw new Error('Enter a valid Balance Date as YYYY-MM-DD (1900 or later).');
  if (draft.note.length > 2000) throw new Error('Opening Due note supports 2,000 characters.');
  return { amount, balanceAsOf: draft.balanceDate, note: draft.note.trim() || undefined, idempotencyKey: key };
}
export function customerSubmission(draft: CustomerDraft, key: string, existingId?: string): CustomerSubmission {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key)) throw new Error('Could not prepare the save reference.');
  if (existingId) return { kind: 'OPENING', customerId: existingId, openingDue: openingInput(draft, key) };
  const customer = customerInput(draft);
  return draft.withOpening ? { kind: 'NEW_OPENING', customer: { ...customer, openingDue: openingInput(draft, key) } } : { kind: 'CUSTOMER', requestId: key, customer };
}
export function customerRequestStore(storage: PaymentStorage, ownerId: string, slot: string, apiScope: string) {
  return scopedRequestStore<CustomerSubmission>(storage, ownerId, slot, apiScope, 'customer', submissionKey,
    request => request.kind === 'CUSTOMER' ? !!request.customer?.name : request.kind === 'NEW_OPENING' ? request.customer?.openingDue?.amount > 0 : request.kind === 'OPENING' && request.openingDue?.amount > 0);
}
export function phoneConflictDetails(value: unknown): CustomerPhoneConflict['existingCustomer'] | null {
  if (typeof value !== 'object' || value === null || !('code' in value) || value.code !== 'CUSTOMER_PHONE_CONFLICT' || !('existingCustomer' in value)) return null;
  const owner = value.existingCustomer;
  if (typeof owner !== 'object' || owner === null || !('id' in owner) || typeof owner.id !== 'string' || !('name' in owner) || typeof owner.name !== 'string' || !('archived' in owner) || typeof owner.archived !== 'boolean' || !('phone' in owner) || (owner.phone !== null && typeof owner.phone !== 'string')) return null;
  return { id: owner.id, name: owner.name, phone: owner.phone, archived: owner.archived };
}
