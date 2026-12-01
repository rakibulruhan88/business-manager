import { useCallback, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { useSession } from '../auth/session';
import { ErrorNote, Initial, InfoNote, ScreenSkeleton, listPage } from '../components/list-page';
import { Entrance } from '../components/motion';
import { Text } from '../components/text';
import { Button, Field, Notice, Screen, styles } from '../components/ui';
import { useLoad } from '../lib/use-load';
import { deleteReviewedStaff } from '../lib/staff-delete';
import { colors as c } from '../theme';
export function DeleteStaffScreen() {
  const { user } = useSession(); const { id } = useLocalSearchParams<{ id: string }>();
  return user?.role === 'OWNER' ? <Review key={id} id={id} ownerId={user.id} /> : <Screen><Notice title="Owner access required" message="Only the Owner can delete Staff accounts." /></Screen>;
}
function Review({ id, ownerId }: { id: string; ownerId: string }) {
  const { api } = useSession();
  const { data, loading, error, retry } = useLoad(useCallback(async () => (await api.staff()).find(row => row.id === id) || null, [api, id]));
  const [confirmation, setConfirmation] = useState(''); const [busy, setBusy] = useState(false); const [result, setResult] = useState(''); const [problem, setProblem] = useState(''); const working = useRef(false);
  usePreventRemove(busy, () => Alert.alert('Checking Staff account', 'Wait for the result before leaving.'));
  async function confirm() {
    if (!data || working.current || result) return;
    working.current = true; setBusy(true); setProblem('');
    try { setResult(await deleteReviewedStaff(data, ownerId, confirmation, () => api.staff(), value => api.deleteStaff(value))); }
    catch (e) { setProblem(e instanceof Error ? e.message : 'Could not check Staff. Nothing was sent.'); }
    finally { working.current = false; setBusy(false); }
  }
  async function check() {
    if (working.current) return;
    working.current = true; setBusy(true); setProblem('');
    try { const found = (await api.staff()).find(row => row.id === id); if (!found) setResult('missing'); else setProblem('The account is still listed. This does not prove the earlier request failed. Check its current profile before taking further action.'); }
    catch (e) { setProblem(e instanceof Error ? e.message : 'Could not check Staff.'); }
    finally { working.current = false; setBusy(false); }
  }
  return <Screen topInset={false} contentStyle={listPage.page}>
    <Entrance><Text accessibilityRole="header" style={listPage.title}>Delete Staff</Text></Entrance>
    {error ? <Notice message={error} retry={retry} /> : loading ? <ScreenSkeleton /> : result === 'deleted' || result === 'missing' ? <Notice title={result === 'deleted' ? 'Staff account deleted' : 'Account no longer listed'} message="The account is absent from the current Staff directory. Historical work remains attributed to its original account." /> : !data ? <Notice title="Staff not found" message="This account is no longer in the current directory. No delete request was sent." /> : <>
      <Entrance delay={60} style={[listPage.group, listPage.row]}>
        <Initial name={data.name} />
        <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={listPage.name}>{data.name}</Text><Text selectable numberOfLines={1} style={styles.label}>Username: {data.username || 'Not set'}</Text></View>
        <View style={{ alignItems: 'flex-end' }}><Text style={[listPage.state, { color: data.isActive ? c.success : c.warning }]}>{data.isActive ? 'Active' : 'Inactive'}</Text><Text style={styles.label}>{data.permissions.length} access</Text></View>
      </Entrance>
      <Entrance delay={110}><InfoNote>Deletion disables login and revokes the Staff session. Sales, payments and activity retain their attribution. The username stays reserved. This account cannot be restored from this app. To pause access temporarily, use Deactivate Staff instead.</InfoNote></Entrance>
      {result === 'uncertain' ? <><Notice title="Delete result not confirmed" message="The request may have completed. Check the directory; no delete request will be repeated from this review." /><Button label="Check Staff directory" loading={busy} onPress={() => void check()} /></> : result === 'stale' ? <Notice title="Staff details changed" message="No delete was sent. Open the current profile and review it again." /> : <Entrance delay={160} style={[listPage.group, listPage.fields]}><Field label={`Type username: ${data.username || ''}`} autoCapitalize="none" autoCorrect={false} value={confirmation} onChangeText={setConfirmation} /><Button icon="user-x" label="Confirm delete Staff" disabled={!data.username || confirmation !== data.username || id === ownerId} loading={busy} onPress={() => void confirm()} /></Entrance>}
    </>}
    {!!problem && <ErrorNote message={problem} />}
    <Button secondary compact label="Back to Staff" disabled={busy} onPress={() => router.dismissTo('/staff')} />
  </Screen>;
}
