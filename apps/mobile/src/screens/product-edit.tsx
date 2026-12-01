import { useCallback, useRef, useState } from 'react';
import { Alert, Keyboard, StyleSheet, TextInput, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { router, useLocalSearchParams } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { LinearGradient } from 'expo-linear-gradient';
import { hasPermission, type InventoryItemSummary, type UpdateProductRequest, type UpdateVariantRequest } from '@versity/contracts';
import { useSession } from '../auth/session';
import { InfoTip, TitleRow } from '../components/list-page';
import { Entrance, Skeleton } from '../components/motion';
import { Text } from '../components/text';
import { Button, Field, Notice, Screen, styles } from '../components/ui';
import { ApiError } from '../lib/api';
import { cleanText, findProduct, masterUnchanged, matchesProductUpdate, productEditDraft, productUpdate, variantUpdate, type ProductEditDraft } from '../lib/product-edit';
import { useLoad } from '../lib/use-load';
import { colors as c, money, radius } from '../theme';

type Review = { kind: 'product'; update: UpdateProductRequest } | { kind: 'variant'; update: UpdateVariantRequest };
export function ProductEditScreen() {
  const { id, sku, variantId } = useLocalSearchParams<{ id: string; sku?: string; variantId?: string }>();
  const { user } = useSession();
  if (!id || !hasPermission(user, 'inventory.manage')) return <Screen topInset={false}><Notice title="Product editing unavailable" message="Your account needs permission to manage inventory." /><Button secondary label="Inventory" onPress={() => router.dismissTo('/inventory')} /></Screen>;
  return <LoadProduct key={`${id}-${variantId || 'product'}`} id={id} sku={typeof sku === 'string' ? sku : ''} variantId={typeof variantId === 'string' ? variantId : undefined} />;
}
function LoadProduct({ id, sku, variantId }: { id: string; sku: string; variantId?: string }) {
  const { api } = useSession();
  const { data, error, loading, retry } = useLoad(useCallback(() => findProduct(api.inventory, id, [sku]), [api, id, sku]));
  // Keep the mounted editor/draft intact during focus refresh; latest checks happen before save.
  const initial = useRef<InventoryItemSummary | null>(null);
  if (data && !initial.current) initial.current = data;
  if (initial.current) return <EditProduct initial={initial.current} variantId={variantId} />;
  return <Screen topInset={false}>{loading ? <View style={{ gap: 16 }}><Skeleton width="55%" height={24} /><Skeleton width="100%" height={150} style={{ borderRadius: 20 }} /><Skeleton width="100%" height={240} style={{ borderRadius: radius.md }} /></View> : <Notice title="Product unavailable" message={error || 'Refresh Inventory and open the product again.'} retry={retry} />}<Button secondary label="Back to Inventory" onPress={() => router.dismissTo('/inventory')} /></Screen>;
}
function EditProduct({ initial, variantId }: { initial: InventoryItemSummary; variantId?: string }) {
  const { api } = useSession();
  const saving = useRef(false);
  const [baseline, setBaseline] = useState(initial);
  const [draft, setDraft] = useState<ProductEditDraft>(() => productEditDraft(initial));
  const [label, setLabel] = useState(() => initial.variants.find(row => row.variantId === variantId)?.color ?? '');
  const [review, setReview] = useState<Review | null>(null);
  const [latest, setLatest] = useState<InventoryItemSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedSku, setSavedSku] = useState<string | null>(null);
  const [observed, setObserved] = useState(false);
  const originalVariant = baseline.variants.find(row => row.variantId === variantId);
  const dirty = variantId ? label !== (originalVariant?.color ?? '') : JSON.stringify(draft) !== JSON.stringify(productEditDraft(baseline));
  usePreventRemove((dirty || busy || uncertain) && savedSku === null, ({ repeat }) => {
    if (saving.current) { Alert.alert('Saving changes', 'Wait for the result before leaving.'); return; }
    Alert.alert(uncertain ? 'Leave this edit?' : 'Discard unsaved edits?', uncertain ? 'The update may already be saved. Check the product before editing again. This draft is held only on this screen.' : 'Your unsaved product details will be removed.', [
      { text: 'Keep editing', style: 'cancel' }, { text: 'Leave', style: 'destructive', onPress: () => repeat() },
    ]);
  });
  function change(update: Partial<ProductEditDraft>) { setDraft(value => ({ ...value, ...update })); setError(null); }
  function prepare() {
    Keyboard.dismiss(); setError(null); setLatest(null);
    try {
      if (variantId) {
        const update = variantUpdate(baseline, variantId, label);
        if (update.color === cleanText(originalVariant?.color)) throw new Error('No variant changes to save.');
        setReview({ kind: 'variant', update });
      } else {
        const update = productUpdate(draft);
        if (matchesProductUpdate(baseline, update)) throw new Error('No product changes to save.');
        setReview({ kind: 'product', update });
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'Check the edited fields.'); }
  }
  const readCurrent = () => findProduct(api.inventory, baseline.productId, [review?.kind === 'product' ? review.update.itemCode : '', baseline.itemCode]);
  function matches(current: InventoryItemSummary) {
    return review?.kind === 'product' ? matchesProductUpdate(current, review.update) : review?.kind === 'variant'
      ? current.variants.some(row => row.variantId === variantId && cleanText(row.color) === review.update.color) : false;
  }
  async function save() {
    if (!review || saving.current || uncertain || latest || savedSku !== null) return;
    saving.current = true; setBusy(true); setError(null);
    let sent = false;
    try {
      const current = await readCurrent();
      const unchanged = review.kind === 'product' ? masterUnchanged(baseline, current)
        : current.variants.some(row => row.variantId === variantId && cleanText(row.color) === cleanText(originalVariant?.color));
      if (!unchanged) { setLatest(current); setError('Saved details changed since you opened this editor. Review the current values and reload before saving.'); return; }
      if (review.kind === 'variant') variantUpdate(current, variantId!, review.update.color);
      sent = true;
      if (review.kind === 'product') setSavedSku((await api.updateProduct(baseline.productId, review.update)).itemCode);
      else { await api.updateVariant(variantId!, review.update); setSavedSku(current.itemCode); }
    } catch (e) {
      const ambiguous = sent && (!(e instanceof ApiError) || e.status >= 500);
      setUncertain(ambiguous);
      setError(ambiguous ? 'The update could not be confirmed. It may already be saved. Check current saved values before editing again; no automatic retry will be sent.' : e instanceof Error ? e.message : 'Could not save changes.');
    } finally { saving.current = false; setBusy(false); }
  }
  async function checkSaved() {
    if (saving.current || !review) return;
    saving.current = true; setBusy(true); setError(null);
    try {
      const current = await readCurrent(); setLatest(current);
      if (matches(current)) { setObserved(true); setSavedSku(current.itemCode); }
      else setError('Current saved values differ from your request. Review them before starting another edit.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not check saved values.'); }
    finally { saving.current = false; setBusy(false); }
  }
  function reloadLatest() {
    if (!latest) return;
    Alert.alert('Use current saved details?', 'Your unsaved draft will be replaced with the current product details. No update will be sent.', [
      { text: 'Keep draft', style: 'cancel' }, { text: 'Reload details', onPress: () => { setBaseline(latest); setDraft(productEditDraft(latest)); setLabel(latest.variants.find(row => row.variantId === variantId)?.color ?? ''); setReview(null); setUncertain(false); setError(null); setLatest(null); } },
    ]);
  }
  if (savedSku !== null) return <Screen topInset={false} contentStyle={{ padding: 16, gap: 20, paddingTop: 32 }}>
    <View style={edit.savedBlock}>
      <Entrance pop><View style={edit.savedIcon}><Feather accessible={false} name="check" size={28} color={c.success} /></View></Entrance>
      <Entrance delay={100} style={{ alignItems: 'center', gap: 4 }}>
        <Text accessibilityRole="header" style={edit.title}>{observed ? 'Saved values match' : variantId ? 'Variant updated' : 'Product updated'}</Text>
        <Text style={styles.label}>{savedSku}</Text>
        <Text style={[styles.muted, { textAlign: 'center' }]}>{observed ? 'The current product contains your requested values. This check does not identify who saved them.' : 'Your store accepted the update.'}</Text>
      </Entrance>
    </View>
    <Entrance delay={200} style={{ gap: 12 }}>
      <Button label="Open product" onPress={() => router.replace({ pathname: '/product/[id]', params: { id: baseline.productId, sku: savedSku } })} /><Button secondary label="Back to Inventory" onPress={() => router.dismissTo('/inventory')} />
    </Entrance>
  </Screen>;
  if (variantId && !originalVariant) return <Screen topInset={false}><Notice title="Variant unavailable" message="Refresh the product and select an active variant." /><Button secondary label="Inventory" onPress={() => router.dismissTo('/inventory')} /></Screen>;
  const savedPrice = baseline.defaultPrice == null ? 'Not set' : money(baseline.defaultPrice);
  const changes = review?.kind === 'product' ? [
    { label: 'Selling price per unit', before: savedPrice, after: review.update.defaultPrice === undefined ? savedPrice : money(review.update.defaultPrice) },
    { label: 'SKU / item code', before: baseline.itemCode, after: review.update.itemCode },
    { label: 'Product name', before: baseline.name || 'Uses SKU', after: review.update.name || 'Uses SKU' },
    { label: 'Category', before: baseline.category || 'Not set', after: review.update.category || 'Not set' },
    { label: 'Description', before: baseline.description || 'Not set', after: review.update.description || 'Not set' },
  ].filter(row => cleanText(row.before) !== cleanText(row.after)) : review ? [{ label: 'Variant', before: originalVariant!.color, after: review.update.color }] : [];
  return <Screen key={review ? 'review' : 'entry'} topInset={false} contentStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}>
    <Entrance style={{ gap: 2 }}>
      <TitleRow style={edit.title} title={review ? 'Review changes' : variantId ? 'Edit variant' : 'Edit product'} tip={variantId ? 'This renames the same variant. It does not merge sizes or move stock.' : 'New sales use the saved selling default. Existing invoices keep their saved prices. Stock quantities and purchase costs are not changed by this update.'} />
      <Text numberOfLines={1} style={styles.muted}>{baseline.name || 'Product details'}, {baseline.itemCode}</Text>
    </Entrance>
    {review ? <>
      <Entrance delay={80} style={edit.group}>{changes.map((row, index) => <Change key={row.label} {...row} divided={index > 0} />)}</Entrance>
      <Entrance delay={150} style={edit.info}>
        <Feather accessible={false} name="info" size={17} color={c.accent} />
      </Entrance>
      <Entrance delay={220} style={{ gap: 8 }}>
        {uncertain ? <Button secondary label="Check current saved values" loading={busy} onPress={() => void checkSaved()} /> : !latest && <Button label="Confirm & save changes" loading={busy} onPress={() => void save()} />}
        {!uncertain && !latest && <Button secondary label="Back to edit" disabled={busy} onPress={() => setReview(null)} />}
      </Entrance>
    </> : <>
      {variantId ? <Entrance delay={80} style={edit.group}><View style={edit.fields}><Field label="Variant / size label" value={label} onChangeText={value => { setLabel(value); setError(null); }} placeholder="Standard or Black / M" /></View></Entrance> : <>
        <Entrance delay={80}><LinearGradient colors={[c.heroStart, c.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={edit.price}>
          <View style={[styles.row, { justifyContent: 'space-between' }]}>
            <View style={[styles.row, { flexShrink: 1, gap: 4 }]}><Text style={edit.priceLabel}>Selling price per unit</Text><InfoTip light title="Selling price" message="Applies to all variants. Blank keeps the saved price. Each sale can override it." /></View>
            {baseline.defaultPrice != null && <Text style={edit.priceHint}>Saved {money(baseline.defaultPrice)}</Text>}
          </View>
          <View style={edit.priceRow}>
            <Text style={edit.priceSymbol}>৳</Text>
            <TextInput accessibilityLabel="Default selling price per unit" value={draft.price} placeholder="Not set" placeholderTextColor={c.heroMuted} selectionColor={c.onPrimary} keyboardType="decimal-pad" onChangeText={price => change({ price })} style={edit.priceInput} />
          </View>
        </LinearGradient></Entrance>
        <Entrance delay={190} style={edit.group}><View style={edit.fields}>
          <Field label="Name (optional)" placeholder="Uses SKU if blank" value={draft.name} onChangeText={name => change({ name })} />
          <View style={edit.pair}>
            <View style={{ flex: 1, minWidth: 0 }}><Field label="SKU / item code" value={draft.itemCode} onChangeText={itemCode => change({ itemCode })} autoCapitalize="characters" /></View>
            <View style={{ flex: 1, minWidth: 0 }}><Field label="Category (optional)" value={draft.category} onChangeText={category => change({ category })} /></View>
          </View>
          <Field label="Description (optional)" value={draft.description} multiline onChangeText={description => change({ description })} />
        </View></Entrance>
      </>}
      <Entrance delay={250}><Button label="Review changes" onPress={prepare} /></Entrance>
    </>}
    {latest && <Entrance style={styles.card}><Text style={styles.sectionTitle}>Current saved details</Text><Text style={styles.text}>{latest.itemCode}, {latest.name || 'Uses SKU'}</Text><Text style={styles.muted}>{latest.category || 'No category'}, {latest.defaultPrice == null ? 'selling price not set' : money(latest.defaultPrice)}</Text>{latest.description && <Text style={styles.muted}>{latest.description}</Text>}{variantId && <Text style={styles.text}>Variant: {latest.variants.find(row => row.variantId === variantId)?.color || 'Unavailable'}</Text>}<Button secondary label="Reload saved values & edit" onPress={reloadLatest} /></Entrance>}
    {error && <Entrance><View accessibilityRole="alert" style={edit.error}><Feather accessible={false} name="alert-circle" size={18} color={c.danger} /><Text style={{ flex: 1, color: c.danger, fontSize: 13, lineHeight: 19 }}>{error}</Text></View></Entrance>}
  </Screen>;
}
function Change({ label, before, after, divided }: { label: string; before: string; after: string; divided: boolean }) {
  return <View style={[edit.change, divided && edit.changeDivider]}>
    <Text style={styles.label}>{label}</Text>
    <Text style={edit.before}>{before}</Text>
    <View style={[styles.row, { gap: 8, alignItems: 'flex-start' }]}>
      <Feather accessible={false} name="arrow-right" size={14} color={c.accent} style={{ marginTop: 2 }} />
      <Text style={edit.after}>{after}</Text>
    </View>
  </View>;
}
const edit = StyleSheet.create({
  title: { color: c.text, fontSize: 19, lineHeight: 25, fontWeight: '700', letterSpacing: -0.3 },
  group: { borderRadius: radius.md, overflow: 'hidden', backgroundColor: c.surface },
  fields: { padding: 12, gap: 10 },
  pair: { flexDirection: 'row', gap: 8 },
  price: { paddingHorizontal: 14, paddingVertical: 12, gap: 2, borderRadius: radius.md, overflow: 'hidden' },
  priceLabel: { flexShrink: 1, color: c.heroMuted, fontSize: 12, lineHeight: 17, fontWeight: '500' },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  priceSymbol: { color: c.onPrimary, fontSize: 24, lineHeight: 34, fontWeight: '700' },
  priceInput: { flex: 1, minWidth: 0, minHeight: 44, padding: 0, color: c.onPrimary, fontSize: 26, fontFamily: 'Manrope_700Bold', letterSpacing: -0.5 },
  priceHint: { color: c.heroMuted, fontSize: 12, lineHeight: 17 },
  change: { paddingHorizontal: 12, paddingVertical: 9, gap: 1 },
  changeDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
  before: { color: c.muted, fontSize: 12, lineHeight: 17, textDecorationLine: 'line-through' },
  after: { flex: 1, color: c.text, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  info: { flexDirection: 'row', gap: 8, padding: 10, borderRadius: radius.md, backgroundColor: c.accentWash },
  error: { flexDirection: 'row', gap: 8, padding: 10, borderRadius: radius.md, backgroundColor: c.surface, borderWidth: 1, borderColor: c.danger },
  savedBlock: { alignItems: 'center', gap: 16 },
  savedIcon: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: c.successSurface },
});
