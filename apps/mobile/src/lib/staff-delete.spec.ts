import test from 'node:test';
import assert from 'node:assert/strict';
import type { StaffAccount, AuthUser } from '@versity/contracts';
import { deleteReviewedStaff } from './staff-delete';
import { targetsSession, replacedSession } from './session-security';
const staff: StaffAccount = { id: 'staff', name: 'Member', username: 'member', email: null, isActive: true, permissions: [], createdAt: '2026-10-24', updatedAt: '2026-10-24' };
test('delete requires exact username and never targets the Owner/self', async () => {
  let sent = 0; const remove = async () => { sent++; return { deleted: true }; };
  await assert.rejects(deleteReviewedStaff(staff, staff.id, 'member', async () => [staff], remove));
  await assert.rejects(deleteReviewedStaff(staff, 'owner', 'Member', async () => [staff], remove));
  assert.equal(sent, 0);
});
test('missing or changed saved Staff never sends delete', async () => {
  let sent = 0; const remove = async () => { sent++; return { deleted: true }; };
  assert.equal(await deleteReviewedStaff(staff, 'owner', 'member', async () => [], remove), 'missing');
  assert.equal(await deleteReviewedStaff(staff, 'owner', 'member', async () => [{ ...staff, isActive: false }], remove), 'stale');
  assert.equal(sent, 0);
});
test('exact reviewed ID deletes once; lost response stays uncertain without retry', async () => {
  let sent = 0;
  assert.equal(await deleteReviewedStaff(staff, 'owner', 'member', async () => [staff], async id => { assert.equal(id, staff.id); sent++; throw new Error('lost'); }), 'uncertain');
  assert.equal(sent, 1);
  assert.equal(await deleteReviewedStaff(staff, 'owner', 'member', async () => [staff], async () => ({ deleted: true })), 'deleted');
});
test('delayed or different-account push cannot target a newer session', () => {
  const user = { id: 'staff', sessionVersion: 7 } as AuthUser;
  const data = { type: 'SESSION_REPLACED', userId: 'staff', sessionVersion: 7 };
  assert.equal(targetsSession(data, user), true);
  for (const change of [{ sessionVersion: 6 }, { userId: 'other' }, { type: 'other' }]) assert.equal(targetsSession({ ...data, ...change }, user), false);
  assert.equal(targetsSession(undefined, user), false);
  assert.equal(targetsSession(data, null), false);
  assert.equal(replacedSession({ code: 'SESSION_REVOKED' }), false);
  assert.equal(replacedSession({ code: 'SESSION_REPLACED' }), true);
});
