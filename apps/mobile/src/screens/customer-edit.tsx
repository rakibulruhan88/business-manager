import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Keyboard, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { hasPermission } from '@versity/contracts';
import { useSession } from '../auth/session';
import { ErrorNote, ScreenSkeleton, SuccessHead, TitleRow, listPage } from '../components/list-page';
import { Entrance } from '../components/motion';
import { Text } from '../components/text';
import { Button, Field, Notice, Screen, styles } from '../components/ui';
import { customerChanges, customerDraft, customerRequest, sameCustomer, type CustomerChange, type CustomerDetails, type CustomerDraft } from '../lib/customer-edit';
import { colors as c } from '../theme';

export function EditCustomerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useSession();
  if (!id || !hasPermission(user, 'customers.manage')) return <Screen topInset={false}><Notice title="Editing unavailable" message="Your account needs customer management access to edit customer details." /></Screen>;
  return <Editor key={id} id={id} />;
}
const details = (row: CustomerDetails): CustomerDetails => ({ id: row.id, name: row.name, phone: row.phone, email: row.email, address: row.address });
function Editor({ id }: { id: string }) {
  const { api } = useSession();
  const working = useRef(false);
  const [base, setBase] = useState<CustomerDetails | null>(null);
  const [draft, setDraft] = useState<CustomerDraft | null>(null);
  const [review, setReview] = useState<CustomerChange[] | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    if (working.current) return;
    working.current = true; setBusy(true); setError('');
    try { const row = details(await api.customerAccount(id, 1)); setBase(row); setDraft(customerDraft(row)); setReview(null); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load this customer.'); }
    finally { working.current = false; setBusy(false); setLoading(false); }
  }, [api, id]);
  useEffect(() => { void load(); }, [load]);
  const dirty = !!base && !!draft && JSON.stringify(draft) !== JSON.stringify(customerDraft(base));
  usePreventRemove(!saved && (busy || dirty), ({ repeat }) => {
    if (working.current) { Alert.alert('Saving customer', 'Wait for the result before leaving.'); return; }
    Alert.alert('Discard changes?', 'Your unsaved customer details will be removed.', [{ text: 'Stay', style: 'cancel' }, { text: 'Leave', style: 'destructive', onPress: () => repeat() }]);
  });
  const update = (patch: Partial<CustomerDraft>) => { setDraft(value => value && { ...value, ...patch }); setReview(null); setError(''); setNotice(''); };
  function prepare() {
    if (!base || !draft) return;
    Keyboard.dismiss(); setError('');
    try {
      const changes = customerChanges(base, customerRequest(draft));
      if (!changes.length) { setError('Nothing has changed.'); return; }
      setReview(changes);
    } catch (e) { setError(e instanceof Error ? e.message : 'Check the customer details.'); }
  }
  async function save() {
    if (working.current || !base || !draft || !review) return;
    working.current = true; setBusy(true); setError('');
    try {
      // Another device may have edited this customer since it loaded.
      const current = details(await api.customerAccount(id, 1));
      if (!sameCustomer(base, current)) {
        setBase(current); setReview(null);
        setNotice('These details were changed elsewhere. Your edits are kept; review them against the latest saved details.');
        return;
      }
      const result = await api.updateCustomer(id, customerRequest(draft));
      setBase(details({ ...current, ...result })); setSaved(true);
    } catch (e) {
      // PATCH writes the same values again, so a retry after a lost reply is safe.
      setError(e instanceof Error ? e.message : 'The customer could not be saved. You can try again.');
    } finally { working.current = false; setBusy(false); }
  }
  if (loading) return <Screen topInset={false} contentStyle={listPage.page}><ScreenSkeleton /></Screen>;
  if (!base || !draft) return <Screen topInset={false} contentStyle={listPage.page}><Notice title="Customer unavailable" message={error || 'Could not read this customer.'} retry={() => void load()} /></Screen>;
  if (saved) return <Screen topInset={false} contentStyle={listPage.page}>
    <SuccessHead title="Customer saved" subtitle={base.name} />
    <Button label="Back to account" onPress={() => router.back()} />
  </Screen>;
  return <Screen key={review ? 'review' : 'edit'} topInset={false} contentStyle={listPage.page}>
    <Entrance><TitleRow style={listPage.title} title={review ? 'Review changes' : 'Edit customer'} tip="Changing the phone never moves invoices, payments or due to another customer. Saved invoices keep the details they were issued with." /></Entrance>
    {!!notice && <Notice title="Details changed elsewhere" message={notice} />}
    {review ? <>
      <Entrance delay={60} style={listPage.group}>{review.map((change, index) => <View key={change.label} style={[listPage.block, index > 0 && listPage.divider, { gap: 2 }]}>
        <Text style={styles.label}>{change.label}</Text>
        <Text style={[listPage.name, { color: c.muted, textDecorationLine: 'line-through' }]}>{change.before}</Text>
        <Text style={listPage.name}>{change.after}</Text>
      </View>)}</Entrance>
      <Button icon="check" label="Save customer" loading={busy} onPress={() => void save()} />
      <Button secondary label="Back to edit" disabled={busy} onPress={() => setReview(null)} />
    </> : <>
      <Entrance delay={60} style={[listPage.group, listPage.fields]}>
        <Field label="Customer name" value={draft.name} maxLength={200} onChangeText={name => update({ name })} />
        <Field label="Bangladesh mobile (optional)" keyboardType="phone-pad" value={draft.phone} onChangeText={phone => update({ phone })} />
        <Field label="Email (optional)" autoCapitalize="none" keyboardType="email-address" value={draft.email} onChangeText={email => update({ email })} />
        <Field label="Address (optional)" multiline value={draft.address} onChangeText={address => update({ address })} />
      </Entrance>
      <Button label="Review changes" disabled={!dirty || busy} onPress={prepare} />
    </>}
    {!!error && <ErrorNote message={error} />}
  </Screen>;
}
