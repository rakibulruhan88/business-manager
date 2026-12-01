import { usePressMotion } from './motion';
import { useTabBarSpace } from './tab-space';
import { Text } from './text';
import { useCallback, useState, type ComponentProps, type PropsWithChildren } from 'react';
import { ActivityIndicator, Animated, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Feather from '@expo/vector-icons/Feather';
import { useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors as c, radius } from '../theme';

export type IconName = ComponentProps<typeof Feather>['name'];
// For screens that start on the blue canvas; every other screen keeps the dark status bar.
// Counted because a tab switch can focus the next blue screen before it blurs the last one.
let lightScreens = 0;
export function useLightStatusBar() {
  useFocusEffect(useCallback(() => {
    lightScreens += 1;
    setStatusBarStyle('light');
    return () => {
      lightScreens -= 1;
      if (lightScreens === 0) setStatusBarStyle('dark');
    };
  }, []));
}
export function Screen({ children, scroll = true, transparent = false, contentStyle, onRefresh, refreshing = false, topInset = true, refreshOffset }: PropsWithChildren<{
  scroll?: boolean; transparent?: boolean; topInset?: boolean; contentStyle?: StyleProp<ViewStyle>; onRefresh?: () => void; refreshing?: boolean; refreshOffset?: number;
}>) {
  const space = useTabBarSpace();
  const content: ViewStyle = StyleSheet.flatten([styles.content, contentStyle]) ?? {};
  const bottom = Number(content.paddingBottom ?? content.paddingVertical ?? content.padding ?? 0);
  return <SafeAreaView style={[styles.screen, transparent && { backgroundColor: 'transparent' }]} edges={topInset ? ['top', 'left', 'right'] : ['left', 'right']}>
    {/* Keep focused fields above the keyboard: iOS adjusts the scroll insets, Android shrinks the view as New sale does. */}
    <KeyboardAvoidingView style={{ flex: 1 }} enabled={scroll && Platform.OS === 'android'} behavior="height">{scroll ? <ScrollView contentContainerStyle={[styles.content, contentStyle, space > 0 && { paddingBottom: bottom + space }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} automaticallyAdjustKeyboardInsets
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.accent} colors={[c.accent]} progressBackgroundColor={c.surface} progressViewOffset={refreshOffset} /> : undefined}>{children}</ScrollView> : children}</KeyboardAvoidingView>
  </SafeAreaView>;
}
export function IconButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.65 }]}><Feather accessible={false} name={icon} size={20} color={c.muted} /></Pressable>;
}
export function Button({ label, onPress, loading, secondary, disabled, icon, compact = false, singleLine = false }: {
  label: string; onPress: () => void; loading?: boolean; secondary?: boolean; disabled?: boolean; icon?: IconName; compact?: boolean; singleLine?: boolean;
}) {
  const press = usePressMotion();
  const content = <View style={[styles.buttonContent, compact && { gap: 8, paddingHorizontal: 10 }]}>{loading ? <ActivityIndicator color={secondary ? c.text : c.onPrimary} /> : <>
    {icon && <Feather accessible={false} name={icon} size={compact ? 16 : 18} color={secondary ? c.text : c.onPrimary} />}
    <Text numberOfLines={singleLine ? 1 : undefined} adjustsFontSizeToFit={singleLine} style={[styles.buttonText, compact && { fontSize: 13 }, secondary && { color: c.text }]}>{label}</Text></>}</View>;
  return <Animated.View style={press.style}><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: disabled || loading, busy: loading }}
    disabled={disabled || loading} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} android_ripple={{ color: c.accentWash }}
    style={({ pressed }) => [styles.button, secondary && styles.secondary, (disabled || loading) && { opacity: 0.5 }, pressed && { opacity: 0.8 }]}>
    {secondary ? content : <LinearGradient colors={[c.buttonTop, c.primary]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>{content}</LinearGradient>}
  </Pressable></Animated.View>;
}
export function Field({ label, icon, ...props }: TextInputProps & { label: string; icon?: IconName }) {
  const [focused, setFocused] = useState(false);
  return <View style={{ gap: 4 }}>{!icon && <Text style={styles.label}>{label}</Text>}
    <View style={[styles.input, styles.row, focused && { borderColor: c.accent }, { paddingVertical: 0 }]}>
      {icon && <Feather accessible={false} name={icon} size={18} color={c.muted} />}
      <TextInput accessibilityLabel={label} placeholderTextColor={c.muted} selectionColor={c.accent} {...props}
        onFocus={event => { setFocused(true); props.onFocus?.(event); }} onBlur={event => { setFocused(false); props.onBlur?.(event); }}
        style={[styles.inputText, props.style]} />
    </View></View>;
}
export function Notice({ message, title = 'Something needs attention', retry }: { message: string; title?: string; retry?: () => void }) {
  return <View style={styles.card}><Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
    <Text accessibilityLiveRegion="polite" style={styles.muted}>{message}</Text>{retry && <Button secondary label="Try again" onPress={retry} />}</View>;
}
export function Loading() { return <View style={{ padding: 32, gap: 12, alignItems: 'center' }}><ActivityIndicator color={c.accent} /><Text style={styles.muted}>Loading your store…</Text></View>; }
export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.background },
  content: { padding: 20, gap: 16, paddingBottom: 32, width: '100%', maxWidth: 560, alignSelf: 'center' },
  title: { color: c.text, fontSize: 29, letterSpacing: -0.7, fontWeight: '700' },
  sectionTitle: { color: c.text, fontSize: 18, letterSpacing: -0.3, fontWeight: '600' },
  text: { color: c.text, fontSize: 16, lineHeight: 23 },
  muted: { color: c.muted, fontSize: 14, lineHeight: 21 },
  label: { color: c.muted, fontSize: 12, lineHeight: 17 },
  input: { minHeight: 44, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: c.border, borderRadius: radius.sm, backgroundColor: c.surface },
  inputText: { flex: 1, minWidth: 0, minHeight: 44, paddingVertical: 10, color: c.text, fontSize: 14 },
  button: { minHeight: 46, borderRadius: radius.sm, overflow: 'hidden' },
  buttonContent: { minHeight: 46, flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  secondary: { backgroundColor: c.surface, borderColor: c.border, borderWidth: 1 },
  buttonText: { color: c.onPrimary, fontSize: 14, fontWeight: '600', textAlign: 'center', flexShrink: 1 },
  card: { backgroundColor: c.surface, borderColor: c.borderSoft, borderWidth: 1, padding: 18, borderRadius: radius.md, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  divider: { height: 1, backgroundColor: c.border, marginVertical: 4 },
  badge: { color: c.accent, fontSize: 12, fontWeight: '600', letterSpacing: 1, textTransform: 'uppercase' },
  iconButton: { minWidth: 48, minHeight: 48, borderWidth: 1, borderColor: c.borderSoft, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
