import type { StaffAccount } from '@versity/contracts';
import { sameStaff } from './staff-draft';
export async function deleteReviewedStaff(base: StaffAccount, ownerId: string, confirmation: string, read: () => Promise<StaffAccount[]>, remove: (id: string) => Promise<{ deleted: boolean }>): Promise<'deleted' | 'missing' | 'stale' | 'uncertain'> {
  if (!base.id || base.id === ownerId || !base.username || confirmation !== base.username) throw new Error('Type the saved Staff username exactly to confirm. Owner accounts cannot be deleted.');
  const current = (await read()).find(row => row.id === base.id);
  if (!current) return 'missing';
  if (!sameStaff(base, current)) return 'stale';
  try { return (await remove(base.id)).deleted === true ? 'deleted' : 'uncertain'; }
  catch { return 'uncertain'; }
}
