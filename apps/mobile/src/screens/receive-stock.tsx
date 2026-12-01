import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { LinearGradient } from 'expo-linear-gradient';
import { hasPermission, type InventoryItemSummary, type ReceivePurchaseRequest, type ReceivePurchaseResponse } from '@versity/contracts';
import { useSession } from '../auth/session';
import { Initial, SuccessHead, TitleRow, listPage } from '../components/list-page';
import { Entrance, Skeleton } from '../components/motion';
import { StepProgress } from '../components/step-progress';
import { Text } from '../components/text';
import { Button, Field, IconButton, Notice, Screen, styles } from '../components/ui';
import { ApiError } from '../lib/api';
import { useLoad } from '../lib/use-load';
import { emptyVariant, normalizedCode, purchaseItems, purchasePreview, purchaseRequest, stockItem, refreshStockItem, type StockItemDraft, type StockReceiptDraft } from '../lib/purchase-draft';
import { colors as c, money } from '../theme';

export function ReceiveStockScreen() {
  const { user } = useSession();
  if (!hasPermission(user, 'purchases.receive')) return <Screen topInset={false}><Notice title="Stock receiving unavailable" message="Your account needs permission to receive purchases." /><Button label="Go to Home" onPress={() => router.dismissTo('/')} /></Screen>;
  return <ReceiveStockForm />;
}
function ReceiveStockForm() {
  const { api, user } = useSession();
  const insets = useSafeAreaInsets();
  const nextKey = useRef(1);
  const submitting = useRef(false);
  const [step, setStep] = useState(0);
  const [items, setItems] = useState<StockItemDraft[]>([]);
  const [receipt, setReceipt] = useState<StockReceiptDraft>(() => ({ purchaseNumber: '', containerNumber: '', date: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()), supplierName: '', supplierPhone: '', notes: '' }));
  const [prepared, setPrepared] = useState<ReceivePurchaseRequest | null>(null);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [supplierSearch, setSupplierSearch] = useState('');
  const [supplierQuery, setSupplierQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<ReceivePurchaseResponse | null>(null);
  const [browsing, setBrowsing] = useState(false);
  const canInventory = hasPermission(user, 'inventory.view');
  const canSuppliers = hasPermission(user, 'suppliers.view');
  useEffect(() => { const timer = setTimeout(() => setQuery(search.trim()), 300); return () => clearTimeout(timer); }, [search]);
  useEffect(() => { const timer = setTimeout(() => setSupplierQuery(supplierSearch.trim()), 300); return () => clearTimeout(timer); }, [supplierSearch]);
  const stock = useLoad(useCallback(() => !canInventory ? Promise.resolve([]) : api.inventory(query), [api, query, canInventory]));
  // A row from an earlier search must never be tappable while the new one loads.
  const stockRows = query === search.trim() ? stock.data : undefined;
  const suppliers = useLoad(useCallback(() => !canSuppliers ? Promise.resolve([]) : api.suppliers(supplierQuery), [api, supplierQuery, canSuppliers]));
  const supplierRows = supplierQuery === supplierSearch.trim() ? suppliers.data : undefined;
  const dirty = items.length > 0 || !!receipt.purchaseNumber || !!receipt.containerNumber || !!receipt.supplierName || !!receipt.notes;
  usePreventRemove((dirty || busy) && !result, ({ repeat }) => {
    if (submitting.current) { Alert.alert('Receiving stock', 'Wait for the result before leaving this screen.'); return; }
    Alert.alert(uncertain ? 'Leave this receipt?' : 'Discard receipt draft?', uncertain
      ? 'The receipt may already be saved. Check Purchases on the web before receiving it again. Leaving removes this draft from the phone.'
      : 'Your unsaved products, quantities and prices will be removed.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: () => repeat() },
    ]);
  });
  function updateItem(key: number, update: Partial<StockItemDraft>) { setItems(rows => rows.map(row => row.key === key ? { ...row, ...update } : row)); setError(null); }
  function addItem(product?: InventoryItemSummary) {
    if (product && items.some(row => normalizedCode(row.itemCode) === normalizedCode(product.itemCode))) { setError('This product is already included. Add its variants in the same item.'); return; }
    setItems(rows => [...rows, stockItem(nextKey.current++, product)]); setError(null); setSearch('');
  }
  async function advance() {
    if (busy) return;
    Keyboard.dismiss(); setError(null);
    try {
      if (step === 0) {
        purchasePreview(purchaseItems(items));
        setBusy(true);
        const resolved = await Promise.all(items.map(async item => {
          if (!canInventory) return item;
          const matches = await api.inventory(item.itemCode.trim());
          const existing = matches.find(row => item.productId ? row.productId === item.productId : normalizedCode(row.itemCode) === normalizedCode(item.itemCode));
          if (item.productId && !existing) throw new Error('A selected product was not returned. Its SKU may have changed or it may be archived. Remove it from this draft and select the current product again.');
          return existing ? refreshStockItem(item, existing) : item;
        }));
        if (resolved.some((item, index) => (['productId', 'itemCode', 'name', 'category', 'description', 'sellingPrice'] as const).some(key => item[key] !== items[index][key]))) {
          setItems(resolved); setError('Saved product details were found or changed. The current selling price and details are now shown. Your quantities and purchase costs were kept. Review them, then continue.');
        } else setStep(1);
      }
      else { setPrepared(purchaseRequest(items, receipt)); setStep(2); }
    } catch (e) { setError(e instanceof Error ? e.message : 'Check the receipt fields.'); }
    finally { setBusy(false); }
  }
  async function submit() {
    if (submitting.current || uncertain || result || !prepared) return;
    submitting.current = true; setBusy(true); setError(null);
    try {
      setResult(await api.receiveStock(prepared));
    } catch (e) {
      const ambiguous = !(e instanceof ApiError) || e.status >= 500;
      setUncertain(ambiguous);
      setError(ambiguous ? 'The result could not be confirmed. Stock may already have been received. Check the saved receipt before submitting anything again.' : e.message);
    } finally { submitting.current = false; setBusy(false); }
  }
  async function verifyReceipt() {
    if (!prepared || checking || !hasPermission(user, 'purchases.view')) return;
    setChecking(true);
    try {
      const rows = await api.purchases(prepared.containerNumber);
      const saved = rows.find(row => normalizedCode(row.containerNumber) === normalizedCode(prepared.containerNumber) && normalizedCode(row.purchaseNumber) === normalizedCode(prepared.purchaseNumber) && row.status === 'RECEIVED');
      if (saved) setResult({ id: saved.id, purchaseNumber: saved.purchaseNumber, containerNumber: saved.containerNumber, totalQuantity: saved.totalQuantity, totalMeter: saved.totalMeters, reusedItemCodes: [] });
      else setError('No matching received record was returned yet. Keep this draft and check again, or review Purchases on the web. Do not create a second batch to retry.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not check the saved receipt.'); }
    finally { setChecking(false); }
  }
  let preview: ReturnType<typeof purchasePreview> | null = null;
  try { preview = purchasePreview(purchaseItems(items)); } catch { /* Incomplete drafts have no monetary preview. */ }
  if (result) return <Screen topInset={false} contentStyle={listPage.page}>
    <SuccessHead title="Stock received" subtitle="Your receipt is saved in the store">
      <Text selectable style={[listPage.name, { marginTop: 8 }]}>{result.purchaseNumber}</Text>
      <Text selectable style={styles.label}>Batch {result.containerNumber}</Text>
      <Text style={r.savedUnits}>{result.totalQuantity.toLocaleString()} units</Text>
    </SuccessHead>
    <Entrance delay={220} style={{ gap: 8 }}>
      {hasPermission(user, 'purchases.view') && <Button icon="file-text" label="Open purchase receipt" onPress={() => router.replace({ pathname: '/purchase/[id]', params: { id: result.id } })} />}
      <View style={listPage.pair}>
        <View style={listPage.half}><Button secondary compact label="View inventory" onPress={() => router.dismissTo('/inventory')} /></View>
        <View style={listPage.half}><Button secondary compact label="Go to Home" onPress={() => router.dismissTo('/')} /></View>
      </View>
    </Entrance>
  </Screen>;
  const showProducts = !items.length || !!search.trim() || browsing;
  return <Screen topInset={false} scroll={false}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={Platform.OS === 'ios' ? 60 + insets.top : 0}>
    <StepProgress steps={['Products', 'Receipt', 'Review']} step={step} />
    <ScrollView key={step} style={{ flex: 1 }} contentContainerStyle={r.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
    {step === 0 && <>
      <Entrance style={{ gap: 8 }}>
        {canInventory ? <Field icon="search" label="Search existing products" placeholder="Product name or SKU" value={search} onChangeText={setSearch} /> : <Text style={styles.label}>Product search requires inventory access. Enter the SKU and product details manually.</Text>}
        {canInventory && showProducts && (stock.error ? <Notice message={stock.error} retry={stock.retry} /> : !stockRows ? <View style={listPage.group}>{[0, 1, 2].map(index => <View key={index} style={[listPage.row, index > 0 && listPage.divider]}><View style={{ flex: 1, gap: 7 }}><Skeleton width="55%" height={12} /><Skeleton width="42%" height={10} /></View><Skeleton width={30} height={30} /></View>)}</View> : <>
          <View style={listPage.group}>
            {stockRows.slice(0, 6).map((product, index) => {
              const added = items.some(row => normalizedCode(row.itemCode) === normalizedCode(product.itemCode));
              return <Pressable accessibilityRole="button" accessibilityLabel={`Add ${product.name || product.itemCode}${added ? ', already added' : ''}`} key={product.productId} onPress={() => addItem(product)} style={({ pressed }) => [listPage.row, index > 0 && listPage.divider, pressed && { backgroundColor: c.raised }]}>
                <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={listPage.name}>{product.name || product.itemCode}</Text><Text numberOfLines={1} style={styles.label}>{product.itemCode}, sell {product.defaultPrice == null ? 'not set' : `${money(product.defaultPrice)} per unit`}</Text></View>
                <View style={[r.add, added && { backgroundColor: c.primary }]}><Feather accessible={false} name={added ? 'check' : 'plus'} size={16} color={added ? c.onPrimary : c.accent} /></View>
              </Pressable>;
            })}
            {!stockRows.length && <View style={listPage.block}><Text style={styles.label}>No matching products. Clear the search or add a new product.</Text></View>}
          </View>
          {stockRows.length > 6 && <Text style={styles.label}>Showing 6 matches. Type a more specific name or SKU.</Text>}
        </>)}
        <View style={[styles.row, { justifyContent: 'space-between', flexWrap: 'wrap', gap: 4 }]}>
          <Pressable accessibilityRole="button" onPress={() => addItem()} style={({ pressed }) => [listPage.link, pressed && { opacity: 0.6 }]}><Feather accessible={false} name="plus" size={14} color={c.accent} /><Text style={listPage.linkText}>Add new product</Text></Pressable>
          {canInventory && items.length > 0 && !search.trim() && <Pressable accessibilityRole="button" onPress={() => setBrowsing(value => !value)} style={({ pressed }) => [listPage.link, pressed && { opacity: 0.6 }]}><Text style={listPage.linkText}>{browsing ? 'Hide products' : 'Browse products'}</Text></Pressable>}
        </View>
      </Entrance>
      {items.length > 0 && <View style={{ gap: 6 }}>
        <TitleRow title={`Products in this receipt (${items.length})`} tip="Keep purchase cost and selling price separate. A selling price is saved as the default for a new SKU. An existing or archived SKU keeps its saved selling price; change it through product editing." />
        {items.map((item, itemIndex) => <Entrance key={item.key} pop style={[listPage.group, r.item]}>
          <View style={[styles.row, { alignItems: 'flex-start', gap: 8 }]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={listPage.name}>{item.productId ? item.name || item.itemCode : item.name.trim() || `New product ${itemIndex + 1}`}</Text>
              <Text numberOfLines={1} style={styles.label}>{item.productId ? `${item.itemCode}, sell ${item.sellingPrice ? `${money(Number(item.sellingPrice))} per unit` : 'not set'}` : 'New product'}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={`Remove item ${itemIndex + 1}`} hitSlop={10} onPress={() => setItems(rows => rows.filter(row => row.key !== item.key))} style={({ pressed }) => [r.remove, pressed && { opacity: 0.6 }]}><Feather accessible={false} name="x" size={16} color={c.muted} /></Pressable>
          </View>
          {!item.productId && <>
            <Field label="Product name" value={item.name} onChangeText={name => updateItem(item.key, { name })} />
            <View style={listPage.pair}>
              <View style={listPage.half}><Field label="SKU / item code" value={item.itemCode} onChangeText={itemCode => updateItem(item.key, { itemCode })} autoCapitalize="characters" /></View>
              <View style={listPage.half}><Field label="Selling price / unit" placeholder="0.00" keyboardType="decimal-pad" value={item.sellingPrice} onChangeText={sellingPrice => updateItem(item.key, { sellingPrice })} /></View>
            </View>
            <View style={listPage.pair}>
              <View style={listPage.half}><Field label="Category (optional)" value={item.category} onChangeText={category => updateItem(item.key, { category })} /></View>
              <View style={listPage.half}><Field label="Description (optional)" value={item.description} onChangeText={description => updateItem(item.key, { description })} /></View>
            </View>
          </>}
          {item.variants.map((variant, vi) => {
            const change = (value: Partial<typeof variant>) => updateItem(item.key, { variants: item.variants.map((row, index) => index === vi ? { ...row, ...value } : row) });
            return <View key={vi} style={r.variant}>
              <View style={[styles.row, { gap: 8, alignItems: 'flex-end' }]}>
                <View style={{ flex: 1, minWidth: 0 }}><Field label="Variant / size" placeholder="Standard or Black / M" value={variant.color} onChangeText={color => change({ color })} /></View>
                {item.variants.length > 1 && <Pressable accessibilityRole="button" accessibilityLabel={`Remove variant ${vi + 1}`} hitSlop={8} onPress={() => updateItem(item.key, { variants: item.variants.filter((_, index) => index !== vi) })} style={({ pressed }) => [r.remove, { marginBottom: 8 }, pressed && { opacity: 0.6 }]}><Feather accessible={false} name="x" size={16} color={c.muted} /></Pressable>}
              </View>
              <View style={listPage.pair}>
                <View style={listPage.half}><Field label="Quantity / units" placeholder="0" keyboardType="number-pad" value={variant.quantity} onChangeText={quantity => change({ quantity })} /></View>
                <View style={listPage.half}><Field label="Purchase price / unit" placeholder="0.00" keyboardType="decimal-pad" value={variant.cost} onChangeText={cost => change({ cost })} /></View>
              </View>
            </View>;
          })}
          <Pressable accessibilityRole="button" onPress={() => updateItem(item.key, { variants: [...item.variants, emptyVariant()] })} style={({ pressed }) => [listPage.link, pressed && { opacity: 0.6 }]}><Feather accessible={false} name="plus" size={14} color={c.accent} /><Text style={listPage.linkText}>Add another variant</Text></Pressable>
        </Entrance>)}
      </View>}
    </>}
    {step === 1 && <>
      <Entrance style={{ gap: 6 }}>
        <TitleRow title="Supplier" tip="The store checks existing supplier details when this receipt is saved." />
        {receipt.supplierId ? <View style={[listPage.group, listPage.row]}>
          <Initial name={receipt.supplierName} />
          <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={listPage.name}>{receipt.supplierName}</Text><Text numberOfLines={1} style={styles.label}>{receipt.supplierPhone || 'No phone recorded'}</Text></View>
          <Pressable accessibilityRole="button" accessibilityLabel="Change supplier" onPress={() => setReceipt(row => ({ ...row, supplierId: undefined, supplierName: '', supplierPhone: '' }))} style={({ pressed }) => [listPage.link, pressed && { opacity: 0.6 }]}><Text style={listPage.linkText}>Change</Text></Pressable>
        </View> : <View style={[listPage.group, listPage.fields]}>
          {canSuppliers && <>
            <Field icon="search" label="Find existing supplier" value={supplierSearch} onChangeText={setSupplierSearch} placeholder="Find supplier by name or phone" />
            {!!supplierSearch.trim() && (suppliers.error ? <Notice message={suppliers.error} retry={suppliers.retry} /> : !supplierRows ? <Skeleton width="60%" height={13} /> : <View>
              {supplierRows.slice(0, 5).map((row, index) => <Pressable key={row.id} accessibilityRole="button" accessibilityLabel={`Choose ${row.name}`} onPress={() => setReceipt(draft => ({ ...draft, supplierId: row.id, supplierName: row.name, supplierPhone: row.phone ?? '' }))} style={({ pressed }) => [r.choice, index > 0 && listPage.divider, pressed && { backgroundColor: c.raised }]}>
                <Initial name={row.name} />
                <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={listPage.name}>{row.name}</Text><Text numberOfLines={1} style={styles.label}>{row.phone || 'No phone recorded'}</Text></View>
              </Pressable>)}
              {!supplierRows.length && <Text style={styles.label}>No matching suppliers.</Text>}
              {supplierRows.length > 5 && <Text style={styles.label}>Showing 5 matches. Refine the search.</Text>}
            </View>)}
            <View style={listPage.divider} />
          </>}
          <Field label="Or enter supplier name" value={receipt.supplierName} onChangeText={supplierName => setReceipt(row => ({ ...row, supplierName }))} />
          <Field label="Supplier phone (optional)" keyboardType="phone-pad" value={receipt.supplierPhone} onChangeText={supplierPhone => setReceipt(row => ({ ...row, supplierPhone }))} />
        </View>}
      </Entrance>
      <Entrance delay={80} style={{ gap: 6 }}>
        <TitleRow title="Receipt" tip="Each receipt creates its own stock batch." />
        <View style={[listPage.group, listPage.fields]}>
          <Field label="Supplier invoice / receipt number" value={receipt.purchaseNumber} onChangeText={purchaseNumber => setReceipt(row => ({ ...row, purchaseNumber }))} autoCapitalize="characters" />
          <Field label="Unique batch / container number" value={receipt.containerNumber} onChangeText={containerNumber => setReceipt(row => ({ ...row, containerNumber }))} autoCapitalize="characters" />
          <Field label="Receipt date, YYYY-MM-DD" placeholder="2026-10-22" value={receipt.date} onChangeText={date => setReceipt(row => ({ ...row, date }))} />
          <Field label="Notes (optional)" value={receipt.notes} multiline onChangeText={notes => setReceipt(row => ({ ...row, notes }))} />
        </View>
      </Entrance>
    </>}
    {step === 2 && prepared && <>
      <Entrance><LinearGradient colors={[c.heroStart, c.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={listPage.heroCard}>
        <Text style={listPage.heroLabel}>Purchase cost, preview</Text>
        <Text adjustsFontSizeToFit numberOfLines={1} style={listPage.heroTotal}>{money(preview?.cost ?? 0)}</Text>
        <Text style={listPage.heroLabel}>{preview?.quantity.toLocaleString()} units, {preview?.variants} variants</Text>
      </LinearGradient></Entrance>
      <Entrance delay={80} style={[listPage.group, listPage.block, { gap: 1 }]}>
        <Text style={listPage.name}>{receipt.supplierName}</Text>
        <Text style={styles.label}>{prepared.purchaseNumber}</Text>
        <Text style={styles.label}>Batch {prepared.containerNumber}, {receipt.date}</Text>
        {receipt.notes ? <Text style={styles.label}>{receipt.notes}</Text> : null}
      </Entrance>
      <Entrance delay={140} style={{ gap: 6 }}>
        <TitleRow title={`Products (${prepared.items.length})`} tip="The store calculates the saved purchase cost and creates a separate batch. Supplier payments are recorded separately. Selling prices do not change purchase cost." />
        <View style={listPage.group}>{prepared.items.map((item, index) => <View key={items[index].key} style={[listPage.block, index > 0 && listPage.divider]}>
          <View>
            <Text numberOfLines={1} style={listPage.name}>{item.name || item.itemCode}</Text>
            <Text numberOfLines={1} style={styles.label}>{item.itemCode}</Text>
            <Text style={r.sell}>Sell per unit: {items[index].sellingPrice ? money(Number(items[index].sellingPrice)) : 'Not set'}{items[index].productId ? ', saved default' : ', new SKU default'}</Text>
          </View>
          {item.colors.map(variant => <View key={variant.color} style={[styles.row, { gap: 8, alignItems: 'flex-start' }]}>
            <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={r.variantName}>{variant.color}</Text><Text numberOfLines={1} style={styles.label}>{variant.quantity.toLocaleString()} × {money(variant.unitCost ?? 0)} purchase per unit</Text></View>
            <Text style={listPage.amount}>{money(purchasePreview([{ ...item, colors: [variant] }]).cost)}</Text>
          </View>)}
        </View>)}</View>
      </Entrance>
    </>}
    {uncertain && <View style={[listPage.group, listPage.block, { gap: 8 }]}>
      {hasPermission(user, 'purchases.view') && <Button secondary compact label="Check saved receipt" loading={checking} onPress={() => void verifyReceipt()} />}
      <Text style={styles.label}>Keep the same receipt and batch numbers. This screen will not automatically submit again. You can also check Purchases on the web.</Text>
    </View>}
    </ScrollView>
    <View style={[r.footer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {error && <View accessibilityRole="alert" style={r.error}><Feather accessible={false} name="alert-circle" size={16} color={c.danger} /><Text style={r.errorText}>{error}</Text></View>}
      {!uncertain && <View style={[styles.row, { gap: 10 }]}>
        {step > 0 && <IconButton icon="arrow-left" label="Back to edit" onPress={() => { if (busy) return; setStep(value => value - 1); setError(null); }} />}
        <View style={{ minWidth: 72, flexShrink: 1 }}>
          <Text style={styles.label}>Purchase cost</Text>
          <Text adjustsFontSizeToFit numberOfLines={1} style={r.footerTotal}>{preview ? money(preview.cost) : '—'}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>{step < 2 ? <Button label={step === 0 ? 'Continue' : 'Review stock'} loading={busy} onPress={() => void advance()} /> : <Button label="Receive stock" icon="check" loading={busy} onPress={() => void submit()} />}</View>
      </View>}
    </View>
  </KeyboardAvoidingView></Screen>;
}
const r = StyleSheet.create({
  content: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 4, paddingBottom: 16, gap: 14 },
  add: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accentWash },
  item: { padding: 12, gap: 8, marginBottom: 2 },
  remove: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: c.raised },
  variant: { gap: 8, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
  choice: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  sell: { color: c.accent, fontSize: 12, lineHeight: 17, fontWeight: '600' },
  variantName: { color: c.text, fontSize: 13, lineHeight: 19, fontWeight: '500' },
  savedUnits: { color: c.text, fontSize: 26, lineHeight: 34, fontWeight: '700', letterSpacing: -0.5, marginTop: 4, fontVariant: ['tabular-nums'] },
  footer: { gap: 8, paddingHorizontal: 16, paddingTop: 10, backgroundColor: c.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border, elevation: 8, shadowColor: c.heroEnd, shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: -4 } },
  footerTotal: { color: c.text, fontSize: 18, lineHeight: 24, fontWeight: '700', letterSpacing: -0.3, fontVariant: ['tabular-nums'] },
  error: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  errorText: { flex: 1, color: c.danger, fontSize: 13, lineHeight: 19 },
});
