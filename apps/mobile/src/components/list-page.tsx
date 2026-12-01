import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Animated, Modal, Pressable, StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { Entrance, Skeleton, useMotionReduced, usePressMotion } from './motion';
import { Text } from './text';
import { Field } from './ui';
import { colors as c, radius } from '../theme';

export const listPage = StyleSheet.create({
  content: { padding: 0, gap: 0, paddingBottom: 28, width: '100%', maxWidth: '100%', flexGrow: 1 },
  gutter: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: c.surface },
  first: { borderTopLeftRadius: radius.md, borderTopRightRadius: radius.md },
  last: { borderBottomLeftRadius: radius.md, borderBottomRightRadius: radius.md },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
  group: { borderRadius: radius.md, overflow: 'hidden', backgroundColor: c.surface },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 12 },
  page: { padding: 16, gap: 12, paddingBottom: 32 },
  section: { color: c.text, fontSize: 14, lineHeight: 20, fontWeight: '700' },
  block: { paddingHorizontal: 12, paddingVertical: 10, gap: 6 },
  fields: { padding: 12, gap: 10 },
  name: { color: c.text, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  amount: { color: c.text, fontSize: 14, lineHeight: 20, fontWeight: '700', fontVariant: ['tabular-nums'] },
  state: { fontSize: 12, lineHeight: 17, fontWeight: '600' },
  title: { color: c.text, fontSize: 19, lineHeight: 25, fontWeight: '700', letterSpacing: -0.3 },
  pair: { flexDirection: 'row', gap: 8 },
  half: { flex: 1, minWidth: 0 },
  link: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 5 },
  linkText: { color: c.accent, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  heroCard: { paddingHorizontal: 14, paddingVertical: 12, gap: 1, borderRadius: radius.md, overflow: 'hidden' },
  heroLabel: { color: c.heroMuted, fontSize: 12, lineHeight: 17 },
  heroTotal: { color: c.onPrimary, fontSize: 26, lineHeight: 34, fontWeight: '700', letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  heroPanel: { flexDirection: 'row', gap: 12, marginTop: 8, paddingHorizontal: 10, paddingVertical: 8, borderRadius: radius.sm, backgroundColor: c.heroPanel },
  heroValue: { color: c.onPrimary, fontSize: 14, lineHeight: 20, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
export function ListHero({ title, subtitle, action }: { title: string; subtitle: string; action?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return <>
    <View style={hero.overscroll} />
    <LinearGradient colors={[c.heroStart, c.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[hero.panel, { paddingTop: insets.top + 12 }]}>
      <View style={hero.glow} />
      <View style={hero.row}>
        <Entrance style={{ flex: 1, minWidth: 0 }}>
          <Text accessibilityRole="header" numberOfLines={1} style={hero.title}>{title}</Text>
          <Text numberOfLines={1} style={hero.subtitle}>{subtitle}</Text>
        </Entrance>
        {action && <Entrance pop delay={80}>{action}</Entrance>}
      </View>
    </LinearGradient>
  </>;
}
export function HeroAction({ icon, label, onPress }: { icon: ReactNode; label: string; onPress: () => void }) {
  const press = usePressMotion(0.92);
  return <Animated.View style={press.style}><Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={6} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} style={hero.action}>
    {icon}<Text style={hero.actionText}>{label}</Text>
  </Pressable></Animated.View>;
}
export function FloatingSearch(props: ComponentProps<typeof Field>) {
  return <Entrance delay={100} style={[listPage.gutter, { marginTop: -24 }]}>
    <View style={hero.search}><Field icon="search" autoCorrect={false} returnKeyType="search" {...props} /></View>
  </Entrance>;
}
export function Chip({ label, selected, onPress, tinted = false }: { label: string; selected: boolean; onPress: () => void; tinted?: boolean }) {
  const press = usePressMotion(0.92);
  return <Animated.View style={press.style}><Pressable accessibilityRole="button" accessibilityState={{ selected }} hitSlop={{ top: 6, bottom: 6 }} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut}
    style={[hero.chip, tinted && { backgroundColor: c.raised }, selected && { backgroundColor: c.primary }]}>
    <Text style={[hero.chipText, selected && { color: c.onPrimary }]}>{label}</Text></Pressable></Animated.View>;
}
const hero = StyleSheet.create({
  overscroll: { position: 'absolute', top: -600, left: 0, right: 0, height: 640, backgroundColor: c.heroStart },
  panel: { paddingHorizontal: 20, paddingBottom: 40, overflow: 'hidden', borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  glow: { position: 'absolute', top: -110, right: -70, width: 220, height: 220, borderRadius: 110, backgroundColor: c.heroGlow },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { color: c.onPrimary, fontSize: 24, lineHeight: 31, fontWeight: '700', letterSpacing: -0.5 },
  subtitle: { color: c.heroMuted, fontSize: 13, lineHeight: 18 },
  action: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 5, paddingLeft: 10, paddingRight: 14, borderRadius: radius.pill, backgroundColor: c.surface },
  actionText: { color: c.accent, fontSize: 13, lineHeight: 18, fontWeight: '700' },
  search: { borderRadius: radius.sm, backgroundColor: c.surface, elevation: 4, shadowColor: c.heroEnd, shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
  chip: { minHeight: 34, paddingHorizontal: 14, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: c.surface },
  chipText: { color: c.text, fontSize: 12, lineHeight: 17, fontWeight: '600' },
  initial: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accentWash },
  initialText: { color: c.accent, fontSize: 14, fontWeight: '700' },
  info: { flexDirection: 'row', gap: 8, padding: 10, borderRadius: radius.md, backgroundColor: c.accentWash },
  infoText: { flex: 1, color: c.muted, fontSize: 12, lineHeight: 17 },
  error: { flexDirection: 'row', gap: 8, padding: 10, borderRadius: radius.md, backgroundColor: c.surface, borderWidth: 1, borderColor: c.danger },
  errorText: { flex: 1, color: c.danger, fontSize: 13, lineHeight: 19 },
  success: { alignItems: 'center', gap: 12, paddingTop: 12 },
  successIcon: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: c.successSurface },
  successSubtitle: { color: c.muted, fontSize: 12, lineHeight: 17 },
  tip: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  tipScrim: { flex: 1, justifyContent: 'center', padding: 28, backgroundColor: c.scrim },
  tipCard: { width: '100%', maxWidth: 420, alignSelf: 'center', gap: 8, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 6, borderRadius: 18, backgroundColor: c.surface },
  tipTitle: { color: c.text, fontSize: 16, lineHeight: 22, fontWeight: '700' },
  tipMessage: { color: c.muted, fontSize: 14, lineHeight: 21 },
  tipClose: { alignSelf: 'flex-end', minHeight: 40, justifyContent: 'center', paddingHorizontal: 6 },
});
export function Initial({ name }: { name: string }) {
  return <View style={hero.initial}><Text style={hero.initialText}>{name.trim().charAt(0).toUpperCase() || '?'}</Text></View>;
}
export function InfoNote({ children }: { children: ReactNode }) {
  return <View style={hero.info}><Feather accessible={false} name="info" size={16} color={c.accent} /><Text style={hero.infoText}>{children}</Text></View>;
}
export function ErrorNote({ message }: { message: string }) {
  return <Entrance><View accessibilityRole="alert" style={hero.error}><Feather accessible={false} name="alert-circle" size={16} color={c.danger} /><Text style={hero.errorText}>{message}</Text></View></Entrance>;
}
export function SuccessHead({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return <View style={hero.success}>
    <Entrance pop><View style={hero.successIcon}><Feather accessible={false} name="check" size={28} color={c.success} /></View></Entrance>
    <Entrance delay={100} style={{ alignItems: 'center' }}>
      <Text accessibilityRole="header" style={listPage.title}>{title}</Text>
      {subtitle && <Text selectable style={hero.successSubtitle}>{subtitle}</Text>}
      {children}
    </Entrance>
  </View>;
}
export function ScreenSkeleton() {
  return <View style={{ gap: 12 }}><Skeleton width="100%" height={110} style={{ borderRadius: radius.md }} /><Skeleton width="100%" height={70} style={{ borderRadius: radius.md }} /><Skeleton width="100%" height={150} style={{ borderRadius: radius.md }} /></View>;
}
// Keeps explanations out of the way: a small icon that opens the full text in an animated card.
export function InfoTip({ title, message, light = false }: { title: string; message: string; light?: boolean }) {
  const reduced = useMotionReduced();
  const [open, setOpen] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!open) return;
    progress.setValue(reduced ? 1 : 0);
    if (!reduced) Animated.spring(progress, { toValue: 1, friction: 8, tension: 90, useNativeDriver: true }).start();
  }, [open, progress, reduced]);
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={`About ${title}`} hitSlop={12} onPress={() => setOpen(true)} style={({ pressed }) => [hero.tip, pressed && { opacity: 0.5 }]}>
      <Feather accessible={false} name="info" size={14} color={light ? c.heroMuted : c.muted} />
    </Pressable>
    <Modal transparent visible={open} animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={hero.tipScrim}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} />
        <Animated.View accessibilityViewIsModal style={[hero.tipCard, { opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }, { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }] }]}>
          <Text accessibilityRole="header" style={hero.tipTitle}>{title}</Text>
          <Text style={hero.tipMessage}>{message}</Text>
          <Pressable accessibilityRole="button" onPress={() => setOpen(false)} style={({ pressed }) => [hero.tipClose, pressed && { opacity: 0.6 }]}><Text style={listPage.linkText}>Got it</Text></Pressable>
        </Animated.View>
      </View>
    </Modal>
  </>;
}
export function TitleRow({ title, tip, style }: { title: string; tip: string; style?: StyleProp<TextStyle> }) {
  return <View style={hero.titleRow}><Text accessibilityRole="header" numberOfLines={1} style={[listPage.section, { flexShrink: 1 }, style]}>{title}</Text><InfoTip title={title} message={tip} /></View>;
}
