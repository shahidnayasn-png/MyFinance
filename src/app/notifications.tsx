import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { usePalette } from '@/hooks/usePalette';
import {
  getScheduledReminderCount,
  sendImmediateTestNotification,
} from '@/services/notifications';
import { useFinanceStore } from '@/store/useFinanceStore';

export default function NotificationsScreen() {
  const palette = usePalette();
  const settings = useFinanceStore((s) => s.settings);
  const capabilities = useFinanceStore((s) => s.capabilities);
  const setDailyReminder = useFinanceStore((s) => s.setDailyReminder);
  const setBudgetAlertsEnabled = useFinanceStore((s) => s.setBudgetAlertsEnabled);

  const [scheduledCount, setScheduledCount] = useState(0);

  const refreshCount = async () => {
    const count = await getScheduledReminderCount();
    setScheduledCount(count);
  };

  useEffect(() => {
    refreshCount();
  }, []);

  const handleToggleDaily = async (val: boolean) => {
    const res = await setDailyReminder(val, settings.dailyReminderHour, settings.dailyReminderMinute);
    if (!res.ok) {
      Alert.alert('Notifications', res.error || 'Unable to schedule notification.');
    }
    await refreshCount();
  };

  const handleTestNotification = async () => {
    const res = await sendImmediateTestNotification();
    if (!res.ok) {
      Alert.alert('Notification Fallback', res.error || 'Notifications unavailable.');
    } else {
      Alert.alert('Scheduled', 'A local test notification will fire in ~2 seconds.');
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={[styles.banner, { backgroundColor: palette.primarySoft }]}>
          <Ionicons name="notifications-circle" size={22} color={palette.primary} />
          <Text style={{ color: palette.text, fontSize: 12, flex: 1, lineHeight: 17 }}>
            {capabilities.isExpoGo
              ? 'Expo Go Support: Local scheduled reminders (daily check-in, recurring bills, EMI alerts) work directly in Expo Go. Remote server push tokens require a custom development build or APK.'
              : 'Full native notification support active.'}
          </Text>
        </View>

        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <View style={styles.row}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: palette.text, fontSize: 15, fontWeight: '800' }}>
                Daily Expense Check-In
              </Text>
              <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                Local reminder every day at {String(settings.dailyReminderHour).padStart(2, '0')}:
                {String(settings.dailyReminderMinute).padStart(2, '0')}
              </Text>
            </View>
            <Switch value={settings.dailyReminderEnabled} onValueChange={handleToggleDaily} />
          </View>

          <View style={[styles.divider, { backgroundColor: palette.border }]} />

          <View style={styles.row}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: palette.text, fontSize: 15, fontWeight: '800' }}>
                In-App Budget Overrun Alerts
              </Text>
              <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                Highlight categories reaching 80% or 100% of monthly limit
              </Text>
            </View>
            <Switch value={settings.budgetAlertsEnabled} onValueChange={setBudgetAlertsEnabled} />
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={{ color: palette.text, fontSize: 14, fontWeight: '700' }}>
            Scheduled Local Notifications: {scheduledCount}
          </Text>
          <Pressable
            onPress={handleTestNotification}
            style={[styles.testBtn, { backgroundColor: palette.primary }]}
          >
            <Ionicons name="paper-plane-outline" size={18} color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '800' }}>
              Send 2-Second Test Notification
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, gap: 14 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 16 },
  card: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  divider: { height: 1 },
  testBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 14,
  },
});
