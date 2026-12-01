import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Keyboard, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { LinearGradient } from 'expo-linear-gradient';
import { hasPermission, type PurchaseDetails } from '@versity/contracts';
import { useSession } from '../auth/session';
import { ErrorNote, InfoNote, ScreenSkeleton, TitleRow, listPage } from '../components/list-page';
import { Entrance } from '../components/motion';
import { Text } from '../components/text';
import { Button, Field, Notice, Screen, styles } from '../components/ui';
import { confirmPurchaseReverse, purchaseReverseBlock, reviewPurchaseReverse, type PurchaseReverseReview } from '../lib/purchase-reverse';
import { saleDate } from '../lib/sales-display';
import { colors as c } from '../theme';

export function ReversePurchaseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useSession();
  if (!user || !id || !hasPermission(user, 'purchases.reverse')) return <Screen topInset={false}><Notice title="Reverse unavailable" message="Your account needs permission to reverse purchases." /></Screen>;
  return <ReverseForm key={`${user.id}-${id}`} id={id} />;
}
function ReverseForm({ id }: { id: string }) {
  const { api } = useSession();
  const working = useRef(false);
  const uncertainty = useRef(false);
  const [purchase, setPurchase] = useState<PurchaseDetails | null>(null);
  const [reason, setReason] = useState('');
  const [review, setReview] = useState<PurchaseReverseReview | null>(null);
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
      const saved = await api.purchase(id);
      setPurchase(saved); setReview(null); setMessage('');
      setCheckedActive(uncertainty.current && saved.status !== 'CANCELLED');
      uncertainty.current = false; setUncertain(false);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not check the purchase.'); }
    finally { working.current = false; setBusy(false); setLoading(false); }
  }, [api, id]);
  useEffect(() => { void refresh(); }, [refresh]);
  usePreventRemove((busy || !!reason || !!review || uncertain) && purchase?.status !== 'CANCELLED', ({ repeat }) => {
    if (working.current) { Alert.alert('Reversing purchase', 'Wait for the result before leaving.'); return; }
    Alert.alert(uncertain ? 'Check this purchase later?' : 'Discard unsaved reason?', uncertain
      ? 'The reversal may already be saved. Reopen this purchase and check its status before trying again.'
      : 'Your unsaved reason and review will be removed.', [
      { text: 'Stay', style: 'cancel' }, { text: 'Leave', onPress: () => repeat() },
    ]);
  });
  function prepare() {
    if (!purchase || working.current || uncertain) return;
    Keyboard.dismiss(); setError(''); setMessage('');
    try { setReview(reviewPurchaseReverse(purchase, reason)); }
    catch (e) { setError(e instanceof Error ? e.message : 'Check the reason and purchase.'); }
  }
  async function confirm() {
    if (working.current || !review || uncertain) return;
    working.current = true; setBusy(true); setError(''); setMessage('');
    try {
      const outcome = await confirmPurchaseReverse(review, key => api.purchase(key), (key, note) => api.reversePurchase(key, note));
      if (outcome.status === 'reversed') { setPurchase(outcome.purchase); setReview(null); uncertainty.current = false; setUncertain(false); }
      else if (outcome.status === 'changed') { setPurchase(outcome.purchase); setReview(null); setMessage('The saved purchase changed. Review it and the reason before confirming again.'); }
      else {
        if (outcome.purchase) setPurchase(outcome.purchase);
        uncertainty.current = true; setUncertain(true);
        setError(outcome.error instanceof Error ? outcome.error.message : 'The reversal could not be confirmed.');
      }
    } catch (e) { setReview(null); setError(e instanceof Error ? e.message : 'Could not reverse this purchase.'); }
    finally { working.current = false; setBusy(false); }
  }
  if (loading) return <Screen topInset={false} contentStyle={listPage.page}><ScreenSkeleton /></Screen>;
  if (!purchase) return <Screen topInset={false} contentStyle={listPage.page}><Notice title="Purchase unavailable" message={error || 'Could not read this purchase.'} retry={() => void refresh()} /></Screen>;
  const shown = review?.purchase ?? purchase;
  const reversed = purchase.status === 'CANCELLED';
  const block = reversed ? null : purchaseReverseBlock(purchase);
  return <Screen key={reversed ? 'reversed' : uncertain ? 'uncertain' : review ? 'review' : 'reason'} topInset={false} contentStyle={listPage.page}>
    <Entrance>
      <Text accessibilityRole="header" style={listPage.title}>{reversed ? 'Purchase reversed' : uncertain ? 'Check reversal status' : review ? 'Review reversal' : 'Reverse purchase'}</Text>
      <Text style={styles.label}>{shown.purchaseNumber} · {shown.supplierName}</Text>
    </Entrance>
    <Entrance delay={60}><LinearGradient colors={[c.heroStart, c.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={listPage.heroCard}>
      <Text style={listPage.heroLabel}>{reversed ? 'Original received units, no longer in stock' : 'Units received on this purchase'}</Text>
      <Text selectable adjustsFontSizeToFit numberOfLines={1} style={listPage.heroTotal}>{shown.totalQuantity.toLocaleString()} units</Text>
      <Text style={listPage.heroLabel}>{saleDate(shown.purchasedAt)} · Batch {shown.containerNumber}</Text>
    </LinearGradient></Entrance>
    {reversed ? <>
      <Notice title="Stock removed" message="This receipt stays in history as Reversed. Its stock and batch are no longer available." />
      <Button label="Back to purchase" onPress={() => router.back()} />
    </> : uncertain ? <>
      <Notice title="The result is not confirmed" message="The reversal may already have been saved. Nothing will be sent again automatically. Check the saved status first." />
      <Button label="Check purchase status" loading={busy} onPress={() => void refresh()} />
    </> : block ? <>
      <Notice title="This purchase cannot be reversed" message={block} />
      <Button secondary label="Back to purchase" onPress={() => router.back()} />
    </> : <>
      {checkedActive && <Notice title="Latest check: still received" message="The earlier request may still complete. Review the purchase and reason again before confirming." />}
      {!!message && <Notice title="Review updated purchase" message={message} />}
      <InfoNote>Reversing removes all stock from this purchase and keeps the receipt in history. It works only if none of that stock has been sold, returned or adjusted. It does not refund the supplier.</InfoNote>
      {review ? <>
        <View style={[listPage.group, listPage.block, { borderWidth: 1, borderColor: c.danger }]}><TitleRow title="Reason to save" tip="Confirm only if this is the right purchase. The store checks the stock again before reversing." /><Text style={listPage.name}>{review.reason}</Text></View>
        <Button icon="rotate-ccw" label="Confirm reversal" loading={busy} onPress={() => void confirm()} />
        <Button secondary label="Back to edit reason" disabled={busy} onPress={() => { setReview(null); setError(''); }} />
      </> : <>
        <View style={[listPage.group, listPage.fields]}>
          <Field label="Reason for reversing (required)" placeholder="For example, received by mistake" value={reason} maxLength={2000} multiline editable={!busy} onChangeText={value => { setReason(value); setError(''); }} />
        </View>
        <Button label="Review reversal" loading={busy} onPress={prepare} />
      </>}
    </>}
    {!!error && <ErrorNote message={error} />}
  </Screen>;
}
