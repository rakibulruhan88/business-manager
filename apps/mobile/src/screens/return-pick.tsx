import { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { router } from 'expo-router';
import { hasPermission } from '@versity/contracts';
import { useSession } from '../auth/session';
import { ScreenSkeleton, TitleRow, listPage } from '../components/list-page';
import { Entrance } from '../components/motion';
import { Text } from '../components/text';
import { Field, Notice, Screen, styles } from '../components/ui';
import { saleDate } from '../lib/sales-display';
import { useLoad, usePullRefresh } from '../lib/use-load';
import { colors as c, money } from '../theme';

// Shortcut from More: find the invoice first, then open its return form.
export function ReturnPickScreen() {
  const { user } = useSession();
  if (!hasPermission(user, 'sales.return')) return <Screen topInset={false}><Notice title="Returns unavailable" message="Your account needs permission to take customer returns." /></Screen>;
  return <Picker />;
}
function Picker() {
  const { api } = useSession();
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => { const timer = setTimeout(() => setQuery(search.trim()), 300); return () => clearTimeout(timer); }, [search]);
  const { data, loading, error, retry } = useLoad(useCallback(() => api.sales(query), [api, query]), { keepData: true });
  const { refreshing, onRefresh } = usePullRefresh(loading, retry);
  const rows = (data ?? []).filter(sale => sale.status === 'COMPLETED');
  return <Screen topInset={false} refreshing={refreshing} onRefresh={onRefresh} contentStyle={listPage.page}>
    <Entrance><TitleRow style={listPage.title} title="Which invoice?" tip="Choose the invoice the items were sold on. Voided invoices are not shown because they cannot take a return." /></Entrance>
    <Entrance delay={40} style={[listPage.group, listPage.fields]}>
      <Field icon="search" label="Find invoice" placeholder="Invoice number, customer or phone" autoCorrect={false} value={search} onChangeText={setSearch} />
    </Entrance>
    {error && !data ? <Notice title="Could not load invoices" message={error} retry={retry} /> : !data ? <ScreenSkeleton /> : !rows.length ? <Notice title="No matching invoices" message={query ? 'Try another invoice number, name or phone.' : 'Completed invoices will appear here.'} /> : <Entrance delay={80} style={[listPage.group, { opacity: loading ? 0.6 : 1 }]}>
      {rows.slice(0, 30).map((sale, index) => <Pressable key={sale.id} accessibilityRole="button" accessibilityLabel={`Return items from ${sale.invoiceNumber}, ${sale.customerName}`}
        onPress={() => router.replace({ pathname: '/sale-return/[id]', params: { id: sale.id } })}
        style={({ pressed }) => [listPage.row, index > 0 && listPage.divider, pressed && { backgroundColor: c.raised }]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={listPage.name}>{sale.customerName}</Text>
          <Text numberOfLines={1} style={styles.label}>{sale.invoiceNumber}, {saleDate(sale.soldAt, true)}</Text>
        </View>
        <Text style={listPage.amount}>{money(sale.totalAmount)}</Text>
        <Feather accessible={false} name="chevron-right" size={16} color={c.muted} />
      </Pressable>)}
    </Entrance>}
    {rows.length > 30 && <Text style={styles.label}>Showing 30 invoices. Search to find others.</Text>}
  </Screen>;
}
