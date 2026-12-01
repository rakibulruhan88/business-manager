import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Image, Keyboard, Pressable, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { router } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { LinearGradient } from 'expo-linear-gradient';
import type { StoreSettingsContract } from '@versity/contracts';
import { useSession } from '../auth/session';
import { Text } from '../components/text';
import { ErrorNote, ScreenSkeleton, SuccessHead, TitleRow, listPage } from '../components/list-page';
import { Entrance } from '../components/motion';
import { Button, Field, Notice, Screen, styles } from '../components/ui';
import { useLoad, usePullRefresh } from '../lib/use-load';
import { pickLogo } from '../lib/pick-logo';
import { publicSettings, sameSettings, saveReviewedSettings, settingValue, settingsChanges, settingsDraft, settingsRequest, type SettingsDraft, type SettingsReview } from '../lib/settings-draft';
import { paymentMethod } from '../lib/sales-display';
import { Choices } from './customers';
import { colors as c } from '../theme';

function Detail({ label, value, first = false }: { label: string; value: string; first?: boolean }) {
  return <View style={[g.detail, !first && listPage.divider]}>
    <Text numberOfLines={1} style={g.detailLabel}>{label}</Text>
    <Text selectable style={[g.detailValue, !value && { color: c.muted, fontWeight: '400' }]}>{value || 'Not recorded'}</Text>
  </View>;
}
const invoiceTip = 'The prefix is used for new invoice numbers; saved invoice numbers keep their values and the sequence is not reset. The default payment method is only the first choice on a new sale.';
const stockTip = 'Variants at or below this limit need review. The limit does not change stock quantities.';
function SavedSettings({ value }: { value: StoreSettingsContract }) {
  return <>
    <Entrance><LinearGradient colors={[c.heroStart, c.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={listPage.heroCard}>
      <View style={[styles.row, { gap: 12 }]}>
        {!!value.logoUrl && <Image accessibilityLabel="Store logo" source={{ uri: value.logoUrl }} style={g.heroLogo} />}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={listPage.heroLabel}>Store</Text>
          <Text accessibilityRole="header" adjustsFontSizeToFit numberOfLines={1} style={g.store}>{value.storeName}</Text>
          <Text style={listPage.heroLabel}>{value.currency}, {value.currencySymbol}</Text>
        </View>
      </View>
    </LinearGradient></Entrance>
    <Entrance delay={70} style={g.section}>
      <Text accessibilityRole="header" style={listPage.section}>Business details</Text>
      <View style={listPage.group}><Detail first label="Phone" value={value.storePhone || ''} /><Detail label="Email" value={value.storeEmail || ''} /><Detail label="Address" value={value.storeAddress || ''} /></View>
    </Entrance>
    <Entrance delay={130} style={g.section}>
      <TitleRow title="Invoices & sales" tip={invoiceTip} />
      <View style={listPage.group}><Detail first label="Invoice prefix" value={value.invoicePrefix} /><Detail label="Default payment" value={paymentMethod(value.defaultPaymentMethod)} /><Detail label="Return window" value={value.returnWindowDays ? `${value.returnWindowDays} days` : 'No limit'} /></View>
    </Entrance>
    <Entrance delay={190} style={g.section}>
      <TitleRow title="Stock alerts" tip={stockTip} />
      <View style={listPage.group}><Detail first label="Units review limit" value={String(value.lowStockQuantityThreshold)} /></View>
    </Entrance>
  </>;
}
export function SettingsScreen() {
  const { api, user } = useSession();
  const { data, loading, error, retry } = useLoad(useCallback(() => api.settings().then(publicSettings), [api]), { keepData: true });
  const { refreshing, onRefresh } = usePullRefresh(loading, retry);
  return <Screen topInset={false} refreshing={refreshing} onRefresh={onRefresh} contentStyle={listPage.page}>
    {error ? <Notice title="Settings unavailable" message={error} retry={retry} /> : !data ? <ScreenSkeleton /> : <>
      <SavedSettings value={data} />
      {user?.role === 'OWNER' ? <Entrance delay={240}><Button icon="edit-3" label="Edit store settings" onPress={() => router.push('/edit-settings')} /></Entrance> : <Text style={styles.label}>The Owner manages shared store settings.</Text>}
      {user?.role === 'OWNER' && <Pressable accessibilityRole="button" accessibilityLabel="Invoice email sender" onPress={() => router.push('/mail-sender')} style={({ pressed }) => [listPage.group, listPage.row, pressed && { backgroundColor: c.raised }]}>
        <Feather accessible={false} name="mail" size={18} color={c.accent} />
        <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={listPage.name}>Invoice email</Text><Text numberOfLines={1} style={styles.label}>Email and app password that send invoices</Text></View>
        <Feather accessible={false} name="chevron-right" size={16} color={c.muted} />
      </Pressable>}
    </>}
    <Pressable accessibilityRole="button" accessibilityLabel="Your account and password" onPress={() => router.push('/account')} style={({ pressed }) => [listPage.group, listPage.row, pressed && { backgroundColor: c.raised }]}>
      <Feather accessible={false} name="user" size={18} color={c.accent} />
      <Text numberOfLines={1} style={[listPage.name, { flex: 1 }]}>Your account & password</Text>
      <Feather accessible={false} name="chevron-right" size={16} color={c.muted} />
    </Pressable>
  </Screen>;
}
export function EditSettingsScreen() {
  const { user } = useSession();
  if (user?.role !== 'OWNER') return <Screen topInset={false}><Notice title="Owner access required" message="Only the Owner can change shared store settings." /><Button secondary label="View store settings" onPress={() => router.dismissTo('/settings')} /></Screen>;
  return <Editor key={user.id} />;
}
function Editor() {
  const { api } = useSession();
  const working = useRef(false);
  const [base, setBase] = useState<StoreSettingsContract | null>(null);
  const [draft, setDraft] = useState<SettingsDraft | null>(null);
  const [review, setReview] = useState<SettingsReview | null>(null);
  const [current, setCurrent] = useState<StoreSettingsContract | null>(null);
  const [result, setResult] = useState<StoreSettingsContract | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [stale, setStale] = useState(false);
  const [matched, setMatched] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    if (working.current) return;
    working.current = true; setBusy(true); setError('');
    try { const saved = publicSettings(await api.settings()); setBase(saved); setDraft(settingsDraft(saved)); setReview(null); setCurrent(null); setUncertain(false); setStale(false); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load settings.'); }
    finally { working.current = false; setBusy(false); setLoading(false); }
  }, [api]);
  useEffect(() => { void load(); }, [load]);
  const dirty = !!base && !!draft && JSON.stringify(settingsDraft(base)) !== JSON.stringify(draft);
  usePreventRemove((dirty || busy || uncertain) && !result, ({ repeat }) => {
    if (working.current) { Alert.alert('Checking or saving settings', 'Wait for the result before leaving.'); return; }
    Alert.alert(uncertain ? 'Check saved settings later?' : 'Discard unsaved settings?', uncertain ? 'The save may already have completed. Reopen Settings to inspect saved values before editing again. Your reviewed draft is not stored after leaving.' : 'Your unsaved changes and review will be removed.', [
      { text: 'Stay', style: 'cancel' }, { text: 'Leave', onPress: () => repeat() },
    ]);
  });
  function update(change: Partial<SettingsDraft>) { setDraft(d => d ? { ...d, ...change } : d); setError(''); }
  const [picking, setPicking] = useState(false);
  async function chooseLogo() {
    if (picking) return;
    setPicking(true); setError('');
    try { const logo = await pickLogo(); if (logo) update({ logo }); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not use that image.'); }
    finally { setPicking(false); }
  }
  function prepare() {
    if (!base || !draft || working.current) return;
    Keyboard.dismiss(); setError('');
    try { const next = settingsRequest(base, draft); if (!settingsChanges(base, next).length) throw new Error('Change at least one setting before review.'); setReview({ base: publicSettings(base), next }); }
    catch (e) { setError(e instanceof Error ? e.message : 'Check the settings fields.'); }
  }
  async function confirm() {
    if (working.current || !review || uncertain || stale) return;
    working.current = true; setBusy(true); setError('');
    try {
      const outcome = await saveReviewedSettings(review, () => api.settings(), value => api.updateSettings(value));
      if (outcome.status === 'saved') setResult(outcome.current);
      else if (outcome.status === 'changed') { setCurrent(outcome.current); setStale(true); }
      else { setUncertain(true); setError(outcome.error instanceof Error ? outcome.error.message : 'Could not confirm the saved settings.'); }
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not check current settings. Nothing was sent.'); }
    finally { working.current = false; setBusy(false); }
  }
  async function check() {
    if (working.current || !review) return;
    working.current = true; setBusy(true); setError('');
    try {
      const saved = publicSettings(await api.settings()); setCurrent(saved);
      if (sameSettings(saved, review.next)) { setMatched(true); setResult(saved); }
      else setError('Current saved values differ from your review. This does not prove the earlier save failed. Inspect the saved values before editing again.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not check saved settings.'); }
    finally { working.current = false; setBusy(false); }
  }
  function reload() {
    Alert.alert('Load current saved settings?', uncertain ? 'The earlier save may still complete. This discards your local draft and reads the store again; it does not undo any saved change.' : 'Your local edits will be discarded. The current saved settings will be loaded.', [{ text: 'Keep review', style: 'cancel' }, { text: 'Load saved values', onPress: () => void load() }]);
  }
  if (loading) return <Screen topInset={false} contentStyle={listPage.page}><ScreenSkeleton /></Screen>;
  if (result) return <Screen topInset={false} contentStyle={listPage.page}>
    <SuccessHead title={matched ? 'Saved values match' : 'Settings saved'} subtitle={matched ? 'The store currently has the reviewed values.' : 'Current shared store settings'} />
    <SavedSettings value={result} />
    <Button label="Back to settings" onPress={() => router.dismissTo('/settings')} />
  </Screen>;
  if (!base || !draft) return <Screen topInset={false} contentStyle={listPage.page}><Notice title="Settings unavailable" message={error || 'Could not load settings.'} retry={() => void load()} /></Screen>;
  return <Screen key={review ? 'review' : 'edit'} topInset={false} contentStyle={listPage.page}>
    {review ? <>
      <Entrance><Text accessibilityRole="header" style={listPage.title}>{uncertain ? 'Check saved settings' : 'Review settings'}</Text></Entrance>
      <Entrance delay={70} style={listPage.group}>{settingsChanges(review.base, review.next).map((change, index) => <View key={change.key} style={[g.change, index > 0 && listPage.divider]}>
        <Text style={styles.label}>{change.label}</Text>
        <Text style={g.before}>{(change.key === 'defaultPaymentMethod' ? paymentMethod(change.before) : settingValue(change.key, change.before)) || 'Not recorded'}</Text>
        <View style={[styles.row, { gap: 8, alignItems: 'flex-start' }]}>
          <Feather accessible={false} name="arrow-right" size={14} color={c.accent} style={{ marginTop: 3 }} />
          {change.key === 'logo' && !!change.after ? <Image accessibilityLabel="New store logo" source={{ uri: change.after }} style={g.logo} /> : <Text style={g.after}>{(change.key === 'defaultPaymentMethod' ? paymentMethod(change.after) : settingValue(change.key, change.after)) || (change.key === 'logo' ? 'Removed' : 'Not recorded')}</Text>}
        </View>
      </View>)}</Entrance>
      {uncertain ? <><Notice title="Save result not confirmed" message="No save will be sent again automatically. Check the current saved settings before deciding what to change next." /><Button label="Check saved settings" loading={busy} onPress={() => void check()} /></> : stale ? <Notice title="Saved settings changed" message="Another change was found before saving. Reload current values to avoid replacing newer preferences or branding." /> : <Button label="Confirm & save settings" loading={busy} onPress={() => void confirm()} />}
      {current && <View style={g.section}>
        <Text accessibilityRole="header" style={listPage.section}>Current saved values</Text>
        <View style={listPage.group}>{settingsChanges(review.base, current).map((change, index) => <Detail key={change.key} first={index === 0} label={change.label} value={change.key === 'defaultPaymentMethod' ? paymentMethod(change.after) : settingValue(change.key, change.after)} />)}</View>
      </View>}
      {(uncertain || stale) ? <Button secondary label="Load saved values and edit" disabled={busy} onPress={reload} /> : <Button secondary label="Back to edit" disabled={busy} onPress={() => { setReview(null); setError(''); }} />}
    </> : <>
      <Entrance style={g.section}>
        <Text accessibilityRole="header" style={listPage.section}>Business details</Text>
        <View style={[listPage.group, listPage.fields]}>
          <Field label="Store name" value={draft.storeName} onChangeText={storeName => update({ storeName })} />
          <View style={[styles.row, { gap: 12 }]}>
            {draft.logo ? <Image accessibilityLabel="Store logo" source={{ uri: draft.logo }} style={g.logo} /> : <View style={[g.logo, g.logoEmpty]}><Feather accessible={false} name="image" size={20} color={c.muted} /></View>}
            <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
              <Text style={styles.label}>Store logo, shown on invoices</Text>
              <View style={listPage.pair}>
                <View style={listPage.half}><Button secondary compact singleLine icon="image" label={picking ? 'Opening…' : draft.logo ? 'Change' : 'Choose'} loading={picking} onPress={() => void chooseLogo()} /></View>
                {!!draft.logo && <View style={listPage.half}><Button secondary compact singleLine icon="trash-2" label="Remove" disabled={picking} onPress={() => update({ logo: '' })} /></View>}
              </View>
            </View>
          </View>
          <View style={listPage.pair}>
            <View style={listPage.half}><Field label="Phone (optional)" keyboardType="phone-pad" value={draft.storePhone} onChangeText={storePhone => update({ storePhone })} /></View>
            <View style={listPage.half}><Field label="Email (optional)" keyboardType="email-address" autoCapitalize="none" value={draft.storeEmail} onChangeText={storeEmail => update({ storeEmail })} /></View>
          </View>
          <Field label="Address (optional)" multiline value={draft.storeAddress} onChangeText={storeAddress => update({ storeAddress })} />
        </View>
      </Entrance>
      <Entrance delay={70} style={g.section}>
        <TitleRow title="Invoices & sales" tip={invoiceTip} />
        <View style={[listPage.group, listPage.fields]}>
          <View style={listPage.pair}>
            <View style={listPage.half}><Field label="Invoice prefix" autoCapitalize="none" value={draft.invoicePrefix} onChangeText={invoicePrefix => update({ invoicePrefix })} /></View>
            <View style={listPage.half}><Field label="Return window (days)" keyboardType="number-pad" placeholder="No limit" value={draft.returnDays} onChangeText={returnDays => update({ returnDays })} /></View>
          </View>
          <View style={listPage.pair}>
            <View style={listPage.half}><Text style={styles.label}>Currency</Text><Text style={g.currency}>{base.currency}, {base.currencySymbol}</Text></View>
          </View>
          <View style={{ gap: 4 }}><Text style={styles.label}>Default payment method</Text><Choices values={['Cash', 'Bank', 'Mobile banking', 'Other']} selected={paymentMethod(draft.defaultPaymentMethod)} onSelect={label => update({ defaultPaymentMethod: ({ Cash: 'CASH', Bank: 'BANK', 'Mobile banking': 'MOBILE_BANKING', Other: 'OTHER' } as Record<string, string>)[label] })} /></View>
        </View>
      </Entrance>
      <Entrance delay={130} style={g.section}>
        <TitleRow title="Stock alerts" tip={stockTip} />
        <View style={[listPage.group, listPage.fields]}><Field label="Units review limit" keyboardType="number-pad" value={draft.units} onChangeText={units => update({ units })} /></View>
      </Entrance>
      <Entrance delay={190}><Button label="Review changes" loading={busy} onPress={prepare} /></Entrance>
    </>}
    {!!error && <ErrorNote message={error} />}
  </Screen>;
}
const g = StyleSheet.create({
  section: { gap: 6 },
  store: { color: c.onPrimary, fontSize: 22, lineHeight: 29, fontWeight: '700', letterSpacing: -0.4 },
  detail: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 10 },
  detailLabel: { color: c.muted, fontSize: 13, lineHeight: 19 },
  detailValue: { flex: 1, textAlign: 'right', color: c.text, fontSize: 13, lineHeight: 19, fontWeight: '600' },
  change: { paddingHorizontal: 12, paddingVertical: 9, gap: 1 },
  before: { color: c.muted, fontSize: 12, lineHeight: 17, textDecorationLine: 'line-through' },
  after: { flex: 1, color: c.text, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  currency: { minHeight: 44, paddingTop: 15, color: c.text, fontSize: 14, lineHeight: 20 },
  logo: { width: 56, height: 56, borderRadius: 12, backgroundColor: c.raised },
  logoEmpty: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.border, borderStyle: 'dashed' },
  heroLogo: { width: 52, height: 52, borderRadius: 12, backgroundColor: c.surface },
});
