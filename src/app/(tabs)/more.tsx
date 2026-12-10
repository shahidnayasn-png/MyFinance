import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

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
      color: '#2563EB',
      route: '/accounts' as const,
    },
    {
      title: 'Monthly Budgets',
      subtitle: `${budgets.length} category limits configured`,
      icon: 'pie-chart',
      color: '#059669',
      route: '/budgets' as const,
    },
    {
      title: 'Savings Goals',
      subtitle: `${goals.length} active targets`,
      icon: 'trophy',
      color: '#D97706',
      route: '/goals' as const,
    },
    {
      title: 'Recurring & Bills',
      subtitle: `${recurringRules.filter((r) => r.isActive).length} active rules`,
      icon: 'repeat',
      color: '#7C3AED',
      route: '/recurring' as const,
    },
    {
      title: 'Loans & EMIs',
      subtitle:
        activeLoans.length > 0
          ? `${activeLoans.length} active • ${formatCurrency(totalDebt, settings.currencySymbol, true)} left`
          : 'No active loans',
      icon: 'card',
      color: '#DC2626',
      route: '/loans' as const,
    },
    {
      title: 'Export, Backup & Restore',
      subtitle: 'PDF statement, CSV export & JSON backup',
      icon: 'cloud-download',
      color: '#0EA5E9',
      route: '/export' as const,
    },
    {
      title: 'Notification Center & Reminders',
      subtitle: `${activeRemindersCount} active reminders • ${unreadAlertsCount} unread alerts`,
      icon: 'notifications',
      color: '#EC4899',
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
      color: '#F59E0B',
      route: '/detected-transactions' as const,
    },
    {
      title: 'Security, Theme & Expo Go',
      subtitle: `Theme: ${settings.themeMode} • PIN: ${settings.pinEnabled ? 'On' : 'Off'}`,
      icon: 'shield-checkmark',
      color: '#10B981',
      route: '/settings' as const,
    },
  ];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={[styles.screenTitle, { color: palette.text }]}>Planning & Tools</Text>
        <Text style={{ color: palette.textMuted, fontSize: 13 }}>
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
              <View style={[styles.iconBox, { backgroundColor: `${item.color}1E` }]}>
                <Ionicons name={item.icon as any} size={22} color={item.color} />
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
  screenTitle: { fontSize: 24, fontWeight: '900' },
  list: { gap: 10, marginTop: 4 },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    gap: 14,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { fontSize: 15, fontWeight: '800' },
  runtimeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 13,
    borderRadius: 14,
    marginTop: 6,
  },
});
