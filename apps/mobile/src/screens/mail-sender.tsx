import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Keyboard, Pressable, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { router } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import type { MailSenderSettings } from '@versity/contracts';
import { useSession } from '../auth/session';
import { ErrorNote, ScreenSkeleton, TitleRow, listPage } from '../components/list-page';
import { Entrance } from '../components/motion';
import { Text } from '../components/text';
import { Button, Field, Notice, Screen, styles } from '../components/ui';
import { mailSenderRequest, type MailSenderDraft } from '../lib/mail-sender';
import { colors as c } from '../theme';

const tip = 'Invoice emails go out from this address when a customer has an email. For Gmail, turn on 2-Step Verification, then create an app password in your Google Account under Security, App passwords. Use the 16-letter app password here, not your normal password.';
export function MailSenderScreen() {
  const { user } = useSession();
  if (user?.role !== 'OWNER') return <Screen topInset={false}><Notice title="Owner access required" message="Only the Owner can choose the invoice email sender." /></Screen>;
  return <Editor key={user.id} />;
}
const blank = (saved?: MailSenderSettings | null): MailSenderDraft => ({ fromEmail: saved?.source === 'store' ? saved.fromEmail ?? '' : '', appPassword: '', smtpHost: saved?.source === 'store' ? saved.smtpHost : 'smtp.gmail.com', smtpPort: String(saved?.source === 'store' ? saved.smtpPort : 465) });
function Editor() {
  const { api } = useSession();
  const working = useRef(false);
  const [saved, setSaved] = useState<MailSenderSettings | null>(null);
  const [draft, setDraft] = useState<MailSenderDraft>(() => blank());
  const [visible, setVisible] = useState(false);
  const [server, setServer] = useState(false);
  const [busy, setBusy] = useState<'' | 'load' | 'save' | 'test' | 'remove'>('load');
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    working.current = true; setBusy('load'); setError('');
    try { const value = await api.mailSender(); setSaved(value); setDraft(blank(value)); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load the invoice email sender.'); }
    finally { working.current = false; setBusy(''); }
  }, [api]);
  useEffect(() => { void load(); }, [load]);
  // The app password never stays on screen once the app leaves the foreground.
  useEffect(() => { const sub = AppState.addEventListener('change', state => { if (state !== 'active') { setDraft(d => ({ ...d, appPassword: '' })); setVisible(false); } }); return () => sub.remove(); }, []);
  const dirty = !!saved && JSON.stringify(draft) !== JSON.stringify(blank(saved));
  usePreventRemove(dirty || !!busy && busy !== 'load', ({ repeat }) => {
    if (working.current) { Alert.alert('Please wait', 'Wait for the result before leaving.'); return; }
    Alert.alert('Discard changes?', 'The email and app password you typed will be removed.', [{ text: 'Stay', style: 'cancel' }, { text: 'Leave', style: 'destructive', onPress: () => repeat() }]);
  });
  const update = (change: Partial<MailSenderDraft>) => { setDraft(d => ({ ...d, ...change })); setError(''); setNotice(null); };
  async function run(kind: 'save' | 'test' | 'remove', work: () => Promise<void>) {
    if (working.current) return;
    Keyboard.dismiss(); working.current = true; setBusy(kind); setError(''); setNotice(null);
    try { await work(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.'); }
    finally { working.current = false; setBusy(''); }
  }
  const save = () => run('save', async () => {
    const value = await api.saveMailSender(mailSenderRequest(draft, saved));
    setSaved(value); setDraft(blank(value)); setVisible(false);
    setNotice({ ok: true, text: 'Saved. Send a test email to check the app password.' });
  });
  const test = () => run('test', async () => {
    const result = await api.testMailSender();
    setNotice({ ok: true, text: `Test email sent to ${result.recipient}. Check that inbox.` });
  });
  const remove = () => Alert.alert('Remove this sender?', saved?.source === 'store' ? 'The saved email and app password will be deleted. Invoice emails will stop unless a sender is set on the server.' : '', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: () => void run('remove', async () => { const value = await api.removeMailSender(); setSaved(value); setDraft(blank(value)); setNotice({ ok: true, text: 'Sender removed.' }); }) },
  ]);
  if (busy === 'load' && !saved) return <Screen topInset={false} contentStyle={listPage.page}><ScreenSkeleton /></Screen>;
  if (!saved) return <Screen topInset={false} contentStyle={listPage.page}><Notice title="Invoice email unavailable" message={error || 'Could not load the sender.'} retry={() => void load()} /></Screen>;
  const stored = saved.source === 'store';
  const sameAddress = stored && draft.fromEmail.trim().toLowerCase() === saved.fromEmail;
  return <Screen topInset={false} contentStyle={listPage.page}>
    <Entrance><TitleRow style={listPage.title} title="Invoice email" tip={tip} /></Entrance>
    <Entrance delay={50} style={[listPage.group, listPage.row]}>
      <Feather accessible={false} name={saved.source === 'none' ? 'mail' : 'check-circle'} size={18} color={saved.source === 'none' ? c.muted : c.success} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={listPage.name}>{stored ? saved.fromEmail : saved.source === 'environment' ? 'Using the server mail setting' : 'Invoice email is off'}</Text>
        <Text style={styles.label}>{stored ? `Saved in the app, ${saved.smtpHost}:${saved.smtpPort}` : saved.source === 'environment' ? `${saved.fromEmail}, set by whoever runs the server` : 'Save a sender to email invoices to customers.'}</Text>
      </View>
    </Entrance>
    <Entrance delay={100} style={[listPage.group, listPage.fields]}>
      <Field label="Send invoices from (email)" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" textContentType="emailAddress" placeholder="yourstore@gmail.com" value={draft.fromEmail} onChangeText={fromEmail => update({ fromEmail })} />
      <Field label={sameAddress ? 'App password (leave blank to keep)' : 'App password'} autoCapitalize="none" autoCorrect={false} secureTextEntry={!visible} textContentType="password" placeholder="16-letter app password" value={draft.appPassword} onChangeText={appPassword => update({ appPassword })} />
      <View style={[styles.row, { justifyContent: 'space-between', flexWrap: 'wrap' }]}>
        <Pressable accessibilityRole="button" onPress={() => setVisible(!visible)} style={({ pressed }) => [listPage.link, pressed && { opacity: 0.6 }]}><Feather accessible={false} name={visible ? 'eye-off' : 'eye'} size={14} color={c.accent} /><Text style={listPage.linkText}>{visible ? 'Hide password' : 'Show password'}</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: server }} onPress={() => setServer(!server)} style={({ pressed }) => [listPage.link, pressed && { opacity: 0.6 }]}><Text style={listPage.linkText}>{server ? 'Hide mail server' : 'Not Gmail? Mail server'}</Text><Feather accessible={false} name={server ? 'chevron-up' : 'chevron-down'} size={14} color={c.accent} /></Pressable>
      </View>
      {server && <View style={listPage.pair}>
        <View style={[listPage.half, { flex: 2 }]}><Field label="Mail server" autoCapitalize="none" autoCorrect={false} value={draft.smtpHost} onChangeText={smtpHost => update({ smtpHost })} /></View>
        <View style={listPage.half}><Field label="Port" keyboardType="number-pad" value={draft.smtpPort} onChangeText={smtpPort => update({ smtpPort })} /></View>
      </View>}
    </Entrance>
    {!!notice && <Text accessibilityLiveRegion="polite" style={[styles.label, { color: notice.ok ? c.success : c.danger }]}>{notice.text}</Text>}
    {!!error && <ErrorNote message={error} />}
    <Button icon="save" label="Save sender" loading={busy === 'save'} disabled={!!busy || !dirty} onPress={() => void save()} />
    {saved.source !== 'none' && <View style={listPage.pair}>
      <View style={listPage.half}><Button secondary compact singleLine icon="send" label="Send test email" loading={busy === 'test'} disabled={!!busy || dirty} onPress={() => void test()} /></View>
      {stored && <View style={listPage.half}><Button secondary compact singleLine icon="trash-2" label="Remove" disabled={!!busy} onPress={remove} /></View>}
    </View>}
    <Button secondary compact label="Back to settings" onPress={() => router.back()} />
  </Screen>;
}
