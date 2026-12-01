import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Keyboard, Pressable, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { router, useLocalSearchParams } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import * as SecureStore from 'expo-secure-store';
import { uuid } from 'expo-modules-core';
import { LinearGradient } from 'expo-linear-gradient';
import { hasPermission, saleMoneyCents, type PaymentContext, type PaymentReceipt, type ReceivePaymentRequest } from '@versity/contracts';
import { useSession } from '../auth/session';
import { ErrorNote, InfoNote, ScreenSkeleton, SuccessHead, TitleRow, listPage } from '../components/list-page';
import { Entrance } from '../components/motion';
import { Text } from '../components/text';
import { Button, Field, Notice, Screen, styles } from '../components/ui';
import { ApiError, apiStorageScope } from '../lib/api';
import { dueSources, paymentPlan, paymentRequest, withManualTotal, type PaymentDraft } from '../lib/payment-draft';
import { paymentStore } from '../lib/pending-payment';
import { paymentMethod, saleDate } from '../lib/sales-display';
import { useLoad } from '../lib/use-load';
import { Amount, Choices, Pager } from './customers';
import { colors as c, money } from '../theme';

export function ReceivePaymentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useSession();
  if (!id || !hasPermission(user, 'payments.receive')) return <Screen topInset={false}><Notice title="Payment receiving unavailable" message="Check the customer reference and your payment permission." /></Screen>;
  return <PaymentForm key={`${user!.id}-${id}`} id={id} ownerId={user!.id} />;
}
function PaymentForm({ id, ownerId }: { id: string; ownerId: string }) {
  const { api } = useSession();
  const store = useMemo(() => paymentStore(SecureStore, ownerId, id, apiStorageScope), [ownerId, id]);
  const saving = useRef(false);
  const [restoring, setRestoring] = useState(true);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [pending, setPending] = useState<ReceivePaymentRequest | null>(null);
  const [persisted, setPersisted] = useState(false);
  const [review, setReview] = useState<{ context: PaymentContext; request: ReceivePaymentRequest } | null>(null);
  const [result, setResult] = useState<PaymentReceipt | null>(null);
  const [draft, setDraft] = useState<PaymentDraft>(() => ({ amount: '', date: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()), mode: 'AUTO', method: 'CASH', reference: '', notes: '', manual: {} }));
  const [sourcePage, setSourcePage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cleanupProblem, setCleanupProblem] = useState(false);
  const context = useLoad(useCallback(() => api.paymentContext(id), [api, id]), { keepData: true });
  const restore = useCallback(async () => {
    setRestoring(true); setRestoreError(null);
    try { const saved = await store.read(); setPending(saved?.request ?? null); setPersisted(!!saved); }
    catch (e) { setRestoreError(e instanceof Error ? e.message : 'Could not read the saved payment.'); }
    finally { setRestoring(false); }
  }, [store]);
  useEffect(() => { void restore(); }, [restore]);
  usePreventRemove((!!draft.amount || Object.values(draft.manual).some(value => !!value.trim()) || !!review || !!pending || busy) && !result, ({ repeat }) => {
    if (saving.current) { Alert.alert('Saving payment', 'Wait for the result before leaving.'); return; }
    Alert.alert(pending ? 'Keep payment for later?' : 'Discard unsaved payment?', pending
      ? persisted ? 'The exact payment is stored on this phone. Return to this customer with the same account to resume it. Check receipts before collecting more money.' : 'Storage has not been confirmed. Leaving may remove this request. Review customer receipts before collecting more money.'
      : 'The amount and allocation choices will be removed.', [
      { text: 'Stay', style: 'cancel' }, { text: pending ? persisted ? 'Leave & keep' : 'Leave' : 'Discard', style: pending ? 'default' : 'destructive', onPress: () => repeat() },
    ]);
  });
  function update(change: Partial<PaymentDraft>) { setDraft(current => ({ ...current, ...change })); setError(null); }
  function prepare() {
    if (!context.data) return;
    Keyboard.dismiss(); setError(null);
    try { setReview({ context: context.data, request: paymentRequest(context.data, withManualTotal(context.data, draft), uuid.v4()) }); }
    catch (e) { setError(e instanceof Error ? e.message : 'Check the payment details.'); }
  }
  async function submit() {
    const input = pending ?? review?.request;
    if (saving.current || !input || result || restoring || restoreError) return;
    saving.current = true; setBusy(true); setError(null);
    // Lock edits even if local persistence fails after partially writing a manifest.
    setPending(input);
    let sent = false;
    try {
      await store.save(input);
      setPersisted(true);
      sent = true;
      const receipt = await api.receivePayment(id, input);
      setResult(receipt);
      try { await store.clear(); setPending(null); setPersisted(false); } catch { setCleanupProblem(true); }
    } catch (e) {
      if (sent && e instanceof ApiError && [400, 404, 409].includes(e.status)) {
        try { await store.clear(); setPending(null); setPersisted(false); setReview(null); context.retry(); }
        catch { setError('Could not clear the rejected request from this phone. Keep the same payment and retry after reviewing receipts.'); return; }
        setError(`${e.message} Your entered amounts are kept. Refresh the account, check allocations and review again.`);
      } else setError(sent ? 'Could not confirm the payment. The exact request is kept. Retry this same payment to retrieve or finish its saved receipt; no new payment reference will be created.' : `No payment was sent. ${e instanceof Error ? e.message : 'Could not store the request safely.'}`);
    } finally { saving.current = false; setBusy(false); }
  }
  const entry = context.data ? withManualTotal(context.data, draft) : draft;
  let plan: ReturnType<typeof paymentPlan> | null = null;
  try { if (context.data) plan = paymentPlan(context.data, entry); } catch { /* Do not label incomplete allocation as valid. */ }
  const reviewing = pending ?? review?.request;
  const sourceRows = context.data ? dueSources(context.data) : [];
  if (result) return <Screen topInset={false} contentStyle={listPage.page}>
    <SuccessHead title="Payment saved" subtitle={result.receiptNumber}><Text style={p.bigAmount}>{money(result.totalAmount)}</Text></SuccessHead>
    <Entrance delay={160} style={[listPage.group, listPage.block]}><Amount label="Due after payment" value={result.outstandingAfter} /></Entrance>
    {cleanupProblem && <Notice title="Receipt saved; phone cleanup pending" message="Reopening this customer may restore this same request. Retry it to retrieve this receipt safely; check receipts before collecting another payment." />}
    <Entrance delay={220} style={{ gap: 8 }}>
      <Button icon="file-text" label="Open saved receipt" onPress={() => router.replace({ pathname: '/receipt/[customerId]/[receiptId]', params: { customerId: id, receiptId: result.id } })} />
      <Button secondary label="Back to payments" onPress={() => router.dismissTo('/payments')} />
    </Entrance>
  </Screen>;
  if (restoring) return <Screen topInset={false} contentStyle={listPage.page}><ScreenSkeleton /></Screen>;
  if (restoreError) return <Screen topInset={false} contentStyle={listPage.page}><Notice title="Saved payment needs attention" message={restoreError} retry={() => void restore()} /><Button secondary label="Review receipts" onPress={() => router.push('/payments')} /></Screen>;
  return <Screen key={reviewing ? 'review' : 'entry'} topInset={false} contentStyle={listPage.page}>
    {reviewing ? <>
      <Entrance><LinearGradient colors={[c.heroStart, c.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={listPage.heroCard}>
        <Text accessibilityRole="header" numberOfLines={1} style={p.heroName}>{pending ? 'Resume saved payment' : 'Review payment'}, {context.data?.customerName || 'Customer account'}</Text>
        <Text style={[listPage.heroLabel, { marginTop: 8 }]}>Payment to receive</Text>
        <Text adjustsFontSizeToFit numberOfLines={1} style={listPage.heroTotal}>{money(reviewing.amount)}</Text>
        <View style={listPage.heroPanel}>
          <View style={listPage.half}><Text style={listPage.heroLabel}>Reviewed due before</Text><Text adjustsFontSizeToFit numberOfLines={1} style={listPage.heroValue}>{money(reviewing.expectedOutstanding)}</Text></View>
          <View style={listPage.half}><Text style={listPage.heroLabel}>Estimated due after</Text><Text adjustsFontSizeToFit numberOfLines={1} style={listPage.heroValue}>{money(Number(saleMoneyCents(reviewing.expectedOutstanding) - saleMoneyCents(reviewing.amount)) / 100)}</Text></View>
        </View>
      </LinearGradient></Entrance>
      <Entrance delay={80} style={[listPage.group, listPage.block, { gap: 2 }]}>
        <Text style={listPage.name}>{saleDate(reviewing.paidAt)}, {paymentMethod(reviewing.method || 'CASH')}</Text>
        <Text style={styles.label}>{reviewing.allocationMode === 'AUTO' ? 'Pay old due first' : 'Chosen invoices & Opening Due'}</Text>
        {reviewing.reference && <Text style={styles.label}>Reference: {reviewing.reference}</Text>}
        {reviewing.notes && <Text style={styles.label}>{reviewing.notes}</Text>}
      </Entrance>
      {pending ? <Entrance delay={120}><InfoNote>{persisted ? 'This payment may already have been saved. Retry uses the same details and reference, so the store returns the original receipt if it was saved. Only the same signed-in account can resume it.' : 'Phone storage is not confirmed. The exact request is held on this screen. Retry must store it safely before sending. Keep this screen open until storage succeeds.'}</InfoNote></Entrance> : review && <Entrance delay={120} style={{ gap: 6 }}>
        <Text accessibilityRole="header" style={listPage.section}>Paid against</Text>
        <View style={listPage.group}>{paymentPlan(review.context, withManualTotal(review.context, draft)).rows.filter(row => row.amount > 0).map((row, index) => <View key={`${row.source.sourceKind}-${row.source.id}`} style={[listPage.block, index > 0 && listPage.divider]}><Text style={listPage.name}>{row.source.sourceKind === 'OPENING' ? 'Opening Due' : row.source.invoiceNumber || 'Invoice'}</Text><Amount label="Pay now" value={row.amount} /><Amount label="Due left" value={row.remainingDue} /></View>)}</View>
      </Entrance>}
      {pending?.allocationMode === 'MANUAL' && <View style={listPage.group}>{pending.allocations?.map((row, index) => <View key={index} style={[listPage.block, index > 0 && listPage.divider]}><Text style={listPage.name}>{row.openingBalanceId ? 'Opening Due' : 'Selected invoice'}, {index + 1}</Text><Amount label="Pay now" value={row.amount} /><Amount label="Reviewed due" value={row.expectedDue} /></View>)}</View>}
      <Entrance delay={180} style={{ gap: 8 }}>
        <Button label={pending ? 'Retry same payment' : 'Confirm & receive payment'} loading={busy} onPress={() => void submit()} />
        {!pending && <Button secondary label="Back to edit" disabled={busy} onPress={() => setReview(null)} />}
        {pending && <Button secondary label="Review customer receipts" disabled={busy} onPress={() => router.push({ pathname: '/customer/[id]', params: { id } })} />}
      </Entrance>
    </> : context.error ? <Notice message={context.error} retry={context.retry} /> : !context.data ? <ScreenSkeleton /> : <>
      <Entrance><LinearGradient colors={[c.heroStart, c.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={listPage.heroCard}>
        <View style={[styles.row, { gap: 8 }]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text accessibilityRole="header" numberOfLines={1} style={p.heroName}>{context.data.customerName || 'Customer account'}</Text>
            <Text numberOfLines={1} style={listPage.heroLabel}>{context.data.customerPhone || 'No phone recorded'}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Refresh account balance" hitSlop={6} onPress={context.retry} style={({ pressed }) => [p.refresh, pressed && { opacity: 0.7 }]}><Feather accessible={false} name="refresh-cw" size={15} color={c.onPrimary} /></Pressable>
        </View>
        <Text style={[listPage.heroLabel, { marginTop: 8 }]}>Current total due</Text>
        <Text adjustsFontSizeToFit numberOfLines={1} style={listPage.heroTotal}>{money(context.data.outstanding)}</Text>
      </LinearGradient></Entrance>
      {context.data.outstanding <= 0 ? <Notice title="No due to collect" message="This customer has no outstanding balance. Customer credit and advance payments are not supported." /> : <>
        <Entrance delay={80} style={listPage.group}><View style={listPage.fields}>
          {draft.mode === 'AUTO' && <View style={{ gap: 2 }}>
            <Field label="Payment amount" placeholder="0.00" keyboardType="decimal-pad" value={draft.amount} onChangeText={amount => update({ amount })} />
            <Pressable accessibilityRole="button" accessibilityLabel={`Set payment amount to the full due, ${money(context.data.outstanding)}`} onPress={() => update({ amount: String(context.data!.outstanding) })} style={({ pressed }) => [listPage.link, { alignSelf: 'flex-end' }, pressed && { opacity: 0.6 }]}><Feather accessible={false} name="check" size={14} color={c.accent} /><Text style={listPage.linkText}>Pay full due</Text></Pressable>
          </View>}
          <View style={{ gap: 4 }}><Text style={styles.label}>Payment method</Text><Choices values={['Cash', 'Bank', 'Mobile banking', 'Other']} selected={paymentMethod(draft.method)} onSelect={method => update({ method: ({ Cash: 'CASH', Bank: 'BANK', 'Mobile banking': 'MOBILE_BANKING', Other: 'OTHER' } as Record<string, PaymentDraft['method']>)[method] })} /></View>
          <View style={listPage.pair}>
            <View style={listPage.half}><Field label="Date, YYYY-MM-DD" value={draft.date} onChangeText={date => update({ date })} /></View>
            <View style={listPage.half}><Field label="Reference (optional)" maxLength={200} value={draft.reference} onChangeText={reference => update({ reference })} /></View>
          </View>
          <Field label="Notes (optional)" maxLength={2000} value={draft.notes} onChangeText={notes => update({ notes })} multiline />
        </View></Entrance>
        <Entrance delay={140} style={{ gap: 6 }}>
          <TitleRow title="Pay against" tip="Pay old due first applies money in the store’s oldest-due order, including Opening Due. The date records when payment was received, and balances are checked at posting time. This payment settles due and does not create a sale or change stock." />
          <Choices values={['Pay old due first', 'Choose invoices']} selected={draft.mode === 'AUTO' ? 'Pay old due first' : 'Choose invoices'} onSelect={value => update({ mode: value === 'Pay old due first' ? 'AUTO' : 'MANUAL' })} />
          {draft.mode === 'MANUAL' && <Text style={styles.label}>Enter how much to pay on each invoice.</Text>}
          <View style={listPage.group}>{sourceRows.slice((sourcePage - 1) * 20, sourcePage * 20).map((source, index) => <View key={`${source.sourceKind}-${source.id}`} style={[listPage.block, index > 0 && listPage.divider]}>
            <View style={[styles.row, { gap: 8 }]}>
              <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={listPage.name}>{source.sourceKind === 'OPENING' ? 'Opening Due' : source.invoiceNumber || 'Invoice'}</Text><Text numberOfLines={1} style={styles.label}>{saleDate(source.soldAt)}</Text></View>
              <View style={{ alignItems: 'flex-end', maxWidth: '45%' }}><Text numberOfLines={1} style={listPage.amount}>{money(source.dueAmount)}</Text><Text style={styles.label}>Due</Text></View>
            </View>
            {draft.mode === 'MANUAL' ? <Field label="Pay now" keyboardType="decimal-pad" placeholder="0.00" value={draft.manual[source.id] || ''} onChangeText={amount => update({ manual: { ...draft.manual, [source.id]: amount } })} /> : plan && <Amount label="Pay now, estimate" value={plan.rows.find(row => row.source.id === source.id)?.amount ?? 0} />}
          </View>)}</View>
          {sourceRows.length > 20 && <Pager page={sourcePage} total={sourceRows.length} pageSize={20} onChange={setSourcePage} />}
        </Entrance>
        {plan && <Entrance delay={200} style={[listPage.group, listPage.block]}><Amount label={draft.mode === 'MANUAL' ? 'Total payment' : 'Payment amount'} value={plan.amount} /><Amount label="Estimated due after" value={plan.outstandingAfter} /></Entrance>}
        <Button label="Review payment" onPress={prepare} />
      </>}
    </>}
    {error && <ErrorNote message={error} />}
  </Screen>;
}
const p = StyleSheet.create({
  heroName: { color: c.onPrimary, fontSize: 15, lineHeight: 21, fontWeight: '700' },
  refresh: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: c.heroPanel },
  bigAmount: { color: c.text, fontSize: 26, lineHeight: 34, fontWeight: '700', letterSpacing: -0.5, marginTop: 4, fontVariant: ['tabular-nums'] },
});
