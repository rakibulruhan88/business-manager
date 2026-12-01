import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, View } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { useSession } from './session';
import { targetsSession } from '../lib/session-security';
import { listPage } from '../components/list-page';
import { Button, styles } from '../components/ui';
import { Text } from '../components/text';

const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
const supported = Platform.OS === 'android' && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;
export function SecurityNotifications({ registerOnly = false }: { registerOnly?: boolean }) {
  const { api, user, token } = useSession();
  const [status, setStatus] = useState('Enable alerts when this account signs in on another device.');
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const register = useCallback(async (ask: boolean) => {
    if (!supported) { setStatus('Security push needs the Android development build. Expo Go supports session checks while open.'); return; }
    if (!projectId) { setStatus('Expo/Firebase setup is required before security push can be enabled.'); return; }
    if (!token || running.current) return;
    running.current = true; setBusy(true);
    try {
      // Do not load this native module in Expo Go.
      const notifications = await import('expo-notifications');
      await notifications.setNotificationChannelAsync('account-security', { name: 'Account security', importance: notifications.AndroidImportance.HIGH });
      let permission = await notifications.getPermissionsAsync();
      if (ask && !permission.granted) permission = await notifications.requestPermissionsAsync();
      if (!permission.granted) { setStatus('Notification permission is off. Enable it in Android settings to receive security alerts.'); return; }
      const destination = await notifications.getExpoPushTokenAsync({ projectId });
      await api.registerPush(destination.data, projectId);
      setStatus('Security alerts enabled for this login. Delivery depends on Android permissions and connectivity.');
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Could not enable security alerts. Retry when connected.'); }
    finally { running.current = false; setBusy(false); }
  }, [api, token]);
  useEffect(() => {
    void register(false);
    const state = AppState.addEventListener('change', value => { if (value === 'active') void register(false); });
    return () => state.remove();
  }, [register]);
  useEffect(() => {
    if (!supported || !projectId || !token || !registerOnly) return;
    let disposed = false;
    const cleanup: (() => void)[] = [];
    void import('expo-notifications').then(async notifications => {
      if (disposed) return;
      const verify = (data: Record<string, unknown> | undefined) => { if (targetsSession(data, user)) void api.me().catch(() => { /* The API callback handles only a verified 401. */ }); };
      notifications.setNotificationHandler({ handleNotification: async notification => {
        const matches = targetsSession(notification.request.content.data, user);
        return { shouldShowBanner: matches, shouldShowList: matches, shouldPlaySound: matches, shouldSetBadge: false };
      } });
      const received = notifications.addNotificationReceivedListener(notification => verify(notification.request.content.data));
      const response = notifications.addNotificationResponseReceivedListener(result => verify(result.notification.request.content.data));
      const rotated = notifications.addPushTokenListener(() => { void register(false); });
      cleanup.push(() => { received.remove(); response.remove(); rotated.remove(); });
      const last = await notifications.getLastNotificationResponseAsync();
      if (!disposed && last) verify(last.notification.request.content.data);
    }).catch(() => { /* The permission panel exposes registration errors. */ });
    return () => { disposed = true; cleanup.forEach(remove => remove()); };
  }, [api, user, token, registerOnly, register]);
  if (registerOnly) return null;
  return <View style={[listPage.group, listPage.block, { gap: 8 }]}><View><Text style={listPage.name}>Account security alerts</Text><Text accessibilityLiveRegion="polite" style={styles.label}>{status}</Text></View><Button secondary compact icon="bell" label="Enable / check notifications" loading={busy} onPress={() => void register(true)} /></View>;
}
