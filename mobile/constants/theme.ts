import { Platform } from 'react-native';

export type ThemeMode = 'dark' | 'light';

export const Palette = {
  navy950: '#060A14',
  navy900: '#0B1120',
  navy850: '#111827',
  navy800: '#162032',
  navy700: '#1E293B',
  navy600: '#334155',

  slate50: '#F8FAFC',
  slate100: '#F1F5F9',
  slate200: '#E2E8F0',
  slate300: '#CBD5E1',
  slate400: '#94A3B8',
  slate500: '#64748B',
  slate600: '#475569',
  slate700: '#334155',
  slate900: '#0F172A',

  emerald500: '#10B981',
  emerald400: '#34D399',
  emerald600: '#059669',
  emeraldSoft: 'rgba(16, 185, 129, 0.14)',

  cyan500: '#06B6D4',
  cyan400: '#22D3EE',
  cyan600: '#0891B2',
  cyanSoft: 'rgba(6, 182, 212, 0.14)',

  amber500: '#F59E0B',
  amber400: '#FBBF24',
  amber600: '#D97706',
  amberSoft: 'rgba(245, 158, 11, 0.15)',

  rose500: '#F43F5E',
  rose400: '#FB7185',
  roseSoft: 'rgba(244, 63, 94, 0.14)',

  indigo500: '#6366F1',
  indigo400: '#818CF8',
  indigoSoft: 'rgba(99, 102, 241, 0.14)',

  white: '#FFFFFF',
  black: '#000000',
} as const;

export interface ThemeColors {
  mode: ThemeMode;
  background: string;
  backgroundElevated: string;
  surface: string;
  surfaceSubtle: string;
  surfaceHighlight: string;
  border: string;
  borderSubtle: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  primarySoft: string;
  secondary: string;
  secondarySoft: string;
  accent: string;
  accentSoft: string;
  danger: string;
  dangerSoft: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  tabBar: string;
  tabBarBorder: string;
  cardShadow: string;
}

export const DarkColors: ThemeColors = {
  mode: 'dark',
  background: '#09090B',
  backgroundElevated: '#111113',
  surface: '#111113',
  surfaceSubtle: '#18181B',
  surfaceHighlight: '#27272A',
  border: 'rgba(255, 255, 255, 0.08)',
  borderSubtle: 'rgba(255, 255, 255, 0.05)',
  text: '#FAFAFA',
  textSecondary: '#A1A1AA',
  textMuted: '#71717A',
  primary: Palette.emerald500,
  primarySoft: Palette.emeraldSoft,
  secondary: Palette.cyan500,
  secondarySoft: Palette.cyanSoft,
  accent: Palette.amber500,
  accentSoft: Palette.amberSoft,
  danger: Palette.rose500,
  dangerSoft: Palette.roseSoft,
  success: Palette.emerald500,
  successSoft: Palette.emeraldSoft,
  warning: Palette.amber500,
  warningSoft: Palette.amberSoft,
  tabBar: '#09090B',
  tabBarBorder: 'rgba(255, 255, 255, 0.08)',
  cardShadow: 'rgba(0, 0, 0, 0.5)',
};

export const LightColors: ThemeColors = {
  mode: 'light',
  background: '#FAF9F6',
  backgroundElevated: Palette.white,
  surface: Palette.white,
  surfaceSubtle: '#F4F2ED',
  surfaceHighlight: '#ECEAE4',
  border: '#EAEAEA',
  borderSubtle: 'rgba(9, 9, 11, 0.06)',
  text: '#09090B',
  textSecondary: '#52525B',
  textMuted: '#71717A',
  primary: Palette.emerald600,
  primarySoft: 'rgba(5, 150, 105, 0.10)',
  secondary: Palette.cyan600,
  secondarySoft: 'rgba(8, 145, 178, 0.10)',
  accent: Palette.amber600,
  accentSoft: 'rgba(217, 119, 6, 0.12)',
  danger: Palette.rose500,
  dangerSoft: 'rgba(244, 63, 94, 0.10)',
  success: Palette.emerald600,
  successSoft: 'rgba(5, 150, 105, 0.10)',
  warning: Palette.amber600,
  warningSoft: 'rgba(217, 119, 6, 0.12)',
  tabBar: 'rgba(255, 255, 255, 0.96)',
  tabBarBorder: '#EAEAEA',
  cardShadow: 'rgba(9, 9, 11, 0.06)',
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const Radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  pill: 999,
} as const;

export const Typography = {
  hero: {
    fontSize: 34,
    fontWeight: '800' as const,
    letterSpacing: -0.8,
    lineHeight: 40,
    fontVariant: ['tabular-nums'] as ('tabular-nums')[],
  },
  title1: {
    fontSize: 26,
    fontWeight: '700' as const,
    letterSpacing: -0.5,
    lineHeight: 32,
    fontVariant: ['tabular-nums'] as ('tabular-nums')[],
  },
  title2: {
    fontSize: 20,
    fontWeight: '700' as const,
    letterSpacing: -0.3,
    lineHeight: 26,
    fontVariant: ['tabular-nums'] as ('tabular-nums')[],
  },
  title3: {
    fontSize: 17,
    fontWeight: '600' as const,
    letterSpacing: -0.2,
    lineHeight: 22,
  },
  body: {
    fontSize: 15,
    fontWeight: '400' as const,
    lineHeight: 22,
  },
  bodyMedium: {
    fontSize: 15,
    fontWeight: '500' as const,
    lineHeight: 22,
  },
  caption: {
    fontSize: 13,
    fontWeight: '500' as const,
    lineHeight: 18,
  },
  micro: {
    fontSize: 11,
    fontWeight: '600' as const,
    letterSpacing: 0.4,
    lineHeight: 14,
  },
  tabular: {
    fontVariant: ['tabular-nums'] as ('tabular-nums')[],
  },
  mono: {
    fontFamily: Platform.select({
      ios: 'Menlo',
      android: 'monospace',
      default: 'monospace',
    }),
  },
} as const;

export const CategoryColors: Record<string, string> = {
  Housing: '#E4E4E7',
  Food: '#A1A1AA',
  Groceries: '#A1A1AA',
  Dining: '#D4D4D8',
  Transport: '#71717A',
  Transportation: '#71717A',
  Utilities: '#D4D4D8',
  Subscriptions: '#A1A1AA',
  Entertainment: '#71717A',
  Shopping: '#D4D4D8',
  Health: '#E4E4E7',
  Debt: '#F43F5E',
  Savings: '#10B981',
  Income: '#10B981',
  Salary: '#10B981',
  Freelance: '#34D399',
  Other: '#71717A',
};

export function getCategoryColor(category: string): string {
  return CategoryColors[category] || CategoryColors.Other;
}

export const EXPENSE_CATEGORIES = [
  'Housing',
  'Food',
  'Dining',
  'Transport',
  'Utilities',
  'Subscriptions',
  'Entertainment',
  'Shopping',
  'Health',
  'Debt',
  'Other',
] as const;

export const INCOME_CATEGORIES = [
  'Salary',
  'Freelance',
  'Investments',
  'Side Hustle',
  'Refund',
  'Other',
] as const;
