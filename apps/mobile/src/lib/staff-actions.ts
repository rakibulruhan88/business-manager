import type { StaffAccount, StaffInput } from '@versity/contracts';
import { passwordBytes, sameStaff, staffAccess, staffDetails, staffDraft, staffMatches } from './staff-draft';
export const staffActions = ['activate', 'deactivate', 'reset'] as const;
export type StaffAction = (typeof staffActions)[number];
export type StaffActionReview = { base: StaffAccount; action: StaffAction };
export function reviewStaffAction(base: StaffAccount, action: StaffAction, ownerId: string): StaffActionReview {
  if (!staffActions.includes(action) || !base.id || base.id === ownerId) throw new Error('Choose a Staff account, not the Owner account.');
  if ((action === 'activate' && base.isActive) || (action === 'deactivate' && !base.isActive)) throw new Error(`This Staff account is already ${base.isActive ? 'Active' : 'Inactive'}. Reopen its saved profile.`);
  const identity = staffDetails(staffDraft(base), base);
  if (identity.name !== base.name || identity.username !== base.username || staffAccess(base.permissions).some(p => !base.permissions.includes(p))) throw new Error('Review the saved name, username and required access in the Staff editor before this action.');
  return { base: { ...base, permissions: [...base.permissions] }, action };
}
export function staffActionRequest(review: StaffActionReview, password = '', confirmation = ''): StaffInput {
  const base = review.base;
  const input: StaffInput = { name: base.name, username: base.username!, permissions: [...base.permissions], isActive: review.action === 'reset' ? base.isActive : review.action === 'activate' };
  if (review.action === 'reset') {
    if (Array.from(password).length < 8 || passwordBytes(password) > 72) throw new Error('New password needs at least 8 characters and at most 72 UTF-8 bytes.');
    if (password !== confirmation) throw new Error('New passwords do not match.');
    input.password = password;
  }
  return input;
}
export type StaffActionOutcome =
  | { status: 'saved' | 'observed'; current: StaffAccount }
  | { status: 'stale'; current?: StaffAccount }
  | { status: 'uncertain'; error: unknown; current?: StaffAccount };
export async function confirmStaffAction(review: StaffActionReview, password: string, confirmation: string, read: () => Promise<StaffAccount[]>, patch: (id: string, input: StaffInput) => Promise<StaffAccount>): Promise<StaffActionOutcome> {
  const input = staffActionRequest(review, password, confirmation);
  const current = (await read()).find(row => row.id === review.base.id);
  if (!current) return { status: 'stale' };
  // A status can be observed; a password can never be verified from directory metadata.
  if (review.action !== 'reset' && current.isActive === input.isActive) return { status: 'observed', current };
  if (!sameStaff(review.base, current)) return { status: 'stale', current };
  try {
    const saved = await patch(current.id, input);
    if (saved.id !== current.id || !staffMatches(saved, input)) throw new Error('Returned Staff details differ from the reviewed action.');
    return { status: 'saved', current: saved };
  } catch (error) {
    if (review.action === 'reset') return { status: 'uncertain', error };
    try {
      const saved = (await read()).find(row => row.id === review.base.id);
      if (saved && saved.isActive === input.isActive) return { status: 'observed', current: saved };
      return { status: 'uncertain', current: saved, error };
    } catch { return { status: 'uncertain', error }; }
  }
}
