import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, FlatList, Keyboard, Pressable, RefreshControl, StyleSheet, Switch, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { permissionGroups, staffPresets, staffWorkMetrics, type Permission, type StaffAccount } from '@versity/contracts';
import { useSession } from '../auth/session';
import { Text } from '../components/text';
import { Chip, ErrorNote, Initial, ScreenSkeleton, SuccessHead, TitleRow, listPage } from '../components/list-page';
import { Entrance } from '../components/motion';
import { Button, Field, Notice, Screen, styles } from '../components/ui';
import { ApiError } from '../lib/api';
import { cashDate } from '../lib/cashbook-display';
import { requiredAccess, saveStaff, staffAccess, staffDetails, staffDraft, staffMatches, staffRequest, usernameMatch, type StaffDraft, type StaffReview } from '../lib/staff-draft';
import { toggleStaffAccess } from '../lib/staff-draft';
import { useLoad, usePullRefresh } from '../lib/use-load';
import { Choices, Pager } from './customers';
import { colors as c, radius } from '../theme';
function OwnerOnly() { return <Screen topInset={false} contentStyle={listPage.page}><Notice title="Owner access required" message="Only the Owner can manage Staff accounts and access." /></Screen>; }
function StaffCard({ account }: { account: StaffAccount }) {
  return <View style={[listPage.group, listPage.row]}>
    <Initial name={account.name} />
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text numberOfLines={1} style={listPage.name}>{account.name}</Text>
      <Text selectable numberOfLines={1} style={styles.label}>{account.username || 'No username set'}</Text>
      {!!account.email && <Text selectable numberOfLines={1} style={styles.label}>Login email: {account.email}</Text>}
    </View>
    <View style={{ alignItems: 'flex-end' }}><Text style={[listPage.state, { color: account.isActive ? c.success : c.warning }]}>{account.isActive ? 'Active' : 'Inactive'}</Text><Text style={styles.label}>{account.permissions.length} access</Text></View>
  </View>;
}
const workTip = 'Counts saved records, including ones later voided or reversed. Money In and Money Out cover manual Cashbook entries; customer payments are counted separately. Older work without a recorded person is not counted.';
function WorkSummary({ id }: { id: string }) {
  const { api } = useSession();
  const [period, setPeriod] = useState<'all' | 'month'>('all');
  const { data, loading, error, retry } = useLoad(useCallback(() => api.staffSummary(id, period), [api, id, period]), { keepData: true });
  // Show metrics the account can do now, plus any it did before access was removed.
  const metrics = data ? staffWorkMetrics.filter(metric => data.staff.permissions.includes(metric.permission) || data.counts[metric.key] > 0) : [];
  const from = data?.from ? new Date(new Date(data.from).getTime() + 21600000).toISOString().slice(0, 10) : undefined;
  return <View style={{ gap: 6 }}>
    <View style={[styles.row, { justifyContent: 'space-between' }]}>
      <TitleRow title="Work summary" tip={workTip} />
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <Chip label="All time" selected={period === 'all'} tinted onPress={() => setPeriod('all')} />
        <Chip label="This month" selected={period === 'month'} tinted onPress={() => setPeriod('month')} />
      </View>
    </View>
    {error && !data ? <Notice title="Could not load work summary" message={error} retry={retry} /> : !data ? <View style={[listPage.group, listPage.block]}><Text style={styles.label}>{loading ? 'Loading work summary…' : ' '}</Text></View> : <>
      {metrics.length ? <View style={[listPage.group, { opacity: loading ? 0.6 : 1 }]}>{metrics.map((metric, index) => <View key={metric.key} style={[listPage.row, index > 0 && listPage.divider]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={listPage.name}>{metric.label}</Text>
          {!data.staff.permissions.includes(metric.permission) && <Text style={[listPage.state, { color: c.warning }]}>Past access</Text>}
        </View>
        <Text style={listPage.amount}>{data.counts[metric.key].toLocaleString('en-BD')}</Text>
      </View>)}</View> : <View style={[listPage.group, listPage.block]}><Text style={styles.label}>No saved work to show yet.</Text></View>}
      <View style={[styles.row, { justifyContent: 'space-between', gap: 8 }]}>
        <Text style={[styles.label, { flex: 1 }]}>{data.lastWorkAt ? `Last work: ${cashDate(data.lastWorkAt)}` : 'No recorded work in this period.'}</Text>
        <Pressable accessibilityRole="link" accessibilityLabel="View this person's activity" hitSlop={6} onPress={() => router.push({ pathname: '/activity', params: { actorId: id, ...(from ? { from } : {}) } })}
          style={({ pressed }) => [listPage.link, pressed && { opacity: 0.6 }]}><Text style={listPage.linkText}>View activity</Text><Feather accessible={false} name="arrow-up-right" size={14} color={c.accent} /></Pressable>
      </View>
    </>}
  </View>;
}
function AccessSummary({ value }: { value: readonly Permission[] }) {
  return <View style={{ gap: 6 }}>
    <Text accessibilityRole="header" style={listPage.section}>Business access ({value.length})</Text>
    {!value.length ? <Text style={styles.label}>No business access. Own Account and shared Settings remain available.</Text> : <View style={listPage.group}>{permissionGroups.filter(group => group.permissions.some(p => value.includes(p.key))).map((group, index) => <View key={group.label} style={[listPage.block, { gap: 3 }, index > 0 && listPage.divider]}>
      <Text style={listPage.name}>{group.label}</Text>
      {group.permissions.filter(p => value.includes(p.key)).map(p => <View key={p.key} style={[styles.row, { gap: 6 }]}><Feather accessible={false} name="check" size={13} color={c.success} /><Text style={[styles.label, { flex: 1 }]}>{p.label}</Text></View>)}
    </View>)}</View>}
  </View>;
}
export function StaffScreen() { const { user } = useSession(); return user?.role === 'OWNER' ? <Directory /> : <OwnerOnly />; }
function Directory() {
  const { api } = useSession();
  const [search, setSearch] = useState(''); const [status, setStatus] = useState('All'); const [page, setPage] = useState(1);
  const { data, loading, error, retry } = useLoad(useCallback(() => api.staff(), [api]), { keepData: true });
  const { refreshing, onRefresh } = usePullRefresh(loading, () => { setPage(1); retry(); });
  const term = search.trim().toLowerCase();
  const rows = (data || []).filter(row => (!term || `${row.name} ${row.username || ''} ${row.email || ''}`.toLowerCase().includes(term)) && (status === 'All' || row.isActive === (status === 'Active')));
  const shown = rows.slice((page - 1) * 20, page * 20);
  return <Screen topInset={false} scroll={false}><FlatList data={shown} keyExtractor={row => row.id} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={listPage.content}
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.accent} colors={[c.accent]} progressBackgroundColor={c.surface} />}
    ListHeaderComponent={<Entrance style={[listPage.gutter, { gap: 10, paddingTop: 8, paddingBottom: 10 }]}>
      <Button icon="user-plus" label="Add Staff" onPress={() => router.push('/new-staff')} />
      <Field icon="search" label="Find Staff" placeholder="Name, username or email" value={search} onChangeText={value => { setSearch(value); setPage(1); }} />
      <Choices values={['All', 'Active', 'Inactive']} selected={status} onSelect={value => { setStatus(value); setPage(1); }} />
    </Entrance>}
    renderItem={({ item, index }) => <Entrance delay={Math.min(index, 8) * 45 + 120} style={listPage.gutter}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${item.name}, ${item.username || 'no username'}, ${item.isActive ? 'active' : 'inactive'}`} onPress={() => router.push({ pathname: '/staff-profile/[id]', params: { id: item.id } })}
        style={({ pressed }) => [listPage.row, { minHeight: 60 }, index === 0 && listPage.first, index === shown.length - 1 && listPage.last, index > 0 && listPage.divider, pressed && { backgroundColor: c.raised }]}>
        <Initial name={item.name} />
        <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={listPage.name}>{item.name}</Text><Text numberOfLines={1} style={styles.label}>{item.username || 'No username set'}</Text></View>
        <View style={{ alignItems: 'flex-end' }}><Text style={[listPage.state, { color: item.isActive ? c.success : c.warning }]}>{item.isActive ? 'Active' : 'Inactive'}</Text><Text style={styles.label}>{item.permissions.length} access</Text></View>
      </Pressable>
    </Entrance>}
    ListEmptyComponent={error ? <View style={listPage.gutter}><Notice title="Staff unavailable" message={error} retry={retry} /></View> : !data ? <View style={listPage.gutter}><ScreenSkeleton /></View> : <View style={listPage.gutter}><Notice title="No matching Staff" message="Change the filters, or add a Staff account when you need one." /></View>}
    ListFooterComponent={data && !error && rows.length > 20 ? <View style={[listPage.gutter, { marginTop: 8 }]}><Pager page={page} pageSize={20} total={rows.length} onChange={setPage} /></View> : undefined} /></Screen>;
}
export function StaffProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(); const { user } = useSession();
  return user?.role === 'OWNER' ? <Profile key={id} id={id} /> : <OwnerOnly />;
}
function Profile({ id }: { id: string }) {
  const { api } = useSession();
  const { data, loading, error, retry } = useLoad(useCallback(async () => (await api.staff()).find(row => row.id === id) || null, [api, id]), { keepData: true });
  const { refreshing, onRefresh } = usePullRefresh(loading, retry);
  return <Screen topInset={false} refreshing={refreshing} onRefresh={onRefresh} contentStyle={listPage.page}>{error ? <Notice message={error} retry={retry} /> : data === undefined ? <ScreenSkeleton /> : data ? <>
    <Entrance><LinearGradient colors={[c.heroStart, c.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={listPage.heroCard}>
      <View style={[styles.row, { gap: 10 }]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text accessibilityRole="header" numberOfLines={1} style={u.heroName}>{data.name}</Text>
          <Text selectable numberOfLines={1} style={listPage.heroLabel}>{data.username || 'No username set'}</Text>
        </View>
        <View style={u.badge}><Text style={[listPage.state, { color: data.isActive ? c.success : c.warning }]}>{data.isActive ? 'Active' : 'Inactive'}</Text></View>
      </View>
      {!!data.email && <Text selectable numberOfLines={1} style={listPage.heroLabel}>Login email: {data.email}</Text>}
      <View style={listPage.heroPanel}>
        <View style={listPage.half}><Text style={listPage.heroLabel}>Created</Text><Text adjustsFontSizeToFit numberOfLines={1} style={listPage.heroValue}>{cashDate(data.createdAt)}</Text></View>
        <View style={listPage.half}><Text style={listPage.heroLabel}>Updated</Text><Text adjustsFontSizeToFit numberOfLines={1} style={listPage.heroValue}>{cashDate(data.updatedAt)}</Text></View>
      </View>
    </LinearGradient></Entrance>
    <Entrance delay={70} style={{ gap: 8 }}>
      <Button icon="edit-3" label="Edit name, username & access" onPress={() => router.push({ pathname: '/edit-staff/[id]', params: { id } })} />
      <View style={listPage.pair}>
        <View style={listPage.half}><Button secondary compact singleLine icon={data.isActive ? 'user-x' : 'user-check'} label={data.isActive ? 'Deactivate' : 'Activate'} onPress={() => router.push({ pathname: '/staff-action/[id]', params: { id, action: data.isActive ? 'deactivate' : 'activate' } })} /></View>
        <View style={listPage.half}><Button secondary compact singleLine icon="key" label="Reset password" onPress={() => router.push({ pathname: '/staff-action/[id]', params: { id, action: 'reset' } })} /></View>
      </View>
    </Entrance>
    <Entrance delay={130}><WorkSummary id={id} /></Entrance>
    <Entrance delay={160}><AccessSummary value={data.permissions} /></Entrance>
    <Entrance delay={190}><Pressable accessibilityRole="button" accessibilityLabel="Delete Staff account" onPress={() => router.push({ pathname: '/delete-staff/[id]', params: { id } })} style={({ pressed }) => [u.delete, pressed && { opacity: 0.5 }]}><Text style={u.deleteText}>Delete Staff account</Text></Pressable></Entrance>
  </> : <Notice title="Staff not found" message="This account is no longer in the Staff directory. Reopen the current directory." />}<Button secondary compact label="Back to Staff" onPress={() => router.dismissTo('/staff')} /></Screen>;
}
export function NewStaffScreen() { const { user } = useSession(); return user?.role === 'OWNER' ? <Editor key={user.id} /> : <OwnerOnly />; }
export function EditStaffScreen() { const { user } = useSession(); const { id } = useLocalSearchParams<{ id: string }>(); return user?.role === 'OWNER' ? <Editor key={`${user.id}-${id}`} id={id} /> : <OwnerOnly />; }
function Editor({ id }: { id?: string }) {
  const { api } = useSession(); const working = useRef(false);
  const [base, setBase] = useState<StaffAccount | null>(null); const [draft, setDraft] = useState<StaffDraft>(() => staffDraft());
  const [review, setReview] = useState<StaffReview | null>(null); const [result, setResult] = useState<StaffAccount | null>(null); const [observed, setObserved] = useState<StaffAccount | null>(null);
  const [loadFailed, setLoadFailed] = useState(false); const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false); const [uncertain, setUncertain] = useState(false); const [blocked, setBlocked] = useState(false); const [missing, setMissing] = useState(false); const [error, setError] = useState(''); const [visible, setVisible] = useState(false);
  const load = useCallback(async () => {
    if (working.current) return;
    working.current = true; setBusy(true); setError(''); setLoadFailed(false);
    try { const rows = await api.staff(); const found = id ? rows.find(row => row.id === id) : undefined; setMissing(!!id && !found); setBase(found || null); setDraft(staffDraft(found)); setReview(null); setObserved(null); setBlocked(false); setUncertain(false); }
    catch (e) { setLoadFailed(true); setError(e instanceof Error ? e.message : 'Could not load Staff.'); }
    finally { working.current = false; setBusy(false); setLoading(false); }
  }, [api, id]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { const sub = AppState.addEventListener('change', state => { if (state !== 'active') { setDraft(d => ({ ...d, password: '', confirmation: '' })); setVisible(false); } }); return () => sub.remove(); }, []);
  const dirty = JSON.stringify(draft) !== JSON.stringify(staffDraft(base || undefined));
  usePreventRemove((dirty || busy || !!review || uncertain) && !result, ({ repeat }) => {
    if (working.current) { Alert.alert('Checking or saving Staff', 'Wait for the result before leaving.'); return; }
    Alert.alert(uncertain ? 'Review saved Staff later?' : 'Discard Staff draft?', uncertain ? 'This request may already be saved. Review the directory before creating or changing another account. No password is kept after leaving.' : 'Your local identity, access and password fields will be removed.', [{ text: 'Stay', style: 'cancel' }, { text: 'Leave', onPress: () => repeat() }]);
  });
  function update(change: Partial<StaffDraft>) { setDraft(d => ({ ...d, ...change })); setError(''); }
  function prepare() {
    if (working.current || missing) return;
    Keyboard.dismiss(); setVisible(false); setError('');
    try {
      const prepared = { base, next: staffDetails(draft, base) }; staffRequest(prepared, draft.password, draft.confirmation);
      if (base && staffMatches(base, prepared.next)) throw new Error('Change a name, username or access permission before reviewing.');
      setReview(prepared);
    } catch (e) { setError(e instanceof Error ? e.message : 'Check the Staff details.'); }
  }
  async function confirm() {
    if (!review || working.current || uncertain || blocked) return;
    let input;
    try { input = staffRequest(review, draft.password, draft.confirmation); }
    catch (e) { setReview(null); setError(e instanceof Error ? e.message : 'Re-enter the initial password.'); return; }
    working.current = true; setBusy(true); setError(''); setDraft(d => ({ ...d, password: '', confirmation: '' })); setVisible(false);
    try {
      const outcome = await saveStaff(review, input, () => api.staff(), value => api.createStaff(value), (key, value) => api.updateStaff(key, value));
      if (outcome.status === 'saved') setResult(outcome.current);
      else if (outcome.status === 'stale' || outcome.status === 'exists') { setObserved(outcome.current || null); setBlocked(true); setError(outcome.status === 'exists' ? 'A Staff account already uses this username. Inspect that account or edit the draft; nothing was sent.' : 'This Staff account changed or is no longer listed. Reload the directory before another update. Nothing was sent.'); }
      else if (outcome.error instanceof ApiError && [400, 404, 409].includes(outcome.error.status)) { setReview(null); setError(outcome.error.message); }
      else { setUncertain(true); setError('The result could not be confirmed. Check the saved directory. No new request will be sent automatically.'); }
    } catch (e) { if (!id) setReview(null); setError(e instanceof Error ? e.message : 'Could not check Staff. Nothing was sent.'); }
    finally { working.current = false; setBusy(false); }
  }
  async function check() {
    if (!review || working.current) return;
    working.current = true; setBusy(true); setError('');
    try {
      const rows = await api.staff(); const found = id ? rows.find(row => row.id === id) : usernameMatch(rows, review.next.username);
      setObserved(found || null);
      if (found && id && staffMatches(found, review.next)) setResult(found);
      else setError(found ? id ? 'Current saved details differ from the review. Inspect them before editing again.' : 'An account with this username exists. It may be the saved request; its initial password cannot be verified here. Open its saved profile before creating another account.' : 'No matching account is currently listed. This does not prove the request failed. Review the directory before starting another request.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not check the directory.'); }
    finally { working.current = false; setBusy(false); }
  }
  function reload() { Alert.alert('Load saved Staff?', 'This discards the local draft and rereads Staff. It does not undo a saved update.', [{ text: 'Stay', style: 'cancel' }, { text: 'Load saved directory', onPress: () => void load() }]); }
  if (loading) return <Screen topInset={false} contentStyle={listPage.page}><ScreenSkeleton /></Screen>;
  if (result) return <Screen topInset={false} contentStyle={listPage.page}><SuccessHead title={id ? 'Saved Staff values match' : 'Staff account saved'} /><Entrance delay={140}><StaffCard account={result} /></Entrance><Entrance delay={200}><AccessSummary value={result.permissions} /></Entrance><Button label="Open Staff account" onPress={() => router.replace({ pathname: '/staff-profile/[id]', params: { id: result.id } })} /><Button secondary label="Back to Staff" onPress={() => router.dismissTo('/staff')} /></Screen>;
  if (missing || (!base && id) || loadFailed) return <Screen topInset={false} contentStyle={listPage.page}><Notice title="Staff unavailable" message={error || 'This Staff ID is not in the current directory.'} retry={() => void load()} /><Button secondary label="Back to Staff" onPress={() => router.dismissTo('/staff')} /></Screen>;
  return <Screen key={review ? 'review' : 'edit'} topInset={false} contentStyle={listPage.page}>
    <Entrance>{review
      ? <TitleRow style={listPage.title} title="Review Staff account" tip={id ? 'No password reset or account-status change. Existing sessions retain sign-in; saved access is enforced on the next API request.' : 'Initial password is hidden and is not stored by this app. This creates a Staff account, never an Owner.'} />
      : <Text accessibilityRole="header" style={listPage.title}>{id ? 'Edit Staff access' : 'Add Staff'}</Text>}</Entrance>
    {review ? <>
      <Entrance delay={60} style={[listPage.group, listPage.block, { gap: 2 }]}>
        <Text style={listPage.name}>{review.next.name}</Text>
        <Text style={styles.label}>Username: {review.next.username}</Text>
        <Text style={styles.label}>{review.next.isActive ? 'Active' : 'Inactive, stays inactive'}</Text>
        {base && <><Text style={styles.label}>Before: {base.name}, {base.username || 'No username'}</Text><Text style={styles.label}>Access: {base.permissions.length} → {review.next.permissions.length} permissions</Text></>}
      </Entrance>
      {base && <Entrance delay={100} style={{ gap: 6 }}>
        <Text accessibilityRole="header" style={listPage.section}>Access changes</Text>
        <View style={[listPage.group, listPage.block, { gap: 3 }]}>{permissionGroups.flatMap<{ key: Permission; label: string }>(g => g.permissions).filter(p => base.permissions.includes(p.key) !== review.next.permissions.includes(p.key)).map(p => { const grant = review.next.permissions.includes(p.key); return <View key={p.key} style={[styles.row, { gap: 6 }]}><Feather accessible={false} name={grant ? 'plus' : 'minus'} size={13} color={grant ? c.success : c.warning} /><Text style={[styles.label, { flex: 1 }]}>{grant ? 'Grant' : 'Remove'}: {p.label}</Text></View>; })}{base.permissions.length === review.next.permissions.length && !permissionGroups.flatMap<{ key: Permission; label: string }>(g => g.permissions).some(p => base.permissions.includes(p.key) !== review.next.permissions.includes(p.key)) && <Text style={styles.label}>No access changes.</Text>}</View>
      </Entrance>}
      <Entrance delay={140}><AccessSummary value={review.next.permissions} /></Entrance>
      {uncertain ? <><Notice title="Saved result not confirmed" message={id ? 'The update may already have completed. Check the current saved account before making another update. No request is retried automatically.' : 'The account may already have been created. The initial password is cleared and will never be retried or tested automatically. Check the saved directory first.'} /><Button label="Check saved Staff" loading={busy} onPress={() => void check()} /></> : !blocked && <Button label={id ? 'Confirm Staff update' : 'Confirm & create Staff'} loading={busy} onPress={() => void confirm()} />}
      {observed && <><StaffCard account={observed} /><AccessSummary value={observed.permissions} /><Button secondary compact label="Open found Staff account" disabled={busy} onPress={() => router.push({ pathname: '/staff-profile/[id]', params: { id: observed.id } })} /></>}
      {uncertain && !id ? <Button secondary label="Review Staff directory" disabled={busy} onPress={() => router.push('/staff')} /> : uncertain || (blocked && id) ? <Button secondary label="Load saved values and edit" disabled={busy} onPress={reload} /> : <Button secondary label="Back to edit" disabled={busy} onPress={() => { setReview(null); setBlocked(false); setObserved(null); setError(''); }} />}
    </> : <>
      <Entrance delay={60} style={[listPage.group, listPage.fields]}>
        <Field label="Staff name" value={draft.name} maxLength={100} onChangeText={name => update({ name })} />
        <View style={{ gap: 4 }}><Field label="Unique username" value={draft.username} maxLength={50} autoCapitalize="none" autoCorrect={false} onChangeText={username => update({ username })} /><Text style={styles.label}>3–50 letters, digits, dot, underscore or hyphen.</Text></View>
        {!id && <>
          <View style={listPage.pair}>
            <View style={listPage.half}><Field label="Initial password" value={draft.password} secureTextEntry={!visible} autoComplete="new-password" autoCorrect={false} autoCapitalize="none" onChangeText={password => update({ password })} /></View>
            <View style={listPage.half}><Field label="Confirm password" value={draft.confirmation} secureTextEntry={!visible} autoComplete="new-password" autoCorrect={false} autoCapitalize="none" onChangeText={confirmation => update({ confirmation })} /></View>
          </View>
          <View style={[styles.row, { justifyContent: 'space-between', gap: 8 }]}>
            <Text style={[styles.label, { flex: 1 }]}>At least 8 characters.</Text>
            <Pressable accessibilityRole="button" onPress={() => setVisible(!visible)} style={({ pressed }) => [listPage.link, pressed && { opacity: 0.6 }]}><Feather accessible={false} name={visible ? 'eye-off' : 'eye'} size={14} color={c.accent} /><Text style={listPage.linkText}>{visible ? 'Hide passwords' : 'Show passwords'}</Text></Pressable>
          </View>
        </>}
      </Entrance>
      <Entrance delay={120}><AccessEditor value={draft.permissions} onChange={permissions => update({ permissions })} /></Entrance>
      <Button label="Review Staff account" loading={busy} onPress={prepare} />
    </>}{!!error && <ErrorNote message={error} />}
  </Screen>;
}
function AccessEditor({ value, onChange }: { value: Permission[]; onChange: (permissions: Permission[]) => void }) {
  const [open, setOpen] = useState('');
  return <View style={{ gap: 6 }}>
    <TitleRow title={`Business access (${staffAccess(value).length})`} tip="Presets are editable. Required viewing access is included. These permissions apply across store apps; some actions are available on the web only. With no access selected, Staff can still use their own Account and shared Settings." />
    <View style={u.presets}>
      {staffPresets.map(preset => <Chip key={preset.name} tinted label={preset.name} selected={false} onPress={() => onChange([...preset.permissions])} />)}
      <Chip tinted label="Clear all" selected={false} onPress={() => onChange([])} />
    </View>
    <View style={listPage.group}>{permissionGroups.map((group, index) => {
      const count = group.permissions.filter(p => value.includes(p.key)).length;
      const expanded = open === group.label;
      return <View key={group.label} style={index > 0 && listPage.divider}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded }} accessibilityLabel={`${group.label}, ${count} of ${group.permissions.length} selected`} onPress={() => setOpen(expanded ? '' : group.label)} style={({ pressed }) => [u.group, pressed && { backgroundColor: c.raised }]}>
          <Text numberOfLines={1} style={[listPage.name, { flex: 1 }]}>{group.label}</Text>
          <Text style={[styles.label, count > 0 && { color: c.accent, fontWeight: '600' }]}>{count}/{group.permissions.length}</Text>
          <Feather accessible={false} name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={c.muted} />
        </Pressable>
        {expanded && <Entrance style={u.switches}>{group.permissions.map(p => { const required = requiredAccess(value, p.key); return <View key={p.key} style={u.switchRow}>
          <View style={{ flex: 1, minWidth: 0 }}><Text style={u.switchLabel}>{p.label}</Text>{required && <Text style={styles.label}>Required by selected access.</Text>}</View>
          <Switch accessibilityLabel={`${p.label}${required ? '. Required by selected access' : ''}`} disabled={required} value={value.includes(p.key)} onValueChange={() => onChange(toggleStaffAccess(value, p.key))} trackColor={{ false: c.border, true: c.primary }} thumbColor={c.surface} />
        </View>; })}</Entrance>}
      </View>;
    })}</View>
  </View>;
}
const u = StyleSheet.create({
  heroName: { color: c.onPrimary, fontSize: 16, lineHeight: 22, fontWeight: '700' },
  badge: { paddingHorizontal: 9, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: c.surface },
  delete: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  deleteText: { color: c.danger, fontSize: 14, fontWeight: '600' },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  group: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
  switches: { paddingHorizontal: 12, paddingBottom: 6 },
  switchRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 },
  switchLabel: { color: c.text, fontSize: 13, lineHeight: 19 },
});
