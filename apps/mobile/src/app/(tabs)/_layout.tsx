import { Tabs } from 'expo-router';
import { hasPermission } from '@versity/contracts';
import { useSession } from '../../auth/session';
import { useMotionReduced } from '../../components/motion';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FloatingTabBar, tabBarSpace } from '../../components/tab-bar';
import { TabBarSpace } from '../../components/tab-space';

export default function TabLayout() {
  const { user } = useSession();
  const reduced = useMotionReduced();
  const insets = useSafeAreaInsets();
  return <TabBarSpace.Provider value={tabBarSpace(insets.bottom)}><Tabs tabBar={props => <FloatingTabBar {...props} />} screenOptions={{ animation: reduced ? 'none' : 'fade', headerShown: false }}>
    <Tabs.Screen name="index" options={{ title: 'Home' }} />
    <Tabs.Screen name="inventory" options={{ title: 'Inventory', href: hasPermission(user, 'inventory.view') ? '/inventory' : null }} />
    <Tabs.Screen name="sales" options={{ title: 'Sales', href: hasPermission(user, 'sales.view') ? '/sales' : null }} />
    <Tabs.Screen name="customers" options={{ title: 'Customers', href: hasPermission(user, 'customers.view') ? '/customers' : null }} />
    <Tabs.Screen name="more" options={{ title: 'More' }} />
  </Tabs></TabBarSpace.Provider>;
}
