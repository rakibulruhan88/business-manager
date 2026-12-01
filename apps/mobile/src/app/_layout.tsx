import { SecurityNotifications } from '../auth/security-notifications';
import { MotionProvider, useMotionReduced } from '../components/motion';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SessionProvider, useSession } from '../auth/session';
import { Loading, Notice, Screen } from '../components/ui';
import { colors as c } from '../theme';

function Routes() {
  const { ready, problem, restore, user, token } = useSession();
  const reduced = useMotionReduced();
  if (!ready) return <Screen><Loading /></Screen>;
  if (problem) return <Screen><Notice title="Reconnect to your store" message={problem} retry={() => void restore()} /></Screen>;
  const authenticated = !!user && !!token;
  return <Stack screenOptions={{ animation: reduced ? 'fade' : 'ios_from_right', animationMatchesGesture: true, headerStyle: { backgroundColor: c.background }, headerTintColor: c.text,
    contentStyle: { backgroundColor: c.background }, headerShadowVisible: false }}>
    <Stack.Protected guard={!authenticated}><Stack.Screen name="sign-in" options={{ headerShown: false }} /></Stack.Protected>
    <Stack.Protected guard={authenticated}>
    <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
    <Stack.Screen name="edit-product/[id]" options={{ title: 'Edit inventory details' }} />
    <Stack.Screen name="product/[id]" options={{ title: 'Product details' }} />
    <Stack.Screen name="sale/[id]" options={{ title: 'Invoice' }} />
    <Stack.Screen name="new-sale" options={{ title: 'New sale' }} />
    <Stack.Screen name="receive-stock" options={{ title: 'Receive stock' }} />
    <Stack.Screen name="add-customer" options={{ title: 'Add Customer' }} />
    <Stack.Screen name="add-old-due/[id]" options={{ title: 'Add Old Due' }} />
    <Stack.Screen name="customer/[id]" options={{ title: 'Customer account' }} />
    <Stack.Screen name="edit-customer/[id]" options={{ title: 'Edit customer' }} />
    <Stack.Screen name="payments" options={{ title: 'Customer payments' }} />
    <Stack.Screen name="receive-payment/[id]" options={{ title: 'Receive payment' }} />
    <Stack.Screen name="receipt/[customerId]/[receiptId]" options={{ title: 'Payment receipt' }} />
    <Stack.Screen name="suppliers" options={{ title: 'Suppliers' }} />
    <Stack.Screen name="supplier/[id]" options={{ title: 'Supplier details' }} />
    <Stack.Screen name="purchases" options={{ title: 'Purchases' }} />
    <Stack.Screen name="purchase/[id]" options={{ title: 'Purchase receipt' }} />
    <Stack.Screen name="reverse-purchase/[id]" options={{ title: 'Reverse purchase' }} />
    <Stack.Screen name="containers" options={{ title: 'Containers' }} />
    <Stack.Screen name="container/[id]" options={{ title: 'Container details' }} />
    <Stack.Screen name="new-finance/index" options={{ title: 'Record money movement' }} />
    <Stack.Screen name="new-finance/[type]" options={{ title: 'Financial entry' }} />
    <Stack.Screen name="cashbook" options={{ title: 'Cashbook' }} />
    <Stack.Screen name="void-finance/[id]" options={{ title: 'Void financial entry' }} />
    <Stack.Screen name="void-sale/[id]" options={{ title: 'Void sale' }} />
    <Stack.Screen name="sale-return/[id]" options={{ title: 'Return items' }} />
    <Stack.Screen name="return-pick" options={{ title: 'Return items' }} />
    <Stack.Screen name="finance-entry/[id]" options={{ title: 'Cashbook entry' }} />
    <Stack.Screen name="staff" options={{ title: 'Staff' }} />
    <Stack.Screen name="delete-staff/[id]" options={{ title: 'Delete Staff' }} />
    <Stack.Screen name="staff-action/[id]" options={{ title: 'Staff action' }} />
    <Stack.Screen name="staff-profile/[id]" options={{ title: 'Staff account' }} />
    <Stack.Screen name="new-staff" options={{ title: 'Add Staff' }} />
    <Stack.Screen name="edit-staff/[id]" options={{ title: 'Edit Staff access' }} />
    <Stack.Screen name="account" options={{ title: 'Your account' }} />
    <Stack.Screen name="edit-account" options={{ title: 'Login email' }} />
    <Stack.Screen name="change-password" options={{ title: 'Change password' }} />
    <Stack.Screen name="settings" options={{ title: 'Settings' }} />
    <Stack.Screen name="edit-settings" options={{ title: 'Edit store settings' }} />
    <Stack.Screen name="mail-sender" options={{ title: 'Invoice email' }} />
    <Stack.Screen name="activity/index" options={{ title: 'Activity' }} />
    <Stack.Screen name="activity/[id]" options={{ title: 'Activity details' }} />
    </Stack.Protected>
  </Stack>;
}
export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Manrope_400Regular: require('../../assets/fonts/Manrope_400Regular.ttf'),
    Manrope_500Medium: require('../../assets/fonts/Manrope_500Medium.ttf'),
    Manrope_600SemiBold: require('../../assets/fonts/Manrope_600SemiBold.ttf'),
    Manrope_700Bold: require('../../assets/fonts/Manrope_700Bold.ttf'),
  });
  if (!fontsLoaded && !fontError) return <SafeAreaProvider><StatusBar style="dark" /><Screen><Loading /></Screen></SafeAreaProvider>;

  return <SafeAreaProvider><StatusBar style="dark" /><MotionProvider><SessionProvider><SecurityNotifications registerOnly /><Routes /></SessionProvider></MotionProvider></SafeAreaProvider>;
}
