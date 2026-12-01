import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, Linking, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import { LinearGradient } from 'expo-linear-gradient';
import { hasPermission, type Permission, type PurchaseDocumentSummary } from '@versity/contracts';
import { useSession } from '../auth/session';
import { Text } from '../components/text';
import { InfoNote, InfoTip, ScreenSkeleton, TitleRow, listPage } from '../components/list-page';
import { Entrance, Skeleton } from '../components/motion';
import { Button, Field, Notice, Screen, styles } from '../components/ui';
import { fileExtension } from '../lib/file-name';
import { shareApiFile } from '../lib/share-file';
import { useLoad, usePullRefresh } from '../lib/use-load';
import { containerMatch, containerPurchases, containerStock, fileSize, purchaseStatus } from '../lib/purchase-display';
import { paymentMethod, saleDate } from '../lib/sales-display';
import { Choices } from './customers';
import { colors as c, money, radius } from '../theme';

type Directory = 'purchases' | 'suppliers' | 'containers';
const directoryInfo = {
  purchases: { title: 'Purchases', subtitle: 'Stock receipts & purchase history', permission: 'purchases.view' },
  suppliers: { title: 'Suppliers', subtitle: 'Contacts, purchases & shipments', permission: 'suppliers.view' },
  containers: { title: 'Containers', subtitle: 'Separate batches & remaining stock', permission: 'containers.view' },
} satisfies Record<Directory, { title: string; subtitle: string; permission: Permission }>;
type CostLine = { unitCost?: number | null; lineTotal?: number };
// A zero or missing total means no cost was entered, not a free purchase.
const lineCost = (line: CostLine) => line.unitCost != null && (line.lineTotal ?? 0) > 0;
function purchaseCost(lines: CostLine[]) {
  const costed = lines.filter(lineCost);
  if (!costed.length) return 'Not recorded';
  const total = money(costed.reduce((sum, line) => sum + (line.lineTotal ?? 0), 0));
  return costed.length < lines.length ? `${total} (some items not recorded)` : total;
}
export function PurchasesScreen() { return <DirectoryGuard kind="purchases" />; }
export function SuppliersScreen() { return <DirectoryGuard kind="suppliers" />; }
export function ContainersScreen() { return <DirectoryGuard kind="containers" />; }
function DirectoryGuard({ kind }: { kind: Directory }) {
  const { user } = useSession();
  if (!hasPermission(user, directoryInfo[kind].permission)) return <Screen topInset={false}><Notice title="Access unavailable" message={`Your account needs access to view ${kind}.`} /></Screen>;
  return <DirectoryList kind={kind} />;
}
function DirectoryList({ kind }: { kind: Directory }) {
  const { api, user } = useSession();
  const [search, setSearch] = useState(''); const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All');
  useEffect(() => { const timer = setTimeout(() => setQuery(search.trim()), 300); return () => clearTimeout(timer); }, [search]);
  const load = useCallback(async () => {
    if (kind === 'suppliers') return (await api.suppliers(query)).map(row => ({ id: row.id, title: row.name, subtitle: row.phone || row.email || 'Contact not recorded', info: `${row.purchaseCount} purchases recorded`, status: '', quantity: null, route: () => router.push({ pathname: '/supplier/[id]', params: { id: row.id } }) }));
    if (kind === 'containers') return (await api.containers(query)).map(row => ({ id: row.id, title: row.containerNumber, subtitle: row.supplierName, info: row.receivedAt ? saleDate(row.receivedAt) : 'Received date not recorded', status: row.status, quantity: row.totalQuantity, route: () => router.push({ pathname: '/container/[id]', params: { id: row.id, number: row.containerNumber } }) }));
    return (await api.purchases(query)).map(row => ({ id: row.id, title: row.purchaseNumber, subtitle: row.supplierName, info: `Batch ${row.containerNumber} · ${saleDate(row.purchasedAt)}`, status: row.status, quantity: row.totalQuantity, route: () => router.push({ pathname: '/purchase/[id]', params: { id: row.id } }) }));
  }, [api, kind, query]);
  const { data, loading, error, retry } = useLoad(load, { keepData: true });
  const { refreshing, onRefresh } = usePullRefresh(loading, retry);
  const visible = (data ?? []).filter(row => kind !== 'purchases' || filter === 'All' || (filter === 'Received' ? row.status === 'RECEIVED' : row.status === 'CANCELLED'));
  return <Screen topInset={false} scroll={false}><FlatList data={visible} keyExtractor={row => row.id} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={listPage.content}
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.accent} colors={[c.accent]} progressBackgroundColor={c.surface} />}
    ListHeaderComponent={<Entrance style={[listPage.gutter, d.head]}>
      {kind === 'purchases' && hasPermission(user, 'purchases.receive') && <Button icon="plus" label="Receive stock" onPress={() => router.push('/receive-stock')} />}
      <Field icon="search" label={`Search ${kind}`} placeholder={kind === 'suppliers' ? 'Name, phone or email' : kind === 'containers' ? 'Batch, supplier or SKU' : 'Receipt, batch, supplier or SKU'} value={search} onChangeText={setSearch} autoCorrect={false} />
      {kind === 'purchases' && <Choices values={['All', 'Received', 'Reversed']} selected={filter} onSelect={setFilter} />}
      <Text accessibilityLiveRegion="polite" style={styles.label}>{error ? 'Could not load' : !data ? `Finding ${kind}` : `${visible.length} ${visible.length === 1 ? kind.slice(0, -1) : kind} shown`}</Text>
    </Entrance>}
    ListEmptyComponent={error ? <View style={listPage.gutter}><Notice title={`Could not load ${kind}`} message={error} retry={retry} /></View> : !data ? <View style={listPage.gutter}><View style={listPage.group}>{[0, 1, 2, 3, 4].map(index => <View key={index} style={[listPage.row, d.row, index > 0 && listPage.divider]}><View style={{ flex: 1, gap: 7 }}><Skeleton width="50%" height={12} /><Skeleton width="65%" height={10} /></View><Skeleton width={44} height={16} /></View>)}</View></View>
      : <View style={listPage.gutter}><Notice title="No matching records" message="Try a different search or pull down to refresh." /></View>}
    ListFooterComponent={data && data.length >= 50 ? <Text style={[styles.label, listPage.gutter, { marginTop: 10 }]}>Showing 50 records. Search to find more.</Text> : undefined}
    renderItem={({ item, index }) => <Entrance delay={Math.min(index, 8) * 45 + 120} style={listPage.gutter}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${item.title}`} onPress={item.route} style={({ pressed }) => [listPage.row, d.row, index === 0 && listPage.first, index === visible.length - 1 && listPage.last, index > 0 && listPage.divider, pressed && { backgroundColor: c.raised }]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={listPage.name}>{item.title}</Text>
          <Text numberOfLines={1} style={styles.label}>{item.subtitle}</Text>
          <Text numberOfLines={1} style={styles.label}>{item.info}</Text>
        </View>
        <View style={{ maxWidth: '38%', alignItems: 'flex-end' }}>
          {item.quantity !== null && <><Text numberOfLines={1} style={d.units}>{item.quantity.toLocaleString()}</Text><Text numberOfLines={1} style={styles.label}>{kind === 'containers' ? 'available' : 'received'}</Text></>}
          {!!item.status && <Status status={item.status} />}
        </View>
      </Pressable>
    </Entrance>} /></Screen>;
}
export function SupplierScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(); const { user } = useSession();
  if (!id || !hasPermission(user, 'suppliers.view')) return <Unavailable label="Supplier" />;
  return <SupplierDetails id={id} />;
}
function SupplierDetails({ id }: { id: string }) {
  const { api, user } = useSession();
  const [tab, setTab] = useState('Purchases'); const [shown, setShown] = useState(20);
  const { data, loading, error, retry } = useLoad(useCallback(() => api.supplier(id), [api, id]), { keepData: true });
  const { refreshing, onRefresh } = usePullRefresh(loading, retry);
  const canFinance = hasPermission(user, 'finance.view');
  const history = data ? tab === 'Purchases' ? data.purchaseHistory : data.shipments : [];
  return <Screen topInset={false} onRefresh={onRefresh} refreshing={refreshing} contentStyle={listPage.page}>
    {error ? <Notice title="Supplier unavailable" message={error} retry={retry} /> : !data ? <ScreenSkeleton /> : <>
      <Entrance><LinearGradient colors={[c.heroStart, c.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={listPage.heroCard}>
        <View style={[styles.row, { gap: 10 }]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text accessibilityRole="header" numberOfLines={1} style={d.heroName}>{data.name}</Text>
            <Text numberOfLines={1} style={listPage.heroLabel}>{data.archivedAt ? 'Archived supplier, historical records' : data.phone || 'No phone recorded'}</Text>
          </View>
          {!!data.phone && <Pressable accessibilityRole="button" accessibilityLabel={`Call ${data.name}`} hitSlop={6} onPress={() => void Linking.openURL(`tel:${data.phone}`)} style={({ pressed }) => [d.call, pressed && { opacity: 0.7 }]}><Feather accessible={false} name="phone" size={16} color={c.accent} /></Pressable>}
        </View>
        <Text style={[listPage.heroLabel, { marginTop: 8 }]}>Purchases recorded</Text>
        <Text adjustsFontSizeToFit numberOfLines={1} style={listPage.heroTotal}>{money(data.totalPurchases)}</Text>
        <Text style={listPage.heroLabel}>{data.purchaseCount} receipts, includes reversed records</Text>
        {canFinance && data.totalPaidToSupplier !== undefined && <View style={listPage.heroPanel}>
          <View style={listPage.half}><View style={[styles.row, { gap: 4 }]}><Text style={listPage.heroLabel}>Paid to supplier</Text><InfoTip light title="Paid to supplier" message="Active supplier payments from Cashbook. This is not a supplier payable balance." /></View><Text adjustsFontSizeToFit numberOfLines={1} style={listPage.heroValue}>{money(data.totalPaidToSupplier)}</Text></View>
        </View>}
      </LinearGradient></Entrance>
      {((data.phone && data.archivedAt) || data.email || data.address || data.notes) ? <Entrance delay={60} style={[listPage.group, listPage.block, { gap: 1 }]}>
        {data.phone && data.archivedAt && <Text selectable style={styles.label}>{data.phone}</Text>}
        {data.email && <Text selectable style={styles.label}>{data.email}</Text>}
        {data.address && <Text selectable style={styles.label}>{data.address}</Text>}
        {data.notes && <Text style={styles.label}>{data.notes}</Text>}
      </Entrance> : !data.phone && <Text style={styles.label}>Contact details not recorded.</Text>}
      <Entrance delay={120} style={{ gap: 8 }}>
        <Choices values={['Purchases', 'Shipments']} selected={tab} onSelect={value => { setTab(value); setShown(20); }} />
        {history.length > 0 && <View style={listPage.group}>
          {tab === 'Purchases' ? data.purchaseHistory.slice(0, shown).map((purchase, index) => <Row key={purchase.id} first={index === 0} label={`Open ${purchase.purchaseNumber}`} onPress={hasPermission(user, 'purchases.view') ? () => router.push({ pathname: '/purchase/[id]', params: { id: purchase.id } }) : undefined}>
            <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={listPage.name}>{purchase.purchaseNumber}</Text><Text numberOfLines={1} style={styles.label}>Batch {purchase.containerNumber}, {saleDate(purchase.purchasedAt)}</Text><Text numberOfLines={1} style={styles.label}>{purchase.totalQuantity} units originally received</Text></View>
            <View style={{ alignItems: 'flex-end', maxWidth: '38%' }}><Text numberOfLines={1} style={listPage.amount}>{money(purchase.totalAmount)}</Text><Status status={purchase.status} /></View>
          </Row>) : data.shipments.slice(0, shown).map((shipment, index) => <Row key={shipment.id} first={index === 0} label={`Open batch ${shipment.containerNumber}`} onPress={hasPermission(user, 'containers.view') ? () => router.push({ pathname: '/container/[id]', params: { id: shipment.id, number: shipment.containerNumber } }) : undefined}>
            <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={listPage.name}>{shipment.containerNumber}</Text><Text numberOfLines={1} style={styles.label}>Received {shipment.receivedAt ? saleDate(shipment.receivedAt) : 'not recorded'}</Text>{shipment.shippedAt && <Text numberOfLines={1} style={styles.label}>Shipped {saleDate(shipment.shippedAt)}</Text>}</View>
            <Status status={shipment.status} />
          </Row>)}
        </View>}
        {!history.length && <Notice title={`No ${tab.toLowerCase()} recorded`} message="Saved records will appear here." />}
        {history.length > shown && <Button secondary compact label="Show more history" onPress={() => setShown(value => value + 20)} />}
      </Entrance>
      {canFinance && data.recentSupplierPayments !== undefined && <Entrance delay={180} style={{ gap: 6 }}>
        <TitleRow title="Recent supplier payments" tip="Latest 5 payments. Receiving stock does not create a supplier payment." />
        {data.recentSupplierPayments.length ? <View style={listPage.group}>{data.recentSupplierPayments.map((payment, index) => <Row key={payment.id} first={index === 0}>
          <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={listPage.name}>{paymentMethod(payment.method)}</Text><Text numberOfLines={1} style={styles.label}>{saleDate(payment.occurredAt)}{payment.reference ? `, ${payment.reference}` : ''}</Text></View>
          <Text numberOfLines={1} style={listPage.amount}>{money(payment.amount)}</Text>
        </Row>)}</View> : <Text style={styles.label}>No active supplier payments recorded.</Text>}
      </Entrance>}
    </>}
    <Button secondary compact label="Back to suppliers" onPress={() => router.dismissTo('/suppliers')} />
  </Screen>;
}
export function PurchaseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(); const { user } = useSession();
  if (!id || !hasPermission(user, 'purchases.view')) return <Unavailable label="Purchase" />;
  return <PurchaseDetails id={id} />;
}
function PurchaseDetails({ id }: { id: string }) {
  const { api, user } = useSession(); const [shown, setShown] = useState(20);
  const { data, loading, error, retry } = useLoad(useCallback(() => api.purchase(id), [api, id]), { keepData: true });
  const { refreshing, onRefresh } = usePullRefresh(loading, retry);
  return <Screen topInset={false} onRefresh={onRefresh} refreshing={refreshing} contentStyle={listPage.page}>
    {error ? <Notice title="Purchase unavailable" message={error} retry={retry} /> : !data ? <ScreenSkeleton /> : <>
      <Entrance><LinearGradient colors={[c.heroStart, c.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={listPage.heroCard}>
        <View style={[styles.row, { justifyContent: 'space-between', gap: 8 }]}>
          <Text selectable accessibilityRole="header" numberOfLines={1} style={d.heroName}>{data.purchaseNumber}</Text>
          <View style={d.badge}><Status status={data.status} /></View>
        </View>
        <Text numberOfLines={1} style={listPage.heroLabel}>{data.supplierName}</Text>
        <Text style={[listPage.heroLabel, { marginTop: 8 }]}>Originally received</Text>
        <Text adjustsFontSizeToFit numberOfLines={1} style={listPage.heroTotal}>{data.totalQuantity.toLocaleString()} units</Text>
        <Text numberOfLines={1} style={listPage.heroLabel}>Purchase cost: {purchaseCost(data.lines)}</Text>
        <View style={listPage.heroPanel}>
          <View style={listPage.half}><Text style={listPage.heroLabel}>Batch</Text><Text selectable numberOfLines={1} style={listPage.heroValue}>{data.containerNumber}</Text></View>
          <View style={listPage.half}><Text style={listPage.heroLabel}>Date</Text><Text numberOfLines={1} adjustsFontSizeToFit style={listPage.heroValue}>{saleDate(data.purchasedAt)}</Text></View>
        </View>
      </LinearGradient></Entrance>
      {data.status === 'CANCELLED' && <Entrance delay={60}><InfoNote>Reversed receipt. These are the original receipt quantities. This receipt no longer adds available stock.</InfoNote></Entrance>}
      {hasPermission(user, 'containers.view') && <Entrance delay={100}><Pressable accessibilityRole="button" accessibilityLabel={`Open container and available stock, batch ${data.containerNumber}`} onPress={() => router.push({ pathname: '/container/[id]', params: { id: data.containerId, number: data.containerNumber } })} style={({ pressed }) => [listPage.group, listPage.row, pressed && { backgroundColor: c.raised }]}>
        <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={listPage.name}>Container & available stock</Text><Text numberOfLines={1} style={styles.label}>Batch {data.containerNumber}</Text></View>
        <Feather accessible={false} name="chevron-right" size={18} color={c.muted} />
      </Pressable></Entrance>}
      <Entrance delay={150} style={{ gap: 6 }}>
        <TitleRow title={`Received items (${data.lines.length})`} tip="Cost is what was entered when the stock was received. Receiving stock does not pay the supplier. Received quantities are separate from current available stock." />
        {data.lines.length ? <View style={listPage.group}>{data.lines.slice(0, shown).map((line, index) => <View key={line.id} style={[listPage.row, { alignItems: 'flex-start' }, index > 0 && listPage.divider]}>
          <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={listPage.name}>{line.itemName || line.itemCode}</Text><Text numberOfLines={1} style={styles.label}>{line.itemCode}, {line.color}</Text>{line.description && <Text style={styles.label}>{line.description}</Text>}</View>
          <View style={{ alignItems: 'flex-end', maxWidth: '45%' }}>
            <Text style={listPage.amount}>{line.quantity.toLocaleString()} units</Text>
            {lineCost(line) ? <Text style={styles.label}>{money(line.unitCost!)} each · {money(line.lineTotal!)}</Text> : <Text style={styles.label}>Cost not recorded</Text>}
          </View>
        </View>)}</View> : <Notice title="No item rows returned" message="Pull down to refresh this receipt." />}
        {data.lines.length > shown && <Button secondary compact label="Show more received items" onPress={() => setShown(value => value + 20)} />}
      </Entrance>
      <Entrance delay={210}><Documents documents={data.documents} /></Entrance>
      {data.status === 'RECEIVED' && hasPermission(user, 'purchases.reverse') && <Entrance delay={240}><Pressable accessibilityRole="button" accessibilityLabel={`Reverse purchase ${data.purchaseNumber}`} hitSlop={6} onPress={() => router.push({ pathname: '/reverse-purchase/[id]', params: { id: data.id } })}
        style={({ pressed }) => [listPage.link, { alignSelf: 'center' }, pressed && { opacity: 0.6 }]}><Feather accessible={false} name="rotate-ccw" size={14} color={c.danger} /><Text style={[listPage.linkText, { color: c.danger }]}>Reverse this purchase</Text></Pressable></Entrance>}
    </>}
    <Button secondary compact label="Back to purchases" onPress={() => router.dismissTo('/purchases')} />
  </Screen>;
}
export function ContainerScreen() {
  const { id, number } = useLocalSearchParams<{ id: string; number: string }>(); const { user } = useSession();
  if (!id || !hasPermission(user, 'containers.view')) return <Unavailable label="Container" />;
  return <ContainerDetails id={id} number={typeof number === 'string' ? number : ''} />;
}
function ContainerDetails({ id, number }: { id: string; number: string }) {
  const { api, user } = useSession();
  const load = useCallback(async () => {
    const row = containerMatch(await api.containers(number), id);
    if (!row) throw new Error('This container was not found in the returned matches. Its number may have changed or it may be archived. Refresh Containers and open it again.');
    return row;
  }, [api, id, number]);
  const { data, loading, error, retry } = useLoad(load, { keepData: true });
  const { refreshing, onRefresh } = usePullRefresh(loading, retry);
  return <Screen topInset={false} onRefresh={onRefresh} refreshing={refreshing} contentStyle={listPage.page}>
    {error ? <Notice title="Container unavailable" message={error} retry={retry} /> : !data ? <ScreenSkeleton /> : <>
      <Entrance><LinearGradient colors={[c.heroStart, c.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={listPage.heroCard}>
        <View style={[styles.row, { justifyContent: 'space-between', gap: 8 }]}>
          <Text selectable accessibilityRole="header" numberOfLines={1} style={d.heroName}>{data.containerNumber}</Text>
          <View style={d.badge}><Status status={data.status} /></View>
        </View>
        <Text numberOfLines={1} style={listPage.heroLabel}>{data.supplierName}</Text>
        <Text style={[listPage.heroLabel, { marginTop: 8 }]}>Available in this batch</Text>
        <Text adjustsFontSizeToFit numberOfLines={1} style={listPage.heroTotal}>{data.totalQuantity.toLocaleString()} units</Text>
        <View style={listPage.heroPanel}>
          <View style={listPage.half}><Text style={listPage.heroLabel}>Variants</Text><Text numberOfLines={1} style={listPage.heroValue}>{data.totalItems}</Text></View>
          <View style={listPage.half}><Text style={listPage.heroLabel}>Received</Text><Text adjustsFontSizeToFit numberOfLines={1} style={listPage.heroValue}>{data.receivedAt ? saleDate(data.receivedAt) : 'Not recorded'}</Text></View>
        </View>
      </LinearGradient></Entrance>
      {data.notes && <Entrance delay={60} style={[listPage.group, listPage.block]}><Text style={styles.label}>{data.notes}</Text></Entrance>}
      {hasPermission(user, 'inventory.view') && <Entrance delay={110}><BatchStock number={data.containerNumber} /></Entrance>}
      {hasPermission(user, 'purchases.view') && <Entrance delay={170}><ContainerReceipts number={data.containerNumber} /></Entrance>}
      <Entrance delay={230}><Documents documents={data.documents ?? []} /></Entrance>
    </>}
    <Button secondary compact label="Back to containers" onPress={() => router.dismissTo('/containers')} />
  </Screen>;
}
function ContainerReceipts({ number }: { number: string }) {
  const { api } = useSession(); const { data, error, retry } = useLoad(useCallback(() => api.purchases(number), [api, number]), { keepData: true });
  const rows = containerPurchases(data ?? [], number);
  return <View style={{ gap: 6 }}>
    <Text accessibilityRole="header" style={listPage.section}>Purchase receipt</Text>
    {error ? <Notice message={error} retry={retry} /> : !data ? <RowsSkeleton /> : rows.length ? <View style={listPage.group}>{rows.map((row, index) => <Pressable key={row.id} accessibilityRole="button" accessibilityLabel={`Open ${row.purchaseNumber}`} onPress={() => router.push({ pathname: '/purchase/[id]', params: { id: row.id } })} style={({ pressed }) => [listPage.row, index > 0 && listPage.divider, pressed && { backgroundColor: c.raised }]}>
      <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={listPage.name}>{row.purchaseNumber}</Text><Text numberOfLines={1} style={styles.label}>{row.totalQuantity} units originally received, {saleDate(row.purchasedAt)}</Text></View>
      <Status status={row.status} />
    </Pressable>)}</View> : <Text style={styles.label}>No exact batch receipt was returned. Search Purchases by the receipt reference if needed.</Text>}
  </View>;
}
function BatchStock({ number }: { number: string }) {
  const { api } = useSession(); const [shown, setShown] = useState(20);
  const { data, error, retry } = useLoad(useCallback(() => api.inventory(number), [api, number]), { keepData: true });
  const rows = containerStock(data ?? [], number);
  return <View style={{ gap: 6 }}>
    <TitleRow title={`Products in this batch${data ? ` (${rows.length})` : ''}`} tip="Variants from up to 50 matching products; only this container’s batches are included. The summary above is the whole batch’s available stock." />
    {error ? <Notice message={error} retry={retry} /> : !data ? <RowsSkeleton /> : <>
      {rows.length ? <View style={listPage.group}>{rows.slice(0, shown).map((row, index) => <Pressable key={row.variantId} accessibilityRole="button" accessibilityLabel={`Open ${row.name || row.itemCode}, ${row.color}, ${row.quantity} units available`} onPress={() => router.push({ pathname: '/product/[id]', params: { id: row.productId, sku: row.itemCode } })} style={({ pressed }) => [listPage.row, index > 0 && listPage.divider, pressed && { backgroundColor: c.raised }]}>
        <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={listPage.name}>{row.name || row.itemCode}</Text><Text numberOfLines={1} style={styles.label}>{row.itemCode}, {row.color}</Text></View>
        <View style={{ alignItems: 'flex-end', maxWidth: '35%' }}><Text numberOfLines={1} style={listPage.amount}>{row.quantity.toLocaleString()}</Text><Text style={styles.label}>available</Text></View>
      </Pressable>)}</View> : <Text style={styles.label}>No active product batches were returned.</Text>}
      {rows.length > shown && <Button secondary compact label="Show more variants" onPress={() => setShown(value => value + 20)} />}
    </>}
  </View>;
}
function RowsSkeleton() {
  return <View style={listPage.group}>{[0, 1].map(index => <View key={index} style={[listPage.row, index > 0 && listPage.divider]}><View style={{ flex: 1, gap: 7 }}><Skeleton width="55%" height={12} /><Skeleton width="40%" height={10} /></View><Skeleton width={30} height={14} /></View>)}</View>;
}
function Documents({ documents }: { documents: PurchaseDocumentSummary[] }) {
  const { api } = useSession();
  const [opening, setOpening] = useState<string | null>(null);
  const [failure, setFailure] = useState('');
  function open(document: PurchaseDocumentSummary) {
    if (opening) return;
    setOpening(document.id); setFailure('');
    shareApiFile(api, `/documents/${encodeURIComponent(document.id)}/content?download=true`, document.originalFileName, fileExtension(document.originalFileName, document.mimeType), document.mimeType, document.originalFileName)
      .catch((e: unknown) => setFailure(e instanceof Error ? e.message : 'Could not open this document.'))
      .finally(() => setOpening(null));
  }
  return <View style={{ gap: 6 }}>
    <TitleRow title="Source documents" tip="Tap a document to open it in another app, save it or send it. The store keeps the original file." />
    {documents.length ? <View style={listPage.group}>{documents.map((document, index) => <Pressable key={document.id} accessibilityRole="button" accessibilityLabel={`Open ${document.originalFileName}`} accessibilityState={{ busy: opening === document.id }} disabled={!!opening} onPress={() => open(document)}
      style={({ pressed }) => [listPage.row, index > 0 && listPage.divider, pressed && { backgroundColor: c.raised }]}>
      <Feather accessible={false} name={document.mimeType === 'application/pdf' ? 'file-text' : 'image'} size={18} color={c.accent} />
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}><Text numberOfLines={1} style={listPage.name}>{document.originalFileName}</Text><Text style={styles.label}>{fileSize(document.fileSize)}, {saleDate(document.createdAt)}</Text></View>
      {opening === document.id ? <ActivityIndicator color={c.accent} /> : <Feather accessible={false} name="share" size={16} color={c.muted} />}
    </Pressable>)}</View> : <Text style={styles.label}>No source documents attached.</Text>}
    {!!failure && <Text accessibilityLiveRegion="polite" style={[styles.label, { color: c.danger }]}>{failure}</Text>}
  </View>;
}
function Status({ status }: { status: string }) {
  return <Text numberOfLines={1} style={[listPage.state, { color: status === 'CANCELLED' ? c.warning : status === 'RECEIVED' ? c.success : c.muted }]}>{purchaseStatus(status)}</Text>;
}
function Row({ label, onPress, first, children }: { label?: string; onPress?: () => void; first: boolean; children: ReactNode }) {
  const base = [listPage.row, { alignItems: 'flex-start' as const }, !first && listPage.divider];
  return onPress ? <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [base, pressed && { backgroundColor: c.raised }]}>{children}</Pressable> : <View style={base}>{children}</View>;
}
function Unavailable({ label }: { label: string }) { return <Screen topInset={false}><Notice title={`${label} unavailable`} message="Check the record reference and your access." /><Button secondary label="Go to Home" onPress={() => router.dismissTo('/')} /></Screen>; }
const d = StyleSheet.create({
  head: { gap: 10, paddingTop: 8, paddingBottom: 10 },
  row: { minHeight: 68 },
  units: { color: c.text, fontSize: 18, lineHeight: 24, fontWeight: '700', letterSpacing: -0.3, fontVariant: ['tabular-nums'] },
  heroName: { flex: 1, minWidth: 0, color: c.onPrimary, fontSize: 15, lineHeight: 21, fontWeight: '700' },
  call: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface },
  badge: { paddingHorizontal: 9, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: c.surface },
});
