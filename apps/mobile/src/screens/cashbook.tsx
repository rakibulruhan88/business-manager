import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { router, useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { financeLabels, financeTypes, hasPermission, type FinanceQuery, type FinanceRow, type FinanceSummary } from '@versity/contracts';
import { useSession } from '../auth/session';
import { Text } from '../components/text';
import { Chip, ErrorNote, InfoTip, ScreenSkeleton, TitleRow, listPage } from '../components/list-page';
import { Entrance, Skeleton } from '../components/motion';
import { Button, Field, IconButton, Notice, Screen, styles } from '../components/ui';
import { financeDocuments } from '../lib/finance-draft';
import { cashAmount, cashDate, cashQuery, cashSource } from '../lib/cashbook-display';
import { paymentMethod } from '../lib/sales-display';
import { useLoad, usePullRefresh } from '../lib/use-load';
import { Choices, Pager } from './customers';
import { FlowFill } from './home';
import { colors as c, radius } from '../theme';

const dates = ['All dates', 'Today', 'Yesterday', 'This week', 'This month', 'Specific day', 'Date range'];
const quickDates = ['All dates', 'Today', 'Yesterday', 'This week', 'This month'];
const dateKeys = [undefined, 'today', 'yesterday', 'week', 'month', 'specific', 'range'] as const;
const methods = ['All methods', 'Cash', 'Bank', 'Mobile banking', 'Other'];
const methodKeys = [undefined, 'CASH', 'BANK', 'MOBILE_BANKING', 'OTHER'] as const;
const statuses = ['Active', 'Voided', 'All statuses'];
const statusKeys = ['active', 'voided', 'all'] as const;
export function CashbookScreen() {
  const { user } = useSession();
  if (!hasPermission(user, 'finance.view')) return <Screen topInset={false}><Notice title="Cashbook access unavailable" message="Your account needs permission to view financial records." /></Screen>;
  return <Ledger />;
}
function Ledger() {
  const { api } = useSession();
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState<FinanceQuery>({ status: 'active', page: 1 });
  const [draft, setDraft] = useState<FinanceQuery>({ status: 'active' });
  const [expanded, setExpanded] = useState(false);
  const [filterError, setFilterError] = useState('');
  useEffect(() => { const timer = setTimeout(() => setQuery(value => ({ ...value, search: search.trim(), page: 1 })), 300); return () => clearTimeout(timer); }, [search]);
  const { data, loading, error, retry } = useLoad(useCallback(() => api.finance(query), [api, query]), { keepData: true });
  const { refreshing, onRefresh } = usePullRefresh(loading, retry);
  function apply() {
    try { cashQuery(draft); setQuery(value => ({ ...draft, search: value.search, page: 1 })); setFilterError(''); setExpanded(false); }
    catch (e) { setFilterError(e instanceof Error ? e.message : 'Check the dates.'); }
  }
  function clear() { setSearch(''); setDraft({ status: 'active' }); setQuery({ status: 'active', page: 1 }); setFilterError(''); }
  const rows = data?.items ?? [];
  const filtered = !!query.date || (query.status ?? 'active') !== 'active' || !!query.type || !!query.method;
  return <Screen topInset={false} scroll={false}><FlatList data={rows} keyExtractor={row => row.id} showsVerticalScrollIndicator={false}
    keyboardShouldPersistTaps="handled" contentContainerStyle={listPage.content}
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.accent} colors={[c.accent]} progressBackgroundColor={c.surface} />}
    ListHeaderComponent={<View style={[listPage.gutter, k.head]}>
      {data ? <Summary summary={data.summary} /> : !error ? <Skeleton width="100%" height={132} style={{ borderRadius: radius.md }} /> : null}
      <Entrance delay={80} style={{ gap: 10 }}>
        <Button icon="plus" label="Record or resume entry" onPress={() => router.push('/new-finance')} />
        <View style={[styles.row, { gap: 8 }]}>
          <View style={{ flex: 1, minWidth: 0 }}><Field icon="search" label="Search financial records" placeholder="Details, reference or note" value={search} maxLength={200} onChangeText={setSearch} /></View>
          <IconButton icon="sliders" label={expanded ? 'Hide filters' : 'Dates & filters'} onPress={() => { setDraft(query); setFilterError(''); setExpanded(!expanded); }} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 6 }}>
          {quickDates.map(label => <Chip key={label} label={label} selected={query.date === dateKeys[dates.indexOf(label)]} onPress={() => {
            const date = dateKeys[dates.indexOf(label)];
            setQuery(q => ({ ...q, date, page: 1 })); setDraft(q => ({ ...q, date }));
          }} />)}
        </ScrollView>
        <Choices values={['All movements', 'Money in', 'Money out']} selected={query.direction === 'IN' ? 'Money in' : query.direction === 'OUT' ? 'Money out' : 'All movements'} onSelect={value => {
          const direction = value === 'Money in' ? 'IN' : value === 'Money out' ? 'OUT' : undefined;
          setQuery(q => ({ ...q, direction, page: 1 })); setDraft(q => ({ ...q, direction }));
        }} />
        {filtered && <Text style={styles.label}>Applied: {dates[dateKeys.indexOf(query.date)]}, {statuses[statusKeys.indexOf(query.status ?? 'active')]}, {query.type ? financeLabels[query.type] : 'All types'}, {query.method ? paymentMethod(query.method) : 'All methods'}{query.date === 'specific' || query.date === 'range' ? `, ${query.from}${query.date === 'range' ? ` to ${query.to}` : ''}` : ''}</Text>}
      </Entrance>
      {expanded && <Entrance style={[listPage.group, listPage.fields]}>
        <TitleRow title="Filters" tip="Dates follow Dhaka calendar days. Week starts Monday; week and month include the full calendar period." />
        <Choices values={dates} selected={dates[dateKeys.indexOf(draft.date)]} onSelect={v => setDraft(q => ({ ...q, date: dateKeys[dates.indexOf(v)] }))} />
        {(draft.date === 'specific' || draft.date === 'range') && <View style={listPage.pair}>
          <View style={listPage.half}><Field label={draft.date === 'range' ? 'Start, YYYY-MM-DD' : 'Date, YYYY-MM-DD'} value={draft.from ?? ''} maxLength={10} autoCapitalize="none" onChangeText={from => setDraft(q => ({ ...q, from }))} /></View>
          {draft.date === 'range' && <View style={listPage.half}><Field label="End, YYYY-MM-DD" value={draft.to ?? ''} maxLength={10} onChangeText={to => setDraft(q => ({ ...q, to }))} /></View>}
        </View>}
        <View style={{ gap: 4 }}><Text style={styles.label}>Entry type</Text><Choices values={['All types', ...financeTypes.map(t => financeLabels[t])]} selected={draft.type ? financeLabels[draft.type] : 'All types'} onSelect={v => setDraft(q => ({ ...q, type: financeTypes.find(t => financeLabels[t] === v) }))} /></View>
        <View style={{ gap: 4 }}><Text style={styles.label}>Payment method</Text><Choices values={methods} selected={methods[methodKeys.indexOf(draft.method)]} onSelect={v => setDraft(q => ({ ...q, method: methodKeys[methods.indexOf(v)] }))} /></View>
        <View style={{ gap: 4 }}><Text style={styles.label}>Record status</Text><Choices values={statuses} selected={statuses[statusKeys.indexOf(draft.status ?? 'active')]} onSelect={v => setDraft(q => ({ ...q, status: statusKeys[statuses.indexOf(v)] }))} /></View>
        {!!filterError && <ErrorNote message={filterError} />}
        <View style={listPage.pair}>
          <View style={listPage.half}><Button compact label="Apply filters" onPress={apply} /></View>
          <View style={listPage.half}><Button secondary compact label="Clear all filters" onPress={clear} /></View>
        </View>
      </Entrance>}
      <TitleRow title={`Financial records${data ? ` (${data.total})` : ''}`} tip="Latest recorded first. Payment dates may be backdated. Voided amounts are historical and excluded from totals." />
    </View>}
    renderItem={({ item, index }) => <CashRow row={item} index={index} last={index === rows.length - 1} />}
    ListEmptyComponent={error ? <View style={listPage.gutter}><Notice title="Cashbook unavailable" message={error} retry={retry} /></View>
      : !data ? <View style={listPage.gutter}><View style={listPage.group}>{[0, 1, 2, 3].map(index => <View key={index} style={[listPage.row, k.row, index > 0 && listPage.divider]}><View style={{ flex: 1, gap: 7 }}><Skeleton width="50%" height={12} /><Skeleton width="70%" height={10} /></View><Skeleton width={64} height={14} /></View>)}</View></View>
      : <View style={listPage.gutter}><View style={{ gap: 8 }}><Notice title="No matching financial records" message="Change the filters or clear them to see other dates and movements." /><Button secondary compact label="Clear all filters" onPress={clear} /></View></View>}
    ListFooterComponent={data ? <View style={[listPage.gutter, { marginTop: 8 }]}><Pager page={data.page} pageSize={data.pageSize} total={data.total} onChange={page => setQuery(q => ({ ...q, page }))} /></View> : undefined} />
  </Screen>;
}
function Line({ label, value, tone = c.text, tip }: { label: string; value: string; tone?: string; tip?: string }) {
  return <View style={k.line}><View style={[styles.row, { flex: 1, gap: 4 }]}><Text style={[k.lineLabel, { flexShrink: 1 }]}>{label}</Text>{tip && <InfoTip title={label} message={tip} />}</View><Text selectable style={[k.lineValue, { color: tone }]}>{cashAmount(value)}</Text></View>;
}
function Summary({ summary }: { summary: FinanceSummary }) {
  const [more, setMore] = useState(false);
  const moneyIn = Math.max(Number(summary.moneyIn) || 0, 0);
  const moneyOut = Math.max(Number(summary.moneyOut) || 0, 0);
  return <Entrance style={{ gap: 8 }}>
    <LinearGradient colors={[c.heroStart, c.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={listPage.heroCard}>
      <View style={[styles.row, { gap: 4 }]}><Text style={listPage.heroLabel}>Net money</Text><InfoTip light title="Net money" message="Money in minus money out for all matching active records, across every page. It is not profit or a cash or bank balance." /></View>
      <Text selectable adjustsFontSizeToFit numberOfLines={1} style={listPage.heroTotal}>{cashAmount(summary.netMoney)}</Text>
      <View style={listPage.heroPanel}>
        <View style={listPage.half}><Text style={listPage.heroLabel}>Money in</Text><Text adjustsFontSizeToFit numberOfLines={1} style={listPage.heroValue}>{cashAmount(summary.moneyIn)}</Text></View>
        <View style={listPage.half}><Text style={listPage.heroLabel}>Money out</Text><Text adjustsFontSizeToFit numberOfLines={1} style={listPage.heroValue}>{cashAmount(summary.moneyOut)}</Text></View>
      </View>
      <View style={k.flow}>{moneyIn + moneyOut > 0 && <FlowFill moneyIn={moneyIn} moneyOut={moneyOut} />}</View>
    </LinearGradient>
    <View style={[listPage.group, listPage.block]}>
      <Line label="Sales" value={summary.sales} tip="Completed sales revenue for the selected dates, including unpaid sales. Other Cashbook filters do not change this figure." />
      <Pressable accessibilityRole="button" onPress={() => setMore(!more)} style={({ pressed }) => [listPage.link, pressed && { opacity: 0.6 }]}><Feather accessible={false} name={more ? 'chevron-up' : 'chevron-down'} size={15} color={c.accent} /><Text style={listPage.linkText}>{more ? 'Hide breakdown' : 'View breakdown'}</Text></Pressable>
      {more && <Entrance style={{ gap: 6 }}>
        <Line label="Old due collected" value={summary.oldDue} tip="Eligible due allocations only. Receipt totals are counted once in money in." />
        <View style={listPage.divider} />
        {financeTypes.map(type => <Line key={type} label={financeLabels[type]} value={summary.byType[type]} />)}
        {summary.methods.map(method => <View key={method.method} style={{ gap: 4 }}>
          <View style={listPage.divider} />
          <Text style={listPage.name}>{paymentMethod(method.method)}</Text>
          <Line label="Money in" value={method.moneyIn} /><Line label="Money out" value={method.moneyOut} />
        </View>)}
      </Entrance>}
    </View>
  </Entrance>;
}
function CashRow({ row, index, last }: { row: FinanceRow; index: number; last: boolean }) {
  const { user } = useSession();
  const source = cashSource(row.sourceUrl);
  const allowed = source && hasPermission(user, source.permission);
  const tone = row.voidedAt ? c.muted : row.direction === 'IN' ? c.success : c.warning;
  return <Entrance delay={Math.min(index, 8) * 40 + 100} style={listPage.gutter}>
    <Pressable accessibilityRole={allowed ? 'button' : undefined} accessibilityLabel={allowed ? `Open ${financeLabels[row.type]} source. ${row.details}` : undefined} disabled={!allowed}
      onPress={() => { if (allowed && source) router.push({ pathname: source.pathname, params: source.params }); }}
      style={({ pressed }) => [listPage.row, k.row, { alignItems: 'flex-start' }, index === 0 && listPage.first, last && listPage.last, index > 0 && listPage.divider, pressed && { backgroundColor: c.raised }]}>
      <Feather accessible={false} name={row.direction === 'IN' ? 'arrow-down-left' : 'arrow-up-right'} size={17} color={tone} style={{ marginTop: 2 }} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={listPage.name}>{financeLabels[row.type]}</Text>
        <Text numberOfLines={2} style={styles.label}>{row.details}</Text>
        <Text numberOfLines={1} style={styles.label}>{paymentMethod(row.method)}, {cashDate(row.occurredAt)}</Text>
        {!!row.reference && <Text numberOfLines={1} style={styles.label}>Reference: {row.reference}</Text>}
        {!!row.note && <Text numberOfLines={2} style={styles.label}>{row.note}</Text>}
        {!!row.voidedAt && <Text style={[styles.label, { color: c.danger }]}>Voided, {cashDate(row.voidedAt)}</Text>}
      </View>
      <View style={{ alignItems: 'flex-end', maxWidth: '40%' }}>
        <Text selectable numberOfLines={1} style={[listPage.amount, { color: tone }, !!row.voidedAt && { textDecorationLine: 'line-through' }]}>{cashAmount(row.amount)}</Text>
        <Text numberOfLines={1} style={styles.label}>{row.direction === 'IN' ? 'Money in' : 'Money out'}</Text>
      </View>
    </Pressable>
  </Entrance>;
}
export function FinanceEntryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useSession();
  if (!id || !hasPermission(user, 'finance.view')) return <Screen topInset={false}><Notice title="Entry unavailable" message="Check the entry reference and your Cashbook access." /></Screen>;
  return <Entry key={id} id={id} />;
}
function Entry({ id }: { id: string }) {
  const { api, user } = useSession();
  const { data, loading, error, retry } = useLoad(useCallback(() => api.financeEntry(id), [api, id]), { keepData: true });
  const { refreshing, onRefresh } = usePullRefresh(loading, retry);
  return <Screen topInset={false} refreshing={refreshing} onRefresh={onRefresh} contentStyle={listPage.page}>{error ? <Notice title="Entry unavailable" message={error} retry={retry} /> : !data ? <ScreenSkeleton /> : <>
    <Entrance><LinearGradient colors={[c.heroStart, c.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={listPage.heroCard}>
      <Text accessibilityRole="header" numberOfLines={1} style={k.heroName}>{financeDocuments[data.type]}</Text>
      <Text style={listPage.heroLabel}>{data.voidedAt ? 'Voided, excluded from Cashbook totals' : 'Active financial entry'}</Text>
      <Text style={[listPage.heroLabel, { marginTop: 8 }]}>{data.direction === 'IN' ? 'Money in' : 'Money out'}{data.voidedAt ? ', historical amount' : ''}</Text>
      <Text selectable adjustsFontSizeToFit numberOfLines={1} style={listPage.heroTotal}>{cashAmount(data.amount)}</Text>
      <Text style={listPage.heroLabel}>{paymentMethod(data.method)}, {cashDate(data.occurredAt)}</Text>
    </LinearGradient></Entrance>
    {!!data.voidedAt && <Entrance delay={60} style={[listPage.group, listPage.block, { gap: 2 }]}><Text style={[listPage.name, { color: c.danger }]}>Voided: {cashDate(data.voidedAt)}</Text><Text style={styles.label}>By: {data.voiderName || 'Not recorded'}</Text><Text style={styles.label}>Reason: {data.voidReason || 'Not recorded'}</Text></Entrance>}
    <Entrance delay={100} style={[listPage.group, listPage.block, { gap: 2 }]}>
      {!!data.expenseType && <Text style={listPage.name}>Expense: {data.expenseType}</Text>}
      {!!data.supplierId && <Text style={listPage.name}>Supplier: {data.supplierName || data.supplierId}</Text>}
      {!!data.purchaseId && <Text style={styles.label}>Purchase: {data.purchaseNumber || data.purchaseId}</Text>}
      {!!data.containerId && <Text style={styles.label}>Container: {data.containerNumber || data.containerId}</Text>}
      <Text style={styles.label}>Reference: {data.reference || 'Not recorded'}</Text>
      <Text style={styles.label}>Note: {data.note || 'Not recorded'}</Text>
      <Text style={styles.label}>Recorded: {cashDate(data.createdAt)}</Text>
      <Text style={styles.label}>Recorded by: {data.creatorName || 'Not recorded'}</Text>
      <Text selectable style={styles.label}>Entry ID: {data.id}</Text>
    </Entrance>
    <Entrance delay={160} style={{ gap: 8 }}>
      {!!data.supplierId && hasPermission(user, 'suppliers.view') && <Button secondary compact label="Open supplier" onPress={() => router.push({ pathname: '/supplier/[id]', params: { id: data.supplierId! } })} />}
      {!!data.purchaseId && hasPermission(user, 'purchases.view') && <Button secondary compact label="Open purchase receipt" onPress={() => router.push({ pathname: '/purchase/[id]', params: { id: data.purchaseId! } })} />}
      {!!data.containerId && hasPermission(user, 'containers.view') && <Button secondary compact label="Open container" onPress={() => router.push({ pathname: '/container/[id]', params: { id: data.containerId!, number: data.containerNumber || '' } })} />}
      {!data.voidedAt && hasPermission(user, 'finance.void') && <Button secondary compact icon="slash" label="Void this entry" onPress={() => router.push({ pathname: '/void-finance/[id]', params: { id: data.id } })} />}
    </Entrance>
  </>}</Screen>;
}
const k = StyleSheet.create({
  flow: { height: 6, marginTop: 8, borderRadius: 3, overflow: 'hidden', backgroundColor: c.heroLine },
  head: { gap: 12, paddingTop: 12, paddingBottom: 8 },
  row: { minHeight: 64 },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  lineLabel: { color: c.muted, fontSize: 13, lineHeight: 19 },
  lineValue: { flexShrink: 1, textAlign: 'right', fontSize: 13, lineHeight: 19, fontWeight: '600', fontVariant: ['tabular-nums'] },
  heroName: { color: c.onPrimary, fontSize: 15, lineHeight: 21, fontWeight: '700' },
});
