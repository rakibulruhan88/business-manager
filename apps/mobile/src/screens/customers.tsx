import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { FlatList, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { router, useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { hasPermission } from '@versity/contracts';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSession } from '../auth/session';
import { Chip, FloatingSearch, HeroAction, Initial, ListHero, ScreenSkeleton, SuccessHead, TitleRow, listPage } from '../components/list-page';
import { Entrance, Skeleton } from '../components/motion';
import { Text } from '../components/text';
import { useTabBarSpace } from '../components/tab-space';
import { Button, Field, Notice, Screen, styles, useLightStatusBar } from '../components/ui';
import { paymentMethod, saleDate } from '../lib/sales-display';
import { useLoad, usePullRefresh } from '../lib/use-load';
import { colors as c, money } from '../theme';

export function CustomerScreen() {
  const { user } = useSession();
  if (!hasPermission(user, 'customers.view')) return <Screen><Notice title="Customer access unavailable" message="Your account needs permission to view customers." /></Screen>;
  return <CustomerList />;
}
function CustomerList() {
  const space = useTabBarSpace();
  const { api, user } = useSession();
  const insets = useSafeAreaInsets();
  useLightStatusBar();
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [dueOnly, setDueOnly] = useState(false);
  useEffect(() => { const timer = setTimeout(() => setQuery(search.trim()), 300); return () => clearTimeout(timer); }, [search]);
  const { data, loading, error, retry } = useLoad(useCallback(() => api.customers(query), [api, query]), { keepData: true });
  const { refreshing, onRefresh } = usePullRefresh(loading, retry);
  const rows = (data ?? []).filter(row => !dueOnly || row.totalDue > 0);
  return <Screen topInset={false} scroll={false}><FlatList data={rows} keyExtractor={row => row.id} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={[listPage.content, { paddingBottom: 28 + space }]}
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.accent} colors={[c.accent]} progressBackgroundColor={c.surface} progressViewOffset={insets.top} />}
    ListHeaderComponent={<View>
      <ListHero title="Customers" subtitle={error ? 'Could not load' : !data ? 'Finding customers' : `${rows.length} ${rows.length === 1 ? 'customer' : 'customers'} shown`}
        action={hasPermission(user, 'customers.manage') ? <HeroAction icon={<Feather accessible={false} name="user-plus" size={15} color={c.accent} />} label="Add" onPress={() => router.push('/add-customer')} /> : undefined} />
      <FloatingSearch label="Find customer" placeholder="Name or mobile number" value={search} onChangeText={setSearch} />
      <Entrance delay={180}><View style={listPage.controls}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
          <Chip label="All customers" selected={!dueOnly} onPress={() => setDueOnly(false)} />
          <Chip label="With due" selected={dueOnly} onPress={() => setDueOnly(true)} />
          {hasPermission(user, 'payments.view') && <Chip label="Payments and receipts" selected={false} onPress={() => router.push('/payments')} />}
        </ScrollView>
      </View></Entrance>
    </View>}
    ListEmptyComponent={error ? <View style={listPage.gutter}><Notice message={error} retry={retry} /></View> : !data ? <View style={listPage.gutter}><View style={listPage.group}>{[0, 1, 2, 3, 4].map(index => <View key={index} style={[listPage.row, x.row, index > 0 && listPage.divider]}>
      <Skeleton width={38} height={38} /><View style={{ flex: 1, gap: 7 }}><Skeleton width="55%" height={12} /><Skeleton width="38%" height={10} /></View><Skeleton width={52} height={13} />
    </View>)}</View></View> : <View style={listPage.gutter}><Notice title="No matching customers" message="Try another name or mobile number, or show all customers." /></View>}
    ListFooterComponent={data && data.length >= 50 ? <Text style={[styles.label, listPage.gutter, { marginTop: 10 }]}>Showing the latest 50. Search to find more.</Text> : undefined}
    renderItem={({ item, index }) => <Entrance delay={Math.min(index, 8) * 45 + 220} style={listPage.gutter}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${item.name}, ${item.totalDue > 0 ? `due ${money(item.totalDue)}` : 'no due'}`} onPress={() => router.push({ pathname: '/customer/[id]', params: { id: item.id } })}
        style={({ pressed }) => [listPage.row, x.row, index === 0 && listPage.first, index === rows.length - 1 && listPage.last, index > 0 && listPage.divider, pressed && { backgroundColor: c.raised }]}>
        <Initial name={item.name} />
        <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={listPage.name}>{item.name}</Text><Text numberOfLines={1} style={styles.label}>{item.phone || 'No phone recorded'}</Text></View>
        <View style={{ maxWidth: '42%', alignItems: 'flex-end' }}>
          {item.totalDue > 0 ? <><Text numberOfLines={1} style={[listPage.amount, { color: c.warning }]}>{money(item.totalDue)}</Text><Text style={[listPage.state, { color: c.warning }]}>Due</Text></> : <Text style={[listPage.state, { color: c.success }]}>No due</Text>}
        </View>
      </Pressable>
    </Entrance>} /></Screen>;
}
export function CustomerAccountScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useSession();
  if (!id || !hasPermission(user, 'customers.view')) return <Screen topInset={false}><Notice title="Account unavailable" message="Check the customer reference and your customer access." /></Screen>;
  return <Account key={id} id={id} />;
}
function Account({ id }: { id: string }) {
  const { api, user } = useSession();
  const [section, setSection] = useState('Invoices');
  const [page, setPage] = useState(1);
  const { data, loading, error, retry } = useLoad(useCallback(() => api.customerAccount(id, page), [api, id, page]), { keepData: true });
  const { refreshing, onRefresh } = usePullRefresh(loading, retry);
  const history = data ? section === 'Invoices' ? data.sales : section === 'Invoice due' ? data.outstandingInvoices : data.payments : null;
  const canPay = hasPermission(user, 'payments.receive');
  const canOpening = hasPermission(user, 'payments.opening');
  const canEdit = hasPermission(user, 'customers.manage');
  return <Screen topInset={false} onRefresh={onRefresh} refreshing={refreshing} contentStyle={listPage.page}>
    {error ? <Notice title="Account unavailable" message={error} retry={retry} /> : !data ? <ScreenSkeleton /> : <>
      <Entrance><LinearGradient colors={[c.heroStart, c.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={listPage.heroCard}>
        <View style={[styles.row, { gap: 10 }]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text accessibilityRole="header" numberOfLines={1} style={x.heroName}>{data.name}</Text>
            <Text numberOfLines={1} style={listPage.heroLabel}>{data.phone || 'No phone recorded'}</Text>
          </View>
          {!!data.phone && <Pressable accessibilityRole="button" accessibilityLabel={`Call ${data.name}`} hitSlop={6} onPress={() => void Linking.openURL(`tel:${data.phone}`)} style={({ pressed }) => [x.call, pressed && { opacity: 0.7 }]}><Feather accessible={false} name="phone" size={16} color={c.accent} /></Pressable>}
        </View>
        <Text style={[listPage.heroLabel, { marginTop: 8 }]}>Total due</Text>
        <Text adjustsFontSizeToFit numberOfLines={1} style={listPage.heroTotal}>{money(data.totalDue)}</Text>
        <View style={listPage.heroPanel}>
          <View style={listPage.half}><Text style={listPage.heroLabel}>Sales</Text><Text adjustsFontSizeToFit numberOfLines={1} style={listPage.heroValue}>{money(data.totalSales)}</Text></View>
          <View style={listPage.half}><Text style={listPage.heroLabel}>Payments applied</Text><Text adjustsFontSizeToFit numberOfLines={1} style={listPage.heroValue}>{money(data.totalPaid)}</Text></View>
        </View>
      </LinearGradient></Entrance>
      {(canPay || canOpening) && <Entrance delay={80} style={listPage.pair}>
        {canPay && <View style={listPage.half}><Button compact singleLine icon="credit-card" label={data.totalDue > 0 ? 'Receive payment' : 'Check saved payment'} onPress={() => router.push({ pathname: '/receive-payment/[id]', params: { id } })} /></View>}
        {canOpening && <View style={listPage.half}><Button secondary compact singleLine label={data.openingDue ? 'Check Opening Due' : 'Add Old Due'} onPress={() => router.push({ pathname: '/add-old-due/[id]', params: { id } })} /></View>}
      </Entrance>}
      {(!!data.email || !!data.address || canEdit) && <Entrance delay={120} style={[listPage.group, listPage.block, styles.row, { gap: 8, alignItems: 'flex-start' }]}>
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>{!!data.email && <Text selectable style={styles.label}>{data.email}</Text>}{!!data.address && <Text selectable style={styles.label}>{data.address}</Text>}{!data.email && !data.address && <Text style={styles.label}>No email or address recorded</Text>}</View>
        {canEdit && <Pressable accessibilityRole="button" accessibilityLabel="Edit customer details" hitSlop={8} onPress={() => router.push({ pathname: '/edit-customer/[id]', params: { id } })} style={({ pressed }) => [listPage.link, { minHeight: 20 }, pressed && { opacity: 0.6 }]}><Feather accessible={false} name="edit-3" size={13} color={c.accent} /><Text style={listPage.linkText}>Edit</Text></Pressable>}
      </Entrance>}
      {data.openingDue && <Entrance delay={140} style={{ gap: 6 }}>
        <Text accessibilityRole="header" style={listPage.section}>Opening Due</Text>
        <View style={[listPage.group, listPage.block]}>
          <Text style={styles.label}>Balance date {saleDate(data.openingDue.balanceAsOf)}</Text>
          <Amount label="Original amount" value={data.openingDue.originalAmount} /><Amount label="Paid" value={data.openingDue.paidAmount} /><Amount label="Remaining due" value={data.openingDue.remainingDue} />
          {!!data.openingDue.note && <Text style={styles.label}>{data.openingDue.note}</Text>}
        </View>
      </Entrance>}
      <Entrance delay={200} style={{ gap: 8 }}>
        <Choices values={['Invoices', 'Invoice due', 'Payments']} selected={section} onSelect={value => { setSection(value); setPage(1); }} />
        {!!history?.items.length && <View style={listPage.group}>
          {section !== 'Payments' ? (section === 'Invoices' ? data.sales.items : data.outstandingInvoices.items).map((sale, index) => {
            const completed = sale.status === 'COMPLETED';
            const tone = !completed ? c.muted : sale.dueAmount > 0 ? c.warning : c.success;
            return <Tap key={sale.id} first={index === 0} label={`Open ${sale.invoiceNumber}`} onPress={hasPermission(user, 'sales.view') ? () => router.push({ pathname: '/sale/[id]', params: { id: sale.id } }) : undefined}>
              <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={listPage.name}>{sale.invoiceNumber}</Text><Text numberOfLines={1} style={styles.label}>{saleDate(sale.soldAt)}</Text></View>
              <View style={{ alignItems: 'flex-end', maxWidth: '45%' }}><Text numberOfLines={1} style={listPage.amount}>{money(sale.totalAmount)}</Text><Text numberOfLines={1} style={[listPage.state, { color: tone }]}>{!completed ? sale.status : sale.dueAmount > 0 ? `Due ${money(sale.dueAmount)}` : 'Paid'}</Text></View>
            </Tap>;
          }) : data.payments.items.map((payment, index) => <Tap key={payment.id} first={index === 0} label={payment.receiptNumber || 'Payment without receipt number'} onPress={payment.receiptId && hasPermission(user, 'payments.view') ? () => router.push({ pathname: '/receipt/[customerId]/[receiptId]', params: { customerId: id, receiptId: payment.receiptId! } }) : payment.saleId && hasPermission(user, 'sales.view') ? () => router.push({ pathname: '/sale/[id]', params: { id: payment.saleId! } }) : undefined}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={listPage.name}>{payment.receiptNumber || 'Payment without receipt number'}</Text>
              <Text numberOfLines={1} style={styles.label}>{saleDate(payment.receivedAt)}, {paymentMethod(payment.method)}</Text>
              {payment.invoiceNumber && <Text numberOfLines={1} style={styles.label}>{payment.invoiceNumber}</Text>}
            </View>
            <View style={{ alignItems: 'flex-end', maxWidth: '45%' }}><Text numberOfLines={1} style={listPage.amount}>{money(payment.amount)}</Text><Text style={styles.label}>{payment.receiptId ? 'Receipt amount' : 'Amount paid'}</Text></View>
          </Tap>)}
        </View>}
        {!history?.items.length && <Notice title="No records on this page" message="Choose another section or go back a page." />}
        {history && <Pager page={history.page} total={history.total} pageSize={history.pageSize} disabled={loading} onChange={setPage} />}
      </Entrance>
    </>}
  </Screen>;
}
export function PaymentsScreen() {
  const { user } = useSession();
  if (!hasPermission(user, 'payments.view')) return <Screen topInset={false}><Notice title="Payment access unavailable" message="Your account needs permission to view payments." /></Screen>;
  return <PaymentsList />;
}
function PaymentsList() {
  const { api, user } = useSession();
  const [section, setSection] = useState('Customers with due');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => { const timer = setTimeout(() => { setQuery(search.trim()); setPage(1); }, 300); return () => clearTimeout(timer); }, [search]);
  const due = useLoad(useCallback(() => section === 'Customers with due' ? api.outstandingCustomers(query, page) : Promise.resolve(null), [api, section, query, page]), { keepData: true });
  const receipts = useLoad(useCallback(() => section === 'Receipts' ? api.receipts(query, page) : Promise.resolve(null), [api, section, query, page]), { keepData: true });
  const state = section === 'Customers with due' ? due : receipts;
  const { refreshing, onRefresh } = usePullRefresh(state.loading, state.retry);
  return <Screen topInset={false} onRefresh={onRefresh} refreshing={refreshing} contentStyle={listPage.page}>
    <Entrance style={{ gap: 8 }}>
      <Field icon="search" label="Search payments" placeholder={section === 'Receipts' ? 'Receipt, customer or phone' : 'Customer name or phone'} value={search} onChangeText={setSearch} />
      <View style={[styles.row, { justifyContent: 'space-between', gap: 8 }]}>
        <View style={{ flexShrink: 1 }}><Choices values={['Customers with due', 'Receipts']} selected={section} onSelect={value => { setSection(value); setPage(1); }} /></View>
        {hasPermission(user, 'customers.manage') && <Pressable accessibilityRole="button" accessibilityLabel="Add Customer" hitSlop={6} onPress={() => router.push('/add-customer')} style={({ pressed }) => [listPage.link, pressed && { opacity: 0.6 }]}><Feather accessible={false} name="user-plus" size={14} color={c.accent} /><Text style={listPage.linkText}>Add</Text></Pressable>}
      </View>
    </Entrance>
    {state.error ? <Notice message={state.error} retry={state.retry} /> : !state.data ? <ScreenSkeleton /> : <>
      {section === 'Customers with due' ? <>
        {due.data && <Entrance delay={80}><LinearGradient colors={[c.heroStart, c.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={listPage.heroCard}>
          <Text style={listPage.heroLabel}>Matching total due</Text><Text adjustsFontSizeToFit numberOfLines={1} style={listPage.heroTotal}>{money(due.data.totalOutstanding)}</Text><Text style={listPage.heroLabel}>{due.data.total} customers</Text>
        </LinearGradient></Entrance>}
        {!!due.data?.items.length && <Entrance delay={140} style={listPage.group}>{due.data.items.map((customer, index) => <View key={customer.id} style={[x.dueRow, index > 0 && listPage.divider]}>
          <View style={[styles.row, { gap: 10 }]}>
            <Initial name={customer.name} />
            <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={listPage.name}>{customer.name}</Text><Text numberOfLines={1} style={styles.label}>{customer.phone || 'No phone recorded'}</Text></View>
            <Text numberOfLines={1} style={[listPage.amount, { color: c.warning, maxWidth: '40%' }]}>{money(customer.totalDue)}</Text>
          </View>
          <Text style={styles.label}>Oldest due: {customer.oldestDueInvoice.sourceKind === 'OPENING' ? 'Opening Due' : customer.oldestDueInvoice.invoiceNumber || 'Invoice'}, {saleDate(customer.oldestDueInvoice.soldAt)}</Text>
          <View style={listPage.pair}>
            {hasPermission(user, 'payments.receive') && <View style={listPage.half}><Button compact label="Receive payment" onPress={() => router.push({ pathname: '/receive-payment/[id]', params: { id: customer.id } })} /></View>}
            {hasPermission(user, 'customers.view') && <View style={listPage.half}><Button secondary compact label="Open account" onPress={() => router.push({ pathname: '/customer/[id]', params: { id: customer.id } })} /></View>}
          </View>
        </View>)}</Entrance>}
      </> : !!receipts.data?.items.length && <Entrance delay={80} style={listPage.group}>{receipts.data.items.map((receipt, index) => <Tap key={receipt.id} first={index === 0} label={`Open ${receipt.receiptNumber}`} onPress={() => router.push({ pathname: '/receipt/[customerId]/[receiptId]', params: { customerId: receipt.customerId, receiptId: receipt.id } })}>
        <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={listPage.name}>{receipt.receiptNumber}</Text><Text numberOfLines={1} style={styles.label}>{receipt.customerName}, {saleDate(receipt.paidAt)}</Text></View>
        <Text numberOfLines={1} style={[listPage.amount, { maxWidth: '40%' }]}>{money(receipt.totalAmount)}</Text>
      </Tap>)}</Entrance>}
      {!state.data.items.length && <Notice title="No matching records" message="Try another search. Payments without receipt numbers remain in customer account history." />}
      <Pager page={state.data.page} pageSize={state.data.pageSize} total={state.data.total} disabled={state.loading} onChange={setPage} />
    </>}
  </Screen>;
}
export function ReceiptScreen() {
  const { customerId, receiptId } = useLocalSearchParams<{ customerId: string; receiptId: string }>();
  const { user } = useSession();
  if (!customerId || !receiptId || !hasPermission(user, 'payments.view')) return <Screen topInset={false}><Notice title="Receipt unavailable" message="Check the receipt reference and your payment access." /></Screen>;
  return <ReceiptDetails customerId={customerId} receiptId={receiptId} />;
}
function ReceiptDetails({ customerId, receiptId }: { customerId: string; receiptId: string }) {
  const { api, user } = useSession();
  const { data, loading, error, retry } = useLoad(useCallback(() => api.receipt(customerId, receiptId), [api, customerId, receiptId]), { keepData: true });
  const { refreshing, onRefresh } = usePullRefresh(loading, retry);
  return <Screen topInset={false} onRefresh={onRefresh} refreshing={refreshing} contentStyle={listPage.page}>
    {error ? <Notice title="Receipt unavailable" message={error} retry={retry} /> : !data ? <ScreenSkeleton /> : <>
      <SuccessHead title="Payment received" subtitle={data.receiptNumber}><Text style={x.bigAmount}>{money(data.totalAmount)}</Text></SuccessHead>
      <Entrance delay={160} style={[listPage.group, listPage.block]}>
        <Text style={listPage.name}>{data.customerName}</Text>
        <Text style={styles.label}>{data.customerPhone || 'No phone recorded'}</Text>
        <Text style={styles.label}>{saleDate(data.paidAt)}, {paymentMethod(data.method)}</Text>
        {data.reference && <Text selectable style={styles.label}>Reference: {data.reference}</Text>}
        {data.creatorName && <Text style={styles.label}>Received by {data.creatorName}</Text>}
        {data.notes && <Text style={styles.label}>{data.notes}</Text>}
        <View style={listPage.divider} />
        <Amount label="Due before payment" value={data.outstandingBefore} /><Amount label="Due after payment" value={data.outstandingAfter} />
      </Entrance>
      <Entrance delay={220} style={{ gap: 6 }}>
        <TitleRow title="Paid against" tip="Balances on this receipt were saved at the time of posting. Later transactions do not update it." />
        <View style={listPage.group}>{data.allocations.map((allocation, index) => <Tap key={`${allocation.saleId || allocation.openingBalanceId}-${index}`} first={index === 0} column label={allocation.invoiceNumber || 'Opening Due'} onPress={allocation.saleId && hasPermission(user, 'sales.view') ? () => router.push({ pathname: '/sale/[id]', params: { id: allocation.saleId! } }) : undefined}>
          <Text numberOfLines={1} style={listPage.name}>{allocation.sourceKind === 'OPENING' || allocation.openingBalanceId ? 'Opening Due' : allocation.invoiceNumber || 'Invoice reference unavailable'}</Text>
          <Text style={styles.label}>{saleDate(allocation.soldAt)}</Text>
          <Amount label="Due before" value={allocation.previousDue} /><Amount label="Paid now" value={allocation.amount} /><Amount label="Due left" value={allocation.remainingDue} />
        </Tap>)}</View>
      </Entrance>
      <Entrance delay={280} style={listPage.pair}>
        {hasPermission(user, 'customers.view') && <View style={listPage.half}><Button secondary compact label="Customer account" onPress={() => router.push({ pathname: '/customer/[id]', params: { id: customerId } })} /></View>}
        <View style={listPage.half}><Button secondary compact label="Back to payments" onPress={() => router.dismissTo('/payments')} /></View>
      </Entrance>
    </>}
  </Screen>;
}
export function Amount({ label, value }: { label: string; value: number }) {
  return <View style={x.amountRow}><Text style={[x.amountLabel, { flex: 1 }]}>{label}</Text><Text style={[x.amountValue, { flexShrink: 1, textAlign: 'right' }]}>{money(value)}</Text></View>;
}
export function Choices({ values, selected, onSelect }: { values: string[]; selected: string; onSelect: (value: string) => void }) {
  return <View style={x.choices}>{values.map(value => <Chip key={value} tinted label={value} selected={value === selected} onPress={() => onSelect(value)} />)}</View>;
}
function Tap({ children, label, onPress, first, column = false }: { children: ReactNode; label: string; onPress?: () => void; first: boolean; column?: boolean }) {
  const base = [column ? x.column : listPage.row, !column && x.tap, !first && listPage.divider];
  return onPress ? <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [base, pressed && { backgroundColor: c.raised }]}>{children}</Pressable> : <View style={base}>{children}</View>;
}
// Pass the page the rows came from, not the requested one, so the label never runs ahead of the rows.
export function Pager({ page: shown, pageSize, total, onChange, disabled = false }: { page: number; pageSize: number; total: number; onChange: (page: number) => void; disabled?: boolean }) {
  // Pagination read from HTTP can arrive as strings; "2" + 1 must not become "21".
  const page = Number(shown) || 1;
  const last = page * pageSize >= total;
  return <View style={[x.pager, disabled && { opacity: 0.6 }]}>
    <PagerButton icon="chevron-left" label="Previous" disabled={disabled || page <= 1} onPress={() => onChange(page - 1)} />
    <Text style={[styles.label, { flex: 1, textAlign: 'center' }]}>Page {page} of {Math.max(1, Math.ceil(total / pageSize))}, {total} records</Text>
    <PagerButton icon="chevron-right" label="Next" disabled={disabled || last} onPress={() => onChange(page + 1)} />
  </View>;
}
function PagerButton({ icon, label, disabled, onPress }: { icon: 'chevron-left' | 'chevron-right'; label: string; disabled: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [x.pagerButton, disabled && { opacity: 0.35 }, pressed && { opacity: 0.6 }]}><Feather accessible={false} name={icon} size={18} color={c.accent} /></Pressable>;
}
const x = StyleSheet.create({
  row: { minHeight: 60 },
  tap: { minHeight: 56, backgroundColor: 'transparent' },
  column: { paddingHorizontal: 12, paddingVertical: 10, gap: 2 },
  heroName: { color: c.onPrimary, fontSize: 16, lineHeight: 22, fontWeight: '700' },
  call: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface },
  dueRow: { paddingHorizontal: 12, paddingVertical: 10, gap: 6 },
  amountRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  amountLabel: { color: c.muted, fontSize: 13, lineHeight: 19 },
  amountValue: { color: c.text, fontSize: 13, lineHeight: 19, fontWeight: '600', fontVariant: ['tabular-nums'] },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pager: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 8 },
  pagerButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface },
  bigAmount: { color: c.text, fontSize: 26, lineHeight: 34, fontWeight: '700', letterSpacing: -0.5, marginTop: 4, fontVariant: ['tabular-nums'] },
});
