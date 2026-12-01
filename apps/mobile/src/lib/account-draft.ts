import type { AccountDetails, AuthUser, ChangePasswordRequest, UpdateAccountRequest } from '@versity/contracts';
export function accountEmail(value: string, account: AccountDetails): UpdateAccountRequest {
  const email = value.trim().toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid login email or leave it blank.');
  if (!email && !account.username) throw new Error('Keep a login email because this account has no username for sign in.');
  return { email };
}
export function sameAccount(a: AccountDetails, b: AccountDetails) { return a.name === b.name && a.username === b.username && a.email === b.email; }
export function ownProfile(user: AuthUser, account: AccountDetails): AuthUser {
  return { ...user, name: account.name, username: account.username, email: account.email };
}
export function passwordInput(currentPassword: string, newPassword: string, confirmation: string): ChangePasswordRequest {
  if (currentPassword.length < 8) throw new Error('Enter your current password (at least 8 characters).');
  if (newPassword.length < 8) throw new Error('Use at least 8 characters for the new password.');
  if (newPassword !== confirmation) throw new Error('New passwords do not match.');
  // Password whitespace is significant; never trim or include confirmation in the API payload.
  return { currentPassword, newPassword };
}
export async function passwordFailure(status: number | undefined, checkSession: () => Promise<unknown>): Promise<'reenter' | 'expired' | 'uncertain'> {
  if (status === 400) return 'reenter';
  if (status !== 401) return 'uncertain';
  try { await checkSession(); return 'reenter'; }
  catch (e) { return typeof e === 'object' && e !== null && 'status' in e && e.status === 401 ? 'expired' : 'uncertain'; }
}
