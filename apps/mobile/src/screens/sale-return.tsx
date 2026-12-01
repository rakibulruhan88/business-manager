import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Animated, Keyboard, Pressable, StyleSheet, Switch, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { router, useLocalSearchParams } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { uuid } from 'expo-modules-core';
import { hasPermission, saleReturnModeLabels, type CreateSaleReturnRequest, type SaleInvoice, type SaleReturnPaymentMethod, type SaleReturnRefundMode, type SaleReturnSummary } from '@versity/contracts';
import { useSession } from '../auth/session';
import { Chip, ErrorNote, ScreenSkeleton, SuccessHead, TitleRow, listPage } from '../components/list-page';
import { Entrance, usePressMotion } from '../components/motion';
import { Text } from '../components/text';
import { Button, Field, Notice, Screen, styles } from '../components/ui';
import { ApiError } from '../lib/api';
import { canTakeReturn, returnPreview, returnRequest, returnableQuantity, type ReturnPicks } from '../lib/sale-return-draft';
import { documentAmount, paymentMethod } from '../lib/sales-display';
import { colors as c, radius } from '../theme';

const modes: SaleReturnRefundMode[] = ['DUE_THEN_CASH', 'CASH', 'DUE_ONLY'];
const methods: SaleReturnPaymentMethod[] = ['CASH', 'BANK', 'MOBILE_BANKING', 'OTHER'];
const modeTip = 'Reduce due, refund the rest: lowers what the customer owes on this invoice first, then gives back any extra as cash. Refund in cash: gives the money back now, up to what was paid. Reduce due only: never pays out; the return cannot be worth more than the invoice due.';

export function SaleReturnScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useSession();
  if (!id || !hasPermission(user, 'sales.return')) return <Screen topInset={false}><Notice title="Returns unavailable" message="Your account needs permission to take customer returns." /></Screen>;
  return <ReturnForm key={id} id={id} />;
}
function ReturnForm({ id }: { id: string }) {
  const { api } = useSession();
  const working = useRef(false);
  const key = useRef<string | null>(null);
  const [invoice, setInvoice] = useState<SaleInvoice | null>(null);
  const [picks, setPicks] = useState<ReturnPicks>({});
  const [mode, setMode] = useState<SaleReturnRefundMode>('DUE_THEN_CASH');
  const [method, setMethod] = useState<SaleReturnPaymentMethod>('CASH');
  const [reason, setReason] = useState('');
  const [review, setReview] = useState<CreateSaleReturnRequest | null>(null);
  const [saved, setSaved] = useState<SaleReturnSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    working.current = true; setBusy(true); setError('');
    try { setInvoice(await api.invoice(id)); setPicks({}); setReview(null); key.current = null; }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load this invoice.'); }
    finally { working.current = false; setBusy(false); setLoading(false); }
  }, [api, id]);
  useEffect(() => { void load(); }, [load]);
  const chosen = Object.values(picks).some(pick => pick.quantity > 0);
  usePreventRemove(!saved && (busy || chosen || !!reason || uncertain), ({ repeat }) => {
    if (working.current) { Alert.alert('Saving return', 'Wait for the result before leaving.'); return; }
    Alert.alert(uncertain ? 'Leave without checking?' : 'Discard this return?', uncertain
      ? 'The return may already be saved. Open the invoice and check its returns before trying again.'
      : 'The items and reason you chose will be removed.', [{ text: 'Stay', style: 'cancel' }, { text: 'Leave', style: 'destructive', onPress: () => repeat() }]);
  });
  function pick(lineId: string, change: Partial<{ quantity: number; restock: boolean }>) {
    setPicks(current => ({ ...current, [lineId]: { quantity: current[lineId]?.quantity ?? 0, restock: current[lineId]?.restock ?? true, ...change } }));
    setError(''); setReview(null); key.current = null;
  }
  let preview: ReturnType<typeof returnPreview> | null = null, previewError = '';
  if (invoice && chosen) { try { preview = returnPreview(invoice, picks, mode); } catch (e) { previewError = e instanceof Error ? e.message : 'Check the return.'; } }
  function prepare() {
    if (!invoice || working.current) return;
    Keyboard.dismiss(); setError('');
    // One key per reviewed return: resending it can never save the return twice.
    key.current = key.current ?? uuid.v4();
    try { setReview(returnRequest(invoice, picks, mode, method, reason, key.current)); }
    catch (e) { setError(e instanceof Error ? e.message : 'Check the return.'); }
  }
  async function confirm() {
    if (working.current || !review) return;
    working.current = true; setBusy(true); setError('');
    try { setSaved(await api.createSaleReturn(id, review)); setUncertain(false); }
    catch (e) {
      const definite = e instanceof ApiError && e.status < 500;
      setUncertain(!definite);
      setError(definite ? (e as ApiError).message : 'The result is not confirmed. Sending again is safe: the same return can only be saved once.');
      if (definite && (e as ApiError).status === 409) { setReview(null); key.current = null; void load(); }
    } finally { working.current = false; setBusy(false); }
  }
  if (loading) return <Screen topInset={false} contentStyle={listPage.page}><ScreenSkeleton /></Screen>;
  if (!invoice) return <Screen topInset={false} contentStyle={listPage.page}><Notice title="Invoice unavailable" message={error || 'Could not read this invoice.'} retry={() => void load()} /></Screen>;
  const amount = (value: number) => documentAmount(value, invoice.settings.currencySymbol);
  if (saved) return <Screen topInset={false} contentStyle={listPage.page}>
    <SuccessHead title="Return saved" subtitle={`${saved.returnNumber} · ${invoice.invoiceNumber}`} />
    <Entrance delay={80} style={[listPage.group, listPage.block]}>
      <Row label="Returned value" value={amount(saved.totalAmount)} strong />
      <Row label="Due reduced" value={amount(saved.dueReduced)} />
      <Row label={`Refunded${saved.refundMethod ? `, ${paymentMethod(saved.refundMethod)}` : ''}`} value={amount(saved.cashRefunded)} />
    </Entrance>
    {saved.cashRefunded > 0 && <Notice title="Give the money back" message={`Pay ${amount(saved.cashRefunded)} to the customer. It is recorded in the Cashbook as a Sale Refund.`} />}
    <Button label="Open invoice" onPress={() => router.back()} />
  </Screen>;
  if (!canTakeReturn(invoice)) return <Screen topInset={false} contentStyle={listPage.page}><Notice title="Nothing to return" message={invoice.status !== 'COMPLETED' ? 'Only completed invoices can take a return.' : 'Every item on this invoice has already been returned.'} /></Screen>;
  if (review && preview) return <Screen key="review" topInset={false} contentStyle={listPage.page}>
    <Entrance><TitleRow style={listPage.title} title="Review return" tip="The store checks the invoice again before saving. Stock goes back only for items not marked damaged." /></Entrance>
    <Entrance delay={60} style={listPage.group}>{invoice.lines.filter(line => (picks[line.id]?.quantity ?? 0) > 0).map((line, index) => <View key={line.id} style={[listPage.row, index > 0 && listPage.divider]}>
      <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={listPage.name}>{line.itemName || line.itemCode}</Text><Text style={styles.label}>{picks[line.id].quantity} of {line.quantity}, {picks[line.id].restock ? 'back to stock' : 'damaged, not restocked'}</Text></View>
      <Text style={listPage.amount}>{amount(preview!.lines[invoice.lines.indexOf(line)])}</Text>
    </View>)}</Entrance>
    <Entrance delay={110} style={[listPage.group, listPage.block]}>
      <Row label="Returned value" value={amount(preview.amount)} strong />
      <Row label="Due reduced" value={amount(preview.dueReduced)} />
      <Row label={`Refund${preview.cashRefunded > 0 ? `, ${paymentMethod(method)}` : ''}`} value={amount(preview.cashRefunded)} />
      <Text style={styles.label}>Reason: {review.reason}</Text>
    </Entrance>
    {uncertain && <Notice title="Result not confirmed" message="Check your connection, then send again. The same return cannot be saved twice." />}
    {!!error && <ErrorNote message={error} />}
    <Button icon="check" label={uncertain ? 'Send again' : 'Confirm return'} loading={busy} onPress={() => void confirm()} />
    {!uncertain && <Button secondary label="Back to edit" disabled={busy} onPress={() => setReview(null)} />}
  </Screen>;
  return <Screen key="edit" topInset={false} contentStyle={listPage.page}>
    <Entrance><TitleRow style={listPage.title} title="Return items" tip="Choose how many of each item came back. Mark items as damaged to keep them out of stock." /></Entrance>
    <Entrance delay={40}><Text style={styles.label}>{invoice.invoiceNumber} · {invoice.customer.name} · due {amount(invoice.dueAmount)}</Text></Entrance>
    <Entrance delay={80} style={listPage.group}>{invoice.lines.map((line, index) => {
      const left = returnableQuantity(line), current = picks[line.id] ?? { quantity: 0, restock: true };
      return <View key={line.id} style={[listPage.block, index > 0 && listPage.divider, left === 0 && { opacity: 0.5 }]}>
        <View style={[styles.row, { gap: 8 }]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={listPage.name}>{line.itemName || line.itemCode}</Text>
            <Text style={styles.label}>{line.color}, sold {line.quantity}{line.returnedQuantity ? `, ${line.returnedQuantity} returned` : ''}</Text>
          </View>
          {left > 0 ? <View style={r.stepper}>
            <Step icon="minus" label="Return fewer" disabled={current.quantity <= 0} onPress={() => pick(line.id, { quantity: current.quantity - 1 })} />
            <Text style={r.count}>{current.quantity}</Text>
            <Step icon="plus" label="Return more" disabled={current.quantity >= left} onPress={() => pick(line.id, { quantity: current.quantity + 1 })} />
          </View> : <Text style={styles.label}>All returned</Text>}
        </View>
        {current.quantity > 0 && <View style={[styles.row, { justifyContent: 'space-between' }]}>
          <Text style={styles.label}>{current.restock ? 'Goes back to stock' : 'Damaged, not restocked'}</Text>
          <Switch accessibilityLabel={`Damaged, keep ${line.itemName || line.itemCode} out of stock`} value={!current.restock} onValueChange={damaged => pick(line.id, { restock: !damaged })} trackColor={{ true: c.danger, false: c.border }} thumbColor={c.surface} />
        </View>}
      </View>;
    })}</Entrance>
    <Entrance delay={130} style={{ gap: 6 }}>
      <TitleRow title="Money" tip={modeTip} />
      <View style={r.chips}>{modes.map(value => <Chip key={value} label={saleReturnModeLabels[value]} selected={mode === value} tinted onPress={() => { setMode(value); setReview(null); setError(''); }} />)}</View>
      {preview && preview.cashRefunded > 0 && <View style={{ gap: 4 }}><Text style={styles.label}>Refund by</Text><View style={r.chips}>{methods.map(value => <Chip key={value} label={paymentMethod(value)} selected={method === value} tinted onPress={() => setMethod(value)} />)}</View></View>}
    </Entrance>
    {chosen && <Entrance delay={160} style={[listPage.group, listPage.block]}>
      {preview ? <>
        <Row label="Returned value" value={amount(preview.amount)} strong />
        <Row label="Due reduced" value={amount(preview.dueReduced)} />
        <Row label="Refund to customer" value={amount(preview.cashRefunded)} />
      </> : <Text style={[styles.label, { color: c.danger }]}>{previewError}</Text>}
    </Entrance>}
    <Entrance delay={190} style={[listPage.group, listPage.fields]}>
      <Field label="Reason (required)" placeholder="Why was it returned?" value={reason} maxLength={2000} multiline onChangeText={value => { setReason(value); setError(''); setReview(null); }} />
    </Entrance>
    {!!error && <ErrorNote message={error} />}
    <Button label="Review return" disabled={!chosen || !preview} loading={busy} onPress={prepare} />
  </Screen>;
}
function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return <View style={[styles.row, { justifyContent: 'space-between' }]}><Text style={strong ? listPage.name : styles.label}>{label}</Text><Text style={strong ? listPage.amount : styles.label}>{value}</Text></View>;
}
function Step({ icon, label, disabled, onPress }: { icon: 'plus' | 'minus'; label: string; disabled: boolean; onPress: () => void }) {
  const press = usePressMotion(0.85);
  return <Animated.View style={press.style}><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} style={[r.step, disabled && { opacity: 0.35 }]}>
    <Feather accessible={false} name={icon} size={15} color={c.accent} />
  </Pressable></Animated.View>;
}
const r = StyleSheet.create({
  stepper: { height: 40, flexDirection: 'row', alignItems: 'center', borderRadius: radius.sm, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
  step: { width: 36, height: 38, alignItems: 'center', justifyContent: 'center' },
  count: { minWidth: 28, textAlign: 'center', color: c.text, fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
