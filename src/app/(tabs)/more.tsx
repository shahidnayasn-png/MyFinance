import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CYBER_FONTS, CYBER_RADII } from '@/constants/financeTheme';
import { usePalette } from '@/hooks/usePalette';
import { useFinanceStore } from '@/store/useFinanceStore';
import { formatCurrency } from '@/utils/format';

export default function PlanningHubScreen() {
  const palette = usePalette();
  const router = useRouter();

  const accounts = useFinanceStore((s) => s.accounts);
  const budgets = useFinanceStore((s) => s.budgets);
  const goals = useFinanceStore((s) => s.goals);
  const recurringRules = useFinanceStore((s) => s.recurringRules);
  const loans = useFinanceStore((s) => s.loans);
  const settings = useFinanceStore((s) => s.settings);
  const capabilities = useFinanceStore((s) => s.capabilities);
  const detectedTransactions = useFinanceStore((s) => s.detectedTransactions);
  const smsSettings = useFinanceStore((s) => s.smsSettings);
  const reminders = useFinanceStore((s) => s.reminders);
  const notificationLogs = useFinanceStore((s) => s.notificationLogs);
  const unreadAlertsCount = notificationLogs.filter((l) => l.status === 'unread').length;
  const activeRemindersCount = reminders.filter((r) => r.enabled && r.status === 'active').length;

  const activeLoans = loans.filter((l) => l.status === 'active');
  const totalDebt = activeLoans.reduce((s, l) => s + l.remainingPrincipal, 0);

  const items = [
    {
      title: 'Accounts & Wallets',
      subtitle: `${accounts.length} active accounts`,
      icon: 'wallet',
      color: palette.transfer,
      route: '/accounts' as const,
    },
    {
      title: 'Monthly Budgets',
      subtitle: `${budgets.length} category limits configured`,
      icon: 'pie-chart',
      color: palette.income,
      route: '/budgets' as const,
    },
    {
      title: 'Savings Goals',
      subtitle: `${goals.length} active targets`,
      icon: 'trophy',
      color: palette.income,
      route: '/goals' as const,
    },
    {
      title: 'Recurring & Bills',
      subtitle: `${recurringRules.filter((r) => r.isActive).length} active rules`,
      icon: 'repeat',
      color: palette.transfer,
      route: '/recurring' as const,
    },
    {
      title: 'Loans & EMIs',
      subtitle:
        activeLoans.length > 0
          ? `${activeLoans.length} active • ${formatCurrency(totalDebt, settings.currencySymbol, true)} left`
          : 'No active loans',
      icon: 'card',
      color: palette.expense,
      route: '/loans' as const,
    },
    {
      title: 'Export, Backup & Restore',
      subtitle: 'PDF statement, CSV export & JSON backup',
      icon: 'cloud-download',
      color: palette.transfer,
      route: '/export' as const,
    },
    {
      title: 'Notification Center & Reminders',
      subtitle: `${activeRemindersCount} active reminders • ${unreadAlertsCount} unread alerts`,
      icon: 'notifications',
      color: palette.expense,
      route: '/notifications' as const,
    },
    {
      title: 'Detected Transactions',
      subtitle:
        detectedTransactions.length > 0
          ? `${detectedTransactions.length} pending Bank SMS review`
          : smsSettings.enabled
          ? 'Smart Bank SMS Detection active'
          : 'Review detected or manually imported bank SMS',
      icon: 'chatbox-ellipses',
      color: detectedTransactions.length > 0 ? palette.expense : palette.income,
      route: '/detected-transactions' as const,
    },
    {
      title: 'Security, Theme & Expo Go',
      subtitle: `Theme: ${settings.themeMode} • PIN: ${settings.pinEnabled ? 'On' : 'Off'}`,
      icon: 'shield-checkmark',
      color: palette.income,
      route: '/settings' as const,
    },
  ];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={[styles.screenTitle, { color: palette.text }]}>PLANNING & SYSTEM</Text>
        <Text style={{ color: palette.textMuted, fontSize: 12, fontFamily: CYBER_FONTS.body }}>
          All data is stored locally in SQLite and works offline.
        </Text>

        <View style={styles.list}>
          {items.map((item) => (
            <Pressable
              key={item.route}
              onPress={() => router.push(item.route)}
              style={({ pressed }) => [
                styles.rowCard,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <View
                style={[
                  styles.iconBox,
                  {
                    backgroundColor:
                      item.color === palette.income
                        ? palette.incomeSoft
                        : item.color === palette.expense
                        ? palette.expenseSoft
                        : palette.surfaceMuted,
                    borderColor: palette.border,
                    borderWidth: 1,
                  },
                ]}
              >
                <Ionicons name={item.icon as any} size={20} color={item.color} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.rowTitle, { color: palette.text }]}>{item.title}</Text>
                <Text style={{ color: palette.textMuted, fontSize: 12 }}>{item.subtitle}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
            </Pressable>
          ))}
        </View>

        <View style={[styles.runtimeBanner, { backgroundColor: palette.primarySoft }]}>
          <Ionicons name="phone-portrait-outline" size={18} color={palette.primary} />
          <Text style={{ color: palette.text, fontSize: 12, flex: 1, lineHeight: 17 }}>
            Runtime: {capabilities.isExpoGo ? 'Expo Go' : 'Standalone / Dev Build'} ({capabilities.platform}).
            Check Security, Theme & Expo Go for feature support details.
          </Text>
        </View>

        <View style={{ height: 24 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, gap: 12 },
  screenTitle: { fontSize: 20, fontFamily: CYBER_FONTS.headingExtra, letterSpacing: 1 },
  list: { gap: 10, marginTop: 4 },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 13,
    borderRadius: CYBER_RADII.card,
    borderWidth: 1,
    gap: 13,
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: CYBER_RADII.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { fontSize: 14, fontFamily: CYBER_FONTS.bodyBold },
  runtimeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 13,
    borderRadius: CYBER_RADII.card,
    borderWidth: 1,
    borderColor: 'rgba(57,255,20,0.35)',
    marginTop: 6,
  },
});
