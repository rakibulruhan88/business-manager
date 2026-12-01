import { SecurityNotifications } from '../auth/security-notifications';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Keyboard, Pressable, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { router } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { LinearGradient } from 'expo-linear-gradient';
import type { AccountDetails, UpdateAccountRequest } from '@versity/contracts';
import { useSession } from '../auth/session';
import { ErrorNote, InfoNote, ScreenSkeleton, SuccessHead, TitleRow, listPage } from '../components/list-page';
import { Entrance } from '../components/motion';
import { Text } from '../components/text';
import { Button, Field, Notice, Screen, styles, type IconName } from '../components/ui';
import { ApiError } from '../lib/api';
import { accountEmail, passwordFailure, passwordInput, sameAccount } from '../lib/account-draft';
import { useLoad, usePullRefresh } from '../lib/use-load';
import { colors as c } from '../theme';

function Profile({ account }: { account: AccountDetails }) {
  const { user } = useSession();
  return <Entrance><LinearGradient colors={[c.heroStart, c.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={listPage.heroCard}>
    <View style={[styles.row, { gap: 12 }]}>
      <View style={a.avatar}><Text style={a.avatarText}>{account.name.trim().charAt(0).toUpperCase()}</Text></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text accessibilityRole="header" numberOfLines={1} style={a.name}>{account.name}</Text>
        <Text style={listPage.heroLabel}>{user?.role === 'OWNER' ? 'Owner' : 'Staff'}</Text>
      </View>
    </View>
    <View style={listPage.heroPanel}>
      <View style={listPage.half}><Text style={listPage.heroLabel}>Username</Text><Text selectable numberOfLines={1} style={listPage.heroValue}>{account.username || 'Not set'}</Text></View>
      <View style={listPage.half}><Text style={listPage.heroLabel}>Login email</Text><Text selectable adjustsFontSizeToFit numberOfLines={1} style={listPage.heroValue}>{account.email || 'Not set'}</Text></View>
    </View>
  </LinearGradient></Entrance>;
}
export function AccountScreen() {
  const { api } = useSession();
  const { data, loading, error, retry } = useLoad(useCallback(() => api.account(), [api]), { keepData: true });
  const { refreshing, onRefresh } = usePullRefresh(loading, retry);
  return <Screen topInset={false} refreshing={refreshing} onRefresh={onRefresh} contentStyle={listPage.page}>
    {error ? <Notice title="Account unavailable" message={error} retry={retry} /> : !data ? <ScreenSkeleton /> : <>
      <Profile account={data} />
      <Entrance delay={80} style={listPage.group}>
        <AccountRow icon="mail" label="Login email" onPress={() => router.push('/edit-account')} />
        <AccountRow icon="key" label="Change password" divided onPress={() => router.push('/change-password')} />
      </Entrance>
      <Entrance delay={140}><SecurityNotifications /></Entrance>
    </>}
  </Screen>;
}
function AccountRow({ icon, label, divided = false, onPress }: { icon: IconName; label: string; divided?: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [a.row, pressed && { backgroundColor: c.raised }]}>
    <Feather accessible={false} name={icon} size={18} color={c.accent} />
    <View style={[a.rowBody, divided && listPage.divider]}><Text style={[listPage.name, { flex: 1 }]}>{label}</Text><Feather accessible={false} name="chevron-right" size={16} color={c.muted} /></View>
  </Pressable>;
}
export function EditAccountScreen() {
  const { user } = useSession();
  return user ? <EmailEditor key={user.id} /> : null;
}
function EmailEditor() {
  const { api, applyAccount } = useSession();
  const working = useRef(false);
  const [base, setBase] = useState<AccountDetails | null>(null);
  const [email, setEmail] = useState('');
  const [review, setReview] = useState<UpdateAccountRequest | null>(null);
  const [result, setResult] = useState<AccountDetails | null>(null);
  const [observed, setObserved] = useState<AccountDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [stale, setStale] = useState(false);
  const [matched, setMatched] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    if (working.current) return;
    working.current = true; setBusy(true); setError('');
    try { const saved = await api.account(); setBase(saved); setEmail(saved.email || ''); setReview(null); setObserved(null); setUncertain(false); setStale(false); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load your account.'); }
    finally { working.current = false; setBusy(false); setLoading(false); }
  }, [api]);
  useEffect(() => { void load(); }, [load]);
  usePreventRemove((busy || email !== (base?.email || '') || !!review || uncertain) && !result, ({ repeat }) => {
    if (working.current) { Alert.alert('Checking or saving account', 'Wait for the result before leaving.'); return; }
    Alert.alert(uncertain ? 'Check your email later?' : 'Discard unsaved email?', uncertain ? 'The update may already be saved. Reopen Your account to check before editing again. Your local draft will be removed.' : 'The unsaved email and review will be removed.', [{ text: 'Stay', style: 'cancel' }, { text: 'Leave', onPress: () => repeat() }]);
  });
  function prepare() {
    if (!base || working.current) return;
    Keyboard.dismiss(); setError('');
    try { const input = accountEmail(email, base); if (input.email === (base.email || '')) throw new Error('Change the email before reviewing.'); setReview(input); }
    catch (e) { setError(e instanceof Error ? e.message : 'Check your email.'); }
  }
  async function confirm() {
    if (!base || !review || working.current || uncertain || stale) return;
    working.current = true; setBusy(true); setError(''); let sent = false;
    try {
      const current = await api.account();
      if (!sameAccount(current, base)) { setObserved(current); setStale(true); return; }
      sent = true;
      const saved = await api.updateAccount(review);
      if ((saved.email || '') !== review.email) { setUncertain(true); setError('The returned email differs from your review. Check the saved account.'); return; }
      applyAccount(saved); setResult(saved);
    } catch (e) {
      if (sent && (!(e instanceof ApiError) || ![400, 409].includes(e.status))) setUncertain(true);
      else if (sent) setReview(null);
      setError(e instanceof Error ? e.message : 'Could not confirm the account update.');
    } finally { working.current = false; setBusy(false); }
  }
  async function check() {
    if (!review || working.current) return;
    working.current = true; setBusy(true); setError('');
    try {
      const saved = await api.account(); setObserved(saved);
      if ((saved.email || '') === review.email) { applyAccount(saved); setMatched(true); setResult(saved); }
      else setError('The current email differs from your review. This does not prove the earlier update failed.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not check your saved email.'); }
    finally { working.current = false; setBusy(false); }
  }
  function reload() { Alert.alert('Load saved account?', 'This discards your local email draft and reads your current account. It does not undo an update.', [{ text: 'Stay', style: 'cancel' }, { text: 'Load saved account', onPress: () => void load() }]); }
  if (loading) return <Screen topInset={false} contentStyle={listPage.page}><ScreenSkeleton /></Screen>;
  if (result) return <Screen topInset={false} contentStyle={listPage.page}><SuccessHead title={matched ? 'Saved email matches' : 'Login email updated'} /><Profile account={result} /><Button label="Back to your account" onPress={() => router.dismissTo('/account')} /></Screen>;
  if (!base) return <Screen topInset={false} contentStyle={listPage.page}><Notice title="Account unavailable" message={error || 'Could not load your account.'} retry={() => void load()} /></Screen>;
  return <Screen key={review ? 'review' : 'edit'} topInset={false} contentStyle={listPage.page}>
    <Entrance><TitleRow style={listPage.title} title={review ? 'Review login email' : 'Edit login email'} tip={`${base.username ? 'Leave blank to remove your login email. Your username stays available for sign in.' : 'Keep a login email; this account has no username for sign in.'} This is separate from the store contact email.`} /></Entrance>
    {review ? <>
      <Entrance delay={60} style={[listPage.group, listPage.block, { gap: 1 }]}>
        <Text style={styles.label}>Login email</Text>
        <Text style={a.before}>{base.email || 'No login email'}</Text>
        <View style={[styles.row, { gap: 8, alignItems: 'flex-start' }]}><Feather accessible={false} name="arrow-right" size={14} color={c.accent} style={{ marginTop: 3 }} /><Text style={a.after}>{review.email || 'No login email'}</Text></View>
        <Text style={[styles.label, { marginTop: 4 }]}>Username: {base.username || 'Not set'}</Text>
      </Entrance>
      {uncertain ? <><Notice title="Update result not confirmed" message="The update may already be saved. Check your current account before making another change. No automatic retry will be sent." /><Button label="Check saved email" loading={busy} onPress={() => void check()} /></> : stale ? <Notice title="Account details changed" message="Reload the current account before reviewing another update." /> : <Button label="Confirm email update" loading={busy} onPress={() => void confirm()} />}
      {observed && <View style={[listPage.group, listPage.block, { gap: 1 }]}><Text style={styles.label}>Current saved email</Text><Text selectable style={listPage.name}>{observed.email || 'No login email'}</Text></View>}
      {uncertain || stale ? <Button secondary label="Load saved account and edit" disabled={busy} onPress={reload} /> : <Button secondary label="Back to edit" disabled={busy} onPress={() => { setReview(null); setError(''); }} />}
    </> : <>
      <Entrance delay={60} style={[listPage.group, listPage.fields]}><Field label="Login email" value={email} onChangeText={value => { setEmail(value); setError(''); }} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" /></Entrance>
      <Entrance delay={110}><Button label="Review email" loading={busy} onPress={prepare} /></Entrance>
    </>}{!!error && <ErrorNote message={error} />}
  </Screen>;
}
const emptyPasswords = { current: '', next: '', confirmation: '' };
export function ChangePasswordScreen() {
  const { user } = useSession();
  return user ? <PasswordEditor key={user.id} /> : null;
}
function PasswordEditor() {
  const { api, endLocalSession, user } = useSession();
  const working = useRef(false);
  const [fields, setFields] = useState(emptyPasswords);
  const [visible, setVisible] = useState(false);
  const [phase, setPhase] = useState<'edit' | 'review' | 'sending' | 'uncertain' | 'done'>('edit');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => {
      if (state !== 'active') { setFields(emptyPasswords); setVisible(false); if (!working.current) setPhase(value => value === 'review' ? 'edit' : value); }
    });
    return () => listener.remove();
  }, []);
  const dirty = !!fields.current || !!fields.next || !!fields.confirmation;
  usePreventRemove((busy || dirty || phase === 'review' || phase === 'uncertain') && phase !== 'done', ({ repeat }) => {
    if (working.current) { Alert.alert('Changing password', 'Wait for the result before leaving.'); return; }
    Alert.alert(phase === 'uncertain' ? 'Leave without confirming the result?' : 'Discard password fields?', phase === 'uncertain' ? 'The password may already have changed. Return to sign in before trying another password change.' : 'Your unsaved password fields will be removed.', [{ text: 'Stay', style: 'cancel' }, { text: 'Leave', onPress: () => { setFields(emptyPasswords); repeat(); } }]);
  });
  function prepare() {
    if (working.current) return;
    Keyboard.dismiss(); setError(''); setVisible(false);
    try { passwordInput(fields.current, fields.next, fields.confirmation); setPhase('review'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Check the password fields.'); }
  }
  async function confirm() {
    if (working.current || phase !== 'review') return;
    let input;
    try { input = passwordInput(fields.current, fields.next, fields.confirmation); }
    catch { setFields(emptyPasswords); setPhase('edit'); setError('Re-enter your passwords before confirming.'); return; }
    working.current = true; setBusy(true); setError(''); setFields(emptyPasswords); setVisible(false); setPhase('sending');
    try {
      const saved = await api.changePassword(input);
      if (saved.passwordChanged !== true) { setPhase('uncertain'); return; }
      setPhase('done');
      await endLocalSession('Password changed. Sign in again with your new password.');
    } catch (e) {
      const outcome = await passwordFailure(e instanceof ApiError ? e.status : undefined, () => api.me());
      if (outcome === 'reenter') { setPhase('edit'); setError(e instanceof ApiError && e.status === 401 ? 'Current password was not accepted. Re-enter your passwords.' : 'The change was not accepted. Check the password requirements and re-enter your passwords.'); }
      else if (outcome === 'expired') { setPhase('done'); await endLocalSession('Please sign in again before changing your password.'); }
      else setPhase('uncertain');
    } finally { working.current = false; setBusy(false); }
  }
  async function returnToSignIn() {
    if (working.current) return;
    working.current = true; setBusy(true); setFields(emptyPasswords); setVisible(false); setPhase('done');
    try { await endLocalSession('The password change result was not confirmed. Sign in manually; the change may already have completed.'); }
    finally { working.current = false; setBusy(false); }
  }
  return <Screen key={phase} topInset={false} contentStyle={listPage.page}>
    <Entrance>
      <Text accessibilityRole="header" style={listPage.title}>{phase === 'review' ? 'Review password change' : phase === 'uncertain' ? 'Password result unconfirmed' : 'Change your password'}</Text>
      <Text numberOfLines={1} style={styles.label}>{user?.username || user?.email || user?.name}</Text>
    </Entrance>
    {phase === 'sending' || phase === 'done' ? <ScreenSkeleton /> : phase === 'uncertain' ? <>
      <Notice title="The change may have completed" message="Your password fields have been cleared. No password change will be retried automatically. Return to sign in and enter your credentials manually. If the change was saved, use the new password." />
      <Button label="Return to sign in" loading={busy} onPress={() => void returnToSignIn()} />
    </> : phase === 'review' ? <>
      <Entrance delay={60}><InfoNote>This signs out all existing sessions for your account, including this phone. You will sign in again with the new password.</InfoNote></Entrance>
      <Entrance delay={110} style={{ gap: 8 }}><Button label="Confirm password change" loading={busy} onPress={() => void confirm()} /><Button secondary label="Back to edit" disabled={busy} onPress={() => setPhase('edit')} /></Entrance>
    </> : <>
      <Entrance delay={60} style={[listPage.group, listPage.fields]}>
        <Field label="Current password" value={fields.current} onChangeText={value => { setFields(current => ({ ...current, current: value })); setError(''); }} secureTextEntry={!visible} autoCapitalize="none" autoCorrect={false} autoComplete="current-password" />
        <View style={listPage.pair}>
          <View style={listPage.half}><Field label="New password" value={fields.next} onChangeText={value => { setFields(current => ({ ...current, next: value })); setError(''); }} secureTextEntry={!visible} autoCapitalize="none" autoCorrect={false} autoComplete="new-password" /></View>
          <View style={listPage.half}><Field label="Confirm new" value={fields.confirmation} onChangeText={value => { setFields(current => ({ ...current, confirmation: value })); setError(''); }} secureTextEntry={!visible} autoCapitalize="none" autoCorrect={false} autoComplete="new-password" /></View>
        </View>
        <View style={[styles.row, { justifyContent: 'space-between', gap: 8 }]}>
          <Text style={[styles.label, { flex: 1 }]}>At least 8 characters.</Text>
          <Pressable accessibilityRole="button" onPress={() => setVisible(!visible)} style={({ pressed }) => [listPage.link, pressed && { opacity: 0.6 }]}><Feather accessible={false} name={visible ? 'eye-off' : 'eye'} size={14} color={c.accent} /><Text style={listPage.linkText}>{visible ? 'Hide passwords' : 'Show passwords'}</Text></Pressable>
        </View>
      </Entrance>
      <Entrance delay={110} style={{ gap: 8 }}>
        <Button label="Review password change" onPress={prepare} />
        <Pressable accessibilityRole="button" onPress={() => { setFields(emptyPasswords); setVisible(false); setError(''); }} style={({ pressed }) => [listPage.link, { alignSelf: 'center' }, pressed && { opacity: 0.6 }]}><Text style={listPage.linkText}>Clear password fields</Text></Pressable>
      </Entrance>
    </>}
    {!!error && <ErrorNote message={error} />}
  </Screen>;
}
const a = StyleSheet.create({
  avatar: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface },
  avatarText: { color: c.accent, fontSize: 18, fontWeight: '700' },
  name: { color: c.onPrimary, fontSize: 18, lineHeight: 24, fontWeight: '700', letterSpacing: -0.3 },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14 },
  rowBody: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', paddingRight: 12 },
  before: { color: c.muted, fontSize: 12, lineHeight: 17, textDecorationLine: 'line-through' },
  after: { flex: 1, color: c.text, fontSize: 14, lineHeight: 20, fontWeight: '600' },
});
