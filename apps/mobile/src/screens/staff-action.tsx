import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Keyboard, Pressable, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { router, useLocalSearchParams } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import type { StaffAccount } from '@versity/contracts';
import { useSession } from '../auth/session';
import { ErrorNote, Initial, InfoNote, ScreenSkeleton, SuccessHead, listPage } from '../components/list-page';
import { Entrance } from '../components/motion';
import { Text } from '../components/text';
import { Button, Field, Notice, Screen, styles } from '../components/ui';
import { confirmStaffAction, reviewStaffAction, staffActionRequest, staffActions, type StaffAction, type StaffActionReview } from '../lib/staff-actions';
import { colors as c } from '../theme';
const labels: Record<StaffAction, string> = { activate: 'Activate Staff', deactivate: 'Deactivate Staff', reset: 'Reset Staff password' };
const emptySecrets = { password: '', confirmation: '' };
export function StaffActionScreen() {
  const { id, action } = useLocalSearchParams<{ id: string; action: string }>(); const { user } = useSession();
  if (!user || user.role !== 'OWNER' || !id || !staffActions.includes(action as StaffAction)) return <Screen topInset={false}><Notice title="Action unavailable" message="Only the Owner can manage a saved Staff account. Reopen its profile and choose an action." /></Screen>;
  return <Action key={`${user.id}-${id}-${action}`} id={id} action={action as StaffAction} ownerId={user.id} />;
}
function Identity({ account }: { account: StaffAccount }) {
  return <View style={[listPage.group, listPage.row]}>
    <Initial name={account.name} />
    <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={listPage.name}>{account.name}</Text><Text selectable numberOfLines={1} style={styles.label}>{account.username || 'No username set'}</Text></View>
    <Text style={[listPage.state, { color: account.isActive ? c.success : c.warning }]}>{account.isActive ? 'Active' : 'Inactive'}</Text>
  </View>;
}
function Action({ id, action, ownerId }: { id: string; action: StaffAction; ownerId: string }) {
  const { api } = useSession(); const working = useRef(false);
  const [base, setBase] = useState<StaffAccount | null>(null); const [review, setReview] = useState<StaffActionReview | null>(null);
  const [result, setResult] = useState<StaffAccount | null>(null); const [observedResult, setObservedResult] = useState(false); const [current, setCurrent] = useState<StaffAccount | null>(null);
  const [secrets, setSecrets] = useState(emptySecrets); const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false); const [uncertain, setUncertain] = useState(false); const [stale, setStale] = useState(false); const [error, setError] = useState('');
  const load = useCallback(async () => {
    if (working.current) return;
    working.current = true; setBusy(true); setError('');
    try {
      const row = (await api.staff()).find(account => account.id === id && account.id !== ownerId);
      if (!row) throw new Error('This Staff account is no longer in the directory.');
      setBase(row); setReview(null); setCurrent(null); setSecrets(emptySecrets); setUncertain(false); setStale(false);
      if (action !== 'reset' && row.isActive === (action === 'activate')) { setObservedResult(true); setResult(row); }
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load Staff.'); }
    finally { working.current = false; setBusy(false); setLoading(false); }
  }, [api, id, ownerId, action]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { const sub = AppState.addEventListener('change', state => { if (state !== 'active') { setSecrets(emptySecrets); setVisible(false); } }); return () => sub.remove(); }, []);
  usePreventRemove((busy || !!review || !!secrets.password || !!secrets.confirmation || uncertain) && !result, ({ repeat }) => {
    if (working.current) { Alert.alert('Checking or updating Staff', 'Wait for the result before leaving.'); return; }
    Alert.alert(uncertain ? 'Inspect this Staff account later?' : 'Discard this action?', uncertain ? action === 'reset' ? 'The reset may already be saved. No password is retained or retried. Reopen the Staff profile before deciding on a new reset; updated time does not verify the password.' : 'The status may already have changed. Reopen this saved Staff profile and check before trying again.' : 'Your local review and password fields will be removed.', [{ text: 'Stay', style: 'cancel' }, { text: 'Leave', onPress: () => { setSecrets(emptySecrets); repeat(); } }]);
  });
  function prepare() {
    if (!base || working.current) return;
    Keyboard.dismiss(); setVisible(false); setError('');
    try { const prepared = reviewStaffAction(base, action, ownerId); staffActionRequest(prepared, secrets.password, secrets.confirmation); setReview(prepared); }
    catch (e) { setError(e instanceof Error ? e.message : 'Check the action details.'); }
  }
  async function confirm() {
    if (!review || working.current || uncertain || stale) return;
    try { staffActionRequest(review, secrets.password, secrets.confirmation); }
    catch (e) { setReview(null); setError(e instanceof Error ? e.message : 'Re-enter the new password.'); return; }
    const { password, confirmation } = secrets;
    working.current = true; setBusy(true); setError(''); setSecrets(emptySecrets); setVisible(false);
    try {
      const outcome = await confirmStaffAction(review, password, confirmation, () => api.staff(), (key, input) => api.updateStaff(key, input));
      if (outcome.status === 'saved' || outcome.status === 'observed') { setObservedResult(outcome.status === 'observed'); setResult(outcome.current); }
      else if (outcome.status === 'stale') { setCurrent(outcome.current || null); setStale(true); setError('Staff details changed or the account is no longer listed. Nothing was sent. Reload before a new review.'); }
      else { setCurrent(outcome.current || null); setUncertain(true); setError(action === 'reset' ? 'The reset result could not be confirmed. The password has been cleared. No reset will be retried or tested automatically.' : 'The status result could not be confirmed. Check the saved state before making another explicit review.'); }
    } catch (e) { setError(action === 'reset' ? 'Could not check Staff before sending. No reset was sent. Re-enter the new password for another review.' : e instanceof Error ? e.message : 'Could not check Staff. Nothing was sent.'); if (action === 'reset') setReview(null); }
    finally { working.current = false; setBusy(false); }
  }
  async function check() {
    if (working.current) return;
    working.current = true; setBusy(true); setError('');
    try {
      const row = (await api.staff()).find(account => account.id === id);
      setCurrent(row || null);
      if (row && action !== 'reset' && row.isActive === (action === 'activate')) { setObservedResult(true); setResult(row); }
      else setError(action === 'reset' ? 'These are current profile details only. Status or updated time cannot confirm which password is saved. Inspect the Staff profile before a new explicit reset.' : row ? 'The requested status is not currently saved. This does not prove the earlier request failed. Reload for another explicit review if still intended.' : 'This Staff account is no longer listed. Inspect the directory; do not substitute another account.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not check saved Staff.'); }
    finally { working.current = false; setBusy(false); }
  }
  function reload() { Alert.alert('Load current Staff for a new review?', 'The earlier request may still complete. This discards the local review and rereads the account; it does not undo any update.', [{ text: 'Stay', style: 'cancel' }, { text: 'Load current Staff', onPress: () => void load() }]); }
  if (loading) return <Screen topInset={false} contentStyle={listPage.page}><ScreenSkeleton /></Screen>;
  if (result) return <Screen topInset={false} contentStyle={listPage.page}>
    <SuccessHead title={action === 'reset' ? 'Password reset saved' : observedResult ? `Saved status: ${result.isActive ? 'Active' : 'Inactive'}` : result.isActive ? 'Staff activated' : 'Staff deactivated'} subtitle={observedResult ? 'Current store state' : 'Saved Staff account'} />
    <Entrance delay={140}><Identity account={result} /></Entrance>
    <Entrance delay={180}><InfoNote>{action === 'reset' ? `Previous sessions are revoked. ${result.isActive ? 'Staff must sign in with the new password.' : 'The account stays inactive and cannot sign in until separately activated.'} No password is displayed or stored by the app.` : result.isActive ? 'Staff can sign in again with their existing credentials. Previously revoked sessions are not restored.' : 'Staff cannot sign in while inactive. Previous sessions are revoked; business history and access selections remain.'}</InfoNote></Entrance>
    <Entrance delay={230} style={{ gap: 8 }}><Button label="Open Staff profile" onPress={() => router.replace({ pathname: '/staff-profile/[id]', params: { id } })} /><Button secondary label="Back to Staff" onPress={() => router.dismissTo('/staff')} /></Entrance>
  </Screen>;
  if (!base) return <Screen topInset={false} contentStyle={listPage.page}><Notice title="Staff unavailable" message={error || 'Could not read Staff.'} retry={() => void load()} /><Button secondary label="Back to Staff" onPress={() => router.dismissTo('/staff')} /></Screen>;
  return <Screen key={review ? 'review' : 'edit'} topInset={false} contentStyle={listPage.page}>
    <Entrance><Text accessibilityRole="header" style={listPage.title}>{uncertain ? 'Check Staff result' : review ? `Review: ${labels[action]}` : labels[action]}</Text></Entrance>
    <Entrance delay={60}><Identity account={review?.base || base} /></Entrance>
    {uncertain || stale ? <>
      <Notice title={uncertain ? 'Result not confirmed' : 'Fresh review required'} message={action === 'reset' ? 'No password is kept, retried or checked through login. A directory timestamp is not proof of a successful reset.' : 'Check the actual saved status. No update is sent automatically.'} />
      <Button label={action === 'reset' ? 'Check profile only' : 'Check saved status'} loading={busy} onPress={() => void check()} />
      {current && <Identity account={current} />}
      {action !== 'reset' || stale ? <Button secondary label="Reload for a new review" disabled={busy} onPress={reload} /> : <Button secondary label="Inspect saved Staff profile" disabled={busy} onPress={() => router.push({ pathname: '/staff-profile/[id]', params: { id } })} />}
    </> : <>
      <Entrance delay={110}><InfoNote>{action === 'reset' ? `Revoke previous sessions and set a new password. Account stays ${base.isActive ? 'Active' : 'Inactive'}.` : action === 'activate' ? 'Change Inactive → Active. Staff must sign in again; old revoked sessions stay revoked.' : 'Change Active → Inactive. Existing sessions are revoked and Staff cannot sign in.'}</InfoNote></Entrance>
      {action === 'reset' && !review && <Entrance delay={150} style={[listPage.group, listPage.fields]}>
        <View style={listPage.pair}>
          <View style={listPage.half}><Field label="New password" value={secrets.password} secureTextEntry={!visible} autoComplete="new-password" autoCorrect={false} autoCapitalize="none" onChangeText={password => { setSecrets(s => ({ ...s, password })); setError(''); }} /></View>
          <View style={listPage.half}><Field label="Confirm password" value={secrets.confirmation} secureTextEntry={!visible} autoComplete="new-password" autoCorrect={false} autoCapitalize="none" onChangeText={confirmation => { setSecrets(s => ({ ...s, confirmation })); setError(''); }} /></View>
        </View>
        <View style={[styles.row, { justifyContent: 'space-between', gap: 8 }]}>
          <Text style={[styles.label, { flex: 1 }]}>At least 8 characters.</Text>
          <Pressable accessibilityRole="button" onPress={() => setVisible(!visible)} style={({ pressed }) => [listPage.link, pressed && { opacity: 0.6 }]}><Feather accessible={false} name={visible ? 'eye-off' : 'eye'} size={14} color={c.accent} /><Text style={listPage.linkText}>{visible ? 'Hide passwords' : 'Show passwords'}</Text></Pressable>
        </View>
      </Entrance>}
      {review ? <><Button icon={action === 'reset' ? 'key' : action === 'activate' ? 'user-check' : 'user-x'} label={`Confirm ${action === 'reset' ? 'password reset' : action === 'activate' ? 'activation' : 'deactivation'}`} loading={busy} onPress={() => void confirm()} /><Button secondary label="Back to edit" disabled={busy} onPress={() => { setReview(null); setError(''); }} /></> : <Button label="Review action" loading={busy} onPress={prepare} />}
    </>}{!!error && <ErrorNote message={error} />}
  </Screen>;
}
