import { ThemeMode } from '@/types/finance';

export interface FinancePalette {
  mode: 'light' | 'dark';
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceMuted: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  primary: string;
  primarySoft: string;
  income: string;
  incomeSoft: string;
  expense: string;
  expenseSoft: string;
  warning: string;
  warningSoft: string;
  transfer: string;
  transferSoft: string;
  heroStart: string;
  heroEnd: string;
  tabBar: string;
  tabBarBorder: string;
}

export const LightPalette: FinancePalette = {
  mode: 'light',
  background: '#F4F6FB',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceMuted: '#EEF2F8',
  text: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  border: '#E2E8F0',
  primary: '#2563EB',
  primarySoft: '#DBEAFE',
  income: '#059669',
  incomeSoft: '#D1FAE5',
  expense: '#DC2626',
  expenseSoft: '#FEE2E2',
  warning: '#D97706',
  warningSoft: '#FEF3C7',
  transfer: '#7C3AED',
  transferSoft: '#EDE9FE',
  heroStart: '#0F172A',
  heroEnd: '#1E3A8A',
  tabBar: '#FFFFFF',
  tabBarBorder: '#E2E8F0',
};

export const DarkPalette: FinancePalette = {
  mode: 'dark',
  background: '#090E1A',
  surface: '#111827',
  surfaceElevated: '#1A2438',
  surfaceMuted: '#1E293B',
  text: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#94A3B8',
  border: '#1F2937',
  primary: '#3B82F6',
  primarySoft: '#1E3A8A',
  income: '#10B981',
  incomeSoft: '#064E3B',
  expense: '#F87171',
  expenseSoft: '#7F1D1D',
  warning: '#FBBF24',
  warningSoft: '#78350F',
  transfer: '#A78BFA',
  transferSoft: '#4C1D95',
  heroStart: '#172554',
  heroEnd: '#0F172A',
  tabBar: '#0F172A',
  tabBarBorder: '#1E293B',
};

export function resolvePalette(
  themeMode: ThemeMode,
  systemScheme: 'light' | 'dark' | null | undefined
): FinancePalette {
  const effective = themeMode === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : themeMode;
  return effective === 'dark' ? DarkPalette : LightPalette;
}

export const CURRENCY_OPTIONS = [
  { symbol: '₹', code: 'INR', label: 'Indian Rupee (₹)' },
  { symbol: '$', code: 'USD', label: 'US Dollar ($)' },
  { symbol: '€', code: 'EUR', label: 'Euro (€)' },
  { symbol: '£', code: 'GBP', label: 'British Pound (£)' },
  { symbol: 'AED ', code: 'AED', label: 'UAE Dirham (AED)' },
  { symbol: '¥', code: 'JPY', label: 'Japanese Yen (¥)' },
];
