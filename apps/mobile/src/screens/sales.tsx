import { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { hasPermission, type SaleInvoice, type SaleSummary } from '@versity/contracts';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSession } from '../auth/session';
import { Text } from '../components/text';
import { useTabBarSpace } from '../components/tab-space';
import { Chip, FloatingSearch, HeroAction, ListHero, TitleRow, listPage } from '../components/list-page';
import { Button, Notice, Screen, styles, useLightStatusBar } from '../components/ui';
import { Entrance, Skeleton } from '../components/motion';
import { documentAmount, linePricing, paymentMethod, saleDate, saleState, type SalesFilter } from '../lib/sales-display';
import { canTakeReturn } from '../lib/sale-return-draft';
import { shareApiFile } from '../lib/share-file';
import { useLoad, usePullRefresh } from '../lib/use-load';
import { colors as c, money, radius } from '../theme';

const filters: { key: SalesFilter; label: string }[] = [
  { key: 'all', label: 'All invoices' }, { key: 'due', label: 'Due' }, { key: 'paid', label: 'Paid' }, { key: 'voided', label: 'Voided' },
];
const stateTone = (state: ReturnType<typeof saleState>) => state === 'paid' ? c.success : state === 'voided' ? c.danger : c.warning;
export function SalesScreen() {
  const { user } = useSession();
  if (!hasPermission(user, 'sales.view')) return <Screen><Notice title="Access unavailable" message="Ask your owner to enable sales access." /></Screen>;
  return <SalesList />;
}
function SalesList() {
  const space = useTabBarSpace();
  const { api, user } = useSession();
  const insets = useSafeAreaInsets();
  useLightStatusBar();
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<SalesFilter>('all');
  useEffect(() => { const timer = setTimeout(() => setQuery(search.trim()), 300); return () => clearTimeout(timer); }, [search]);
  const load = useCallback(() => api.sales(query), [api, query]);
  const { data, loading, error, status, retry } = useLoad(load, { keepData: true });
  const { refreshing, onRefresh } = usePullRefresh(loading, retry);
  const visible = (data ?? []).filter(sale => filter === 'all' || saleState(sale) === filter);
  const filtered = !!query || filter !== 'all';
  return <Screen topInset={false} scroll={false}><FlatList data={visible} keyExtractor={sale => sale.id}
    keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={[listPage.content, { paddingBottom: 28 + space }]}
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.accent} colors={[c.accent]} progressBackgroundColor={c.surface} progressViewOffset={insets.top} />}
    ListHeaderComponent={<View>
      <ListHero title="Sales" subtitle={error ? 'Could not load' : !data ? 'Finding invoices' : `${visible.length} ${visible.length === 1 ? 'invoice' : 'invoices'} shown`}
        action={hasPermission(user, 'sales.create') ? <HeroAction icon={<Feather accessible={false} name="plus" size={16} color={c.accent} />} label="New sale" onPress={() => router.push('/new-sale')} /> : undefined} />
      <FloatingSearch label="Search invoices by number, customer or product" placeholder="Invoice, customer or product" value={search} onChangeText={setSearch} />
      <Entrance delay={180}><View style={listPage.controls}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
          {filters.map(item => <Chip key={item.key} label={item.label} selected={filter === item.key} onPress={() => setFilter(item.key)} />)}
        </ScrollView>
      </View></Entrance>
    </View>}
    ListEmptyComponent={error ? <View style={listPage.gutter}><Notice title={status === 403 ? 'Access unavailable' : 'Could not load sales'} message={error} retry={retry} /></View>
      : !data ? <SalesSkeleton /> : <View style={listPage.gutter}><View style={[listPage.group, { padding: 14, gap: 8 }]}>
        <Text style={s.section}>{filtered ? 'No matching invoices' : 'No sales yet'}</Text>
        <Text style={styles.label}>{filtered ? 'Try another search or select All invoices.' : 'Completed invoices will appear here.'}</Text>
        {filtered && <Button secondary compact label="Clear search & filters" onPress={() => { setSearch(''); setFilter('all'); }} />}</View></View>}
    ListFooterComponent={data && data.length >= 50 ? <Text style={[styles.label, listPage.gutter, { marginTop: 10 }]}>Showing the latest 50. Search to find more.</Text> : undefined}
    renderItem={({ item, index }) => <SaleRow sale={item} index={index} last={index === visible.length - 1} />} /></Screen>;
}
function SaleRow({ sale, index, last }: { sale: SaleSummary; index: number; last: boolean }) {
  const state = saleState(sale);
  const label = state === 'voided' ? 'Voided' : state === 'paid' ? 'Paid' : state === 'due' ? `Due ${money(sale.dueAmount)}` : sale.status;
  return <Entrance delay={Math.min(index, 8) * 45 + 220} style={listPage.gutter}>
    <Pressable accessibilityRole="button" accessibilityLabel={`${sale.invoiceNumber}, ${sale.customerName}, ${money(sale.totalAmount)}, ${state === 'voided' ? 'voided' : state === 'due' ? `due ${money(sale.dueAmount)}` : state === 'paid' ? 'paid' : sale.status}. Open invoice.`}
      onPress={() => router.push({ pathname: '/sale/[id]', params: { id: sale.id } })}
      style={({ pressed }) => [listPage.row, s.saleRow, index === 0 && listPage.first, last && listPage.last, index > 0 && listPage.divider, pressed && { backgroundColor: c.raised }]}>
      <View style={s.initial}><Text style={s.initialText}>{sale.customerName.trim().charAt(0).toUpperCase() || '?'}</Text></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={s.name}>{sale.customerName}</Text>
        <Text numberOfLines={1} style={styles.label}>{sale.invoiceNumber}, {saleDate(sale.soldAt, true)}</Text>
      </View>
      <View style={{ maxWidth: '42%', alignItems: 'flex-end' }}>
        <Text numberOfLines={1} style={[s.amount, state === 'voided' && s.voidedAmount]}>{money(sale.totalAmount)}</Text>
        <Text numberOfLines={1} style={[s.state, { color: stateTone(state) }]}>{label}</Text>
      </View>
    </Pressable>
  </Entrance>;
}
function SalesSkeleton() {
  return <View style={listPage.gutter}><View style={listPage.group}>{[0, 1, 2, 3, 4].map(index => <View key={index} style={[listPage.row, s.saleRow, index > 0 && listPage.divider]}>
    <Skeleton width={38} height={38} />
    <View style={{ flex: 1, gap: 7 }}><Skeleton width="55%" height={12} /><Skeleton width="42%" height={10} /></View>
    <Skeleton width={56} height={13} />
  </View>)}</View></View>;
}
export function InvoiceScreen() {
  const { user } = useSession();
  if (!hasPermission(user, 'sales.view')) return <Screen topInset={false}><Notice title="Access unavailable" message="Your account cannot view sales invoices." /><Button secondary label="Go to Home" onPress={() => router.dismissTo('/')} /></Screen>;
  return <InvoiceDetails />;
}
function InvoiceDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { api, user } = useSession();
  const load = useCallback(async () => {
    if (typeof id !== 'string' || !id.trim()) throw new Error('The invoice reference is missing. Return to Sales and select an invoice.');
    return api.invoice(id);
  }, [api, id]);
  const { data, loading, error, status, retry } = useLoad(load, { keepData: true });
  const { refreshing, onRefresh } = usePullRefresh(loading, retry);
  const [sending, setSending] = useState(false);
  const [emailNote, setEmailNote] = useState<{ ok: boolean; text: string } | null>(null);
  function email(invoice: SaleInvoice) {
    if (sending) return;
    Alert.alert('Email this invoice?', `Send ${invoice.invoiceNumber} as a PDF to ${invoice.currentCustomerEmail}.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Send', onPress: () => {
        setSending(true); setEmailNote(null);
        api.emailInvoice(invoice.id)
          .then(result => { setEmailNote({ ok: true, text: `Invoice sent to ${result.recipient}.` }); retry(); })
          .catch((e: unknown) => setEmailNote({ ok: false, text: e instanceof Error ? e.message : 'The invoice email could not be sent.' }))
          .finally(() => setSending(false));
      } },
    ]);
  }
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState('');
  function sharePdf(invoice: SaleInvoice) {
    if (sharing) return;
    setSharing(true); setShareError('');
    shareApiFile(api, `/sales/${encodeURIComponent(invoice.id)}/pdf`, `${invoice.settings.storeName}-${invoice.invoiceNumber}`, 'pdf', 'application/pdf', `Invoice ${invoice.invoiceNumber}`)
      .catch((e: unknown) => setShareError(e instanceof Error ? e.message : 'Could not prepare the invoice PDF.'))
      .finally(() => setSharing(false));
  }
  const completed = data?.status === 'COMPLETED';
  const canEmail = completed && !!data?.currentCustomerEmail && hasPermission(user, 'sales.email');
  const canVoid = completed && !data?.returnedAmount && hasPermission(user, 'sales.void');
  const canReturn = !!data && canTakeReturn(data) && hasPermission(user, 'sales.return');
  const collect = data ? <>
    {completed && data.dueAmount > 0 && hasPermission(user, 'payments.receive') && <Entrance delay={100}><Button label="Receive customer payment" icon="credit-card" onPress={() => router.push({ pathname: '/receive-payment/[id]', params: { id: data.customerId } })} /></Entrance>}
    {canReturn && <Entrance delay={105}><Button secondary compact icon="corner-up-left" label="Return items" onPress={() => router.push({ pathname: '/sale-return/[id]', params: { id: data.id } })} /></Entrance>}
    <Entrance delay={110}><Button secondary compact icon="share" label={sharing ? 'Preparing PDF…' : 'Share invoice PDF'} loading={sharing} onPress={() => sharePdf(data)} /></Entrance>
    {!!shareError && <Text accessibilityLiveRegion="polite" style={[styles.label, { color: c.danger }]}>{shareError}</Text>}
    {(canEmail || canVoid) && <Entrance delay={120} style={listPage.pair}>
      {canEmail && <View style={listPage.half}><Button secondary compact singleLine icon="mail" label={sending ? 'Sending…' : data.lastEmailedAt ? 'Resend email' : 'Email invoice'} loading={sending} onPress={() => email(data)} /></View>}
      {canVoid && <View style={listPage.half}><Button secondary compact singleLine icon="slash" label="Void sale" onPress={() => router.push({ pathname: '/void-sale/[id]', params: { id: data.id } })} /></View>}
    </Entrance>}
    {!!emailNote && <Text accessibilityLiveRegion="polite" style={[styles.label, { color: emailNote.ok ? c.success : c.danger }]}>{emailNote.text}</Text>}
    {!!data.lastEmailedAt && !emailNote && <Text style={styles.label}>Last emailed: {saleDate(data.lastEmailedAt)}</Text>}
  </> : null;
  return <Screen topInset={false} onRefresh={onRefresh} refreshing={refreshing} contentStyle={{ padding: 16, gap: 12 }}>
    {error ? <Notice title={status === 403 ? 'Access unavailable' : status === 404 ? 'Invoice not found' : 'Invoice unavailable'} message={error} retry={retry} />
      : !data ? <View style={{ gap: 12 }}><Skeleton width="100%" height={150} style={{ borderRadius: radius.md }} /><Skeleton width="100%" height={90} style={{ borderRadius: radius.md }} /><Skeleton width="100%" height={120} style={{ borderRadius: radius.md }} /></View>
      : <InvoiceDocument invoice={data} action={collect} />}
    <Button secondary icon="arrow-left" label="Back to Sales" onPress={() => router.dismissTo('/sales')} />
  </Screen>;
}
function AmountRow({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return <View style={s.amountRow}>
    <Text style={[strong ? s.name : s.detail, { flex: 1 }]}>{label}</Text>
    <Text style={[strong ? s.amount : s.detailValue, { flexShrink: 1, textAlign: 'right' }]}>{value}</Text>
  </View>;
}
function Section({ title, delay, tip, children }: { title: string; delay: number; tip?: string; children: React.ReactNode }) {
  return <Entrance delay={delay} style={{ gap: 6 }}>
    {tip ? <TitleRow title={title} tip={tip} /> : <Text accessibilityRole="header" style={s.section}>{title}</Text>}
    <View style={listPage.group}>{children}</View>
  </Entrance>;
}
function InvoiceDocument({ invoice, action }: { invoice: SaleInvoice; action: React.ReactNode }) {
  const [allPayments, setAllPayments] = useState(false);
  const voided = invoice.status === 'VOIDED';
  const state = saleState(invoice);
  const amount = (value: number) => documentAmount(value, invoice.settings.currencySymbol);
  const payments = allPayments ? invoice.payments : invoice.payments.slice(0, 2);
  const stateLabel = state === 'voided' ? 'Voided' : state === 'paid' ? 'Paid' : state === 'due' ? 'Due' : invoice.status;
  return <>
    <Entrance><LinearGradient colors={[c.heroStart, c.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.hero}>
      <View style={[styles.row, { justifyContent: 'space-between' }]}>
        <Text selectable accessibilityRole="header" numberOfLines={1} style={s.number}>{invoice.invoiceNumber}</Text>
        <View style={s.badge}><Text style={[s.state, { color: stateTone(state) }]}>{stateLabel}</Text></View>
      </View>
      <Text style={s.heroMuted}>{saleDate(invoice.soldAt)}</Text>
      <Text style={[s.heroMuted, { marginTop: 8 }]}>{voided ? 'Original invoice total' : 'Invoice total'}</Text>
      <Text adjustsFontSizeToFit numberOfLines={1} style={s.total}>{amount(invoice.totalAmount)}</Text>
      {!voided && <View style={s.panel}>
        <View style={{ flex: 1, minWidth: 0 }}><Text style={s.heroMuted}>Paid to date</Text><Text adjustsFontSizeToFit numberOfLines={1} style={s.panelValue}>{amount(invoice.paidAmount)}</Text></View>
        <View style={{ flex: 1, minWidth: 0 }}><Text style={s.heroMuted}>Invoice due</Text><Text adjustsFontSizeToFit numberOfLines={1} style={s.panelValue}>{amount(invoice.dueAmount)}</Text></View>
      </View>}
    </LinearGradient></Entrance>
    {action}
    {voided && <Entrance delay={100} style={[listPage.group, s.block]}><Text style={[s.name, { color: c.danger }]}>Voided invoice, no amount payable</Text>
      {invoice.voidReason && <Text style={s.detailValue}>{invoice.voidReason}</Text>}{invoice.voidedAt && <Text style={styles.label}>{saleDate(invoice.voidedAt)}</Text>}</Entrance>}
    <Section title="Billed to" delay={140}>
      <View style={[listPage.row, { alignItems: 'flex-start' }]}>
        <View style={s.initial}><Text style={s.initialText}>{invoice.customer.name.trim().charAt(0).toUpperCase() || '?'}</Text></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text selectable style={s.name}>{invoice.customer.name}</Text>
          {invoice.customer.phone && <Text selectable style={styles.label}>{invoice.customer.phone}</Text>}
          {invoice.customer.email && <Text selectable style={styles.label}>{invoice.customer.email}</Text>}
          {invoice.customer.address && <Text selectable style={styles.label}>{invoice.customer.address}</Text>}
        </View>
      </View>
    </Section>
    <Section title={`Items (${invoice.lines.length})`} delay={200}>
      {invoice.lines.map((line, index) => <View key={line.id} style={[listPage.row, { alignItems: 'flex-start' }, index > 0 && listPage.divider]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.name}>{line.itemName || line.itemCode}</Text>
          <Text style={styles.label}>{line.itemCode}, {line.color}</Text>
          {line.description && <Text style={styles.label}>{line.description}</Text>}
          <Text style={styles.label}>{linePricing(line, invoice.settings.currencySymbol)}</Text>
          {!!line.returnedQuantity && <Text style={[styles.label, { color: c.warning }]}>{line.returnedQuantity} returned</Text>}
        </View>
        <Text style={s.amount}>{amount(line.lineTotal)}</Text>
      </View>)}
    </Section>
    <Section title={voided ? 'Original amounts' : 'Invoice amounts'} delay={260}>
      <View style={s.block}>
        <AmountRow label="Subtotal" value={amount(invoice.subtotal)} /><AmountRow label="Discount" value={amount(invoice.discountAmount)} />
        <View style={s.separator} /><AmountRow label="Invoice total" value={amount(invoice.totalAmount)} strong />
        {!voided && <><View style={s.separator} /><AmountRow label="Received at checkout" value={amount(invoice.receivedAmount)} />
          <AmountRow label="Change returned" value={amount(invoice.changeAmount)} /></>}
        {!!invoice.returnedAmount && <><View style={s.separator} /><AmountRow label="Returned items" value={`−${amount(invoice.returnedAmount)}`} />
          <AmountRow label="Refunded to customer" value={amount(invoice.refundedAmount ?? 0)} />
          <AmountRow label="Due now" value={amount(invoice.dueAmount)} strong /></>}
      </View>
    </Section>
    {!!invoice.returns?.length && <Section title={`Returns (${invoice.returns.length})`} delay={290} tip="Each return keeps its own number. Damaged items were not put back in stock.">
      {invoice.returns.map((ret, index) => <View key={ret.id} style={[s.block, index > 0 && listPage.divider]}>
        <View style={[styles.row, { justifyContent: 'space-between' }]}><Text selectable style={s.name}>{ret.returnNumber}</Text><Text style={s.amount}>{amount(ret.totalAmount)}</Text></View>
        <Text style={styles.label}>{saleDate(ret.returnedAt)}{ret.creatorName ? ` · ${ret.creatorName}` : ''}</Text>
        {ret.lines.map(item => <Text key={item.saleLineId} style={styles.label}>{item.quantity} × {item.itemName}{item.restocked ? '' : ' (damaged)'}</Text>)}
        <Text style={styles.label}>Due reduced {amount(ret.dueReduced)}, refunded {amount(ret.cashRefunded)}{ret.refundMethod ? ` by ${paymentMethod(ret.refundMethod)}` : ''}</Text>
        <Text style={styles.label}>Reason: {ret.reason}</Text>
      </View>)}
    </Section>}
    {!voided && <Section title="Customer due at checkout" delay={320} tip="Saved at checkout. Later payments do not change these figures.">
      <View style={s.block}>
        <AmountRow label="Previous due" value={invoice.previousOutstandingBeforeSale == null ? 'Not recorded' : amount(invoice.previousOutstandingBeforeSale)} />
        <AmountRow label="Due after this sale" value={invoice.outstandingAfterSale == null ? 'Not recorded' : amount(invoice.outstandingAfterSale)} />
      </View>
    </Section>}
    <Section title="Payment history" delay={380}>
      {payments.length ? payments.map((payment, index) => <View key={payment.id} style={[listPage.row, { alignItems: 'flex-start' }, index > 0 && listPage.divider]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.name}>{payment.receiptNumber || 'Payment'}</Text>
          <Text style={styles.label}>{paymentMethod(payment.method)}, {saleDate(payment.receivedAt)}</Text>
          {payment.receiptId && <Text style={styles.label}>Applied to this invoice</Text>}
          {payment.reference && <Text selectable style={styles.label}>Reference: {payment.reference}</Text>}
          {payment.notes && <Text style={styles.label}>{payment.notes}</Text>}
        </View>
        <Text style={s.amount}>{amount(payment.amount)}</Text>
      </View>) : <View style={s.block}><Text style={styles.label}>{voided ? 'No active payments on this voided invoice.' : 'No payments recorded on this invoice.'}</Text></View>}
      {invoice.payments.length > 2 && <Pressable accessibilityRole="button" onPress={() => setAllPayments(value => !value)} style={({ pressed }) => [s.more, pressed && { backgroundColor: c.raised }]}>
        <Text style={s.moreText}>{allPayments ? 'Show fewer payments' : `View all ${invoice.payments.length} payments`}</Text></Pressable>}
    </Section>
    {invoice.notes && <Section title="Notes" delay={420}><View style={s.block}><Text selectable style={s.detailValue}>{invoice.notes}</Text></View></Section>}
    <Section title="Store" delay={440}>
      <View style={[s.block, { gap: 1 }]}>
        <Text style={s.name}>{invoice.settings.storeName}</Text>
        {invoice.settings.storeAddress && <Text style={styles.label}>{invoice.settings.storeAddress}</Text>}
        {invoice.settings.storePhone && <Text style={styles.label}>{invoice.settings.storePhone}</Text>}
        {invoice.settings.storeEmail && <Text style={styles.label}>{invoice.settings.storeEmail}</Text>}
        {invoice.creatorName && <Text style={styles.label}>Recorded by {invoice.creatorName}</Text>}
      </View>
    </Section>
  </>;
}
const s = StyleSheet.create({
  section: { color: c.text, fontSize: 14, lineHeight: 20, fontWeight: '700' },
  saleRow: { minHeight: 60 },
  initial: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accentWash },
  initialText: { color: c.accent, fontSize: 14, fontWeight: '700' },
  name: { color: c.text, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  amount: { color: c.text, fontSize: 14, lineHeight: 20, fontWeight: '700', fontVariant: ['tabular-nums'] },
  voidedAmount: { color: c.muted, textDecorationLine: 'line-through' },
  state: { fontSize: 12, lineHeight: 17, fontWeight: '600' },
  hero: { paddingHorizontal: 14, paddingVertical: 12, gap: 1, borderRadius: radius.md, overflow: 'hidden' },
  number: { flex: 1, minWidth: 0, color: c.onPrimary, fontSize: 15, lineHeight: 21, fontWeight: '700' },
  badge: { paddingHorizontal: 9, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: c.surface },
  heroMuted: { color: c.heroMuted, fontSize: 12, lineHeight: 17 },
  total: { color: c.onPrimary, fontSize: 26, lineHeight: 34, fontWeight: '700', letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  panel: { flexDirection: 'row', gap: 12, marginTop: 8, paddingHorizontal: 10, paddingVertical: 8, borderRadius: radius.sm, backgroundColor: c.heroPanel },
  panelValue: { color: c.onPrimary, fontSize: 15, lineHeight: 21, fontWeight: '700', fontVariant: ['tabular-nums'] },
  block: { paddingHorizontal: 12, paddingVertical: 10, gap: 6 },
  amountRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  detail: { color: c.muted, fontSize: 13, lineHeight: 19 },
  detailValue: { color: c.text, fontSize: 13, lineHeight: 19, fontVariant: ['tabular-nums'] },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: c.border },
  more: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
  moreText: { color: c.accent, fontSize: 13, fontWeight: '600' },
});
