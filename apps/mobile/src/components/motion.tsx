import { createContext, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { AccessibilityInfo, Animated, Easing, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import { colors } from '../theme';

const ReducedMotion = createContext(true);
export function MotionProvider({ children }: PropsWithChildren) {
  const [reduced, setReduced] = useState(true);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (active) { setReduced(value); setReady(true); }
    }).catch(() => { if (active) setReady(true); });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', value => { setReduced(value); setReady(true); });
    return () => { active = false; subscription.remove(); };
  }, []);
  return <ReducedMotion.Provider value={reduced}>{ready ? children : <View style={{ flex: 1, backgroundColor: colors.background }} />}</ReducedMotion.Provider>;
}
export function useMotionReduced() { return useContext(ReducedMotion); }
export function Entrance({ children, style, delay = 0, pop = false }: PropsWithChildren<{ style?: StyleProp<ViewStyle>; delay?: number; pop?: boolean }>) {
  const reduced = useContext(ReducedMotion);
  const progress = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useEffect(() => {
    progress.stopAnimation();
    if (reduced) { progress.setValue(1); return; }
    const animation = Animated.timing(progress, { toValue: 1, duration: 420, delay: Math.min(delay, 500), easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: true, isInteraction: false });
    animation.start();
    return () => animation.stop();
  }, [progress, reduced, delay]);
  return <Animated.View style={[style, { opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0, 1] }), transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }, { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [pop ? 0.85 : 1, 1] }) }] }]}>{children}</Animated.View>;
}
export function usePressMotion(pressedScale = 0.97) {
  const reduced = useContext(ReducedMotion);
  const scale = useRef(new Animated.Value(1)).current;
  useEffect(() => { if (reduced) { scale.stopAnimation(); scale.setValue(1); } return () => scale.stopAnimation(); }, [reduced, scale]);
  function animate(value: number) {
    scale.stopAnimation();
    if (reduced) { scale.setValue(1); return; }
    Animated.spring(scale, { toValue: value, stiffness: 420, damping: 30, mass: 0.7, useNativeDriver: true, isInteraction: false }).start();
  }
  return { style: { transform: [{ scale }] }, onPressIn: () => animate(pressedScale), onPressOut: () => animate(1) };
}
export function Skeleton({ width, height, color = colors.raised, style }: { width: DimensionValue; height: number; color?: string; style?: StyleProp<ViewStyle> }) {
  const reduced = useContext(ReducedMotion);
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduced) { opacity.setValue(1); return; }
    const pulse = Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: 0.5, duration: 700, easing: Easing.bezier(0.77, 0, 0.175, 1), useNativeDriver: true, isInteraction: false }),
      Animated.timing(opacity, { toValue: 1, duration: 700, easing: Easing.bezier(0.77, 0, 0.175, 1), useNativeDriver: true, isInteraction: false }),
    ]));
    pulse.start();
    return () => pulse.stop();
  }, [opacity, reduced]);
  return <Animated.View accessible accessibilityLabel="Loading" style={[{ width, height, borderRadius: height / 2, backgroundColor: color, opacity }, style]} />;
}
