import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Keyboard, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import * as SecureStore from 'expo-secure-store';
import { uuid } from 'expo-modules-core';
import { hasPermission, normalizeCustomerPhone, type CustomerPhoneConflict, type OpeningDue } from '@versity/contracts';
import { useSession } from '../auth/session';
import { ErrorNote, Initial, InfoNote, ScreenSkeleton, SuccessHead, TitleRow, listPage } from '../components/list-page';
import { Entrance, Skeleton } from '../components/motion';
import { Text } from '../components/text';
import { Button, Field, Notice, Screen, styles } from '../components/ui';
import { ApiError, apiStorageScope } from '../lib/api';
import { customerInput, customerRequestStore, customerSubmission, phoneConflictDetails, type CustomerDraft, type CustomerSubmission } from '../lib/customer-draft';
import { useLoad } from '../lib/use-load';
import { Amount, Choices } from './customers';

type Outcome = { customerId: string; openingDue?: OpeningDue };
export function AddCustomerScreen() { return <CustomerEntry />; }
export function AddOldDueScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return id ? <CustomerEntry existingId={id} /> : <Screen topInset={false}><Notice title="Customer reference missing" message="Return to Customers and open an account." /></Screen>;
}
function CustomerEntry({ existingId }: { existingId?: string }) {
  const { user } = useSession();
  if (!hasPermission(user, existingId ? 'payments.opening' : 'customers.manage')) return <Screen topInset={false}><Notice title="Access unavailable" message={existingId ? 'Your account needs access to add Opening Due.' : 'Your account needs access to add customers.'} /><Button secondary label="Customers" onPress={() => router.dismissTo('/customers')} /></Screen>;
  return <CustomerForm key={`${user!.id}-${existingId || 'new'}`} ownerId={user!.id} existingId={existingId} />;
}
function CustomerForm({ ownerId, existingId }: { ownerId: string; existingId?: string }) {
  const { api, user } = useSession();
  const store = useMemo(() => customerRequestStore(SecureStore, ownerId, existingId || 'new', apiStorageScope), [ownerId, existingId]);
  const saving = useRef(false);
  const [draft, setDraft] = useState<CustomerDraft>(() => ({ name: '', phone: '', email: '', address: '', withOpening: !!existingId, amount: '', balanceDate: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()), note: '' }));
  const [prepared, setPrepared] = useState<CustomerSubmission | null>(null);
  const [pending, setPending] = useState<CustomerSubmission | null>(null);
  const [persisted, setPersisted] = useState(false);
  const [restoring, setRestoring] = useState(true);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<CustomerPhoneConflict['existingCustomer'] | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Outcome | null>(null);
  const [cleanupFailed, setCleanupFailed] = useState(false);
  const [checking, setChecking] = useState(false);
  const account = useLoad(useCallback(() => existingId ? api.customerAccount(existingId) : Promise.resolve(null), [api, existingId]));
  const lookupText = pending?.kind === 'CUSTOMER' ? pending.customer.phone || pending.customer.name : '';
  const matches = useLoad(useCallback(() => checking ? api.customers(lookupText) : Promise.resolve([]), [api, lookupText, checking]));
  const restore = useCallback(async () => {
    setRestoring(true); setRestoreError(null);
    try { const value = await store.read(); setPending(value?.request ?? null); setPersisted(!!value); }
    catch (e) { setRestoreError(e instanceof Error ? e.message : 'Could not read the saved request.'); }
    finally { setRestoring(false); }
  }, [store]);
  useEffect(() => { void restore(); }, [restore]);
  usePreventRemove((!!pending || !!prepared || !!draft.name || !!draft.phone || !!draft.amount || busy) && !result, ({ repeat }) => {
    if (saving.current) { Alert.alert('Saving account', 'Wait for the result before leaving.'); return; }
    Alert.alert(pending ? 'Keep this request?' : 'Discard unsaved details?', pending
      ? persisted ? 'The request is stored on this phone. Reopen Add Customer, or Add Old Due on this account, with the same user to resume. Review saved accounts before starting another.' : 'Phone storage has not been confirmed. Leaving may remove these details. Review saved accounts before starting another.'
      : 'The unsaved contact and opening balance details will be removed.', [
      { text: 'Stay', style: 'cancel' }, { text: pending ? 'Leave' : 'Discard', style: pending ? 'default' : 'destructive', onPress: () => repeat() },
    ]);
  });
  function update(change: Partial<CustomerDraft>) { setDraft(current => ({ ...current, ...change })); setError(null); setConflict(null); }
  async function prepare() {
    if (saving.current || busy) return;
    setBusy(true); setError(null); setConflict(null); Keyboard.dismiss();
    try {
      if (!existingId) {
        const input = customerInput(draft);
        if (input.phone) {
          const normalized = normalizeCustomerPhone(input.phone);
          const rows = await api.customers(input.phone);
          const existing = rows.find(row => { try { return normalizeCustomerPhone(row.phone) === normalized; } catch { return false; } });
          if (existing) { setConflict({ id: existing.id, name: existing.name, phone: existing.phone, archived: false }); setError('This phone already belongs to an existing customer. Open that account instead, or correct the phone.'); return; }
        }
      }
      if ((existingId || draft.withOpening) && !hasPermission(user, 'payments.opening')) throw new Error('Your account cannot add Opening Due.');
      setPrepared(customerSubmission(draft, uuid.v4(), existingId));
    } catch (e) { setError(e instanceof Error ? e.message : 'Check the account details.'); }
    finally { setBusy(false); }
  }
  async function submit() {
    const request = pending ?? prepared;
    if (!request || saving.current || restoring || restoreError || result) return;
    if (request.kind !== 'CUSTOMER' && !hasPermission(user, 'payments.opening')) { setError('Opening Due access is unavailable. Keep the request and contact your Owner.'); return; }
    if (pending?.kind === 'CUSTOMER') return; // This API has no idempotent plain-customer retry.
    saving.current = true; setBusy(true); setError(null); setConflict(null);
    setPending(request);
    let sent = false;
    try {
      await store.save(request); setPersisted(true); sent = true;
      let outcome: Outcome;
      if (request.kind === 'CUSTOMER') outcome = { customerId: (await api.createCustomer(request.customer)).id };
      else if (request.kind === 'NEW_OPENING') outcome = await api.createCustomerWithOpening(request.customer);
      else outcome = await api.addOpeningDue(request.customerId, request.openingDue);
      setResult(outcome);
      try { await store.clear(); setPending(null); setPersisted(false); } catch { setCleanupFailed(true); }
    } catch (e) {
      if (sent && e instanceof ApiError && [400, 404, 409].includes(e.status)) {
        const owner = phoneConflictDetails(e.details); if (owner) setConflict(owner);
        try { await store.clear(); setPending(null); setPersisted(false); setPrepared(null); account.retry(); }
        catch { setError('Could not clear the rejected request from this phone. Review saved accounts before continuing.'); return; }
        setError(e.message);
      } else setError(sent ? request.kind === 'CUSTOMER'
        ? 'The customer may already be saved. Check the matching accounts below before creating anything else. This request will not be posted again.'
        : 'The result could not be confirmed. The exact request is kept; Retry same request safely returns or completes the existing Opening Due.'
        : `No request was sent. ${e instanceof Error ? e.message : 'Phone storage could not be verified.'}`);
    } finally { saving.current = false; setBusy(false); }
  }
  function clearReviewedCustomer() {
    if (busy) return;
    Alert.alert('Have you checked saved customers?', 'Clear this local request only after confirming whether the customer was created. This does not delete any customer. Creating another may duplicate an account, especially without a phone number.', [
      { text: 'Keep request', style: 'cancel' }, { text: 'Reviewed · clear request', onPress: () => {
        setBusy(true);
        void store.clear().then(() => { setPending(null); setPrepared(null); setPersisted(false); setDraft(current => ({ ...current, name: '', phone: '', email: '', address: '' })); setChecking(false); setError(null); }).catch(() => setError('Could not clear this local request. Try again after reviewing accounts.')).finally(() => setBusy(false));
      } },
    ]);
  }
  if (restoring) return <Screen topInset={false} contentStyle={listPage.page}><ScreenSkeleton /></Screen>;
  if (restoreError) return <Screen topInset={false} contentStyle={listPage.page}><Notice title="Saved account request needs attention" message={restoreError} retry={() => void restore()} /><Button secondary label="Review customers" onPress={() => router.push('/customers')} /></Screen>;
  if (result) return <Screen topInset={false} contentStyle={listPage.page}>
    <SuccessHead title={result.openingDue ? 'Opening Due saved' : 'Customer added'} subtitle={existingId ? account.data?.name : prepared && prepared.kind !== 'OPENING' ? prepared.customer.name : 'Saved account'} />
    {result.openingDue && <Entrance delay={160} style={[listPage.group, listPage.block]}><Amount label="Original Opening Due" value={result.openingDue.originalAmount} /><Amount label="Opening Due remaining" value={result.openingDue.remainingDue} /><Text style={styles.label}>Balance date {result.openingDue.balanceAsOf}</Text></Entrance>}
    {cleanupFailed && <Notice title="Saved; phone cleanup pending" message="Review this account before starting another request. An Opening Due retry retrieves this same record; a plain customer request must be checked manually." />}
    <Entrance delay={240} style={{ gap: 8 }}>
      <Button label="Open customer account" onPress={() => router.replace({ pathname: '/customer/[id]', params: { id: result.customerId } })} />
      {result.openingDue && hasPermission(user, 'payments.receive') && <Button secondary label="Continue to receive payment" onPress={() => router.replace({ pathname: '/receive-payment/[id]', params: { id: result.customerId } })} />}
    </Entrance>
  </Screen>;
  const review = pending ?? prepared;
  const opening = review?.kind === 'OPENING' ? review.openingDue : review?.kind === 'NEW_OPENING' ? review.customer.openingDue : null;
  return <Screen key={review ? 'review' : 'entry'} topInset={false} contentStyle={listPage.page}>
    <Entrance style={{ gap: 1 }}>
      <TitleRow style={listPage.title} title={pending ? 'Resume account request' : prepared ? 'Review account details' : existingId ? 'Add Old Due' : 'Add Customer'} tip="Opening Due is the original debt carried into this account, not a new sale. It is recorded separately from sales and stock, and receiving payment is a separate next step." />
      <Text numberOfLines={1} style={styles.label}>{existingId ? account.data?.name || 'Existing customer' : 'Keep contact details and old due separate'}</Text>
    </Entrance>
    {review ? <>
      {review.kind !== 'OPENING' && <Entrance delay={80} style={[listPage.group, listPage.row, { alignItems: 'flex-start' }]}>
        <Initial name={review.customer.name} />
        <View style={{ flex: 1, minWidth: 0 }}><Text style={listPage.name}>{review.customer.name}</Text><Text style={styles.label}>{review.customer.phone || 'No phone supplied'}</Text>{review.customer.email && <Text style={styles.label}>{review.customer.email}</Text>}{review.customer.address && <Text style={styles.label}>{review.customer.address}</Text>}</View>
      </Entrance>}
      {opening && <Entrance delay={120} style={{ gap: 6 }}>
        <Text accessibilityRole="header" style={listPage.section}>Initial Opening Due</Text>
        <View style={[listPage.group, listPage.block]}><Amount label="Amount" value={opening.amount} /><Text style={styles.label}>Balance date {opening.balanceAsOf}</Text>{opening.note && <Text style={styles.label}>{opening.note}</Text>}</View>
      </Entrance>}
      <Entrance delay={160}><InfoNote>{opening ? 'Only one initial Opening Due is allowed per customer. It cannot be edited or deleted here. This records old debt; it does not create a sale or collect payment.' : 'A name alone does not identify an existing customer. Check names and phone numbers before saving.'}</InfoNote></Entrance>
      {pending?.kind === 'CUSTOMER' ? <View style={[listPage.group, listPage.block, { gap: 8 }]}>
        <Text accessibilityRole="header" style={listPage.section}>Check whether this customer was saved</Text>
        <Text style={styles.label}>This endpoint cannot safely repeat customer creation. Search results are suggestions; matching names do not prove identity. Check the saved contact details before clearing this request.</Text>
        <Button secondary compact label="Find matching accounts" onPress={() => { setChecking(true); matches.retry(); }} />
        {checking && (matches.loading ? <Skeleton width="60%" height={13} /> : matches.error ? <Notice message={matches.error} retry={matches.retry} /> : <>
          {matches.data?.map(customer => <View key={customer.id} style={{ gap: 4 }}><Text style={listPage.name}>{customer.name}, {customer.phone || 'No phone'}</Text><Button secondary compact label="Open this account" onPress={() => router.push({ pathname: '/customer/[id]', params: { id: customer.id } })} /></View>)}
          {!matches.data?.length && <Text style={styles.label}>No result was returned. This does not prove that creation failed. Check Customers on the web too.</Text>}
        </>)}
        <Button secondary compact label="I checked accounts · clear local request" disabled={busy} onPress={clearReviewedCustomer} />
      </View> : <Entrance delay={200}><Button label={pending ? 'Retry same request' : opening ? 'Confirm & save Opening Due' : 'Confirm & add customer'} loading={busy} onPress={() => void submit()} /></Entrance>}
      {pending && <Text style={styles.label}>{persisted ? 'Exact details are saved on this phone for the same user and store.' : 'Phone storage is unconfirmed. Keep this screen open and review saved accounts before starting again.'}</Text>}
      {!pending && <Button secondary label="Back to edit" disabled={busy} onPress={() => setPrepared(null)} />}
    </> : existingId && !account.data && account.loading ? <ScreenSkeleton /> : existingId && account.error ? <Notice title="Customer unavailable" message={account.error} retry={account.retry} /> : existingId && account.data?.openingDue ? <>
      <Notice title="Opening Due already exists" message="This customer already has an initial balance, even if it is fully paid. A second initial balance cannot be added." /><Button secondary label="Open account" onPress={() => router.replace({ pathname: '/customer/[id]', params: { id: existingId } })} />
    </> : <>
      {!existingId && <Entrance delay={80} style={listPage.group}><View style={listPage.fields}>
        <Field label="Customer name" value={draft.name} onChangeText={name => update({ name })} />
        <Field label="Bangladesh mobile (optional)" keyboardType="phone-pad" value={draft.phone} onChangeText={phone => update({ phone })} />
        <Field label="Email (optional)" autoCapitalize="none" keyboardType="email-address" value={draft.email} onChangeText={email => update({ email })} />
        <Field label="Address (optional)" multiline value={draft.address} onChangeText={address => update({ address })} />
        {hasPermission(user, 'payments.opening') && <View style={{ gap: 4 }}><Text style={styles.label}>Does this customer have old due?</Text><Choices values={['No old due', 'Add Opening Due']} selected={draft.withOpening ? 'Add Opening Due' : 'No old due'} onSelect={value => update({ withOpening: value === 'Add Opening Due' })} /></View>}
      </View></Entrance>}
      {(existingId || draft.withOpening) && <Entrance delay={existingId ? 80 : 0} style={listPage.group}><View style={listPage.fields}>
        <View style={listPage.pair}>
          <View style={listPage.half}><Field label="Opening Due amount" placeholder="0.00" keyboardType="decimal-pad" value={draft.amount} onChangeText={amount => update({ amount })} /></View>
          <View style={listPage.half}><Field label="Balance date, YYYY-MM-DD" value={draft.balanceDate} onChangeText={balanceDate => update({ balanceDate })} /></View>
        </View>
        <Field label="Opening Due note (optional)" maxLength={2000} multiline value={draft.note} onChangeText={note => update({ note })} />
      </View></Entrance>}
      <Entrance delay={140}><Button label="Review details" loading={busy} onPress={() => void prepare()} /></Entrance>
    </>}
    {conflict && <Entrance style={[listPage.group, listPage.block, { gap: 8 }]}><Text style={listPage.section}>Existing customer</Text><Text style={listPage.name}>{conflict.name}, {conflict.phone || 'No phone recorded'}</Text><Text style={styles.label}>{conflict.archived ? 'This customer is archived. Review the existing account; it will not be restored automatically.' : 'Use this saved account to preserve its history.'}</Text><Button secondary compact label="Open existing account" onPress={() => router.push({ pathname: '/customer/[id]', params: { id: conflict.id } })} /></Entrance>}
    {error && <ErrorNote message={error} />}
  </Screen>;
}
