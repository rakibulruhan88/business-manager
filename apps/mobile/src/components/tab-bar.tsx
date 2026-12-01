import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { Animated, Easing, Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import type { Tabs } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import { useMotionReduced, usePressMotion } from './motion';
import { Text } from './text';
import { colors as c } from '../theme';

const icons: Record<string, ComponentProps<typeof Feather>['name']> = { index: 'home', inventory: 'box', sales: 'shopping-cart', customers: 'users', more: 'grid' };
const LINE = 24;
const RAISE = 26;
const NOTCH_WIDTH = 96;
const BUTTON = 44;
const BAR_HEIGHT = 60;
const BAR_RADIUS = 22;
// Eases down from the bar's top edge into a round dip and back up, with no hard corner.
const NOTCH_PATH = `M0 0C14 0 18 4 25 11C32 18 38 24 48 24C58 24 64 18 71 11C78 4 82 0 96 0V${BAR_HEIGHT}H0Z`;
type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];
// The bar floats over the tab screens, so their scroll content needs this much room at the bottom.
export const tabBarSpace = (bottomInset: number) => RAISE + BAR_HEIGHT + Math.max(bottomInset, 10);
// All motion stays on the native driver, so the line keeps moving while the next screen renders.
export function FloatingTabBar({ state, descriptors, emitter, navigateToTab, insets }: TabBarProps) {
  const reduced = useMotionReduced();
  const [width, setWidth] = useState(0);
  const [keyboard, setKeyboard] = useState(false);
  const routes = state.routes.filter(route => !(descriptors[route.key].options as { hidden?: boolean }).hidden);
  const active = Math.max(routes.findIndex(route => route.key === state.routes[state.index].key), 0);
  const column = width / Math.max(routes.length, 1);
  const slide = useRef(new Animated.Value(0)).current;
  const stretch = useRef(new Animated.Value(1)).current;
  const placed = useRef(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  useEffect(() => {
    if (!column) return;
    const target = active * column + (column - LINE) / 2;
    if (reduced || !placed.current) { slide.setValue(target); placed.current = true; return; }
    Animated.spring(slide, { toValue: target, friction: 8, tension: 70, useNativeDriver: true }).start();
    Animated.sequence([
      Animated.timing(stretch, { toValue: 2.2, duration: 130, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.spring(stretch, { toValue: 1, friction: 6, tension: 90, useNativeDriver: true }),
    ]).start();
  }, [active, column, reduced, slide, stretch]);
  if (keyboard && Platform.OS === 'android') return null;
  const salesIndex = routes.findIndex(route => route.name === 'sales');
  // The dip sits above the Sales column wherever permissions place it; without Sales the bar is solid.
  const notchLeft = salesIndex >= 0 && column > 0 ? salesIndex * column + (column - NOTCH_WIDTH) / 2 : null;
  return <View pointerEvents="box-none" style={[s.wrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
    <View style={[s.bar, notchLeft === null && { backgroundColor: c.heroEnd }]}>
      {notchLeft !== null && <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View style={[s.segment, s.leftSegment, { width: notchLeft + 1 }]} />
        <Svg style={{ position: 'absolute', left: notchLeft, top: 0 }} width={NOTCH_WIDTH} height={BAR_HEIGHT} viewBox={`0 0 ${NOTCH_WIDTH} ${BAR_HEIGHT}`}><Path d={NOTCH_PATH} fill={c.heroEnd} /></Svg>
        <View style={[s.segment, s.rightSegment, { left: notchLeft + NOTCH_WIDTH - 1 }]} />
      </View>}
      <View accessibilityRole="tablist" style={s.row} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
        <View pointerEvents="none" style={s.track} />
        {column > 0 && <Animated.View pointerEvents="none" style={[s.line, { transform: [{ translateX: slide }, { scaleX: stretch }] }]} />}
        {routes.map((route, index) => {
          const label = descriptors[route.key].options.title ?? route.name;
          return <TabItem key={route.key} label={label} icon={icons[route.name] ?? 'circle'} raised={route.name === 'sales'} focused={index === active} reduced={reduced}
            onPress={() => {
              const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (index !== active && !event.defaultPrevented) navigateToTab(route.key);
            }}
            onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })} />;
        })}
      </View>
    </View>
  </View>;
}
function TabItem({ label, icon, raised, focused, reduced, onPress, onLongPress }: { label: string; icon: ComponentProps<typeof Feather>['name']; raised: boolean; focused: boolean; reduced: boolean; onPress: () => void; onLongPress: () => void }) {
  const press = usePressMotion(0.86);
  const on = useRef(new Animated.Value(focused ? 1 : 0)).current;
  const pop = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduced) { on.setValue(focused ? 1 : 0); pop.setValue(1); return; }
    Animated.timing(on, { toValue: focused ? 1 : 0, duration: 220, delay: focused ? 60 : 0, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    if (focused) Animated.sequence([
      Animated.timing(pop, { toValue: raised ? 1.12 : 1.25, duration: 140, delay: 70, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.spring(pop, { toValue: 1, friction: 4, tension: 150, useNativeDriver: true }),
    ]).start();
  }, [focused, on, pop, raised, reduced]);
  const off = on.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  const caption = <View>
    <Animated.View style={{ opacity: off }}><Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={[s.label, { color: c.heroMuted }]}>{label}</Text></Animated.View>
    <Animated.View style={[s.layer, { opacity: on }]}><Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={[s.label, { color: c.onPrimary, fontWeight: '700' }]}>{label}</Text></Animated.View>
  </View>;
  return <Pressable accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: focused }} onPress={onPress} onLongPress={onLongPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} style={[s.item, raised && s.raisedItem]}>
    <Animated.View style={[s.content, raised && s.raisedContent, press.style]}>
      {raised ? <Animated.View style={[s.circle, { transform: [{ scale: pop }] }]}><Feather accessible={false} name={icon} size={19} color={c.onPrimary} /></Animated.View>
        : <Animated.View style={{ transform: [{ scale: pop }] }}>
          <Animated.View style={{ opacity: off }}><Feather accessible={false} name={icon} size={19} color={c.heroMuted} /></Animated.View>
          <Animated.View style={[s.layer, { opacity: on }]}><Feather accessible={false} name={icon} size={19} color={c.onPrimary} /></Animated.View>
        </Animated.View>}
      {caption}
    </Animated.View>
  </Pressable>;
}
const s = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 12, paddingTop: RAISE },
  bar: { height: BAR_HEIGHT, borderRadius: BAR_RADIUS },
  segment: { position: 'absolute', top: 0, bottom: 0, backgroundColor: c.heroEnd },
  leftSegment: { left: 0, borderTopLeftRadius: BAR_RADIUS, borderBottomLeftRadius: BAR_RADIUS },
  rightSegment: { right: 0, borderTopRightRadius: BAR_RADIUS, borderBottomRightRadius: BAR_RADIUS },
  row: { flex: 1, flexDirection: 'row' },
  track: { position: 'absolute', left: 14, right: 14, bottom: 6, height: 1, backgroundColor: c.heroLine },
  line: { position: 'absolute', left: 0, bottom: 5, width: LINE, height: 3, borderRadius: 2, backgroundColor: c.onPrimary },
  item: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 11 },
  raisedItem: { marginTop: -RAISE },
  content: { alignItems: 'center', gap: 2 },
  raisedContent: { flex: 1, width: '100%', justifyContent: 'flex-end' },
  circle: { position: 'absolute', top: 2, alignSelf: 'center', width: BUTTON, height: BUTTON, borderRadius: BUTTON / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: c.primary, borderWidth: 1.5, borderColor: c.surface, elevation: 4, shadowColor: c.primary, shadowOpacity: 0.3, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } },
  layer: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center' },
  label: { fontSize: 10, lineHeight: 13, fontWeight: '500', textAlign: 'center' },
});
