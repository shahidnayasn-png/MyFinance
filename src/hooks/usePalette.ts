import { useColorScheme } from 'react-native';

import { FinancePalette, resolvePalette } from '@/constants/financeTheme';
import { useFinanceStore } from '@/store/useFinanceStore';

export function usePalette(): FinancePalette {
  const themeMode = useFinanceStore((s) => s.settings.themeMode);
  const systemScheme = useColorScheme();
  return resolvePalette(themeMode, systemScheme);
}
