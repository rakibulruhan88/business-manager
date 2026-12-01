import { Text } from '../components/text';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, TextInput, View, StyleSheet, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Feather from '@expo/vector-icons/Feather';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSession } from '../auth/session';
import { ErrorNote } from '../components/list-page';
import { Entrance } from '../components/motion';
import { Button, Field, Screen, styles, useLightStatusBar } from '../components/ui';
import { savedStoreName } from '../lib/store-name';
import { colors as c } from '../theme';

export function LoginScreen() {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [storeName, setStoreName] = useState('Versity');
  useEffect(() => { void savedStoreName().then(name => { if (name) setStoreName(name); }); }, []);
  useLightStatusBar();
  const [passwordFocused, setPasswordFocused] = useState(false);
  const { signIn, notice } = useSession();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  async function submit() {
    if (busy) return;
    if (!identifier.trim() || password.length < 8) { setError('Enter your username or email and a password of at least 8 characters.'); return; }
    setBusy(true); setError(null);
    // Keep the typed values until this screen closes: Android offers to save the password
    // from what the fields hold at that moment, and clearing them first hides the prompt.
    try { Keyboard.dismiss(); await signIn(identifier.trim(), password); }
    catch (e) { setError(e instanceof Error ? e.message : 'Sign-in failed. Please retry.'); }
    finally { setBusy(false); }
  }
  return <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
    <Screen topInset={false} contentStyle={login.page}>
      <View>
        <View style={login.overscroll} />
        <LinearGradient colors={[c.heroStart, c.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[login.hero, { paddingTop: insets.top + Math.min(64, Math.max(28, height * 0.07)) }]}>
          <View style={login.glow} />
          <Entrance pop style={login.brand}>
            <View style={login.mark}><Feather accessible={false} name="box" size={26} color={c.accent} /></View>
            <Text adjustsFontSizeToFit numberOfLines={1} style={login.brandName}>{storeName}</Text>
          </Entrance>
        </LinearGradient>
      </View>
      <Entrance delay={120} style={login.sheetWrap}>
        <View style={login.sheet}>
          <View style={{ gap: 1 }}>
            <Text accessibilityRole="header" style={login.welcomeTitle}>Welcome back</Text>
            <Text style={styles.label}>Sign in to manage your store.</Text>
          </View>
          <Field label="Username or email" value={identifier} onChangeText={setIdentifier} autoCapitalize="none" autoCorrect={false}
            autoComplete="username" textContentType="username" importantForAutofill="yes" editable={!busy} returnKeyType="next" onSubmitEditing={() => passwordRef.current?.focus()} />
          <View style={{ gap: 4 }}><Text style={styles.label}>Password</Text>
            <View style={[styles.input, styles.row, { paddingVertical: 0, paddingRight: 0 }, passwordFocused && { borderColor: c.accent }]}>
              <TextInput ref={passwordRef} accessibilityLabel="Password" style={styles.inputText}
                value={password} onChangeText={setPassword} secureTextEntry={!visible} autoCapitalize="none" autoCorrect={false}
                autoComplete="current-password" textContentType="password" importantForAutofill="yes" editable={!busy} returnKeyType="go" onSubmitEditing={() => void submit()}
                selectionColor={c.accent} onFocus={() => setPasswordFocused(true)} onBlur={() => setPasswordFocused(false)} />
              <Pressable accessibilityRole="button" accessibilityLabel={visible ? 'Hide password' : 'Show password'}
                onPress={() => setVisible(v => !v)} style={({ pressed }) => [login.eye, pressed && { opacity: 0.6 }]}>
                <Feather accessible={false} name={visible ? 'eye-off' : 'eye'} size={18} color={c.muted} />
              </Pressable>
            </View>
          </View>
          {(error || notice) && <ErrorNote message={(error || notice)!} />}
          <Button label="Sign in" loading={busy} onPress={() => void submit()} />
        </View>
      </Entrance>
    </Screen>
  </KeyboardAvoidingView>;
}
const login = StyleSheet.create({
  page: { flexGrow: 1, padding: 0, gap: 0, paddingBottom: 24, maxWidth: '100%' },
  overscroll: { position: 'absolute', top: -600, left: 0, right: 0, height: 640, backgroundColor: c.heroStart },
  hero: { paddingHorizontal: 24, paddingBottom: 72, overflow: 'hidden', borderBottomLeftRadius: 32, borderBottomRightRadius: 32 },
  glow: { position: 'absolute', top: -90, right: -70, width: 280, height: 280, borderRadius: 140, backgroundColor: c.heroGlow },
  brand: { alignItems: 'center', gap: 10 },
  mark: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface },
  brandName: { color: c.onPrimary, fontSize: 26, lineHeight: 33, fontWeight: '700', letterSpacing: -0.6 },
  sheetWrap: { width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: 16, marginTop: -44 },
  sheet: { gap: 12, padding: 18, borderRadius: 22, backgroundColor: c.surface, elevation: 4, shadowColor: c.heroEnd, shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
  welcomeTitle: { color: c.text, fontSize: 21, lineHeight: 28, fontWeight: '700', letterSpacing: -0.4 },
  eye: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
