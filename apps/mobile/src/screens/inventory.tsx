import { Chip, FloatingSearch, ListHero, listPage } from '../components/list-page';
import { Entrance, Skeleton } from '../components/motion';
import { Text } from '../components/text';
import { useTabBarSpace } from '../components/tab-space';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Feather from '@expo/vector-icons/Feather';
import { router, useLocalSearchParams } from 'expo-router';
import { hasPermission, type InventoryItemSummary } from '@versity/contracts';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSession } from '../auth/session';
import { Button, IconButton, Notice, Screen, styles, useLightStatusBar, type IconName } from '../components/ui';
import { useLoad, usePullRefresh } from '../lib/use-load';
import { colors as c, money, radius } from '../theme';

// The inventory endpoint returns at most this many grouped products per search.
const PAGE_LIMIT = 50;
type StockState = { label: string; color: string } | null;
// The review limit comes from store settings; without it only an empty product is flagged.
function useStockLimit() {
  const { api } = useSession();
  const load = useCallback(() => api.settings(), [api]);
  return useLoad(load, { keepData: true }).data?.lowStockQuantityThreshold;
}
function stockState(quantities: number[], limit?: number): StockState {
  if (quantities.every(quantity => quantity <= 0)) return { label: 'Out of stock', color: c.danger };
  if (limit !== undefined && quantities.some(quantity => quantity <= limit)) return { label: 'Low stock', color: c.warning };
  return null;
}
export function InventoryScreen() {
  const { user } = useSession();
  if (!hasPermission(user, 'inventory.view')) return <Screen><Notice title="Access unavailable" message="Ask your owner to enable inventory access." /></Screen>;
  return <InventoryList />;
}
function InventoryList() {
  const space = useTabBarSpace();
  const { api } = useSession();
  const insets = useSafeAreaInsets();
  useLightStatusBar();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [category, setCategory] = useState('All');
  const [sort, setSort] = useState<SortKey>('default');
  const [sorting, setSorting] = useState(false);
  useEffect(() => { const timer = setTimeout(() => setDebounced(search.trim()), 300); return () => clearTimeout(timer); }, [search]);
  const load = useCallback(() => api.inventory(debounced), [api, debounced]);
  const { data, loading, error, retry } = useLoad(load, { keepData: true });
  const { refreshing, onRefresh } = usePullRefresh(loading, retry);
  const limit = useStockLimit();
  const categories = useMemo(() => ['All', ...new Set((data ?? []).map(p => p.category).filter((v): v is string => !!v))], [data]);
  const items = (data ?? []).filter(item => category === 'All' || item.category === category);
  if (sort === 'name') items.sort((a, b) => (a.name || a.itemCode).localeCompare(b.name || b.itemCode));
  if (sort === 'stock') items.sort((a, b) => b.totalQuantity - a.totalQuantity);
  if (sort === 'price') items.sort((a, b) => (a.defaultPrice ?? Infinity) - (b.defaultPrice ?? Infinity));
  useEffect(() => { if (data && !categories.includes(category)) setCategory('All'); }, [data, categories, category]);
  const count = error ? 'Could not load' : !data ? 'Loading products' : `${items.length} ${items.length === 1 ? 'product' : 'products'}${data.length >= PAGE_LIMIT ? ', search to find more' : ''}`;
  return <Screen topInset={false} scroll={false}><FlatList data={items} keyExtractor={item => item.productId}
    contentContainerStyle={[listPage.content, { paddingBottom: 28 + space }]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled"
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.accent} colors={[c.accent]} progressBackgroundColor={c.surface} progressViewOffset={insets.top} />}
    ListHeaderComponent={<View>
      <ListHero title="Inventory" subtitle={count} />
      <FloatingSearch label="Search products by name, SKU or variant" placeholder="Search name or SKU" value={search} onChangeText={setSearch} />
      <Entrance delay={180}>
        <View style={listPage.controls}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ gap: 8, paddingLeft: 16, paddingRight: 8 }}>
            {categories.map(value => <Chip key={value} label={value} selected={value === category} onPress={() => setCategory(value)} />)}
          </ScrollView>
          <View style={{ paddingRight: 16 }}><IconButton icon="sliders" label={`Sort products. Now ${sortLabels[sort]}.`} onPress={() => setSorting(true)} /></View>
        </View>
      </Entrance>
    </View>}
    ListEmptyComponent={error ? <View style={inventory.gutter}><Notice title="Could not load inventory" message={error} retry={retry} /></View>
      : !data ? <ProductSkeleton /> : <View style={inventory.gutter}><Notice title="No products found" message="Try another search or category. Pull down to refresh." /></View>}
    renderItem={({ item, index }) => <ProductRow item={item} limit={limit} index={index} last={index === items.length - 1} />} />
    <Modal transparent visible={sorting} animationType="slide" onRequestClose={() => setSorting(false)}>
      <View style={inventory.modal}><Pressable accessibilityRole="button" accessibilityLabel="Close sorting options" style={StyleSheet.absoluteFill} onPress={() => setSorting(false)} />
        <View accessibilityViewIsModal style={inventory.sheet}><View style={inventory.handle} />
          <View style={[styles.row, { justifyContent: 'space-between' }]}><Text style={styles.sectionTitle}>Sort products</Text><IconButton icon="x" label="Close" onPress={() => setSorting(false)} /></View>
          <ScrollView>{(Object.keys(sortLabels) as SortKey[]).map(key => <Pressable key={key} accessibilityRole="radio" accessibilityState={{ checked: sort === key }}
            onPress={() => { setSort(key); setSorting(false); }} style={({ pressed }) => [inventory.sortRow, { opacity: pressed ? 0.65 : 1 }]}>
            <Text style={[styles.text, sort === key && { color: c.accent }]}>{sortLabels[key]}</Text>{sort === key && <Feather name="check" color={c.accent} size={20} />}
          </Pressable>)}</ScrollView>
        </View></View>
    </Modal></Screen>;
}
const sortLabels = { default: 'Default order', name: 'Name A–Z', stock: 'Most stock', price: 'Price: low to high' } as const;
type SortKey = keyof typeof sortLabels;
function productIcon(category: string | null | undefined, name: string): IconName {
  const group = category?.toLowerCase() ?? '';
  if (group.includes('cloth')) return 'shopping-bag';
  if (group.includes('station')) return 'book-open';
  if (group.includes('home') || group.includes('household')) return 'home';
  if (group.includes('gadget') || group.includes('electronic')) return name.toLowerCase().includes('mouse') ? 'mouse-pointer' : name.toLowerCase().includes('headphone') ? 'headphones' : 'smartphone';
  return 'box';
}
function ProductRow({ item, limit, index, last }: { item: InventoryItemSummary; limit?: number; index: number; last: boolean }) {
  const name = item.name || item.itemCode;
  const variant = item.variants.length === 1 ? item.variants[0].color : `${item.variants.length} variants`;
  const state = stockState(item.variants.length ? item.variants.map(row => row.totalQuantity) : [item.totalQuantity], limit);
  return <Entrance delay={Math.min(index, 8) * 45 + 220} style={[inventory.gutter, { paddingTop: 0 }]}>
    <Pressable accessibilityRole="button" accessibilityLabel={`${name}, ${item.totalQuantity} units${state ? `, ${state.label}` : ''}. View details.`}
      onPress={() => router.push({ pathname: '/product/[id]', params: { id: item.productId, sku: item.itemCode } })}
      style={({ pressed }) => [inventory.product, index === 0 && inventory.first, last && inventory.last, index > 0 && inventory.divider, pressed && { backgroundColor: c.raised }]}>
      <View style={inventory.icon}><Feather accessible={false} name={productIcon(item.category, name)} size={20} color={c.accent} /></View>
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Text numberOfLines={1} style={inventory.productName}>{name}</Text>
        <Text numberOfLines={1} style={inventory.productMeta}>{item.itemCode}, {variant}</Text>
        {item.defaultPrice != null && <Text numberOfLines={1} style={inventory.price}>{money(item.defaultPrice)} per unit</Text>}
      </View>
      <View style={{ maxWidth: '38%', alignItems: 'flex-end', gap: 1 }}>
        <Text numberOfLines={1} style={[inventory.units, state && { color: state.color }]}>{item.totalQuantity.toLocaleString()}</Text>
        <Text numberOfLines={1} style={[inventory.unitsLabel, state && { color: state.color, fontWeight: '600' }]}>{state?.label ?? 'units'}</Text>
      </View>
    </Pressable>
  </Entrance>;
}
function ProductSkeleton() {
  return <View style={[inventory.gutter, { paddingTop: 0 }]}><View style={inventory.skeletonList}>{[0, 1, 2, 3, 4].map(index => <View key={index} style={[inventory.product, { backgroundColor: 'transparent' }, index > 0 && inventory.divider]}>
    <Skeleton width={44} height={44} />
    <View style={{ flex: 1, gap: 8 }}><Skeleton width="60%" height={13} /><Skeleton width="40%" height={10} /></View>
    <Skeleton width={36} height={18} />
  </View>)}</View></View>;
}
const inventory = StyleSheet.create({
  gutter: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 4 },
  product: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 11, backgroundColor: c.surface },
  first: { borderTopLeftRadius: radius.md, borderTopRightRadius: radius.md },
  last: { borderBottomLeftRadius: radius.md, borderBottomRightRadius: radius.md },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
  skeletonList: { borderRadius: radius.md, overflow: 'hidden', backgroundColor: c.surface },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accentWash },
  productName: { color: c.text, fontSize: 15, fontWeight: '600', lineHeight: 21 },
  productMeta: { color: c.muted, fontSize: 12, lineHeight: 17 },
  price: { color: c.accent, fontSize: 12, fontWeight: '600', lineHeight: 17, fontVariant: ['tabular-nums'] },
  units: { color: c.text, fontSize: 20, lineHeight: 26, fontWeight: '700', letterSpacing: -0.4, fontVariant: ['tabular-nums'] },
  unitsLabel: { color: c.muted, fontSize: 11, lineHeight: 15 },
  modal: { flex: 1, justifyContent: 'flex-end', backgroundColor: c.scrim },
  sheet: { backgroundColor: c.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 48, maxHeight: '80%', gap: 12, borderWidth: 1, borderColor: c.border },
  handle: { width: 32, height: 4, borderRadius: 2, alignSelf: 'center', backgroundColor: c.border },
  sortRow: { minHeight: 56, paddingVertical: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: c.borderSoft, gap: 12 },
  detailName: { color: c.text, fontSize: 19, lineHeight: 25, fontWeight: '700', letterSpacing: -0.3 },
  stockCard: { paddingHorizontal: 14, paddingVertical: 12, gap: 1, borderRadius: radius.md, overflow: 'hidden' },
  stockLabel: { color: c.heroMuted, fontSize: 12, lineHeight: 17, fontWeight: '500' },
  stockValue: { color: c.onPrimary, fontSize: 26, lineHeight: 34, fontWeight: '700', letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  stockPrice: { color: c.onPrimary, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  stockBadge: { alignSelf: 'flex-start', marginTop: 4, paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: c.surface },
  variant: { paddingHorizontal: 12, paddingVertical: 10, gap: 4, backgroundColor: c.surface },
  batch: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  edit: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
});
export function ProductScreen() {
  const { user } = useSession();
  if (!hasPermission(user, 'inventory.view')) return <Screen><Notice title="Access unavailable" message="Ask your owner to enable inventory access." /></Screen>;
  return <ProductDetails />;
}
function ProductDetails() {
  const { id, sku } = useLocalSearchParams<{ id: string; sku?: string }>();
  const { api, user } = useSession();
  const load = useCallback(async () => {
    const hinted = await api.inventory(typeof sku === 'string' ? sku : '');
    // The SKU in this route may have been renamed since; the product ID stays authoritative.
    return hinted.some(p => p.productId === id) || !sku ? hinted : api.inventory('');
  }, [api, id, sku]);
  const { data, loading, error, retry } = useLoad(load, { keepData: true });
  const { refreshing, onRefresh } = usePullRefresh(loading, retry);
  const limit = useStockLimit();
  const item = data?.find(p => p.productId === id);
  const canManage = hasPermission(user, 'inventory.manage');
  const state = item ? stockState(item.variants.length ? item.variants.map(row => row.totalQuantity) : [item.totalQuantity], limit) : null;
  return <Screen topInset={false} onRefresh={onRefresh} refreshing={refreshing} contentStyle={{ padding: 16, gap: 12 }}>
    {error ? <Notice message={error} retry={retry} /> : !data ? <View style={{ gap: 16 }}><Skeleton width="65%" height={24} /><Skeleton width="40%" height={13} /><Skeleton width="100%" height={140} style={{ borderRadius: 20 }} /><Skeleton width="100%" height={90} style={{ borderRadius: radius.md }} /></View> : !item ? <Notice title="Product unavailable" message="This product may have been archived. Go back and refresh inventory." /> : <>
      <Entrance style={{ gap: 2 }}>
        <Text accessibilityRole="header" style={inventory.detailName}>{item.name || item.itemCode}</Text>
        <Text style={styles.muted}>{item.itemCode}{item.category ? `, ${item.category}` : ''}</Text>
      </Entrance>
      <Entrance delay={80}><LinearGradient colors={[c.heroStart, c.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={inventory.stockCard}>
        <Text style={inventory.stockLabel}>Available stock</Text>
        <Text adjustsFontSizeToFit numberOfLines={1} style={inventory.stockValue}>{item.totalQuantity.toLocaleString()} units</Text>
        {item.defaultPrice != null && <Text style={inventory.stockPrice}>{money(item.defaultPrice)} per unit</Text>}
        {state && <View style={inventory.stockBadge}><Text style={{ color: state.color, fontSize: 12, lineHeight: 17, fontWeight: '600' }}>{state.label}</Text></View>}
      </LinearGradient></Entrance>
      {item.description && <Entrance delay={140}><Text style={styles.text}>{item.description}</Text></Entrance>}
      {canManage && <Entrance delay={180}><Button icon="edit-2" label="Edit product & selling price" onPress={() => router.push({ pathname: '/edit-product/[id]', params: { id: item.productId, sku: item.itemCode } })} /></Entrance>}
      <Entrance delay={240} style={{ gap: 10 }}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>Variants & batches</Text>
        <View style={{ borderRadius: radius.md, overflow: 'hidden' }}>{item.variants.map((variant, index) => {
          const variantState = stockState([variant.totalQuantity], limit);
          return <View key={variant.variantId} style={[inventory.variant, index > 0 && inventory.divider]}>
            <View style={[styles.row, { justifyContent: 'space-between' }]}>
              <Text numberOfLines={1} style={[inventory.productName, { flex: 1 }]}>{variant.color}</Text>
              <Text numberOfLines={1} style={[inventory.productName, { fontVariant: ['tabular-nums'] }, variantState && { color: variantState.color }]}>{variant.totalQuantity.toLocaleString()} units</Text>
            </View>
            {variantState && <Text style={{ color: variantState.color, fontSize: 12, lineHeight: 17, fontWeight: '600' }}>{variantState.label}</Text>}
            {variant.batches.map(batch => <View key={batch.batchId} style={inventory.batch}>
              <Text numberOfLines={1} style={[inventory.productMeta, { flex: 1 }]}>Batch {batch.containerNumber}</Text>
              <Text style={[inventory.productMeta, { fontVariant: ['tabular-nums'] }]}>{batch.availableQuantity.toLocaleString()} units</Text>
            </View>)}
            {canManage && <Pressable accessibilityRole="button" accessibilityLabel={`Edit variant label ${variant.color}`} onPress={() => router.push({ pathname: '/edit-product/[id]', params: { id: item.productId, sku: item.itemCode, variantId: variant.variantId } })}
              style={({ pressed }) => [inventory.edit, pressed && { opacity: 0.6 }]}><Feather accessible={false} name="edit-2" size={14} color={c.accent} /><Text style={{ color: c.accent, fontSize: 13, fontWeight: '600' }}>Edit variant label</Text></Pressable>}
          </View>;
        })}</View>
      </Entrance>
    </>}</Screen>;
}
