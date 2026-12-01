import { useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMotionReduced } from './motion';
import { colors as c, radius } from '../theme';

// Slides up from the bottom on a spring and back down before it unmounts.
// Tapping the dimmed backdrop or Android Back asks to close; the parent decides.
export function BottomSheet({ visible, onClose, label, children }: PropsWithChildren<{ visible: boolean; onClose: () => void; label: string }>) {
  const reduced = useMotionReduced();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (visible) {
      setMounted(true);
      if (reduced) { progress.setValue(1); return; }
      progress.setValue(0);
      Animated.spring(progress, { toValue: 1, friction: 9, tension: 65, useNativeDriver: true }).start();
      return;
    }
    if (reduced) { progress.setValue(0); setMounted(false); return; }
    Animated.timing(progress, { toValue: 0, duration: 200, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(({ finished }) => { if (finished) setMounted(false); });
  }, [visible, reduced, progress]);
  if (!mounted) return null;
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [height, 0] });
  return <Modal transparent visible animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
    <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <Animated.View style={[StyleSheet.absoluteFill, s.backdrop, { opacity: progress }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>
      <Animated.View accessibilityViewIsModal accessibilityLabel={label} style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 12) + 4, transform: [{ translateY }] }]}>
        <View style={s.handle} />
        {children}
      </Animated.View>
    </KeyboardAvoidingView>
  </Modal>;
}
const s = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { backgroundColor: c.scrim },
  sheet: { width: '100%', maxWidth: 560, alignSelf: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 8, borderTopLeftRadius: radius.md + 6, borderTopRightRadius: radius.md + 6, backgroundColor: c.surface, elevation: 16, shadowColor: c.heroEnd, shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: -6 } },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: 4, backgroundColor: c.border },
});
