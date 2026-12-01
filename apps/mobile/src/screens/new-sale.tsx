import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Animated, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { LinearGradient } from 'expo-linear-gradient';
import { hasPermission, saleLineAmount, type CreateSaleRequest, type CreateSaleResponse, type ProductSearchResult } from '@versity/contracts';
import { useSession } from '../auth/session';
import { BottomSheet } from '../components/bottom-sheet';
import { Chip, TitleRow, listPage } from '../components/list-page';
import { Entrance, Skeleton, usePressMotion } from '../components/motion';
import { StepProgress } from '../components/step-progress';
import { Text } from '../components/text';
import { Button, Field, IconButton, Notice, Screen, styles } from '../components/ui';
import { ApiError } from '../lib/api';
import { initialPaymentMethod } from '../lib/settings-draft';
import { useLoad } from '../lib/use-load';
import { pickedSaleRow, salePreview, saleRequest, type CheckoutDraft, type SaleRowDraft } from '../lib/sale-draft';
import { colors as c, money, radius } from '../theme';

export function NewSaleScreen() {
  const { user } = useSession();
  if (!hasPermission(user, 'sales.create')) return <Screen topInset={false}><Notice title="Sale creation unavailable" message="Your account needs permission to create sales." /><Button label="Go to Home" onPress={() => router.dismissTo('/')} /></Screen>;
  return <NewSaleForm />;
}
function NewSaleForm() {
  const { api } = useSession();
  const insets = useSafeAreaInsets();
  const nextKey = useRef(1);
  const saving = useRef(false);
  const methodChosen = useRef(false);
  const defaultApplied = useRef(false);
  const [step, setStep] = useState(0);
  const [rows, setRows] = useState<SaleRowDraft[]>([]);
  const [checkout, setCheckout] = useState<CheckoutDraft>({ customerName: '', phone: '', email: '', address: '', discount: '0', received: '0', method: 'CASH', notes: '' });
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerQuery, setCustomerQuery] = useState('');
  const [prepared, setPrepared] = useState<CreateSaleRequest | null>(null);
  const [result, setResult] = useState<CreateSaleResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lookup, setLookup] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  const [picked, setPicked] = useState<{ product: ProductSearchResult; quantity: string; price: string } | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [pickError, setPickError] = useState<string | null>(null);
  useEffect(() => { const timer = setTimeout(() => setQuery(search.trim()), 300); return () => clearTimeout(timer); }, [search]);
  useEffect(() => { const timer = setTimeout(() => setCustomerQuery(customerSearch.trim()), 300); return () => clearTimeout(timer); }, [customerSearch]);
  const storeSettings = useLoad(useCallback(() => api.settings(), [api]));
  useEffect(() => {
    if (!storeSettings.data || defaultApplied.current || methodChosen.current || step >= 2) return;
    const saved = storeSettings.data.defaultPaymentMethod;
    if (!['CASH', 'BANK', 'MOBILE_BANKING', 'OTHER'].includes(saved)) return;
    defaultApplied.current = true;
    setCheckout(current => ({ ...current, method: initialPaymentMethod(saved, current.method, methodChosen.current) as CheckoutDraft['method'] }));
  }, [storeSettings.data, step]);
  const products = useLoad(useCallback(() => api.products(query), [api, query]));
  // A row from an earlier search must never be tappable while the new one loads.
  const productRows = query === search.trim() ? products.data : undefined;
  const customers = useLoad(useCallback(() => api.customers(customerQuery), [api, customerQuery]));
  const customerRows = customerQuery === customerSearch.trim() ? customers.data : undefined;
  const matches = useLoad(useCallback(() => lookup ? api.sales(checkout.customerName) : Promise.resolve([]), [api, checkout.customerName, lookup]));
  const dirty = rows.length > 0 || !!checkout.customerName || !!checkout.notes;
  usePreventRemove((dirty || busy) && !result, ({ repeat }) => {
    if (saving.current) { Alert.alert('Saving sale', 'Wait for the result before leaving this screen.'); return; }
    Alert.alert(uncertain ? 'Leave this sale draft?' : 'Discard sale draft?', uncertain
      ? 'This sale may already be saved. Review Sales before making another sale. Leaving removes this draft.'
      : 'Your unsaved products, prices and payment details will be removed.', [
      { text: 'Keep draft', style: 'cancel' }, { text: 'Leave', style: 'destructive', onPress: () => repeat() },
    ]);
  });
  function openProduct(product: ProductSearchResult) {
    Keyboard.dismiss();
    setPicked({ product, quantity: '1', price: product.defaultPrice == null ? '' : String(product.defaultPrice) });
    setPickError(null); setSheetOpen(true);
  }
  function addPicked(next: boolean) {
    if (!picked) return;
    try {
      const updated = pickedSaleRow(rows, { key: nextKey.current, ...picked });
      nextKey.current++;
      setRows(updated); setSheetOpen(false); setError(null);
      if (!next) { setBrowsing(true); return; }
      salePreview(updated); setBrowsing(false); setStep(1);
    } catch (e) { setPickError(e instanceof Error ? e.message : 'Check the quantity and price.'); }
  }
  function updateRow(key: number, change: Partial<SaleRowDraft>) { setRows(current => current.map(row => row.key === key ? { ...row, ...change } : row)); setError(null); }
  function updateCheckout(change: Partial<CheckoutDraft>) { if (change.method) methodChosen.current = true; setCheckout(current => ({ ...current, ...change })); setError(null); }
  function advance() {
    Keyboard.dismiss(); setError(null);
    try {
      if (step === 0) { salePreview(rows); setStep(1); }
      else { if (!defaultApplied.current && !methodChosen.current) throw new Error('Wait for the store payment default, or choose a payment method explicitly.'); setPrepared(saleRequest(rows, checkout, new Date().toISOString())); setStep(2); }
    } catch (e) { setError(e instanceof Error ? e.message : 'Check the sale details.'); }
  }
  async function submit() {
    if (saving.current || uncertain || result || !prepared) return;
    saving.current = true; setBusy(true); setError(null);
    try { setResult(await api.createSale(prepared)); }
    catch (e) {
      const ambiguous = !(e instanceof ApiError) || e.status >= 500;
      setUncertain(ambiguous);
      setError(ambiguous ? 'The sale result could not be confirmed. It may already be saved. Review invoices before creating another sale; this draft will not be submitted again automatically.' : e.message);
    } finally { saving.current = false; setBusy(false); }
  }
  function refreshRowStock() {
    if (!products.data) return;
    setRows(current => current.map(row => {
      const fresh = products.data!.find(product => product.variantId === row.product.variantId);
      return fresh ? { ...row, product: fresh } : row;
    }));
    setError('Stock updated for variants in the current search results. Selling prices and quantities in your draft were kept.');
  }
  let preview: ReturnType<typeof salePreview> | null = null;
  try { preview = salePreview(rows, checkout.discount, checkout.received); } catch { /* Partial fields do not imply a zero total. */ }
  if (result) return <Screen topInset={false} contentStyle={{ padding: 16, gap: 16, paddingTop: 28 }}>
    <View style={{ alignItems: 'center', gap: 12 }}>
      <Entrance pop><View style={n.savedIcon}><Feather accessible={false} name="check" size={28} color={c.success} /></View></Entrance>
      <Entrance delay={100} style={{ alignItems: 'center' }}>
        <Text accessibilityRole="header" style={n.savedTitle}>Sale completed</Text>
        <Text selectable style={styles.label}>{result.invoiceNumber}</Text>
        <Text style={n.savedTotal}>{money(result.totalAmount)}</Text>
        <Text style={styles.label}>Saved by your store</Text>
      </Entrance>
    </View>
    <Entrance delay={180} style={[listPage.group, n.block]}><Total label="Paid on this invoice" amount={result.paidAmount} /><Total label="Due on this invoice" amount={result.dueAmount} /><Total label="Change to return" amount={result.changeAmount} /></Entrance>
    <Entrance delay={240} style={{ gap: 8 }}>
      <Button icon="file-text" label="Open invoice" onPress={() => router.replace({ pathname: '/sale/[id]', params: { id: result.id } })} />
      <Button secondary label="Back to Sales" onPress={() => router.dismissTo('/sales')} />
    </Entrance>
  </Screen>;
  const showProducts = !rows.length || !!search.trim() || browsing;
  return <Screen topInset={false} scroll={false}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={Platform.OS === 'ios' ? 60 + insets.top : 0}>
    <StepProgress steps={['Products', 'Payment', 'Review']} step={step} />
    <ScrollView key={step} style={{ flex: 1 }} contentContainerStyle={n.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
    {step === 0 && <>
      <Entrance style={{ gap: 8 }}>
        <View style={[styles.row, { gap: 8 }]}>
          <View style={{ flex: 1, minWidth: 0 }}><Field icon="search" label="Find a product or variant" placeholder="Name, SKU or variant" value={search} onChangeText={setSearch} autoCorrect={false} /></View>
          <IconButton icon="refresh-cw" label="Refresh product results" onPress={products.retry} />
        </View>
        {!showProducts && <Pressable accessibilityRole="button" onPress={() => setBrowsing(true)} style={({ pressed }) => [n.link, pressed && { opacity: 0.6 }]}><Feather accessible={false} name="plus" size={14} color={c.accent} /><Text style={n.linkText}>Browse products</Text></Pressable>}
        {showProducts && (products.error ? <Notice message={products.error} retry={products.retry} /> : !productRows ? <View style={listPage.group}>{[0, 1, 2].map(index => <View key={index} style={[listPage.row, index > 0 && listPage.divider]}><View style={{ flex: 1, gap: 7 }}><Skeleton width="55%" height={12} /><Skeleton width="42%" height={10} /></View><Skeleton width={30} height={30} /></View>)}</View> : <>
          <View style={listPage.group}>
            {productRows.slice(0, 8).map((product, index) => {
              const added = rows.filter(row => row.product.variantId === product.variantId).length;
              const empty = product.availableQuantity < 1;
              return <Pressable key={product.variantId} disabled={empty} accessibilityRole="button" accessibilityState={{ disabled: empty }} accessibilityLabel={`Choose ${product.name || product.itemCode}, ${product.color || 'Standard'}${added ? `, ${added} rows added` : ''}`} onPress={() => openProduct(product)}
                style={({ pressed }) => [listPage.row, index > 0 && listPage.divider, empty && { opacity: 0.5 }, pressed && { backgroundColor: c.raised }]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={n.name}>{product.name || product.itemCode}</Text>
                  <Text numberOfLines={1} style={styles.label}>{product.itemCode}, {product.color || 'Standard'}</Text>
                  <Text numberOfLines={1} style={n.stock}>{product.availableQuantity.toLocaleString()} available, {product.defaultPrice == null ? 'price not set' : `${money(product.defaultPrice)} per unit`}</Text>
                </View>
                <View style={[n.add, added > 0 && { backgroundColor: c.primary }]}>{added > 0 ? <Text style={n.addCount}>{added}</Text> : <Feather accessible={false} name={empty ? 'slash' : 'plus'} size={16} color={c.accent} />}</View>
              </Pressable>;
            })}
            {!productRows.length && <View style={n.block}><Text style={styles.label}>No matching products. Try another name or SKU.</Text></View>}
          </View>
          {productRows.length > 8 && <Text style={styles.label}>Showing 8 variants. Refine the search to find others.</Text>}
          {rows.length > 0 && <View style={[styles.row, { justifyContent: 'space-between', flexWrap: 'wrap', gap: 4 }]}>
            <Pressable accessibilityRole="button" disabled={products.loading} onPress={refreshRowStock} style={({ pressed }) => [n.link, (pressed || products.loading) && { opacity: 0.6 }]}><Feather accessible={false} name="rotate-cw" size={14} color={c.accent} /><Text style={n.linkText}>Use stock from these results</Text></Pressable>
            {!search.trim() && <Pressable accessibilityRole="button" onPress={() => setBrowsing(false)} style={({ pressed }) => [n.link, pressed && { opacity: 0.6 }]}><Text style={n.linkText}>Hide products</Text></Pressable>}
          </View>}
        </>)}
      </Entrance>
      {rows.length > 0 ? <View style={{ gap: 6 }}>
        <TitleRow title={`Items in this sale (${rows.length})`} tip="Prices apply to this sale. The saved product default stays unchanged." />
        {rows.map(row => {
          let lineTotal: number | null = null;
          try { lineTotal = saleLineAmount(Number(row.quantity), Number(row.price)); } catch { /* Incomplete amount. */ }
          const quantity = Number(row.quantity);
          return <Entrance key={row.key} pop style={[listPage.group, n.item]}>
            <View style={[styles.row, { alignItems: 'flex-start', gap: 8 }]}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={n.name}>{row.product.name || row.product.itemCode}</Text>
                <Text numberOfLines={1} style={styles.label}>{row.product.itemCode}, {row.product.color || 'Standard'}, {row.product.availableQuantity.toLocaleString()} units when loaded</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${row.product.name || row.product.itemCode}`} hitSlop={10} onPress={() => setRows(current => current.filter(item => item.key !== row.key))} style={({ pressed }) => [n.remove, pressed && { opacity: 0.6 }]}><Feather accessible={false} name="x" size={16} color={c.muted} /></Pressable>
            </View>
            <View style={[styles.row, { gap: 8, alignItems: 'flex-end' }]}>
              <View style={{ gap: 4 }}>
                <Text style={styles.label}>Quantity</Text>
                <View style={n.stepper}>
                  <StepButton icon="minus" label="Reduce quantity" disabled={!Number.isFinite(quantity) || quantity <= 1} onPress={() => updateRow(row.key, { quantity: String(quantity - 1) })} />
                  <TextInput accessibilityLabel="Quantity / units" value={row.quantity} onChangeText={value => updateRow(row.key, { quantity: value })} keyboardType="number-pad" selectionColor={c.accent} style={n.stepperInput} />
                  <StepButton icon="plus" label="Increase quantity" disabled={!Number.isFinite(quantity)} onPress={() => updateRow(row.key, { quantity: String(quantity + 1) })} />
                </View>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}><Field label="Price per unit" value={row.price} onChangeText={price => updateRow(row.key, { price })} keyboardType="decimal-pad" placeholder="0.00" /></View>
            </View>
            {lineTotal != null && <Total label="Line total" amount={lineTotal} strong />}
          </Entrance>;
        })}
      </View> : null}
    </>}
    {step === 1 && <>
      <Entrance style={{ gap: 6 }}>
        <TitleRow title="Customer" tip="A matching phone links the existing customer. A name alone does not identify an existing account." />
        {checkout.customerId ? <View style={[listPage.group, listPage.row]}>
          <View style={n.initial}><Text style={n.initialText}>{checkout.customerName.trim().charAt(0).toUpperCase() || '?'}</Text></View>
          <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={n.name}>{checkout.customerName}</Text><Text numberOfLines={1} style={styles.label}>{checkout.phone || 'No phone recorded'}</Text></View>
          <Pressable accessibilityRole="button" accessibilityLabel="Change customer" onPress={() => updateCheckout({ customerId: undefined, customerName: '', phone: '', email: '', address: '' })} style={({ pressed }) => [n.link, pressed && { opacity: 0.6 }]}><Text style={n.linkText}>Change</Text></Pressable>
        </View> : <View style={[listPage.group, n.block, { gap: 10 }]}>
          <Field icon="search" label="Find existing customer" placeholder="Find customer by name or phone" value={customerSearch} onChangeText={setCustomerSearch} />
          {!!customerSearch.trim() && (customers.error ? <Notice message={customers.error} retry={customers.retry} /> : !customerRows ? <Skeleton width="60%" height={13} /> : <View>
            {customerRows.slice(0, 5).map((customer, index) => <Pressable key={customer.id} accessibilityRole="button" accessibilityLabel={`Select ${customer.name}, ${customer.phone || 'no phone'}`} onPress={() => updateCheckout({ customerId: customer.id, customerName: customer.name, phone: customer.phone ?? '', email: customer.email ?? '', address: customer.address ?? '' })}
              style={({ pressed }) => [n.customer, index > 0 && listPage.divider, pressed && { backgroundColor: c.raised }]}>
              <View style={n.initial}><Text style={n.initialText}>{customer.name.trim().charAt(0).toUpperCase() || '?'}</Text></View>
              <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={n.name}>{customer.name}</Text><Text numberOfLines={1} style={styles.label}>{customer.phone || 'No phone recorded'}</Text></View>
            </Pressable>)}
            {!customerRows.length && <Text style={styles.label}>No matching customers.</Text>}
            {customerRows.length > 5 && <Text style={styles.label}>Showing 5 customers. Refine the search.</Text>}
          </View>)}
          <View style={listPage.divider} />
          <Field label="Or enter customer name" value={checkout.customerName} onChangeText={customerName => updateCheckout({ customerName })} />
          <Field label="Bangladesh mobile (optional)" value={checkout.phone} keyboardType="phone-pad" onChangeText={phone => updateCheckout({ phone })} />
          <View style={n.pair}>
            <View style={n.half}><Field label="Email (optional)" value={checkout.email} autoCapitalize="none" keyboardType="email-address" onChangeText={email => updateCheckout({ email })} /></View>
            <View style={n.half}><Field label="Address (optional)" value={checkout.address} onChangeText={address => updateCheckout({ address })} /></View>
          </View>
        </View>}
      </Entrance>
      <Entrance delay={80} style={{ gap: 6 }}>
        <TitleRow title="Payment for this invoice" tip="Extra money is change to return. It does not pay the customer’s previous due." />
        <View style={[listPage.group, n.block, { gap: 10 }]}>
          {!defaultApplied.current && !methodChosen.current && (storeSettings.loading ? <Text style={styles.label}>Loading store payment default… You can choose a method explicitly.</Text> : <Notice title="Payment default unavailable" message="Choose a payment method explicitly to continue, or retry loading the store default." retry={storeSettings.retry} />)}
          <View style={{ gap: 4 }}>
            <Text style={styles.label}>Payment method</Text>
            <View style={n.methods}>{(['CASH', 'BANK', 'MOBILE_BANKING', 'OTHER'] as const).map(method => <Chip key={method} label={method === 'MOBILE_BANKING' ? 'Mobile banking' : method.charAt(0) + method.slice(1).toLowerCase()} selected={checkout.method === method} onPress={() => updateCheckout({ method })} tinted />)}</View>
          </View>
          <View style={n.pair}>
            <View style={n.half}><Field label="Discount amount" value={checkout.discount} keyboardType="decimal-pad" onChangeText={discount => updateCheckout({ discount })} /></View>
            <View style={n.half}><Field label="Amount received" value={checkout.received} keyboardType="decimal-pad" onChangeText={received => updateCheckout({ received })} /></View>
          </View>
          {preview && <Pressable accessibilityRole="button" accessibilityLabel={`Set amount received to the full total, ${money(preview.total)}`} onPress={() => updateCheckout({ received: String(preview!.total) })} style={({ pressed }) => [n.link, { alignSelf: 'flex-end' }, pressed && { opacity: 0.6 }]}><Feather accessible={false} name="check" size={14} color={c.accent} /><Text style={n.linkText}>Received in full</Text></Pressable>}
          <Field label="Sale notes (optional)" value={checkout.notes} multiline onChangeText={notes => updateCheckout({ notes })} />
        </View>
      </Entrance>
      {preview && <Entrance delay={140} style={{ gap: 6 }}>
        <Text accessibilityRole="header" style={n.section}>Invoice estimate</Text>
        <View style={[listPage.group, n.block]}><Total label="Subtotal" amount={preview.subtotal} /><Total label="Discount" amount={preview.discount} /><Total label="Received" amount={Number(checkout.received)} /><Total label="Due on this invoice" amount={preview.due} /><Total label="Change to return" amount={preview.change} /></View>
      </Entrance>}
    </>}
    {step === 2 && prepared && <>
      {preview && <Entrance><LinearGradient colors={[c.heroStart, c.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={n.hero}>
        <Text style={n.heroLabel}>Invoice total, estimate</Text>
        <Text adjustsFontSizeToFit numberOfLines={1} style={n.heroTotal}>{money(preview.total)}</Text>
        <View style={n.panel}>
          <HeroValue label="Received" amount={Number(checkout.received)} />
          <HeroValue label="Due" amount={preview.due} />
          <HeroValue label="Change" amount={preview.change} />
        </View>
        <Text style={n.heroLabel}>Subtotal {money(preview.subtotal)}, discount {money(preview.discount)}</Text>
      </LinearGradient></Entrance>}
      <Entrance delay={80} style={{ gap: 6 }}>
        <Text accessibilityRole="header" style={n.section}>Customer</Text>
        <View style={[listPage.group, listPage.row]}>
          <View style={n.initial}><Text style={n.initialText}>{checkout.customerName.trim().charAt(0).toUpperCase() || '?'}</Text></View>
          <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={n.name}>{checkout.customerName}</Text><Text numberOfLines={1} style={styles.label}>{checkout.phone || 'No phone recorded'}, {checkout.method.replaceAll('_', ' ').toLowerCase()}</Text></View>
        </View>
      </Entrance>
      <Entrance delay={140} style={{ gap: 6 }}>
        <TitleRow title={`Items (${rows.length})`} tip="Confirm once to save the sale, allocate available stock and create the invoice. Your store verifies stock and calculates the final totals." />
        <View style={listPage.group}>{rows.map((row, index) => <View key={row.key} style={[listPage.row, index > 0 && listPage.divider]}>
          <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={n.name}>{row.product.name || row.product.itemCode}</Text><Text numberOfLines={1} style={styles.label}>{row.product.itemCode}, {row.product.color || 'Standard'}</Text></View>
          <Text style={n.amount}>{row.quantity} × {money(Number(row.price))}</Text>
        </View>)}</View>
        {!!checkout.notes && <Text style={styles.label}>{checkout.notes}</Text>}
      </Entrance>
    </>}
    {uncertain && <View style={[listPage.group, n.block, { gap: 8 }]}><Text style={n.section}>Review saved invoices</Text><Text style={styles.label}>This sale has no unique retry reference. Matching amounts or customer names cannot prove whether it was saved. Open an invoice and compare its items and time before making another sale.</Text>
      <Button secondary compact label="Find recent invoices" onPress={() => { setLookup(true); matches.retry(); }} />
      {lookup && (matches.loading ? <Skeleton width="60%" height={13} /> : matches.error ? <Notice message={matches.error} retry={matches.retry} /> : <>
        {matches.data?.slice(0, 8).map(sale => <Pressable key={sale.id} accessibilityRole="button" accessibilityLabel={`Review ${sale.invoiceNumber}`} onPress={() => router.push({ pathname: '/sale/[id]', params: { id: sale.id } })} style={({ pressed }) => ({ paddingVertical: 8, opacity: pressed ? 0.65 : 1 })}><Text style={n.name}>{sale.invoiceNumber}, {money(sale.totalAmount)}</Text><Text style={styles.label}>{sale.customerName}, {new Date(sale.soldAt).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' })}</Text></Pressable>)}
        {!matches.data?.length && <Text style={styles.label}>No matching invoices were returned. This does not confirm that the sale failed. Check Sales on the web too.</Text>}
      </>)}
    </View>}
    </ScrollView>
    <View style={[n.footer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {error && <View accessibilityRole="alert" style={n.error}><Feather accessible={false} name="alert-circle" size={16} color={c.danger} /><Text style={n.errorText}>{error}</Text></View>}
      {!uncertain && <View style={[styles.row, { gap: 10 }]}>
        {step > 0 && <IconButton icon="arrow-left" label="Back to edit" onPress={() => { if (busy) return; setStep(value => value - 1); setError(null); }} />}
        <View style={{ minWidth: 72, flexShrink: 1 }}>
          <Text style={styles.label}>Total</Text>
          <Text adjustsFontSizeToFit numberOfLines={1} style={n.footerTotal}>{preview ? money(preview.total) : '—'}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>{step < 2 ? <Button label={step === 0 ? 'Continue' : 'Review sale'} onPress={advance} /> : <Button label="Complete sale" icon="check" loading={busy} onPress={() => void submit()} />}</View>
      </View>}
    </View>
    <BottomSheet visible={sheetOpen} label="Add product to sale" onClose={() => setSheetOpen(false)}>
      {picked && <PickedProduct picked={picked} taken={rows.filter(row => row.product.variantId === picked.product.variantId).reduce((sum, row) => sum + (Number(row.quantity) || 0), 0)}
        error={pickError} onChange={change => { setPicked(value => value && { ...value, ...change }); setPickError(null); }}
        onClose={() => setSheetOpen(false)} onAdd={() => addPicked(false)} onContinue={() => addPicked(true)} />}
    </BottomSheet>
  </KeyboardAvoidingView></Screen>;
}
function PickedProduct({ picked, taken, error, onChange, onClose, onAdd, onContinue }: {
  picked: { product: ProductSearchResult; quantity: string; price: string }; taken: number; error: string | null;
  onChange: (change: { quantity?: string; price?: string }) => void; onClose: () => void; onAdd: () => void; onContinue: () => void;
}) {
  const { product } = picked;
  const quantity = Number(picked.quantity);
  const left = product.availableQuantity - taken;
  let lineTotal: number | null = null;
  try { lineTotal = saleLineAmount(quantity, Number(picked.price)); } catch { /* Incomplete amount. */ }
  return <>
    <View style={[styles.row, { alignItems: 'flex-start', gap: 8 }]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text accessibilityRole="header" numberOfLines={2} style={n.sheetTitle}>{product.name || product.itemCode}</Text>
        <Text numberOfLines={1} style={styles.label}>{product.itemCode}, {product.color || 'Standard'}</Text>
      </View>
      <IconButton icon="x" label="Close" onPress={onClose} />
    </View>
    <View style={[listPage.group, n.sheetStock]}>
      <Text style={n.stock}>{left.toLocaleString()} available{taken > 0 ? `, ${taken.toLocaleString()} already in this sale` : ''}</Text>
    </View>
    <View style={[styles.row, { gap: 8, alignItems: 'flex-end' }]}>
      <View style={{ gap: 4 }}>
        <Text style={styles.label}>Quantity</Text>
        <View style={n.stepper}>
          <StepButton icon="minus" label="Reduce quantity" disabled={!Number.isFinite(quantity) || quantity <= 1} onPress={() => onChange({ quantity: String(quantity - 1) })} />
          <TextInput accessibilityLabel="Quantity / units" value={picked.quantity} onChangeText={value => onChange({ quantity: value })} keyboardType="number-pad" selectionColor={c.accent} style={n.stepperInput} />
          <StepButton icon="plus" label="Increase quantity" disabled={!Number.isFinite(quantity) || quantity >= left} onPress={() => onChange({ quantity: String(quantity + 1) })} />
        </View>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}><Field label="Price per unit" value={picked.price} onChangeText={price => onChange({ price })} keyboardType="decimal-pad" placeholder="0.00" /></View>
    </View>
    <Total label="Line total" amount={lineTotal ?? 0} strong />
    {!!error && <View accessibilityRole="alert" style={n.error}><Feather accessible={false} name="alert-circle" size={16} color={c.danger} /><Text style={n.errorText}>{error}</Text></View>}
    <View style={n.pair}>
      <View style={n.half}><Button secondary label="Add more items" onPress={onAdd} /></View>
      <View style={n.half}><Button icon="arrow-right" label="Add & continue" onPress={onContinue} /></View>
    </View>
  </>;
}
function StepButton({ icon, label, disabled, onPress }: { icon: 'plus' | 'minus'; label: string; disabled: boolean; onPress: () => void }) {
  const press = usePressMotion(0.85);
  return <Animated.View style={press.style}><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} style={[n.stepButton, disabled && { opacity: 0.35 }]}>
    <Feather accessible={false} name={icon} size={15} color={c.accent} />
  </Pressable></Animated.View>;
}
function HeroValue({ label, amount }: { label: string; amount: number }) {
  return <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={n.heroLabel}>{label}</Text><Text adjustsFontSizeToFit numberOfLines={1} style={n.heroValue}>{money(amount)}</Text></View>;
}
function Total({ label, amount, strong = false }: { label: string; amount: number; strong?: boolean }) {
  return <View style={[styles.row, { justifyContent: 'space-between', alignItems: 'flex-start' }]}><Text style={[strong ? n.name : n.detail, { flex: 1 }]}>{label}</Text><Text style={[strong ? n.amount : n.detailValue, { textAlign: 'right', flexShrink: 1 }]}>{money(amount)}</Text></View>;
}
const n = StyleSheet.create({
  content: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 4, paddingBottom: 16, gap: 14 },
  section: { color: c.text, fontSize: 14, lineHeight: 20, fontWeight: '700' },
  name: { color: c.text, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  stock: { color: c.accent, fontSize: 12, lineHeight: 17, fontWeight: '500' },
  amount: { color: c.text, fontSize: 14, lineHeight: 20, fontWeight: '700', fontVariant: ['tabular-nums'] },
  detail: { color: c.muted, fontSize: 13, lineHeight: 19 },
  detailValue: { color: c.text, fontSize: 13, lineHeight: 19, fontVariant: ['tabular-nums'] },
  block: { paddingHorizontal: 12, paddingVertical: 10, gap: 6 },
  add: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accentWash },
  addCount: { color: c.onPrimary, fontSize: 12, fontWeight: '700' },
  link: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 5 },
  linkText: { color: c.accent, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  item: { padding: 12, gap: 8 },
  remove: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: c.raised },
  stepper: { height: 44, flexDirection: 'row', alignItems: 'center', borderRadius: radius.sm, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
  stepButton: { width: 36, height: 42, alignItems: 'center', justifyContent: 'center' },
  stepperInput: { width: 42, height: 42, padding: 0, textAlign: 'center', color: c.text, fontSize: 14, fontFamily: 'Manrope_700Bold' },
  pair: { flexDirection: 'row', gap: 8 },
  half: { flex: 1, minWidth: 0 },
  methods: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  customer: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  initial: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accentWash },
  initialText: { color: c.accent, fontSize: 14, fontWeight: '700' },
  hero: { paddingHorizontal: 14, paddingVertical: 12, gap: 2, borderRadius: radius.md, overflow: 'hidden' },
  heroLabel: { color: c.heroMuted, fontSize: 12, lineHeight: 17 },
  heroTotal: { color: c.onPrimary, fontSize: 26, lineHeight: 34, fontWeight: '700', letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  panel: { flexDirection: 'row', gap: 10, marginVertical: 6, paddingHorizontal: 10, paddingVertical: 8, borderRadius: radius.sm, backgroundColor: c.heroPanel },
  heroValue: { color: c.onPrimary, fontSize: 14, lineHeight: 20, fontWeight: '700', fontVariant: ['tabular-nums'] },
  info: { flexDirection: 'row', gap: 8, padding: 10, borderRadius: radius.md, backgroundColor: c.accentWash },
  footer: { gap: 8, paddingHorizontal: 16, paddingTop: 10, backgroundColor: c.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border, elevation: 8, shadowColor: c.heroEnd, shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: -4 } },
  footerTotal: { color: c.text, fontSize: 18, lineHeight: 24, fontWeight: '700', letterSpacing: -0.3, fontVariant: ['tabular-nums'] },
  error: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  errorText: { flex: 1, color: c.danger, fontSize: 13, lineHeight: 19 },
  savedIcon: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: c.successSurface },
  sheetTitle: { color: c.text, fontSize: 17, lineHeight: 23, fontWeight: '700', letterSpacing: -0.2 },
  sheetStock: { paddingHorizontal: 12, paddingVertical: 9 },
  savedTitle: { color: c.text, fontSize: 19, lineHeight: 25, fontWeight: '700', letterSpacing: -0.3 },
  savedTotal: { color: c.text, fontSize: 26, lineHeight: 34, fontWeight: '700', letterSpacing: -0.5, marginTop: 8, fontVariant: ['tabular-nums'] },
});
