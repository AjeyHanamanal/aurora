/**
 * Aurora Stream design tokens.
 * Use these values instead of hardcoding colors, type, or spacing in screens.
 */
export const Colors = {
  background: '#050B1E',
  surface: '#0B1D45',
  royalBlue: '#1746A2',
  accent: '#22D3EE',
  textPrimary: '#F1F5F9',
  textSecondary: '#94A3B8',
  cardBorder: '#244675',
  live: '#EF4444',
  offline: '#64748B',
  unknown: '#94A3B8',
  /** Splash / brand atmosphere */
  sapphire: '#0B3A8C',
  midnight: '#061028',
  nearBlack: '#02050F',
  cyanGlow: '#67E8F9',
  metallicSilver: '#E2E8F0',
  metallicBlue: '#7DD3FC',
  splashTrack: '#0A1F4A',
  glassFill: 'rgba(15, 40, 90, 0.45)',
  glassBorder: 'rgba(125, 211, 252, 0.35)',
} as const;

/** Animated splash display duration before navigating home (network-independent). */
export const SPLASH_DURATION_MS = 1800;

export const Typography = {
  title: {
    fontSize: 32,
    fontWeight: '700' as const,
    letterSpacing: 0.2,
    lineHeight: 40,
  },
  tagline: {
    fontSize: 16,
    fontWeight: '500' as const,
    letterSpacing: 0.4,
    lineHeight: 24,
  },
  body: {
    fontSize: 15,
    fontWeight: '400' as const,
    lineHeight: 22,
  },
  caption: {
    fontSize: 12,
    fontWeight: '400' as const,
    letterSpacing: 0.3,
    lineHeight: 16,
  },
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const Radii = {
  sm: 8,
  md: 12,
  lg: 20,
  full: 999,
} as const;

export const Theme = {
  colors: Colors,
  typography: Typography,
  spacing: Spacing,
  radii: Radii,
} as const;

export type ThemeColors = typeof Colors;
