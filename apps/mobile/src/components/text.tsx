import { StyleSheet, Text as NativeText, type TextProps } from 'react-native';
import { isLoaded } from 'expo-font';

// Explicit static faces keep typography consistent on SDK 57 and older Android.
export function Text({ style, ...props }: TextProps) {
  const weight = StyleSheet.flatten(style)?.fontWeight;
  const numeric = weight === 'bold' ? 700 : Number(weight) || 400;
  const family = numeric >= 700 ? 'Manrope_700Bold' : numeric >= 600 ? 'Manrope_600SemiBold' : numeric >= 500 ? 'Manrope_500Medium' : 'Manrope_400Regular';
  return <NativeText {...props} style={[style, isLoaded(family) && { fontFamily: family, fontWeight: 'normal' }]} />;
}
