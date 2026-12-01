import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Keyboard, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { LinearGradient } from 'expo-linear-gradient';
import { hasPermission, type SaleInvoice } from '@versity/contracts';
import { useSession } from '../auth/session';
import { ErrorNote, InfoNote, ScreenSkeleton, TitleRow, listPage } from '../components/list-page';
import { Entrance } from '../components/motion';
import { Text } from '../components/text';
import { Button, Field, Notice, Screen, styles } from '../components/ui';
import { confirmSaleVoid, reviewSaleVoid, saleVoidBlock, type SaleVoidReview } from '../lib/sale-void';
import { documentAmount, saleDate } from '../lib/sales-display';
import { colors as c } from '../theme';

export function VoidSaleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useSession();
  if (!user || !id || !hasPermission(user, 'sales.void')) return <Screen topInset={false}><Notice title="Void unavailable" message="Your account needs permission to void sales." /></Screen>;
  return <VoidForm key={`${user.id}-${id}`} id={id} />;
}
function VoidForm({ id }: { id: string }) {
  const { api } = useSession();
  const working = useRef(false);
  const uncertainty = useRef(false);
  const [invoice, setInvoice] = useState<SaleInvoice | null>(null);
  const [reason, setReason] = useState('');
  const [review, setReview] = useState<SaleVoidReview | null>(null);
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
      const saved = await api.invoice(id);
      setInvoice(saved); setReview(null); setMessage('');
      setCheckedActive(uncertainty.current && saved.status !== 'VOIDED');
      uncertainty.current = false; setUncertain(false);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not check the saved invoice.'); }
    finally { working.current = false; setBusy(false); setLoading(false); }
  }, [api, id]);
  useEffect(() => { void refresh(); }, [refresh]);
  usePreventRemove((busy || !!reason || !!review || uncertain) && invoice?.status !== 'VOIDED', ({ repeat }) => {
    if (working.current) { Alert.alert('Checking or voiding invoice', 'Wait for the result before leaving.'); return; }
    Alert.alert(uncertain ? 'Check this invoice later?' : 'Discard unsaved reason?', uncertain
      ? 'The void may already be saved. Reopen this invoice and check its status before trying again. Your reason is not kept after leaving.'
      : 'Your unsaved reason and review will be removed.', [
      { text: 'Stay', style: 'cancel' }, { text: 'Leave', onPress: () => repeat() },
    ]);
  });
  function prepare() {
    if (!invoice || working.current || uncertain) return;
    Keyboard.dismiss(); setError(''); setMessage('');
    try { setReview(reviewSaleVoid(invoice, reason)); }
    catch (e) { setError(e instanceof Error ? e.message : 'Check the reason and invoice.'); }
  }
  async function confirm() {
    if (working.current || !review || uncertain) return;
    working.current = true; setBusy(true); setError(''); setMessage('');
    try {
      const outcome = await confirmSaleVoid(review, key => api.invoice(key), (key, note) => api.voidSale(key, note));
      if (outcome.status === 'voided') {
        setInvoice(outcome.invoice); setReview(null); uncertainty.current = false; setUncertain(false);
      } else if (outcome.status === 'changed') {
        setInvoice(outcome.invoice); setReview(null); setMessage('The saved invoice changed. Review it and the reason before confirming again.');
      } else {
        if (outcome.invoice) setInvoice(outcome.invoice);
        uncertainty.current = true; setUncertain(true);
        setError(outcome.error instanceof Error ? outcome.error.message : 'The void could not be confirmed.');
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not check the invoice. Nothing was sent from this confirmation.'); }
    finally { working.current = false; setBusy(false); }
  }
  if (loading) return <Screen topInset={false} contentStyle={listPage.page}><ScreenSkeleton /></Screen>;
  if (!invoice) return <Screen topInset={false} contentStyle={listPage.page}><Notice title="Invoice unavailable" message={error || 'Could not read this invoice.'} retry={() => void refresh()} /></Screen>;
  const shown = review?.invoice ?? invoice;
  const voided = invoice.status === 'VOIDED';
  const block = voided ? null : saleVoidBlock(invoice);
  const amount = (value: number) => documentAmount(value, shown.settings.currencySymbol);
  return <Screen key={voided ? 'voided' : uncertain ? 'uncertain' : review ? 'review' : 'reason'} topInset={false} contentStyle={listPage.page}>
    <Entrance>
      <Text accessibilityRole="header" style={listPage.title}>{voided ? 'Invoice is voided' : uncertain ? 'Check void status' : review ? 'Review void' : 'Void sale'}</Text>
      <Text style={styles.label}>{shown.invoiceNumber} · {shown.customer.name}</Text>
    </Entrance>
    <Entrance delay={60}><LinearGradient colors={[c.heroStart, c.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={listPage.heroCard}>
      <Text style={listPage.heroLabel}>{voided ? 'Original invoice total' : uncertain ? 'Last viewed total, status not confirmed' : 'Invoice total'}</Text>
      <Text selectable adjustsFontSizeToFit numberOfLines={1} style={listPage.heroTotal}>{amount(shown.totalAmount)}</Text>
      <Text style={listPage.heroLabel}>{saleDate(shown.soldAt)}</Text>
      <View style={listPage.heroPanel}>
        <View style={listPage.half}><Text style={listPage.heroLabel}>Paid</Text><Text adjustsFontSizeToFit numberOfLines={1} style={listPage.heroValue}>{amount(shown.paidAmount)}</Text></View>
        <View style={listPage.half}><Text style={listPage.heroLabel}>Items</Text><Text adjustsFontSizeToFit numberOfLines={1} style={listPage.heroValue}>{shown.lines.length}</Text></View>
      </View>
    </LinearGradient></Entrance>
    {voided ? <>
      <View style={[listPage.group, listPage.block, { gap: 2 }]}><Text style={[listPage.name, { color: c.danger }]}>Voided{invoice.voidedAt ? `: ${saleDate(invoice.voidedAt)}` : ''}</Text><Text style={styles.label}>Saved reason: {invoice.voidReason || 'Not recorded'}</Text></View>
      <Button label="Open invoice" onPress={() => router.back()} />
      <Button secondary label="Back to Sales" onPress={() => router.dismissTo('/sales')} />
    </> : uncertain ? <>
      <Notice title="The result is not confirmed" message="The void may already have been saved. Nothing will be sent again automatically. Check the saved status first." />
      <Button label="Check invoice status" loading={busy} onPress={() => void refresh()} />
    </> : block ? <>
      <Notice title="This invoice cannot be voided" message={block} />
      <Button secondary label="Back to invoice" onPress={() => router.back()} />
    </> : <>
      {checkedActive && <Notice title="Latest check: not voided" message="The earlier request may still complete. Review the invoice and reason again before confirming." />}
      {!!message && <Notice title="Review updated invoice" message={message} />}
      <InfoNote>Voiding keeps the invoice in history, returns its items to stock and removes it from sales totals. Money paid at sale is reversed with it.</InfoNote>
      {review ? <>
        <View style={[listPage.group, listPage.block, { borderWidth: 1, borderColor: c.danger }]}><TitleRow title="Reason to save" tip="Confirm only if this is the right invoice. The store checks it again before voiding." /><Text style={listPage.name}>{review.reason}</Text></View>
        <Button icon="slash" label="Confirm void" loading={busy} onPress={() => void confirm()} />
        <Button secondary label="Back to edit reason" disabled={busy} onPress={() => { setReview(null); setError(''); }} />
      </> : <>
        <View style={[listPage.group, listPage.fields]}>
          <Field label="Reason for voiding (required)" placeholder="Why does this sale need to be voided?" value={reason} maxLength={2000} multiline editable={!busy} onChangeText={value => { setReason(value); setError(''); }} />
        </View>
        <Button label="Review void" loading={busy} onPress={prepare} />
      </>}
    </>}
    {!!error && <ErrorNote message={error} />}
  </Screen>;
}
