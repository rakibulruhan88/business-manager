import { Entrance, Skeleton, useMotionReduced, usePressMotion } from '../components/motion';
import { Text } from '../components/text';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Feather from '@expo/vector-icons/Feather';
import { router, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { hasPermission } from '@versity/contracts';
import { useSession } from '../auth/session';
import { Notice, Screen, styles, useLightStatusBar, type IconName } from '../components/ui';
import { cashAmount } from '../lib/cashbook-display';
import { rememberStoreName } from '../lib/store-name';
import { useLoad } from '../lib/use-load';
import { businessDate, colors as c, money, radius } from '../theme';

type Action = { icon: IconName; label: string; href: Href; primary?: boolean };
type Reload = { refresh: number; onSettled?: () => void };

// Home stays mounted under the tabs, so its entrance plays once and returning to it shows the last numbers while they update.
function useHomeLoad<T>(load: () => Promise<T>, { refresh, onSettled }: Reload) {
  const result = useLoad(load, { keepData: true });
  const { loading, retry } = result;
  const wasLoading = useRef(false);
  useEffect(() => { if (refresh > 0) retry(); }, [refresh, retry]);
  useEffect(() => {
    if (wasLoading.current && !loading) onSettled?.();
    wasLoading.current = loading;
  }, [loading, onSettled]);
  return result;
}
export function HomeScreen() {
  const { user } = useSession();
  const insets = useSafeAreaInsets();
  const [refresh, setRefresh] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const pending = useRef(0);
  const canOverview = hasPermission(user, 'overview.view');
  const canSales = hasPermission(user, 'sales.view');
  useLightStatusBar();
  const onSettled = useCallback(() => {
    if (pending.current === 0) return;
    pending.current -= 1;
    if (pending.current === 0) setRefreshing(false);
  }, []);
  function onRefresh() {
    pending.current = Number(canOverview) + Number(canSales);
    if (pending.current === 0) return;
    setRefreshing(true);
    setRefresh(n => n + 1);
  }
  const actions = [
    hasPermission(user, 'sales.create') && { icon: 'plus', label: 'New sale', href: '/new-sale', primary: true },
    hasPermission(user, 'payments.receive') && { icon: 'credit-card', label: 'Get payment', href: '/payments' },
    hasPermission(user, 'purchases.receive') && { icon: 'box', label: 'Add stock', href: '/receive-stock' },
    hasPermission(user, 'customers.manage') && { icon: 'user-plus', label: 'Add customer', href: '/add-customer' },
  ].filter(action => !!action) as Action[];
  const quickActions = actions.length > 0 ? <Entrance delay={160} style={home.actionsLift}><View style={home.actions}>{actions.map((action, index) => <QuickAction key={action.label} {...action} delay={220 + index * 60} />)}</View></Entrance> : null;
  return <Screen topInset={false} refreshOffset={insets.top} onRefresh={onRefresh} refreshing={refreshing} contentStyle={home.page}>
    {canOverview ? <Overview refresh={refresh} onSettled={onSettled} actions={quickActions} /> : <><Hero overlap={!!quickActions} />{quickActions}<View style={home.section}><Notice title="Welcome to your store" message="Use the tabs below to open the areas enabled for your account." /></View></>}
    {canSales && <RecentSales refresh={refresh} onSettled={onSettled} />}
  </Screen>;
}
function Hero({ overlap, children }: { overlap: boolean; children?: ReactNode }) {
  const { user, api } = useSession();
  // Refocus reloads this, so a renamed store shows as soon as the Owner returns to Home.
  const store = useLoad(useCallback(() => api.settings().then(settings => settings.storeName), [api]), { keepData: true }).data;
  useEffect(() => { if (store) rememberStoreName(store); }, [store]);
  const insets = useSafeAreaInsets();
  return <View>
    <View style={home.overscroll} />
    <LinearGradient colors={[c.heroStart, c.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[home.hero, { paddingTop: insets.top + 12, paddingBottom: overlap ? 68 : 24 }]}>
      <View style={home.glow} />
      <Entrance style={home.header}>
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <Text accessibilityRole="header" numberOfLines={1} style={home.greeting}>Hello, {user?.name || 'Owner'}</Text>
          <Text numberOfLines={1} style={home.date}>{store ? `${store}, ` : ''}{businessDate()}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Open your account" onPress={() => router.navigate('/more')} hitSlop={4}
          style={({ pressed }) => [home.avatar, pressed && { opacity: 0.7 }]}><Text style={home.initial}>{user?.name.charAt(0).toUpperCase()}</Text></Pressable>
      </Entrance>
      {children}
    </LinearGradient>
  </View>;
}
function Overview({ actions, ...reload }: Reload & { actions: ReactNode }) {
  const { user, api } = useSession();
  const load = useCallback(() => api.summary(), [api]);
  const { data, error, retry } = useHomeLoad(load, reload);
  if (error) return <><Hero overlap={!!actions} />{actions}<View style={home.section}><Notice title="Could not load overview" message={error} retry={retry} /></View></>;
  const inventory = hasPermission(user, 'inventory.view') ? '/inventory' as const : undefined;
  return <>
    <Hero overlap={!!actions}>
      <Entrance delay={80}>
        <Pressable accessibilityRole={hasPermission(user, 'sales.view') ? 'button' : undefined} accessibilityLabel={data ? `Today's sales, ${money(data.todaySales)}. Open sales.` : "Today's sales"} disabled={!hasPermission(user, 'sales.view')} onPress={() => router.navigate('/sales')} style={({ pressed }) => [{ gap: 2 }, pressed && { opacity: 0.7 }]}>
          <View style={[styles.row, { gap: 4 }]}>
            <Text style={home.heroLabel}>Today's sales</Text>
            {hasPermission(user, 'sales.view') && <Feather accessible={false} name="chevron-right" size={14} color={c.heroMuted} />}
          </View>
          <View style={home.amountSlot}>
            {data ? <Entrance><Text adjustsFontSizeToFit numberOfLines={1} style={home.amount}>{money(data.todaySales)}</Text></Entrance> : <Skeleton width="60%" height={36} color={c.heroLine} />}
          </View>
        </Pressable>
      </Entrance>
      {hasPermission(user, 'finance.view') && <Entrance delay={140}><TodayCash refresh={reload.refresh} /></Entrance>}
    </Hero>
    {actions}
    <Entrance delay={420} style={home.section}>
      <DueRow value={data?.totalCustomerDue} href={hasPermission(user, 'customers.view') ? '/customers' : undefined} />
      <View style={home.stock}>
        <Stock label="Items in stock" value={data?.totalQuantity.toLocaleString()} href={inventory} />
        <Stock label="Products" value={data?.totalItems.toLocaleString()} href={inventory} divided />
      </View>
    </Entrance>
  </>;
}
function TodayCash({ refresh }: { refresh: number }) {
  const { api } = useSession();
  const load = useCallback(() => api.finance({ date: 'today', status: 'active' }), [api]);
  const { data, error } = useHomeLoad(load, { refresh });
  if (error) return null;
  const summary = data?.summary;
  const moneyIn = Math.max(Number(summary?.moneyIn) || 0, 0);
  const moneyOut = Math.max(Number(summary?.moneyOut) || 0, 0);
  return <Pressable accessibilityRole="button" accessibilityLabel="Open cashbook" onPress={() => router.push('/cashbook')}
    style={({ pressed }) => [home.cash, pressed && { backgroundColor: c.heroLine }]}>
    <View style={home.flow}>
      <View style={[StyleSheet.absoluteFill, home.flowPart, { backgroundColor: c.heroLine }]} />
      {summary && moneyIn + moneyOut > 0 && <FlowFill moneyIn={moneyIn} moneyOut={moneyOut} />}
    </View>
    <View style={home.cashRow}>
      <Cash label="Money in" value={summary?.moneyIn} />
      <Cash label="Money out" value={summary?.moneyOut} />
      <Cash label="Net" value={summary?.netMoney} />
      <Feather accessible={false} name="chevron-right" size={18} color={c.heroMuted} />
    </View>
  </Pressable>;
}
// Grows once from the left when today's real totals arrive; later refreshes only resize it.
export function FlowFill({ moneyIn, moneyOut }: { moneyIn: number; moneyOut: number }) {
  const reduced = useMotionReduced();
  const grow = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useEffect(() => {
    if (reduced) { grow.setValue(1); return; }
    const animation = Animated.timing(grow, { toValue: 1, duration: 800, delay: 300, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: true, isInteraction: false });
    animation.start();
    return () => animation.stop();
  }, [grow, reduced]);
  return <Animated.View style={[home.flowFill, { transformOrigin: 'left', transform: [{ scaleX: grow }] }]}>
    {moneyIn > 0 && <View style={[home.flowPart, { flex: moneyIn, backgroundColor: c.onPrimary }]} />}
    {moneyOut > 0 && <View style={[home.flowPart, { flex: moneyOut, backgroundColor: c.heroMuted, opacity: 0.45 }]} />}
  </Animated.View>;
}
function Cash({ label, value }: { label: string; value?: string }) {
  return <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
    <Text numberOfLines={1} style={home.cashLabel}>{label}</Text>
    <Text adjustsFontSizeToFit numberOfLines={1} style={home.cashValue}>{value === undefined ? '—' : cashAmount(value)}</Text>
  </View>;
}
function DueRow({ value, href }: { value?: number; href?: Href }) {
  const owing = (value ?? 0) > 0;
  const tone = value === undefined ? c.muted : owing ? c.warning : c.success;
  const surface = value === undefined ? c.surface : owing ? c.warningSurface : c.successSurface;
  const content = <>
    <View style={home.dueIcon}><Feather accessible={false} name={owing ? 'clock' : 'check'} size={18} color={tone} /></View>
    <Text numberOfLines={1} style={[home.dueLabel, { color: tone }]}>Customer due</Text>
    <View style={home.dueValue}>
      {value === undefined ? <Skeleton width={72} height={16} /> : <Entrance><Text adjustsFontSizeToFit numberOfLines={1} style={[home.dueAmount, { color: tone }]}>{money(value)}</Text></Entrance>}
    </View>
    {href && <Feather accessible={false} name="chevron-right" size={18} color={tone} />}
  </>;
  if (!href || value === undefined) return <View style={[home.due, { backgroundColor: surface }]}>{content}</View>;
  return <Pressable accessibilityRole="button" accessibilityLabel={`Customer due, ${money(value)}. Open.`} onPress={() => router.navigate(href)}
    style={({ pressed }) => [home.due, { backgroundColor: surface }, pressed && { opacity: 0.75 }]}>{content}</Pressable>;
}
function Stock({ label, value, href, divided }: { label: string; value?: string; href?: Href; divided?: boolean }) {
  const content = <>
    <View style={home.stockSlot}>
      {value === undefined ? <Skeleton width="60%" height={18} /> : <Entrance><Text adjustsFontSizeToFit numberOfLines={1} style={home.stockValue}>{value}</Text></Entrance>}
    </View>
    <Text numberOfLines={1} style={home.stockLabel}>{label}</Text>
  </>;
  const cell = [home.stockCell, divided && home.stockDivider];
  if (!href || value === undefined) return <View style={cell}>{content}</View>;
  return <Pressable accessibilityRole="button" accessibilityLabel={`${label}, ${value}. Open.`} onPress={() => router.navigate(href)}
    style={({ pressed }) => [cell, pressed && { backgroundColor: c.raised }]}>{content}</Pressable>;
}
function QuickAction({ icon, label, href, primary, delay }: Action & { delay: number }) {
  const press = usePressMotion(0.9);
  return <Entrance pop delay={delay} style={{ flex: 1, minWidth: 68 }}><Animated.View style={press.style}>
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => router.push(href)} onPressIn={press.onPressIn} onPressOut={press.onPressOut} style={home.action}>
      {primary
        ? <LinearGradient colors={[c.buttonTop, c.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={home.actionIcon}><Feather accessible={false} name={icon} size={24} color={c.onPrimary} /></LinearGradient>
        : <View style={[home.actionIcon, { backgroundColor: c.accentWash }]}><Feather accessible={false} name={icon} size={22} color={c.accent} /></View>}
      <Text style={[home.actionLabel, primary && { color: c.accent }]}>{label}</Text>
    </Pressable>
  </Animated.View></Entrance>;
}
function saleDay(value: string) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short' }).format(new Date(value));
}
function RecentSales(reload: Reload) {
  const { api, user } = useSession();
  const load = useCallback(() => api.recentSales(), [api]);
  const { data, error, retry } = useHomeLoad(load, reload);
  return <Entrance delay={500} style={[home.section, { gap: 4 }]}>
    <View style={[styles.row, { justifyContent: 'space-between' }]}><Text accessibilityRole="header" style={styles.sectionTitle}>Recent sales</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="View all sales" onPress={() => router.navigate('/sales')}
        style={({ pressed }) => [styles.row, { minHeight: 48, gap: 4, opacity: pressed ? 0.6 : 1 }]}><Text style={home.link}>View all</Text><Feather name="chevron-right" size={18} color={c.accent} /></Pressable>
    </View>
    {error ? <Notice title="Could not load sales" message={error} retry={retry} /> : !data ? <View style={home.list}>{[0, 1, 2].map(index => <View key={index} style={[home.saleRow, index > 0 && home.saleDivider]}>
      <Skeleton width={40} height={40} />
      <View style={{ flex: 1, gap: 8 }}><Skeleton width="55%" height={13} /><Skeleton width="38%" height={10} /></View>
      <Skeleton width={64} height={13} />
    </View>)}</View> : !data.length ? <View style={[home.list, home.empty]}>
      <Text style={home.customer}>No sales yet</Text>
      <Text style={home.invoice}>Your recent sales will appear here.</Text>
      {hasPermission(user, 'sales.create') && <Pressable accessibilityRole="button" onPress={() => router.push('/new-sale')} style={({ pressed }) => [styles.row, { minHeight: 44, gap: 4, opacity: pressed ? 0.6 : 1 }]}><Feather accessible={false} name="plus" size={16} color={c.accent} /><Text style={home.link}>New sale</Text></Pressable>}
    </View> : <Entrance><View style={home.list}>{data.slice(0, 5).map((sale, index) => {
      const completed = sale.status === 'COMPLETED';
      const due = completed && sale.dueAmount > 0;
      const tone = due ? c.warning : completed ? c.success : c.muted;
      return <Pressable key={sale.id} accessibilityRole="button" accessibilityLabel={`${sale.customerName}, ${sale.invoiceNumber}, ${money(sale.totalAmount)}. Open invoice.`}
        onPress={() => router.push({ pathname: '/sale/[id]', params: { id: sale.id } })}
        style={({ pressed }) => [home.saleRow, index > 0 && home.saleDivider, pressed && { backgroundColor: c.raised }]}>
        <View style={home.saleInitial}><Text style={home.saleInitialText}>{sale.customerName.trim().charAt(0).toUpperCase() || '?'}</Text></View>
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <Text numberOfLines={1} style={home.customer}>{sale.customerName}</Text>
          <Text numberOfLines={1} style={home.invoice}>{sale.invoiceNumber}, {saleDay(sale.soldAt)}</Text>
        </View>
        <View style={{ maxWidth: '45%', alignItems: 'flex-end', gap: 1 }}>
          <Text style={home.saleAmount}>{money(sale.totalAmount)}</Text>
          <Text numberOfLines={1} style={[home.statusText, { color: tone }]}>{!completed ? sale.status : due ? `Due ${money(sale.dueAmount)}` : 'Paid'}</Text>
        </View>
      </Pressable>;
    })}</View></Entrance>}
  </Entrance>;
}
const home = StyleSheet.create({
  page: { padding: 0, gap: 0, paddingBottom: 28, maxWidth: '100%' },
  section: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 20, gap: 10 },
  overscroll: { position: 'absolute', top: -600, left: 0, right: 0, height: 640, backgroundColor: c.heroStart },
  hero: { paddingHorizontal: 20, gap: 20, overflow: 'hidden', borderBottomLeftRadius: 32, borderBottomRightRadius: 32 },
  glow: { position: 'absolute', top: -90, right: -70, width: 280, height: 280, borderRadius: 140, backgroundColor: c.heroGlow },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  greeting: { color: c.onPrimary, fontSize: 20, lineHeight: 27, fontWeight: '700', letterSpacing: -0.3 },
  date: { color: c.heroMuted, fontSize: 13, lineHeight: 18 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.heroPanel, borderWidth: StyleSheet.hairlineWidth, borderColor: c.heroLine },
  initial: { color: c.onPrimary, fontSize: 18, fontWeight: '600' },
  heroLabel: { color: c.heroMuted, fontSize: 14, lineHeight: 19, fontWeight: '500' },
  amountSlot: { minHeight: 58, justifyContent: 'center' },
  amount: { color: c.onPrimary, fontSize: 46, lineHeight: 58, fontWeight: '700', letterSpacing: -1.5, fontVariant: ['tabular-nums'] },
  cash: { gap: 12, padding: 14, borderRadius: radius.md, backgroundColor: c.heroPanel },
  flow: { height: 6, borderRadius: 3, overflow: 'hidden' },
  flowFill: { flex: 1, flexDirection: 'row', gap: 3 },
  flowPart: { height: 6, borderRadius: 3 },
  cashRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cashLabel: { color: c.heroMuted, fontSize: 12, lineHeight: 17 },
  cashValue: { color: c.onPrimary, fontSize: 15, lineHeight: 21, fontWeight: '600', fontVariant: ['tabular-nums'] },
  actionsLift: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 16, marginTop: -48 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 2, paddingHorizontal: 6, paddingVertical: 12, borderRadius: 24, backgroundColor: c.surface, elevation: 4, shadowColor: c.heroEnd, shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
  action: { minHeight: 84, alignItems: 'center', gap: 7, paddingVertical: 2 },
  actionIcon: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  actionLabel: { color: c.text, fontSize: 12, lineHeight: 16, fontWeight: '600', textAlign: 'center' },
  due: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderRadius: radius.md },
  dueIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface },
  dueLabel: { flexShrink: 1, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  dueValue: { flex: 1, minWidth: 72, alignItems: 'flex-end' },
  dueAmount: { fontSize: 18, lineHeight: 24, fontWeight: '700', fontVariant: ['tabular-nums'] },
  stock: { flexDirection: 'row', borderRadius: radius.md, overflow: 'hidden', backgroundColor: c.surface },
  stockCell: { flex: 1, minWidth: 0, minHeight: 72, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 12, gap: 2 },
  stockDivider: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: c.border },
  stockSlot: { minHeight: 27, justifyContent: 'center' },
  stockValue: { color: c.text, fontSize: 20, lineHeight: 27, fontWeight: '700', letterSpacing: -0.4, fontVariant: ['tabular-nums'] },
  stockLabel: { color: c.muted, fontSize: 12, lineHeight: 17 },
  link: { color: c.accent, fontSize: 14, fontWeight: '600' },
  list: { borderRadius: radius.md, overflow: 'hidden', backgroundColor: c.surface },
  empty: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 4 },
  saleRow: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
  saleDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
  saleInitial: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accentWash },
  saleInitialText: { color: c.accent, fontSize: 15, fontWeight: '700' },
  customer: { color: c.text, fontSize: 15, lineHeight: 21, fontWeight: '600' },
  invoice: { color: c.muted, fontSize: 12, lineHeight: 17 },
  saleAmount: { color: c.text, fontSize: 15, lineHeight: 21, fontWeight: '700', fontVariant: ['tabular-nums'] },
  statusText: { fontSize: 12, lineHeight: 17, fontWeight: '600' },
});
