import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { activityCategories, type ActivityCategory, type ActivityQuery, type ActivityRow } from '@versity/contracts';
import { useSession } from '../auth/session';
import { Chip, ErrorNote, ScreenSkeleton, listPage } from '../components/list-page';
import { Entrance, Skeleton } from '../components/motion';
import { Text } from '../components/text';
import { Button, Field, IconButton, Notice, Screen, styles } from '../components/ui';
import { activityDay, activityQuery, activityRoute, activityTime } from '../lib/activity-display';
import { cashAmount } from '../lib/cashbook-display';
import { useLoad, usePullRefresh } from '../lib/use-load';
import { colors as c, radius } from '../theme';
import { Choices, Pager } from './customers';

function OwnerOnly() { return <Screen topInset={false} contentStyle={listPage.page}><Notice title="Owner access required" message="Only the Owner can view Activity." /></Screen>; }
const money = (value: string | null) => value === null ? null : cashAmount(value);
export function ActivityScreen() {
  const { user } = useSession();
  return user?.role === 'OWNER' ? <Log /> : <OwnerOnly />;
}
function Log() {
  const { api } = useSession();
  // Staff work summary opens this log already filtered to that person and period.
  const params = useLocalSearchParams<{ actorId?: string; from?: string }>();
  const initial: ActivityQuery = { sort: 'newest', ...(params.actorId ? { actorId: params.actorId } : {}), ...(params.from ? { from: params.from } : {}) };
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState<ActivityQuery>({ ...initial, page: 1 });
  const [draft, setDraft] = useState<ActivityQuery>(initial);
  const [expanded, setExpanded] = useState(false);
  const [filterError, setFilterError] = useState('');
  useEffect(() => { const timer = setTimeout(() => setQuery(value => value.search === search.trim() || (!value.search && !search.trim()) ? value : { ...value, search: search.trim(), page: 1 }), 300); return () => clearTimeout(timer); }, [search]);
  const { data, loading, error, retry } = useLoad(useCallback(() => api.activity(query), [api, query]), { keepData: true });
  const options = useLoad(useCallback(() => api.activityOptions(), [api]), { keepData: true });
  const { refreshing, onRefresh } = usePullRefresh(loading, retry);
  const rows = data?.items ?? [];
  function apply() {
    try { activityQuery(draft); setQuery(value => ({ ...draft, category: value.category, search: value.search, page: 1 })); setFilterError(''); setExpanded(false); }
    catch (e) { setFilterError(e instanceof Error ? e.message : 'Check the dates.'); }
  }
  function clear() { setSearch(''); setDraft({ sort: 'newest' }); setQuery({ sort: 'newest', page: 1 }); setFilterError(''); setExpanded(false); }
  const actors = options.data?.actors ?? [];
  const actorLabels = ['Everyone', ...actors.map(actor => actor.name)];
  const actions = options.data?.actions ?? [];
  const actionLabels = ['All actions', ...actions.map(action => action.label)];
  const filtered = !!query.actorId || !!query.action || !!query.from || !!query.to || query.sort === 'oldest';
  return <Screen topInset={false} scroll={false}><FlatList data={rows} keyExtractor={row => row.id} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={listPage.content}
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.accent} colors={[c.accent]} progressBackgroundColor={c.surface} />}
    ListHeaderComponent={<View style={[listPage.gutter, l.head]}>
      {data ? <Entrance><LinearGradient colors={[c.heroStart, c.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={listPage.heroCard}>
        <Text style={listPage.heroLabel}>Activities</Text>
        <Text adjustsFontSizeToFit numberOfLines={1} style={listPage.heroTotal}>{Number(data.summary.total).toLocaleString()}</Text>
        <View style={listPage.heroPanel}>
          <Stat label="Changes" value={data.summary.changes} />
          <Stat label="Reversals" value={data.summary.reversals} />
          <Stat label="People" value={data.summary.people} />
        </View>
      </LinearGradient></Entrance> : !error ? <Skeleton width="100%" height={126} style={{ borderRadius: radius.md }} /> : null}
      <Entrance delay={80} style={{ gap: 10 }}>
        <View style={[styles.row, { gap: 8 }]}>
          <View style={{ flex: 1, minWidth: 0 }}><Field icon="search" label="Search activity" placeholder="Record, name or reason" value={search} maxLength={200} autoCorrect={false} onChangeText={setSearch} /></View>
          <IconButton icon="sliders" label={expanded ? 'Hide filters' : 'Filters'} onPress={() => { setDraft(query); setFilterError(''); setExpanded(!expanded); }} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 6 }}>
          <Chip label="All" selected={!query.category} onPress={() => setQuery(q => ({ ...q, category: undefined, page: 1 }))} />
          {activityCategories.map((category: ActivityCategory) => <Chip key={category} label={category} selected={query.category === category} onPress={() => setQuery(q => ({ ...q, category, page: 1 }))} />)}
        </ScrollView>
        {filtered && <View style={[styles.row, { justifyContent: 'space-between', gap: 8 }]}>
          <Text numberOfLines={1} style={[styles.label, { flex: 1 }]}>Filters applied</Text>
          <Pressable accessibilityRole="button" onPress={clear} style={({ pressed }) => [listPage.link, pressed && { opacity: 0.6 }]}><Text style={listPage.linkText}>Clear</Text></Pressable>
        </View>}
      </Entrance>
      {expanded && <Entrance style={[listPage.group, listPage.fields]}>
        <View style={listPage.pair}>
          <View style={listPage.half}><Field label="From, YYYY-MM-DD" value={draft.from ?? ''} maxLength={10} autoCapitalize="none" onChangeText={from => setDraft(q => ({ ...q, from: from || undefined }))} /></View>
          <View style={listPage.half}><Field label="To, YYYY-MM-DD" value={draft.to ?? ''} maxLength={10} autoCapitalize="none" onChangeText={to => setDraft(q => ({ ...q, to: to || undefined }))} /></View>
        </View>
        {actors.length > 0 && <View style={{ gap: 4 }}><Text style={styles.label}>Done by</Text><Choices values={actorLabels} selected={actors.find(actor => actor.id === draft.actorId)?.name ?? 'Everyone'} onSelect={value => setDraft(q => ({ ...q, actorId: actors.find(actor => actor.name === value)?.id }))} /></View>}
        {actions.length > 0 && <View style={{ gap: 4 }}><Text style={styles.label}>Action</Text><Choices values={actionLabels} selected={actions.find(action => action.value === draft.action)?.label ?? 'All actions'} onSelect={value => setDraft(q => ({ ...q, action: actions.find(action => action.label === value)?.value }))} /></View>}
        <View style={{ gap: 4 }}><Text style={styles.label}>Order</Text><Choices values={['Newest first', 'Oldest first']} selected={draft.sort === 'oldest' ? 'Oldest first' : 'Newest first'} onSelect={value => setDraft(q => ({ ...q, sort: value === 'Oldest first' ? 'oldest' : 'newest' }))} /></View>
        {!!filterError && <ErrorNote message={filterError} />}
        <View style={listPage.pair}>
          <View style={listPage.half}><Button compact label="Apply filters" onPress={apply} /></View>
          <View style={listPage.half}><Button secondary compact label="Clear all" onPress={clear} /></View>
        </View>
      </Entrance>}
    </View>}
    renderItem={({ item, index }) => <LogRow row={item} index={index} day={index === 0 || activityDay(rows[index - 1].createdAt) !== activityDay(item.createdAt)} />}
    ListEmptyComponent={error ? <View style={listPage.gutter}><Notice title="Activity unavailable" message={error} retry={retry} /></View>
      : !data ? <View style={listPage.gutter}><View style={listPage.group}>{[0, 1, 2, 3].map(index => <View key={index} style={[listPage.row, l.row, index > 0 && listPage.divider]}><View style={{ flex: 1, gap: 7 }}><Skeleton width="60%" height={12} /><Skeleton width="45%" height={10} /></View></View>)}</View></View>
      : <View style={listPage.gutter}><Notice title="No activity found" message="Change the search or filters to see other records." /></View>}
    ListFooterComponent={data && data.total > data.pageSize ? <View style={[listPage.gutter, { marginTop: 8 }]}><Pager page={data.page} pageSize={data.pageSize} total={data.total} onChange={page => setQuery(q => ({ ...q, page }))} /></View> : undefined} />
  </Screen>;
}
function Stat({ label, value }: { label: string; value: number }) {
  return <View style={listPage.half}><Text numberOfLines={1} style={listPage.heroLabel}>{label}</Text><Text numberOfLines={1} style={listPage.heroValue}>{Number(value).toLocaleString()}</Text></View>;
}
function LogRow({ row, index, day }: { row: ActivityRow; index: number; day: boolean }) {
  const amount = money(row.amount);
  return <Entrance delay={Math.min(index, 8) * 40 + 100} style={listPage.gutter}>
    {day && <Text accessibilityRole="header" style={[l.day, index > 0 && { marginTop: 10 }]}>{activityDay(row.createdAt)}</Text>}
    <Pressable accessibilityRole="button" accessibilityLabel={`${row.title}, ${row.reference}, ${row.actor?.name ?? 'actor not recorded'}. Open details.`} onPress={() => router.push({ pathname: '/activity/[id]', params: { id: row.id } })}
      style={({ pressed }) => [listPage.row, l.row, { alignItems: 'flex-start' }, l.card, pressed && { backgroundColor: c.raised }]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={listPage.name}>{row.title}</Text>
        <Text numberOfLines={1} style={styles.label}>{[row.reference, row.label].filter(Boolean).join(', ')}</Text>
        <Text numberOfLines={1} style={styles.label}>{row.actor?.name ?? 'Not recorded'}, {activityTime(row.createdAt)}</Text>
      </View>
      <View style={{ alignItems: 'flex-end', maxWidth: '38%' }}>
        {amount && <Text numberOfLines={1} style={listPage.amount}>{amount}</Text>}
        <Text numberOfLines={1} style={styles.label}>{row.category}</Text>
      </View>
    </Pressable>
  </Entrance>;
}
export function ActivityDetailScreen() {
  const { user } = useSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  if (user?.role !== 'OWNER') return <OwnerOnly />;
  return <Detail key={id} id={id} />;
}
function Fact({ label, value, first = false }: { label: string; value: string; first?: boolean }) {
  return <View style={[l.fact, !first && listPage.divider]}><Text numberOfLines={1} style={l.factLabel}>{label}</Text><Text selectable style={l.factValue}>{value}</Text></View>;
}
function Detail({ id }: { id: string }) {
  const { api } = useSession();
  const { data, loading, error, status, retry } = useLoad(useCallback(() => api.activityDetail(id), [api, id]), { keepData: true });
  const { refreshing, onRefresh } = usePullRefresh(loading, retry);
  const route = data ? activityRoute(data.href) : null;
  const amount = data ? money(data.amount) : null;
  return <Screen topInset={false} refreshing={refreshing} onRefresh={onRefresh} contentStyle={listPage.page}>
    {error ? <Notice title={status === 404 ? 'Activity not found' : 'Activity unavailable'} message={error} retry={retry} /> : !data ? <ScreenSkeleton /> : <>
      <Entrance><LinearGradient colors={[c.heroStart, c.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={listPage.heroCard}>
        <Text style={listPage.heroLabel}>{data.category}</Text>
        <Text accessibilityRole="header" style={l.heroTitle}>{data.title}</Text>
        <Text style={listPage.heroLabel}>{activityDay(data.createdAt)}, {activityTime(data.createdAt)}, Bangladesh time</Text>
      </LinearGradient></Entrance>
      <Entrance delay={70} style={listPage.group}>
        <Fact first label="Done by" value={data.actor ? `${data.actor.name}, ${data.actor.role === 'OWNER' ? 'Owner' : 'Staff'}` : 'Not recorded'} />
        <Fact label="Record" value={data.reference} />
        {!!data.label && <Fact label="Name / Item" value={data.label} />}
        {amount && <Fact label="Amount" value={amount} />}
      </Entrance>
      {!!data.reason && <Entrance delay={110} style={l.section}><Text accessibilityRole="header" style={listPage.section}>Reason / Note</Text><View style={[listPage.group, listPage.block]}><Text selectable style={l.body}>{data.reason}</Text></View></Entrance>}
      {data.changes.length > 0 && <Entrance delay={150} style={l.section}>
        <Text accessibilityRole="header" style={listPage.section}>What changed</Text>
        <View style={listPage.group}>{data.changes.map((change, index) => <View key={change.label} style={[l.change, index > 0 && listPage.divider]}>
          <Text style={styles.label}>{change.label}</Text>
          <Text style={l.before}>{change.before}</Text>
          <View style={[styles.row, { gap: 8, alignItems: 'flex-start' }]}><Feather accessible={false} name="arrow-right" size={14} color={c.accent} style={{ marginTop: 3 }} /><Text style={l.after}>{change.after}</Text></View>
        </View>)}</View>
      </Entrance>}
      {data.details.length > 0 && <Entrance delay={190} style={l.section}>
        <Text accessibilityRole="header" style={listPage.section}>Recorded details</Text>
        <View style={listPage.group}>{data.details.map((detail, index) => <Fact key={detail.label} first={index === 0} label={detail.label} value={detail.value} />)}</View>
      </Entrance>}
      {!data.hasSnapshot && !data.details.length && <Text style={styles.label}>This older record does not include change details. The original activity is preserved.</Text>}
      {route && <Entrance delay={230}><Button secondary compact icon="external-link" label="Open record" onPress={() => router.push(route)} /></Entrance>}
    </>}
  </Screen>;
}
const l = StyleSheet.create({
  head: { gap: 12, paddingTop: 12, paddingBottom: 8 },
  row: { minHeight: 62 },
  card: { borderRadius: radius.md, marginBottom: 6 },
  day: { color: c.muted, fontSize: 12, lineHeight: 17, fontWeight: '600', paddingBottom: 6, paddingHorizontal: 2 },
  heroTitle: { color: c.onPrimary, fontSize: 18, lineHeight: 24, fontWeight: '700', letterSpacing: -0.3, marginVertical: 2 },
  fact: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 10 },
  factLabel: { color: c.muted, fontSize: 13, lineHeight: 19 },
  factValue: { flex: 1, textAlign: 'right', color: c.text, fontSize: 13, lineHeight: 19, fontWeight: '600' },
  section: { gap: 6 },
  body: { color: c.text, fontSize: 14, lineHeight: 20 },
  change: { paddingHorizontal: 12, paddingVertical: 9, gap: 1 },
  before: { color: c.muted, fontSize: 12, lineHeight: 17, textDecorationLine: 'line-through' },
  after: { flex: 1, color: c.text, fontSize: 14, lineHeight: 20, fontWeight: '600' },
});
