export const colors = {
  background: '#F3F5FA', surface: '#FFFFFF', raised: '#E9EDF5',
  border: '#D5DBE8', text: '#14213D', muted: '#526079',
  primary: '#1E3FAE', accent: '#1E3FAE', onPrimary: '#FFFFFF',
  success: '#0B6B4F', successSurface: '#DFF5EA',
  warning: '#8A4B00', danger: '#B3261E',
  teal: '#0B6B6B', tealSurface: '#DDF3F2',
  violet: '#5B34B5', violetSurface: '#ECE6FB',
  scrim: '#00000088',
  borderSoft: '#14213D14', accentWash: '#E6ECFB',
  warningSurface: '#FCEFD6', buttonTop: '#2A4FC7',
  gradientStart: '#E6ECFB', gradientEnd: '#FFFFFF',
  heroStart: '#1E3FAE', heroEnd: '#14296F', heroMuted: '#DCE5FF', heroLine: '#FFFFFF33', heroGlow: '#FFFFFF0D', heroPanel: '#FFFFFF14',
} as const;
export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;
export const radius = { sm: 12, md: 16, pill: 999 } as const;
export function money(amount: number) {
  return `৳${amount.toLocaleString('en-BD', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}
export function businessDate() {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka', day: 'numeric', month: 'long', year: 'numeric',
  }).format(new Date());
}
