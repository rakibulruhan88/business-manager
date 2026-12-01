import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Keyboard, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { LinearGradient } from 'expo-linear-gradient';
import { hasPermission, type FinanceEntryDetail } from '@versity/contracts';
import { useSession } from '../auth/session';
import { ErrorNote, InfoNote, ScreenSkeleton, TitleRow, listPage } from '../components/list-page';
import { Entrance } from '../components/motion';
import { Text } from '../components/text';
import { Button, Field, Notice, Screen, styles } from '../components/ui';
import { cashAmount, cashDate } from '../lib/cashbook-display';
import { financeDocuments } from '../lib/finance-draft';
import { confirmFinanceVoid, manualEntry, reviewFinanceVoid, type VoidReview } from '../lib/finance-void';
import { paymentMethod } from '../lib/sales-display';
import { colors as c } from '../theme';

export function VoidFinanceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useSession();
  if (!user || !id || !hasPermission(user, 'finance.view')) return <Screen topInset={false}><Notice title="Entry unavailable" message="Check the entry reference and your Cashbook access." /></Screen>;
  return <VoidForm key={`${user.id}-${id}`} id={id} />;
}
function VoidForm({ id }: { id: string }) {
  const { api, user } = useSession();
  const canVoid = hasPermission(user, 'finance.void');
  const working = useRef(false);
  const uncertainty = useRef(false);
  const [entry, setEntry] = useState<FinanceEntryDetail | null>(null);
  const [reason, setReason] = useState('');
  const [review, setReview] = useState<VoidReview | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [uncertain, setUncertain] = useState(false);
  const [checkedActive, setCheckedActive] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    if (working.current) return;
    working.current = true; setBusy(true); setError('');
    try {
      const saved = manualEntry(await api.financeEntry(id), id);
      setEntry(saved); setReview(null); setMessage('');
      setCheckedActive(uncertainty.current && !saved.voidedAt);
      uncertainty.current = false; setUncertain(false);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not check the saved entry.'); }
    finally { working.current = false; setBusy(false); setLoading(false); }
  }, [api, id]);
  useEffect(() => { void refresh(); }, [refresh]);
  usePreventRemove((busy || !!reason || !!review || uncertain) && !entry?.voidedAt, ({ repeat }) => {
    if (working.current) { Alert.alert('Checking or voiding entry', 'Wait for the result before leaving.'); return; }
    Alert.alert(uncertain ? 'Check this entry later?' : 'Discard unsaved reason?', uncertain
      ? 'The void may already be saved. Reopen this same entry and check its current state before trying again. Your reason draft is not stored after leaving.'
      : 'Your unsaved reason and review will be removed.', [
      { text: 'Stay', style: 'cancel' }, { text: 'Leave', onPress: () => repeat() },
    ]);
  });
  function prepare() {
    if (!entry || working.current || uncertain || !canVoid) return;
    Keyboard.dismiss(); setError(''); setMessage('');
    try { setReview(reviewFinanceVoid(entry, reason)); }
    catch (e) { setError(e instanceof Error ? e.message : 'Check the reason and entry.'); }
  }
  async function confirm() {
    if (working.current || !review || uncertain || !canVoid) return;
    working.current = true; setBusy(true); setError(''); setMessage('');
    try {
      const outcome = await confirmFinanceVoid(review, key => api.financeEntry(key), (key, note) => api.voidFinanceEntry(key, note));
      if (outcome.status === 'voided') {
        setEntry(outcome.entry); setReview(null); uncertainty.current = false; setUncertain(false);
      } else if (outcome.status === 'changed') {
        setEntry(outcome.entry); setReview(null); setMessage('The saved details changed. Review the updated entry and reason before confirming again.');
      } else {
        if (outcome.entry) setEntry(outcome.entry);
        uncertainty.current = true; setUncertain(true);
        setError(outcome.error instanceof Error ? outcome.error.message : 'The void could not be confirmed.');
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not check the entry. Nothing was sent from this confirmation.'); }
    finally { working.current = false; setBusy(false); }
  }
  if (loading) return <Screen topInset={false} contentStyle={listPage.page}><ScreenSkeleton /></Screen>;
  if (!entry) return <Screen topInset={false} contentStyle={listPage.page}><Notice title="Entry unavailable" message={error || 'Could not read this manual financial entry.'} retry={() => void refresh()} /></Screen>;
  const shown = review?.entry ?? entry;
  const voided = !!entry.voidedAt;
  return <Screen key={voided ? 'voided' : uncertain ? 'uncertain' : review ? 'review' : 'reason'} topInset={false} contentStyle={listPage.page}>
    <Entrance>
      <Text accessibilityRole="header" style={listPage.title}>{voided ? 'Entry is voided' : uncertain ? 'Check void status' : review ? 'Review void' : 'Void financial entry'}</Text>
      <Text style={styles.label}>{financeDocuments[shown.type]}</Text>
    </Entrance>
    <Entrance delay={60}><LinearGradient colors={[c.heroStart, c.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={listPage.heroCard}>
      <Text style={listPage.heroLabel}>{voided ? 'Historical amount, excluded from totals' : uncertain ? 'Last viewed amount, status not confirmed' : shown.direction === 'IN' ? 'Money in' : 'Money out'}</Text>
      <Text selectable adjustsFontSizeToFit numberOfLines={1} style={listPage.heroTotal}>{cashAmount(shown.amount)}</Text>
      <Text style={listPage.heroLabel}>{cashDate(shown.occurredAt)}, {paymentMethod(shown.method)}</Text>
      <Text selectable style={listPage.heroLabel}>Entry ID: {shown.id}</Text>
    </LinearGradient></Entrance>
    <Entrance delay={110} style={[listPage.group, listPage.block, { gap: 2 }]}>
      <Text style={styles.label}>Prepared by: {shown.creatorName || 'Not recorded'}</Text>
      {!!shown.expenseType && <Text style={styles.label}>Expense: {shown.expenseType}</Text>}
      {!!shown.supplierId && <Text style={styles.label}>Supplier: {shown.supplierName || shown.supplierId}</Text>}
      {!!shown.purchaseId && <Text style={styles.label}>Purchase: {shown.purchaseNumber || shown.purchaseId}</Text>}
      {!!shown.containerId && <Text style={styles.label}>Container: {shown.containerNumber || shown.containerId}</Text>}
      <Text style={styles.label}>Reference: {shown.reference || 'Not recorded'}</Text>
      <Text style={styles.label}>Original note: {shown.note || 'Not recorded'}</Text>
    </Entrance>
    {voided ? <>
      <View style={[listPage.group, listPage.block, { gap: 2 }]}><Text style={[listPage.name, { color: c.danger }]}>Voided: {cashDate(entry.voidedAt!)}</Text><Text style={styles.label}>By: {entry.voiderName || 'Not recorded'}</Text><Text style={styles.label}>Saved reason: {entry.voidReason || 'Not recorded'}</Text></View>
      <Button label="Open saved document" onPress={() => router.replace({ pathname: '/finance-entry/[id]', params: { id } })} />
      <Button secondary label="Back to Cashbook" onPress={() => router.dismissTo('/cashbook')} />
    </> : uncertain ? <>
      <Notice title="The result is not confirmed" message="The void may already have been saved. No request will be sent again automatically. Check the saved state first. An Active result does not prove the earlier request failed." />
      <Button label="Check saved entry status" loading={busy} onPress={() => void refresh()} />
      <Button secondary label="Open saved document" disabled={busy} onPress={() => router.push({ pathname: '/finance-entry/[id]', params: { id } })} />
    </> : <>
      {checkedActive && <Notice title="Latest check: Active" message="The earlier request may still complete. Review the entry and reason again before making another explicit confirmation." />}
      {!!message && <Notice title="Review updated details" message={message} />}
      <InfoNote>Voiding keeps this entry in history and excludes its amount from active Cashbook totals. It does not refund money or change stock, purchases, customer due or Sales.</InfoNote>
      {!canVoid && <Notice title="Void access unavailable" message="Your account needs permission to void financial entries. You can still check the saved state." />}
      {review ? <>
        <View style={[listPage.group, listPage.block, { borderWidth: 1, borderColor: c.danger }]}><TitleRow title="Reason to save" tip="Confirm only if this is the intended entry. The store checks its current state before voiding." /><Text style={listPage.name}>{review.reason}</Text></View>
        <Button icon="slash" label="Confirm void" disabled={!canVoid} loading={busy} onPress={() => void confirm()} />
        <Button secondary label="Back to edit reason" disabled={busy} onPress={() => { setReview(null); setError(''); }} />
      </> : <>
        <View style={[listPage.group, listPage.fields]}>
          <Field label="Reason for voiding (required)" placeholder="Explain why this entry needs to be voided" value={reason} maxLength={2000} multiline editable={canVoid && !busy} onChangeText={value => { setReason(value); setError(''); }} />
        </View>
        <Button label="Review void" disabled={!canVoid} loading={busy} onPress={prepare} />
        <Button secondary label="Refresh saved entry" disabled={busy} onPress={() => void refresh()} />
      </>}
    </>}
    {!!error && <ErrorNote message={error} />}
  </Screen>;
}
