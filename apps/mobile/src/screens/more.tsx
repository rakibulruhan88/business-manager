import { Text } from '../components/text';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { hasPermission, type Permission } from '@versity/contracts';
import Feather from '@expo/vector-icons/Feather';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSession } from '../auth/session';
import { ErrorNote, listPage } from '../components/list-page';
import { Entrance } from '../components/motion';
import { Screen, useLightStatusBar, type IconName } from '../components/ui';
import { colors as c, radius } from '../theme';

type MenuItem = { label: string; icon: IconName; href: Href; permission?: Permission; owner?: boolean; hiddenWith?: Permission };
const sections: { title: string; items: MenuItem[] }[] = [
  { title: 'Sales', items: [
    { label: 'Return items', icon: 'corner-up-left', href: '/return-pick', permission: 'sales.return' },
  ] },
  { title: 'Stock', items: [
    // Purchases holds this action, so the row only remains for accounts that cannot open Purchases.
    { label: 'Receive stock', icon: 'box', href: '/receive-stock', permission: 'purchases.receive', hiddenWith: 'purchases.view' },
    { label: 'Purchases', icon: 'download', href: '/purchases', permission: 'purchases.view' },
    { label: 'Suppliers', icon: 'truck', href: '/suppliers', permission: 'suppliers.view' },
    { label: 'Containers', icon: 'package', href: '/containers', permission: 'containers.view' },
  ] },
  { title: 'Money', items: [
    { label: 'Customer payments', icon: 'credit-card', href: '/payments', permission: 'payments.view' },
    { label: 'Cashbook', icon: 'book-open', href: '/cashbook', permission: 'finance.view' },
  ] },
  { title: 'Store', items: [
    { label: 'Staff', icon: 'users', href: '/staff', owner: true },
    { label: 'Activity', icon: 'activity', href: '/activity', owner: true },
    { label: 'Settings', icon: 'settings', href: '/settings' },
  ] },
];
export function MoreScreen() {
  const { user, signOut } = useSession();
  const insets = useSafeAreaInsets();
  useLightStatusBar();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function leave() {
    setBusy(true); setError(null);
    try { await signOut(); } catch (e) { setError(e instanceof Error ? e.message : 'Could not sign out. Please retry.'); }
    finally { setBusy(false); }
  }
  function confirmLeave() {
    if (busy) return;
    Alert.alert('Sign out of this phone?', 'You will need your username and password to sign in again.', [
      { text: 'Stay', style: 'cancel' }, { text: 'Sign out', style: 'destructive', onPress: () => void leave() },
    ]);
  }
  const visible = sections.map(section => ({ ...section, items: section.items.filter(item => (!item.permission || hasPermission(user, item.permission)) && (!item.owner || user?.role === 'OWNER') && !(item.hiddenWith && hasPermission(user, item.hiddenWith))) })).filter(section => section.items.length > 0);
  return <Screen topInset={false} refreshOffset={insets.top} contentStyle={m.page}>
    <View>
      <View style={m.overscroll} />
      <LinearGradient colors={[c.heroStart, c.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[m.hero, { paddingTop: insets.top + 14 }]}>
        <View style={m.glow} />
        <Entrance>
          <Pressable accessibilityRole="button" accessibilityLabel={`Your account, ${user?.name}`} onPress={() => router.push('/account')} style={({ pressed }) => [m.profile, pressed && { opacity: 0.7 }]}>
            <View style={m.avatar}><Text style={m.avatarText}>{user?.name.trim().charAt(0).toUpperCase()}</Text></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text accessibilityRole="header" numberOfLines={1} style={m.name}>{user?.name}</Text>
              <Text numberOfLines={1} style={m.identity}>{user?.role === 'OWNER' ? 'Owner' : 'Staff'}, {user?.username || user?.email}</Text>
            </View>
            <Feather accessible={false} name="chevron-right" color={c.heroMuted} size={18} />
          </Pressable>
        </Entrance>
      </LinearGradient>
    </View>
    <View style={m.body}>
      {visible.map((section, sectionIndex) => <Entrance key={section.title} delay={100 + sectionIndex * 80} style={sectionIndex === 0 && m.lift}>
        <View style={[m.card, sectionIndex === 0 && m.raised]}>
          <Text accessibilityRole="header" style={m.heading}>{section.title}</Text>
          {section.items.map((item, index) => <Pressable key={item.label} accessibilityRole="button" accessibilityLabel={item.label}
            onPress={() => router.push(item.href)}
            style={({ pressed }) => [m.row, pressed && { backgroundColor: c.raised }]}>
            <Feather accessible={false} name={item.icon} size={18} color={c.accent} />
            <View style={[m.rowBody, index > 0 && listPage.divider]}>
              <Text numberOfLines={1} style={m.label}>{item.label}</Text>
              <Feather accessible={false} name="chevron-right" color={c.muted} size={16} />
            </View>
          </Pressable>)}
        </View>
      </Entrance>)}
      <Entrance delay={100 + visible.length * 80} style={{ gap: 8 }}>
        {error && <ErrorNote message={error} />}
        <Pressable accessibilityRole="button" accessibilityLabel="Sign out" accessibilityState={{ busy, disabled: busy }} disabled={busy} onPress={confirmLeave} style={({ pressed }) => [m.signOut, (pressed || busy) && { opacity: 0.5 }]}>
          <Text style={m.signOutText}>{busy ? 'Signing out…' : 'Sign out'}</Text>
        </Pressable>
      </Entrance>
    </View>
  </Screen>;
}
const m = StyleSheet.create({
  page: { padding: 0, gap: 0, paddingBottom: 20, maxWidth: '100%' },
  overscroll: { position: 'absolute', top: -600, left: 0, right: 0, height: 640, backgroundColor: c.heroStart },
  hero: { paddingHorizontal: 20, paddingBottom: 44, overflow: 'hidden', borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  glow: { position: 'absolute', top: -110, right: -70, width: 220, height: 220, borderRadius: 110, backgroundColor: c.heroGlow },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 },
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface },
  avatarText: { color: c.accent, fontSize: 19, fontWeight: '700' },
  name: { color: c.onPrimary, fontSize: 19, lineHeight: 25, fontWeight: '700', letterSpacing: -0.3 },
  identity: { color: c.heroMuted, fontSize: 13, lineHeight: 18 },
  body: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 16, gap: 12 },
  lift: { marginTop: -28 },
  card: { borderRadius: radius.md, overflow: 'hidden', backgroundColor: c.surface, paddingTop: 10 },
  raised: { elevation: 4, shadowColor: c.heroEnd, shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
  heading: { color: c.muted, fontSize: 12, lineHeight: 17, fontWeight: '600', paddingHorizontal: 14, paddingBottom: 2 },
  row: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14 },
  rowBody: { flex: 1, minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 12 },
  label: { flex: 1, color: c.text, fontSize: 14, lineHeight: 20, fontWeight: '500' },
  signOut: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  signOutText: { color: c.danger, fontSize: 14, fontWeight: '600' },
});
