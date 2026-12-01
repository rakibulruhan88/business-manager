import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Keyboard, Pressable, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { router, useLocalSearchParams } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import * as SecureStore from 'expo-secure-store';
import { uuid } from 'expo-modules-core';
import { LinearGradient } from 'expo-linear-gradient';
import { expenseTypes, financeLabels, hasPermission, type FinanceEntryDetail, type ManualFinanceType, type SupplierDetails } from '@versity/contracts';
import { useSession } from '../auth/session';
import { ErrorNote, Initial, InfoNote, ScreenSkeleton, SuccessHead, TitleRow, listPage } from '../components/list-page';
import { Entrance, Skeleton } from '../components/motion';
import { Text } from '../components/text';
import { Button, Field, Notice, Screen, styles } from '../components/ui';
import { ApiError, apiStorageScope } from '../lib/api';
import { cashAmount, cashDate } from '../lib/cashbook-display';
import { dhakaDay, financeDocuments, financeOccurredAt, financeRelations, financeRequest, financeRequestStore, FinancePostError, manualFinanceTypes, postStoredFinance, type FinanceDraft, type FinanceSubmission } from '../lib/finance-draft';
import { paymentMethod } from '../lib/sales-display';
import { useLoad } from '../lib/use-load';
import { Choices } from './customers';
import { colors as c } from '../theme';

export function NewFinanceScreen() {
  const { user } = useSession();
  if (!user || !hasPermission(user, 'finance.view')) return <Screen topInset={false}><Notice title="Cashbook access unavailable" message="Your account needs Cashbook access." /></Screen>;
  return <EntryHub key={user.id} actorId={user.id} />;
}
function EntryHub({ actorId }: { actorId: string }) {
  const { user } = useSession();
  const store = useMemo(() => financeRequestStore(SecureStore, actorId, apiStorageScope), [actorId]);
  const saved = useLoad(useCallback(() => store.read(), [store]));
  return <Screen topInset={false} contentStyle={listPage.page}>
    {saved.loading && !saved.data ? <ScreenSkeleton /> : saved.error ? <Notice title="Saved entry needs attention" message={saved.error} retry={saved.retry} /> : saved.data ? <>
      <Notice title="An entry needs confirmation" message="Finish the saved request before starting another. Resume with this same account and store; the original reference and amount are kept." />
      <Button icon="rotate-ccw" label={`Resume ${financeLabels[saved.data.request.request.type]}`} onPress={() => router.push({ pathname: '/new-finance/[type]', params: { type: saved.data!.request.request.type } })} />
    </> : hasPermission(user, 'finance.create') ? <>
      <Entrance style={listPage.group}>{manualFinanceTypes.map((type, index) => <Pressable key={type} accessibilityRole="button" accessibilityLabel={`Create ${financeDocuments[type]}`} onPress={() => router.push({ pathname: '/new-finance/[type]', params: { type } })} style={({ pressed }) => [listPage.row, f.typeRow, index > 0 && listPage.divider, pressed && { backgroundColor: c.raised }]}>
        <Feather accessible={false} name={type === 'OTHER_IN' ? 'arrow-down-left' : type === 'EXPENSE' ? 'shopping-bag' : type === 'SUPPLIER_PAYMENT' ? 'truck' : 'arrow-up-right'} size={18} color={type === 'OTHER_IN' ? c.success : c.warning} />
        <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={listPage.name}>{financeLabels[type]}</Text><Text numberOfLines={1} style={styles.label}>{financeDocuments[type]}</Text></View>
        <Feather accessible={false} name="chevron-right" size={16} color={c.muted} />
      </Pressable>)}</Entrance>
    </> : <Notice title="Recording access unavailable" message="Your account needs permission to record money in and money out. Saved requests stay on this phone." />}
    <Button secondary compact label="Review Cashbook" onPress={() => router.dismissTo('/cashbook')} />
  </Screen>;
}
export function FinanceFormScreen() {
  const { type } = useLocalSearchParams<{ type: string }>();
  const { user } = useSession();
  if (!user || !hasPermission(user, 'finance.view') || !manualFinanceTypes.includes(type as ManualFinanceType)) return <Screen topInset={false}><Notice title="Entry unavailable" message="Check the financial entry type and your Cashbook access." /></Screen>;
  return <FinanceForm key={`${user.id}-${type}`} actorId={user.id} type={type as ManualFinanceType} />;
}
function FinanceForm({ actorId, type }: { actorId: string; type: ManualFinanceType }) {
  const { api, user } = useSession();
  const canCreate = hasPermission(user, 'finance.create');
  const store = useMemo(() => financeRequestStore(SecureStore, actorId, apiStorageScope), [actorId]);
  const saving = useRef(false);
  const [restoring, setRestoring] = useState(true);
  const [restoreError, setRestoreError] = useState('');
  const [pending, setPending] = useState<FinanceSubmission | null>(null);
  const [persisted, setPersisted] = useState(false);
  const [review, setReview] = useState<FinanceSubmission | null>(null);
  const [result, setResult] = useState<FinanceEntryDetail | null>(null);
  const [cleanupProblem, setCleanupProblem] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [supplier, setSupplier] = useState<SupplierDetails | null>(null);
  const [draft, setDraft] = useState<FinanceDraft>(() => ({ amount: '', date: dhakaDay(), method: 'CASH', expenseType: 'Transport', reference: '', note: '', supplierId: '', purchaseId: '', containerId: '' }));
  const restore = useCallback(async () => {
    setRestoring(true); setRestoreError('');
    try { const saved = await store.read(); setPending(saved?.request ?? null); setPersisted(!!saved); }
    catch (e) { setRestoreError(e instanceof Error ? e.message : 'Could not read the saved entry.'); }
    finally { setRestoring(false); }
  }, [store]);
  useEffect(() => { void restore(); }, [restore]);
  const dirty = !!draft.amount || !!draft.reference || !!draft.note || !!draft.supplierId || !!review || !!pending;
  usePreventRemove((dirty || busy) && !result, ({ repeat }) => {
    if (saving.current) { Alert.alert('Preparing or saving entry', 'Wait for the result before leaving.'); return; }
    Alert.alert(pending ? 'Keep entry for later?' : 'Discard unsaved entry?', pending ? persisted ? 'The exact entry is stored on this phone. Return through Cashbook → Record or resume entry with the same account to finish it.' : 'Storage has not been confirmed. Leaving can lose this request. Check Cashbook before recording the payment again.' : 'Your unsaved choices will be removed.', [
      { text: 'Stay', style: 'cancel' }, { text: pending ? 'Leave' : 'Discard', style: pending ? 'default' : 'destructive', onPress: () => repeat() },
    ]);
  });
  function update(change: Partial<FinanceDraft>) { setDraft(d => ({ ...d, ...change })); setError(''); }
  async function relations(request: FinanceSubmission['request']) {
    if (request.type !== 'SUPPLIER_PAYMENT') return {};
    const current = await api.supplier(request.supplierId!);
    const labels = financeRelations(current, request.purchaseId || '', request.containerId || '');
    if (request.containerId) {
      const active = await api.containers(labels.containerNumber!);
      if (!active.some(row => row.id === request.containerId)) throw new Error('Selected container is unavailable or archived. Choose it again, or remove its optional link.');
    }
    setSupplier(current);
    return labels;
  }
  async function prepare() {
    if (saving.current || !canCreate) return;
    saving.current = true; setBusy(true); setError(''); Keyboard.dismiss();
    try {
      const request = financeRequest(type, draft, uuid.v4());
      const labels = await relations(request);
      setReview({ request, ...labels });
    } catch (e) { setError(e instanceof Error ? e.message : 'Check the entry details.'); }
    finally { saving.current = false; setBusy(false); }
  }
  async function submit() {
    if (saving.current || !canCreate || result || restoring || restoreError || (!pending && !review)) return;
    saving.current = true; setBusy(true); setError('');
    try {
      let submission = pending;
      if (!submission && review) {
        const labels = await relations(review.request);
        if (JSON.stringify(labels) !== JSON.stringify({ ...(review.supplierName ? { supplierName: review.supplierName } : {}), ...(review.purchaseNumber ? { purchaseNumber: review.purchaseNumber } : {}), ...(review.containerNumber ? { containerNumber: review.containerNumber } : {}) })) {
          setReview({ request: review.request, ...labels }); setError('Linked names changed. Review the updated details before confirming.'); return;
        }
        submission = { ...review, request: { ...review.request, occurredAt: financeOccurredAt(draft.date) } };
      }
      if (!submission) return;
      setPending(submission);
      const saved = await postStoredFinance(store, submission, request => api.createFinanceEntry(request));
      setResult(saved.entry); setCleanupProblem(saved.cleanupProblem);
      if (!saved.cleanupProblem) { setPending(null); setPersisted(false); }
    } catch (e) {
      if (e instanceof FinancePostError) {
        if (e.stage === 'post') setPersisted(true);
        const original = e.original;
        if (e.stage === 'post' && original instanceof ApiError && [400, 404].includes(original.status)) {
          try { await store.clear(); setPending(null); setPersisted(false); setReview(null); setError(`${original.message} Nothing was accepted for this request. Your entered fields are kept; review them again.`); }
          catch { setError('The rejected request could not be cleared from this phone. Keep the same request and check Cashbook before continuing.'); }
        } else if (e.stage === 'storage') setError(`Nothing was sent. Phone storage must succeed before saving: ${e.message}`);
        else if (original instanceof ApiError && original.status === 409) setError(`${original.message} The original key is kept. Check Cashbook; this conflict does not prove that no entry was saved. Do not record it again with a new reference.`);
        else setError(`${e.message} The exact request is kept. Retry the same entry after reconnecting or restoring access. It may already be saved.`);
      } else setError(e instanceof Error ? e.message : 'Could not prepare this entry.');
    } finally { saving.current = false; setBusy(false); }
  }
  if (result) return <Screen topInset={false} contentStyle={listPage.page}>
    <SuccessHead title={result.voidedAt ? 'Saved entry is voided' : 'Entry saved'} subtitle={financeDocuments[result.type]}>
      <Text style={f.bigAmount}>{cashAmount(result.amount)}</Text>
      <Text style={styles.label}>{cashDate(result.occurredAt)}, {paymentMethod(result.method)}</Text>
      <Text selectable style={styles.label}>Entry ID: {result.id}</Text>
    </SuccessHead>
    {!!result.voidedAt && <Notice title="Historical entry retrieved" message="This request belongs to an entry that has already been voided. It remains in history and is excluded from active Cashbook totals. Open its saved document to see the recorded reason and actor." />}
    {cleanupProblem && <Notice title="Saved; phone cleanup needs attention" message="This exact request may appear again when you return. Resume it to retrieve the saved entry safely, then finish phone cleanup before recording another movement." />}
    <Entrance delay={200} style={{ gap: 8 }}>
      <Button label={`Open ${financeDocuments[result.type]}`} icon="file-text" onPress={() => router.replace({ pathname: '/finance-entry/[id]', params: { id: result.id } })} />
      <Button secondary label="Back to Cashbook" onPress={() => router.dismissTo('/cashbook')} />
    </Entrance>
  </Screen>;
  if (restoring) return <Screen topInset={false} contentStyle={listPage.page}><ScreenSkeleton /></Screen>;
  if (restoreError) return <Screen topInset={false} contentStyle={listPage.page}><Notice title="Saved entry needs attention" message={restoreError} retry={() => void restore()} /><Button secondary label="Review Cashbook" onPress={() => router.dismissTo('/cashbook')} /></Screen>;
  const current = pending ?? review;
  return <Screen key={current ? 'review' : 'edit'} topInset={false} contentStyle={listPage.page}>
    <Entrance>
      <TitleRow style={listPage.title} title={pending ? 'Resume financial entry' : review ? 'Review financial entry' : financeDocuments[type]} tip={current ? 'The current Dhaka time is added when you confirm. Retries keep that exact timestamp.' : type === 'OTHER_IN' ? 'This records other money received. To collect customer due, use Customer payments; this entry will not reduce customer due or create a sale.' : type === 'SUPPLIER_PAYMENT' ? 'This records money paid. It does not receive stock, update purchase quantities or calculate supplier payable.' : 'This records money out. Saved amounts are not edited or deleted; corrections require a separate authorized void.'} />
    </Entrance>
    {!canCreate && <Notice title="Recording access unavailable" message="Your account needs permission to record money in and money out. Any stored request is kept; resume with the same account after access is restored." />}
    {current ? <>
      <Entrance delay={60}><LinearGradient colors={[c.heroStart, c.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={listPage.heroCard}>
        <Text style={listPage.heroLabel}>{current.request.type === 'OTHER_IN' ? 'Money in' : 'Money out'}</Text>
        <Text adjustsFontSizeToFit numberOfLines={1} style={listPage.heroTotal}>{cashAmount(current.request.amount.toFixed(2))}</Text>
        <Text style={listPage.heroLabel}>{paymentMethod(current.request.method)}</Text>
      </LinearGradient></Entrance>
      <Entrance delay={110} style={[listPage.group, listPage.block, { gap: 2 }]}>
        <Text style={listPage.name}>{pending ? cashDate(current.request.occurredAt) : `Business date: ${draft.date}`}</Text>
        {!!current.request.expenseType && <Text style={styles.label}>Expense: {current.request.expenseType}</Text>}
        {!!current.request.supplierId && <Text style={styles.label}>Supplier: {current.supplierName || current.request.supplierId}</Text>}
        {!!current.request.purchaseId && <Text style={styles.label}>Purchase: {current.purchaseNumber || current.request.purchaseId}</Text>}
        {!!current.request.containerId && <Text style={styles.label}>Container: {current.containerNumber || current.request.containerId}</Text>}
        <Text style={styles.label}>Reference: {current.request.reference || 'Not recorded'}</Text>
        <Text style={styles.label}>Note: {current.request.note || 'Not recorded'}</Text>
      </Entrance>
      {pending && <InfoNote>{persisted ? 'Exact request stored on this phone. The store may already have saved this entry. Retry uses the same key, amount, links and timestamp to retrieve or finish it. Only the same signed-in account can resume it.' : 'Storage not yet confirmed. This request is held on this screen. It must be stored and read back successfully before anything is sent. Keep this screen open.'}</InfoNote>}
      <Entrance delay={160} style={{ gap: 8 }}>
        <Button label={pending ? 'Retry same entry' : 'Confirm & save entry'} loading={busy} disabled={!canCreate} onPress={() => void submit()} />
        {!pending && <Button secondary label="Back to edit" disabled={busy} onPress={() => { setReview(null); setError(''); }} />}
        {pending && <Button secondary label="Review saved Cashbook records" disabled={busy} onPress={() => router.push('/cashbook')} />}
      </Entrance>
    </> : canCreate && <>
      <Entrance delay={60} style={[listPage.group, listPage.fields]}>
        <View style={listPage.pair}>
          <View style={listPage.half}><Field label="Amount, ৳" placeholder="0.00" keyboardType="decimal-pad" value={draft.amount} onChangeText={amount => update({ amount })} maxLength={16} /></View>
          <View style={listPage.half}><Field label="Date, YYYY-MM-DD" value={draft.date} maxLength={10} onChangeText={date => update({ date })} /></View>
        </View>
        <View style={{ gap: 4 }}><Text style={styles.label}>Payment method</Text><Choices values={['Cash', 'Bank', 'Mobile banking', 'Other']} selected={paymentMethod(draft.method)} onSelect={v => update({ method: ({ Cash: 'CASH', Bank: 'BANK', 'Mobile banking': 'MOBILE_BANKING', Other: 'OTHER' } as Record<string, FinanceDraft['method']>)[v] })} /></View>
        {type === 'EXPENSE' && <View style={{ gap: 4 }}><Text style={styles.label}>Expense type</Text><Choices values={[...expenseTypes]} selected={draft.expenseType} onSelect={expenseType => update({ expenseType: expenseType as FinanceDraft['expenseType'] })} /></View>}
        <Field label="Reference (optional)" value={draft.reference} maxLength={200} onChangeText={reference => update({ reference })} />
        <Field label={type === 'EXPENSE' && draft.expenseType === 'Other' ? 'Note (required for Other)' : 'Note (optional)'} value={draft.note} maxLength={2000} onChangeText={note => update({ note })} multiline />
      </Entrance>
      {type === 'SUPPLIER_PAYMENT' && <SupplierLinks draft={draft} update={update} supplier={supplier} setSupplier={setSupplier} />}
      <Button label="Review entry" loading={busy} onPress={() => void prepare()} />
    </>}
    {!!error && <ErrorNote message={error} />}
  </Screen>;
}
function SupplierLinks({ draft, update, supplier, setSupplier }: { draft: FinanceDraft; update: (change: Partial<FinanceDraft>) => void; supplier: SupplierDetails | null; setSupplier: (supplier: SupplierDetails | null) => void }) {
  const { api } = useSession();
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [linkSearch, setLinkSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const picking = useRef(false);
  useEffect(() => { const timer = setTimeout(() => setQuery(search.trim()), 300); return () => clearTimeout(timer); }, [search]);
  const rows = useLoad(useCallback(() => api.suppliers(query), [api, query]));
  // A row from an earlier search must never be tappable while the new one loads.
  const supplierRows = query === search.trim() ? rows.data : undefined;
  async function choose(id: string) {
    if (picking.current) return;
    picking.current = true; setBusy(true); setError('');
    try { const details = await api.supplier(id); if (details.archivedAt) throw new Error('This supplier is archived. Choose an active supplier.'); setSupplier(details); update({ supplierId: details.id, purchaseId: '', containerId: '' }); setLinkSearch(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load supplier.'); }
    finally { picking.current = false; setBusy(false); }
  }
  const term = linkSearch.trim().toLowerCase();
  const purchases = (supplier?.purchaseHistory ?? []).filter(p => p.status !== 'CANCELLED' && p.purchaseNumber.toLowerCase().includes(term));
  const selectedPurchase = supplier?.purchaseHistory.find(p => p.id === draft.purchaseId);
  const containers = (supplier?.shipments ?? []).filter(row => (!selectedPurchase || row.id === selectedPurchase.containerId) && row.containerNumber.toLowerCase().includes(term));
  return <View style={{ gap: 6 }}>
    <TitleRow title="Supplier & links" tip="Supplier is required; receipt and container are optional. Availability is checked before review and save." />
    <View style={[listPage.group, listPage.fields]}>
    {supplier && draft.supplierId === supplier.id ? <>
      <View style={[styles.row, { gap: 10 }]}>
        <Initial name={supplier.name} />
        <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={listPage.name}>{supplier.name}</Text><Text numberOfLines={1} style={styles.label}>{supplier.phone || 'No phone recorded'}</Text></View>
        <Pressable accessibilityRole="button" accessibilityLabel="Change supplier" onPress={() => { setSupplier(null); update({ supplierId: '', purchaseId: '', containerId: '' }); }} style={({ pressed }) => [listPage.link, pressed && { opacity: 0.6 }]}><Text style={listPage.linkText}>Change</Text></Pressable>
      </View>
      <Field icon="search" label="Find purchase or container link" placeholder="Find purchase or container" value={linkSearch} onChangeText={setLinkSearch} maxLength={200} />
      <View style={{ gap: 4 }}>
        <Text style={styles.label}>Purchase</Text>
        <LinkOption label="No purchase link" selected={!draft.purchaseId} onPress={() => update({ purchaseId: '' })} />
        {purchases.slice(0, 8).map(p => <LinkOption key={p.id} label={`${p.purchaseNumber}, ${p.containerNumber}`} selected={p.id === draft.purchaseId} onPress={() => update({ purchaseId: p.id, containerId: '' })} />)}
        {purchases.length > 8 && <Text style={styles.label}>Showing 8 of {purchases.length}. Search to narrow.</Text>}
      </View>
      <View style={{ gap: 4 }}>
        <Text style={styles.label}>Container</Text>
        <LinkOption label="No container link" selected={!draft.containerId} onPress={() => update({ containerId: '' })} />
        {containers.slice(0, 8).map(row => <LinkOption key={row.id} label={row.containerNumber} selected={row.id === draft.containerId} onPress={() => update({ containerId: row.id })} />)}
        {containers.length > 8 && <Text style={styles.label}>Showing 8 of {containers.length}. Search to narrow.</Text>}
      </View>
    </> : <>
      <Field icon="search" label="Find active supplier" placeholder="Find supplier by name or phone" value={search} onChangeText={setSearch} maxLength={200} />
      {rows.error ? <Notice message={rows.error} retry={rows.retry} /> : !supplierRows ? <Skeleton width="60%" height={13} /> : <View>
        {supplierRows.slice(0, 8).map((row, index) => <Pressable key={row.id} accessibilityRole="button" accessibilityLabel={`Choose ${row.name}`} disabled={busy} onPress={() => void choose(row.id)} style={({ pressed }) => [f.choice, index > 0 && listPage.divider, (pressed || busy) && { opacity: 0.6 }]}>
          <Initial name={row.name} />
          <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={listPage.name}>{row.name}</Text><Text numberOfLines={1} style={styles.label}>{row.phone || 'No phone recorded'}</Text></View>
        </Pressable>)}
        {supplierRows.length > 8 && <Text style={styles.label}>Showing 8 of {supplierRows.length}. Search to narrow.</Text>}
      </View>}
      {busy && <Skeleton width="50%" height={13} />}
    </>}
    {!!error && <ErrorNote message={error} />}
    </View>
  </View>;
}
function LinkOption({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [f.option, pressed && { backgroundColor: c.raised }]}>
    <Feather accessible={false} name={selected ? 'check-circle' : 'circle'} size={17} color={selected ? c.accent : c.muted} />
    <Text numberOfLines={1} style={[f.optionText, selected && { color: c.accent, fontWeight: '600' }]}>{label}</Text>
  </Pressable>;
}
const f = StyleSheet.create({
  typeRow: { minHeight: 56, backgroundColor: 'transparent' },
  bigAmount: { color: c.text, fontSize: 26, lineHeight: 34, fontWeight: '700', letterSpacing: -0.5, marginTop: 4, fontVariant: ['tabular-nums'] },
  choice: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  option: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 8 },
  optionText: { flex: 1, color: c.text, fontSize: 13, lineHeight: 19 },
});
