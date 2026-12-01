import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useMotionReduced } from './motion';
import { Text } from './text';
import { colors as c } from '../theme';

export function StepProgress({ steps, step }: { steps: string[]; step: number }) {
  const reduced = useMotionReduced();
  const [width, setWidth] = useState(0);
  const fill = useRef(new Animated.Value(step)).current;
  useEffect(() => {
    if (reduced) { fill.setValue(step); return; }
    Animated.timing(fill, { toValue: step, duration: 520, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: true }).start();
  }, [fill, reduced, step]);
  const span = width * (steps.length - 1) / steps.length;
  return <View accessible accessibilityRole="progressbar" accessibilityLabel={`Step ${step + 1} of ${steps.length}: ${steps[step]}`} style={n.steps}>
    <View style={n.lineWrap} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      <View style={[n.line, { left: width / steps.length / 2, width: span }]}>
        <Animated.View style={[n.lineFill, { width: span, transform: [{ translateX: fill.interpolate({ inputRange: [0, steps.length - 1], outputRange: [-span, 0] }) }] }]} />
      </View>
      {steps.map((label, index) => <StepMark key={label} index={index} label={label} state={index < step ? 'done' : index === step ? 'current' : 'next'} />)}
    </View>
  </View>;
}
function StepMark({ index, label, state }: { index: number; label: string; state: 'done' | 'current' | 'next' }) {
  const reduced = useMotionReduced();
  const active = state !== 'next';
  const fill = useRef(new Animated.Value(active ? 1 : 0)).current;
  const pop = useRef(new Animated.Value(1)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) { fill.setValue(active ? 1 : 0); return; }
    Animated.timing(fill, { toValue: active ? 1 : 0, duration: 320, useNativeDriver: true }).start();
    if (active) Animated.sequence([
      Animated.timing(pop, { toValue: 1.3, duration: 150, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.spring(pop, { toValue: 1, friction: 4, tension: 160, useNativeDriver: true }),
    ]).start();
  }, [active, fill, pop, reduced]);
  useEffect(() => {
    pulse.setValue(0);
    if (reduced || state !== 'current') return;
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [pulse, reduced, state]);
  return <View style={n.stepCol}>
    <View style={n.nodeBox}>
      {state === 'current' && <Animated.View pointerEvents="none" style={[n.pulse, { opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.9] }) }] }]} />}
      <Animated.View style={[n.node, { transform: [{ scale: pop }] }]}>
        <Text style={n.nodeNumber}>{index + 1}</Text>
        <Animated.View style={[n.nodeFill, { opacity: fill }]}>
          {state === 'done' ? <Feather accessible={false} name="check" size={13} color={c.onPrimary} /> : <Text style={[n.nodeNumber, { color: c.onPrimary }]}>{index + 1}</Text>}
        </Animated.View>
      </Animated.View>
    </View>
    <Text accessibilityRole={state === 'current' ? 'header' : undefined} numberOfLines={1} style={[n.stepLabel, active && { color: c.accent }, state === 'current' && { fontWeight: '700' }]}>{label}</Text>
  </View>;
}
const n = StyleSheet.create({
  steps: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10 },
  lineWrap: { flexDirection: 'row' },
  line: { position: 'absolute', top: 11, height: 3, borderRadius: 2, overflow: 'hidden', backgroundColor: c.border },
  lineFill: { height: 3, backgroundColor: c.accent },
  stepCol: { flex: 1, alignItems: 'center', gap: 5 },
  nodeBox: { width: 26, height: 26, alignItems: 'center', justifyContent: 'center' },
  node: { width: 26, height: 26, borderRadius: 13, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface, borderWidth: 1.5, borderColor: c.border },
  nodeFill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accent },
  nodeNumber: { color: c.muted, fontSize: 11, lineHeight: 14, fontFamily: 'Manrope_700Bold' },
  pulse: { position: 'absolute', width: 26, height: 26, borderRadius: 13, backgroundColor: c.accent },
  stepLabel: { color: c.muted, fontSize: 11, lineHeight: 15, fontWeight: '500' },
});
