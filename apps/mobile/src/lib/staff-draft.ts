import { expandPermissions, permissions, type Permission, type StaffAccount, type StaffInput } from '@versity/contracts';
export type StaffDraft = { name: string; username: string; permissions: Permission[]; password: string; confirmation: string };
export type StaffReview = { base: StaffAccount | null; next: Omit<StaffInput, 'password'> };
export function staffDraft(account?: StaffAccount): StaffDraft {
  return { name: account?.name || '', username: account?.username || '', permissions: account ? [...account.permissions] : [], password: '', confirmation: '' };
}
export function passwordBytes(value: string) { return Array.from(value).reduce((sum, char) => { const code = char.codePointAt(0)!; return sum + (code > 0xffff ? 4 : code > 0x7ff ? 3 : code > 0x7f ? 2 : 1); }, 0); }
export function staffAccess(input: readonly Permission[]) {
  if (input.some(key => !permissions.includes(key))) throw new Error('Unsupported access selection. Reload Staff before continuing.');
  return expandPermissions(input);
}
export function requiredAccess(input: readonly Permission[], key: Permission) { return input.includes(key) && expandPermissions(input.filter(p => p !== key)).includes(key); }
export function toggleStaffAccess(input: readonly Permission[], key: Permission) {
  if (requiredAccess(input, key)) return staffAccess(input);
  return staffAccess(input.includes(key) ? input.filter(p => p !== key) : [...input, key]);
}
export function staffDetails(draft: StaffDraft, base: StaffAccount | null): Omit<StaffInput, 'password'> {
  const name = draft.name.trim(), username = draft.username.trim().toLowerCase();
  if (!name || name.length > 100) throw new Error('Name must contain 1 to 100 characters.');
  if (!/^[a-z0-9][a-z0-9._-]{2,49}$/.test(username)) throw new Error('Username needs 3–50 characters: letters, digits, dot, underscore or hyphen; start with a letter or digit.');
  return { name, username, isActive: base ? base.isActive : true, permissions: staffAccess(draft.permissions) };
}
export function staffRequest(review: StaffReview, password: string, confirmation: string): StaffInput {
  if (review.base) return { ...review.next, permissions: [...review.next.permissions] };
  if (Array.from(password).length < 8 || Array.from(password).length > 72 || passwordBytes(password) > 72) throw new Error('Initial password needs at least 8 characters and at most 72 UTF-8 bytes.');
  if (password !== confirmation) throw new Error('Initial passwords do not match.');
  return { ...review.next, permissions: [...review.next.permissions], password };
}
export function sameStaff(a: StaffAccount, b: StaffAccount) {
  return a.id === b.id && a.name === b.name && a.username === b.username && a.email === b.email && a.isActive === b.isActive && a.updatedAt === b.updatedAt && JSON.stringify(staffAccess(a.permissions)) === JSON.stringify(staffAccess(b.permissions));
}
export function staffMatches(account: StaffAccount, request: Omit<StaffInput, 'password'>) {
  return account.name === request.name && account.username === request.username && account.isActive === request.isActive && JSON.stringify(staffAccess(account.permissions)) === JSON.stringify(staffAccess(request.permissions));
}
export function usernameMatch(rows: StaffAccount[], username: string, exceptId?: string) { return rows.find(row => row.id !== exceptId && row.username?.toLowerCase() === username.trim().toLowerCase()); }
export async function saveStaff(review: StaffReview, input: StaffInput, read: () => Promise<StaffAccount[]>, create: (input: StaffInput) => Promise<StaffAccount>, update: (id: string, input: StaffInput) => Promise<StaffAccount>) {
  const rows = await read();
  if (review.base) {
    const current = rows.find(row => row.id === review.base!.id);
    if (!current || !sameStaff(review.base, current)) return { status: 'stale' as const, current };
  }
  const conflict = usernameMatch(rows, review.next.username, review.base?.id);
  if (conflict) return { status: 'exists' as const, current: conflict };
  try {
    const current = review.base ? await update(review.base.id, input) : await create(input);
    if ((review.base && current.id !== review.base.id) || !staffMatches(current, review.next)) return { status: 'uncertain' as const, error: new Error('Returned Staff details differ from your review.') };
    return { status: 'saved' as const, current };
  } catch (error) { return { status: 'uncertain' as const, error }; }
}
