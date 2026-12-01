import type { FinanceEntryDetail } from '@versity/contracts';
import { manualFinanceTypes } from './finance-draft';
export type VoidReview = { entry: FinanceEntryDetail; reason: string };
export type VoidOutcome =
  | { status: 'voided'; entry: FinanceEntryDetail; confirmation: 'response' | 'observed' }
  | { status: 'changed'; entry: FinanceEntryDetail }
  | { status: 'unconfirmed'; entry?: FinanceEntryDetail; error: unknown };
export function manualEntry(entry: FinanceEntryDetail, id: string) {
  if (!entry || entry.id !== id || !manualFinanceTypes.includes(entry.type)) throw new Error('This is not the requested manual Cashbook entry. Reopen its saved document.');
  return entry;
}
export function voidReason(value: string) {
  if (!value.trim()) throw new Error('Add a reason for voiding this entry.');
  if (value.length > 2000) throw new Error('Reason supports up to 2,000 characters.');
  return value.trim();
}
export function reviewFinanceVoid(entry: FinanceEntryDetail, reason: string): VoidReview {
  manualEntry(entry, entry.id);
  if (entry.voidedAt) throw new Error('This entry is already voided. View its saved history.');
  return { entry: { ...entry }, reason: voidReason(reason) };
}
function sameEntry(before: FinanceEntryDetail, current: FinanceEntryDetail) {
  const fields = ['id', 'type', 'amount', 'direction', 'method', 'occurredAt', 'createdAt', 'createdBy', 'creatorName', 'reference', 'note', 'expenseType', 'supplierId', 'supplierName', 'purchaseId', 'purchaseNumber', 'containerId', 'containerNumber'] as const;
  return fields.every(key => before[key] === current[key]);
}
// No automatic POST retry: an ambiguous result is resolved only by reading the saved entry.
export async function confirmFinanceVoid(review: VoidReview, read: (id: string) => Promise<FinanceEntryDetail>, post: (id: string, reason: string) => Promise<FinanceEntryDetail>): Promise<VoidOutcome> {
  const checked = reviewFinanceVoid(review.entry, review.reason);
  const id = checked.entry.id;
  const current = manualEntry(await read(id), id);
  if (current.voidedAt) return { status: 'voided', entry: current, confirmation: 'observed' };
  if (!sameEntry(checked.entry, current)) return { status: 'changed', entry: current };
  try {
    const saved = manualEntry(await post(id, checked.reason), id);
    if (!saved.voidedAt) throw new Error('The store did not confirm the voided state.');
    return { status: 'voided', entry: saved, confirmation: 'response' };
  } catch (error) {
    try {
      const saved = manualEntry(await read(id), id);
      if (saved.voidedAt) return { status: 'voided', entry: saved, confirmation: 'observed' };
      // Active at read time is not proof that the earlier request rolled back.
      return { status: 'unconfirmed', entry: saved, error };
    } catch { return { status: 'unconfirmed', error }; }
  }
}
