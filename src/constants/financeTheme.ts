import { ThemeMode } from '@/types/finance';

export const CYBER_BLACK = '#080808';
export const CYBER_WHITE = '#FFFFFF';
export const CYBER_GREEN = '#39FF14';
export const CYBER_RED = '#FF3131';

export const CYBER_FONTS = {
  heading: 'Orbitron_700Bold',
  headingBold: 'Orbitron_800ExtraBold',
  headingExtra: 'Orbitron_800ExtraBold',
  headingMedium: 'Orbitron_600SemiBold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemi: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
} as const;

export const CYBER_RADII = {
  control: 3, // 2-4px strictly for buttons, inputs, chips, badges, square icons
  card: 6, // 4-8px strictly for cards, panels, dialogs, modals
  sharp: 2, // 2px for ultra-sharp HUD tags & indicators
} as const;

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
  borderStrong: string;
  primary: string;
  primaryText: string;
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
  scanline: string;
}

export const DarkPalette: FinancePalette = {
  mode: 'dark',
  background: CYBER_BLACK,
  surface: CYBER_BLACK,
  surfaceElevated: CYBER_BLACK,
  surfaceMuted: 'rgba(255,255,255,0.06)',
  text: CYBER_WHITE,
  textSecondary: 'rgba(255,255,255,0.78)',
  textMuted: 'rgba(255,255,255,0.52)',
  border: 'rgba(255,255,255,0.18)',
  borderStrong: 'rgba(255,255,255,0.38)',
  primary: CYBER_GREEN,
  primaryText: CYBER_BLACK,
  primarySoft: 'rgba(57,255,20,0.12)',
  income: CYBER_GREEN,
  incomeSoft: 'rgba(57,255,20,0.12)',
  expense: CYBER_RED,
  expenseSoft: 'rgba(255,49,49,0.14)',
  warning: CYBER_RED,
  warningSoft: 'rgba(255,49,49,0.14)',
  transfer: CYBER_WHITE,
  transferSoft: 'rgba(255,255,255,0.09)',
  heroStart: CYBER_BLACK,
  heroEnd: CYBER_BLACK,
  tabBar: CYBER_BLACK,
  tabBarBorder: 'rgba(255,255,255,0.2)',
  scanline: 'rgba(255,255,255,0.028)',
};

export const LightPalette: FinancePalette = {
  mode: 'light',
  background: CYBER_WHITE,
  surface: CYBER_WHITE,
  surfaceElevated: 'rgba(8,8,8,0.03)',
  surfaceMuted: 'rgba(8,8,8,0.06)',
  text: CYBER_BLACK,
  textSecondary: 'rgba(8,8,8,0.76)',
  textMuted: 'rgba(8,8,8,0.54)',
  border: 'rgba(8,8,8,0.2)',
  borderStrong: 'rgba(8,8,8,0.45)',
  primary: CYBER_GREEN,
  primaryText: CYBER_BLACK,
  primarySoft: 'rgba(57,255,20,0.16)',
  income: CYBER_GREEN,
  incomeSoft: 'rgba(57,255,20,0.16)',
  expense: CYBER_RED,
  expenseSoft: 'rgba(255,49,49,0.14)',
  warning: CYBER_RED,
  warningSoft: 'rgba(255,49,49,0.14)',
  transfer: CYBER_BLACK,
  transferSoft: 'rgba(8,8,8,0.08)',
  heroStart: CYBER_BLACK,
  heroEnd: CYBER_BLACK,
  tabBar: CYBER_WHITE,
  tabBarBorder: 'rgba(8,8,8,0.22)',
  scanline: 'rgba(8,8,8,0.025)',
};

export function resolvePalette(
  themeMode: ThemeMode,
  _systemScheme: 'light' | 'dark' | null | undefined
): FinancePalette {
  // Default ('system' or 'dark') uses the pure #080808 Cyberpunk Black HUD
  return themeMode === 'light' ? LightPalette : DarkPalette;
}

/**
 * Normalizes any stored legacy category/account hex color to strictly the 4-color Cyberpunk system.
 */
export function normalizeCyberColor(
  rawColor: string | null | undefined,
  kind?: 'income' | 'expense' | 'both' | 'transfer' | 'credit_card' | string
): string {
  if (rawColor === CYBER_GREEN || rawColor === CYBER_RED || rawColor === CYBER_WHITE || rawColor === CYBER_BLACK) {
    return rawColor;
  }
  if (kind === 'income' || kind === 'investment') return CYBER_GREEN;
  if (kind === 'expense' || kind === 'credit_card') return CYBER_RED;
  if (kind === 'transfer' || kind === 'both') return CYBER_WHITE;
  return CYBER_WHITE;
}

export const CURRENCY_OPTIONS = [
  { symbol: '₹', code: 'INR', label: 'Indian Rupee (₹)' },
  { symbol: '$', code: 'USD', label: 'US Dollar ($)' },
  { symbol: '€', code: 'EUR', label: 'Euro (€)' },
  { symbol: '£', code: 'GBP', label: 'British Pound (£)' },
  { symbol: 'AED ', code: 'AED', label: 'UAE Dirham (AED)' },
  { symbol: '¥', code: 'JPY', label: 'Japanese Yen (¥)' },
];
