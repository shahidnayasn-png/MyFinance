import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  FadeIn,
  LinearTransition,
  useReducedMotion,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  AnimatedListRow,
  CashlyPressable,
  CashlyTabSlide,
} from '@/components/CashlyMotion';
import { TimePickerModal } from '@/components/DateTimePickerModal';
import { ReminderFormModal, ReminderFormPrefill } from '@/components/ReminderFormModal';
import { CYBER_FONTS, CYBER_RADII } from '@/constants/financeTheme';
import { usePalette } from '@/hooks/usePalette';
import {
  getScheduledReminderCount,
  sendImmediateTestNotification,
} from '@/services/notifications';
import {
  BILL_TEMPLATES,
  generateSmartReminderSuggestions,
  isReminderOverdue,
} from '@/services/reminderEngine';
import { useFinanceStore } from '@/store/useFinanceStore';
import {
  BillTemplateKey,
  ReminderSoundKey,
  SmartReminder,
  SnoozePreset,
} from '@/types/finance';
import { formatCurrency } from '@/utils/format';

type CenterTab = 'upcoming' | 'overdue' | 'alerts' | 'completed' | 'history' | 'prefs';
type FilterChip = 'all' | 'high' | 'bill' | 'custom';

export function NotificationsCenterView({ isTab = false }: { isTab?: boolean }) {
  const palette = usePalette();
  const router = useRouter();
  const reducedMotion = useReducedMotion();

  const settings = useFinanceStore((s) => s.settings);
  const capabilities = useFinanceStore((s) => s.capabilities);
  const categories = useFinanceStore((s) => s.categories);
  const recurringRules = useFinanceStore((s) => s.recurringRules);
  const loans = useFinanceStore((s) => s.loans);
  const detectedTransactions = useFinanceStore((s) => s.detectedTransactions);
  const reminders = useFinanceStore((s) => s.reminders);
  const notificationLogs = useFinanceStore((s) => s.notificationLogs);
  const notificationPrefs = useFinanceStore((s) => s.notificationPrefs);
  const notificationPermission = useFinanceStore((s) => s.notificationPermission);

  const setDailyReminder = useFinanceStore((s) => s.setDailyReminder);
  const toggleReminderEnabled = useFinanceStore((s) => s.toggleReminderEnabled);
  const completeReminder = useFinanceStore((s) => s.completeReminder);
  const snoozeReminder = useFinanceStore((s) => s.snoozeReminder);
  const dismissReminder = useFinanceStore((s) => s.dismissReminder);
  const deleteReminder = useFinanceStore((s) => s.deleteReminder);
  const markNotificationLogStatus = useFinanceStore((s) => s.markNotificationLogStatus);
  const markAllNotificationLogsRead = useFinanceStore((s) => s.markAllNotificationLogsRead);
  const clearNotificationHistory = useFinanceStore((s) => s.clearNotificationHistory);
  const updateNotificationPrefs = useFinanceStore((s) => s.updateNotificationPrefs);
  const requestAndRestoreNotificationPermissions = useFinanceStore(
    (s) => s.requestAndRestoreNotificationPermissions
  );
  const evaluateSmartAlertsNow = useFinanceStore((s) => s.evaluateSmartAlertsNow);

  const [activeTab, setActiveTab] = useState<CenterTab>('upcoming');
  const [search, setSearch] = useState('');
  const [filterChip, setFilterChip] = useState<FilterChip>('all');
  const [scheduledCount, setScheduledCount] = useState(0);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [completionBanner, setCompletionBanner] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingReminder, setEditingReminder] = useState<SmartReminder | null>(null);
  const [selectedTemplateKey, setSelectedTemplateKey] = useState<BillTemplateKey | null>(null);
  const [formPrefill, setFormPrefill] = useState<ReminderFormPrefill | null>(null);
  const [snoozeTarget, setSnoozeTarget] = useState<SmartReminder | null>(null);

  const [quietTimeTarget, setQuietTimeTarget] = useState<'start' | 'end' | 'summary' | null>(null);
  const [dailyLimitText, setDailyLimitText] = useState(
    String(notificationPrefs.dailySpendingLimit)
  );
  const [largeTxnText, setLargeTxnText] = useState(String(notificationPrefs.largeTxnThreshold));
  const [newTagText, setNewTagText] = useState('');

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const refreshOsCount = async () => {
    const count = await getScheduledReminderCount();
    setScheduledCount(count);
  };

  useEffect(() => {
    refreshOsCount();
    evaluateSmartAlertsNow();
  }, [reminders.length, notificationPrefs, evaluateSmartAlertsNow]);

  const now = new Date();

  const { upcomingReminders, overdueReminders, completedReminders } = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matchesFilter = (r: SmartReminder) => {
      if (filterChip === 'high' && r.priority !== 'high') return false;
      if (filterChip === 'bill' && r.kind !== 'bill') return false;
      if (filterChip === 'custom' && r.kind !== 'custom') return false;
      if (q) {
        const catName = r.categoryId ? catMap.get(r.categoryId)?.name.toLowerCase() || '' : '';
        return (
          r.title.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q) ||
          catName.includes(q) ||
          (r.customCategory || '').toLowerCase().includes(q)
        );
      }
      return true;
    };

    const up: SmartReminder[] = [];
    const over: SmartReminder[] = [];
    const comp: SmartReminder[] = [];

    for (const r of reminders) {
      if (!matchesFilter(r)) continue;
      if (r.status === 'completed' || r.status === 'paid') {
        comp.push(r);
      } else if (r.status === 'dismissed') {
        // Shown in History
      } else if (isReminderOverdue(r, now)) {
        over.push(r);
      } else {
        up.push(r);
      }
    }
    return { upcomingReminders: up, overdueReminders: over, completedReminders: comp };
  }, [reminders, search, filterChip, catMap, now]);

  const unreadAlerts = useMemo(
    () => notificationLogs.filter((l) => l.status === 'unread'),
    [notificationLogs]
  );

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notificationLogs.filter((l) => {
      if (activeTab === 'alerts' && l.status === 'dismissed') return false;
      if (q) {
        return l.title.toLowerCase().includes(q) || l.body.toLowerCase().includes(q);
      }
      return true;
    });
  }, [notificationLogs, search, activeTab]);

  const suggestions = useMemo(
    () =>
      generateSmartReminderSuggestions({
        recurringRules,
        loans,
        detectedTransactions,
        reminders,
      }),
    [recurringRules, loans, detectedTransactions, reminders]
  );

  const triggerCompletionFeedback = (label: string) => {
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
    setCompletionBanner(label);
    setTimeout(() => setCompletionBanner(null), 2400);
  };

  const handleRequestPermission = async () => {
    const res = await requestAndRestoreNotificationPermissions();
    await refreshOsCount();
    if (!res.granted) {
      Alert.alert(
        'Permission Required',
        res.reason || 'Please enable notification permissions in Android App Settings.'
      );
    } else {
      Alert.alert('Permissions Active', 'All active reminders have been reconciled and scheduled.');
    }
  };

  const handleToggleDaily = async (val: boolean) => {
    const res = await setDailyReminder(
      val,
      settings.dailyReminderHour,
      settings.dailyReminderMinute
    );
    if (!res.ok) {
      Alert.alert('Notifications', res.error || 'Unable to schedule notification.');
    }
    await refreshOsCount();
  };

  const handleTestNotification = async () => {
    const res = await sendImmediateTestNotification();
    if (!res.ok) {
      Alert.alert('Notification Fallback', res.error || 'Notifications unavailable.');
    } else {
      Alert.alert('Scheduled', 'A local smart notification will fire in ~2 seconds.');
    }
  };

  const handleComplete = async (rem: SmartReminder) => {
    await completeReminder(rem.id, false, false);
    triggerCompletionFeedback(`Completed: ${rem.title}`);
  };

  const handleMarkPaid = (rem: SmartReminder) => {
    if (rem.amount && rem.amount > 0) {
      Alert.alert(
        'Mark as Paid',
        `Mark "${rem.title}" (${formatCurrency(rem.amount, settings.currencySymbol)}) as paid?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Paid Only',
            onPress: async () => {
              await completeReminder(rem.id, true, false);
              triggerCompletionFeedback(`Paid: ${rem.title}`);
            },
          },
          {
            text: 'Paid + Log Expense',
            onPress: async () => {
              await completeReminder(rem.id, true, true);
              triggerCompletionFeedback(`Paid & logged: ${rem.title}`);
            },
          },
        ]
      );
    } else {
      completeReminder(rem.id, true, false).then(() => {
        triggerCompletionFeedback(`Paid: ${rem.title}`);
      });
    }
  };

  const openCreateNew = (tplKey: BillTemplateKey | null = null, prefill: ReminderFormPrefill | null = null) => {
    setEditingReminder(null);
    setSelectedTemplateKey(tplKey);
    setFormPrefill(prefill);
    setFormOpen(true);
  };

  const renderReminderCard = (rem: SmartReminder, isOverdueCard = false) => {
    const cat = rem.categoryId ? catMap.get(rem.categoryId) : undefined;
    const prioColor =
      rem.priority === 'high'
        ? palette.expense
        : rem.priority === 'medium'
        ? palette.warning
        : palette.income;
    const isFinished = rem.status === 'completed' || rem.status === 'paid';
    const isExpanded = expandedId === rem.id;

    return (
      <AnimatedListRow key={rem.id}>
        <Animated.View
          layout={reducedMotion ? undefined : LinearTransition.duration(180)}
          style={[
            styles.remCard,
            {
              backgroundColor: palette.surface,
              borderColor: isOverdueCard ? palette.expense : palette.border,
            },
          ]}
        >
          <Pressable
            onPress={() => setExpandedId(isExpanded ? null : rem.id)}
            style={styles.remTop}
          >
            <View style={{ flex: 1, gap: 3 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                {isFinished && (
                  <Ionicons name="checkbox" size={16} color={palette.income} />
                )}
                <Text style={{ color: palette.text, fontSize: 14.5, fontFamily: CYBER_FONTS.bodyBold }}>
                  {rem.title}
                </Text>
                <View style={[styles.badge, { backgroundColor: `${prioColor}22` }]}>
                  <Text style={{ color: prioColor, fontSize: 9.5, fontFamily: CYBER_FONTS.heading }}>
                    {rem.priority.toUpperCase()}
                  </Text>
                </View>
                {rem.kind === 'bill' && (
                  <View style={[styles.badge, { backgroundColor: palette.primarySoft }]}>
                    <Text style={{ color: palette.primary, fontSize: 9.5, fontFamily: CYBER_FONTS.heading }}>
                      BILL
                    </Text>
                  </View>
                )}
                {rem.status === 'snoozed' && (
                  <View style={[styles.badge, { backgroundColor: palette.warningSoft }]}>
                    <Text style={{ color: palette.warning, fontSize: 9.5, fontFamily: CYBER_FONTS.heading }}>
                      SNOOZED
                    </Text>
                  </View>
                )}
              </View>

              {rem.description ? (
                <Text style={{ color: palette.textSecondary, fontSize: 12, fontFamily: CYBER_FONTS.body }}>
                  {rem.description}
                </Text>
              ) : null}

              <Text
                style={{
                  color: isOverdueCard ? palette.expense : palette.textMuted,
                  fontSize: 11.5,
                  fontFamily: CYBER_FONTS.body,
                }}
              >
                {isOverdueCard ? 'Overdue • ' : ''}
                {rem.dueDate} at {rem.dueTime} • {rem.repeatType.replace('_', ' ')}
                {cat ? ` • ${cat.name}` : ''}
                {rem.customCategory ? ` • #${rem.customCategory}` : ''}
              </Text>
            </View>

            <View style={{ alignItems: 'flex-end', gap: 4 }}>
              {rem.amount !== null && rem.amount > 0 ? (
                <Text style={{ color: palette.text, fontSize: 14.5, fontFamily: CYBER_FONTS.headingBold }}>
                  {formatCurrency(rem.amount, settings.currencySymbol)}
                </Text>
              ) : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                {!isFinished && (
                  <Switch
                    value={rem.enabled}
                    onValueChange={() => toggleReminderEnabled(rem.id)}
                    trackColor={{ false: palette.border, true: palette.primary }}
                    thumbColor={palette.text}
                  />
                )}
                <Ionicons
                  name={isExpanded ? 'chevron-up' : 'chevron-down'}
                  size={15}
                  color={palette.textMuted}
                />
              </View>
            </View>
          </Pressable>

          {isExpanded && (
            <Animated.View
              entering={reducedMotion ? undefined : FadeIn.duration(160)}
              style={[styles.expandedBox, { borderTopColor: palette.border }]}
            >
              <Text style={{ color: palette.textSecondary, fontSize: 11.5, fontFamily: CYBER_FONTS.body }}>
                Sound: {rem.soundKey} • Repeat every {rem.repeatInterval} • Offsets:{' '}
                {rem.billOffsets.join(', ')}d
              </Text>
              {rem.snoozedUntil ? (
                <Text style={{ color: palette.warning, fontSize: 11.5, fontFamily: CYBER_FONTS.body }}>
                  Snoozed until: {rem.snoozedUntil.slice(0, 16).replace('T', ' ')}
                </Text>
              ) : null}
              {rem.completedAt ? (
                <Text style={{ color: palette.income, fontSize: 11.5, fontFamily: CYBER_FONTS.body }}>
                  Completed: {rem.completedAt.slice(0, 16).replace('T', ' ')}
                </Text>
              ) : null}
            </Animated.View>
          )}

          <View style={styles.actionsWrap}>
            {!isFinished && (
              <>
                <CashlyPressable
                  onPress={() => handleComplete(rem)}
                  style={[styles.actBtn, { backgroundColor: palette.incomeSoft }]}
                >
                  <Text style={{ color: palette.income, fontSize: 11, fontFamily: CYBER_FONTS.bodyBold }}>
                    Complete
                  </Text>
                </CashlyPressable>
                {(rem.kind === 'bill' || (rem.amount !== null && rem.amount > 0)) && (
                  <CashlyPressable
                    onPress={() => handleMarkPaid(rem)}
                    style={[styles.actBtn, { backgroundColor: palette.primarySoft }]}
                  >
                    <Text style={{ color: palette.primary, fontSize: 11, fontFamily: CYBER_FONTS.bodyBold }}>
                      Mark Paid
                    </Text>
                  </CashlyPressable>
                )}
                <CashlyPressable
                  onPress={() => setSnoozeTarget(rem)}
                  style={[styles.actBtn, { backgroundColor: palette.warningSoft }]}
                >
                  <Text style={{ color: palette.warning, fontSize: 11, fontFamily: CYBER_FONTS.bodyBold }}>
                    Snooze
                  </Text>
                </CashlyPressable>
                <CashlyPressable
                  onPress={() => {
                    dismissReminder(rem.id);
                    triggerCompletionFeedback(`Dismissed: ${rem.title}`);
                  }}
                  style={[styles.actBtn, { backgroundColor: palette.surfaceMuted }]}
                >
                  <Text style={{ color: palette.textSecondary, fontSize: 11, fontFamily: CYBER_FONTS.bodySemi }}>
                    Dismiss
                  </Text>
                </CashlyPressable>
              </>
            )}

            {rem.linkedRoute && (
              <CashlyPressable
                onPress={() => router.push(rem.linkedRoute as any)}
                style={[styles.actBtn, { backgroundColor: palette.surfaceMuted }]}
              >
                <Text style={{ color: palette.primary, fontSize: 11, fontFamily: CYBER_FONTS.bodyBold }}>
                  Open
                </Text>
              </CashlyPressable>
            )}

            <CashlyPressable
              onPress={() => {
                setEditingReminder(rem);
                setSelectedTemplateKey(null);
                setFormPrefill(null);
                setFormOpen(true);
              }}
              style={[styles.actBtn, { backgroundColor: palette.surfaceMuted }]}
            >
              <Text style={{ color: palette.text, fontSize: 11, fontFamily: CYBER_FONTS.bodyBold }}>
                Edit
              </Text>
            </CashlyPressable>

            <CashlyPressable
              onPress={() =>
                Alert.alert('Delete Reminder', `Delete "${rem.title}"?`, [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Delete', style: 'destructive', onPress: () => deleteReminder(rem.id) },
                ])
              }
              style={[styles.actBtn, { backgroundColor: palette.expenseSoft }]}
            >
              <Ionicons name="trash-outline" size={13} color={palette.expense} />
            </CashlyPressable>
          </View>
        </Animated.View>
      </AnimatedListRow>
    );
  };

  const innerContent = (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      {isTab && (
        <View style={styles.tabTitleRow}>
          <Text style={[styles.screenTitle, { color: palette.text }]}>REMINDERS</Text>
          <Text style={{ color: palette.textMuted, fontSize: 11.5, fontFamily: CYBER_FONTS.body }}>
            {scheduledCount} scheduled
          </Text>
        </View>
      )}

      {/* Animated completion confirmation banner */}
      {completionBanner && (
        <Animated.View
          entering={reducedMotion ? undefined : FadeIn.duration(180)}
          style={[
            styles.completionBanner,
            { backgroundColor: palette.incomeSoft, borderColor: palette.income },
          ]}
        >
          <Ionicons name="checkmark-circle" size={18} color={palette.income} />
          <Text style={{ color: palette.text, fontSize: 12.5, fontFamily: CYBER_FONTS.bodyBold }}>
            {completionBanner}
          </Text>
        </Animated.View>
      )}

      {/* Permission & Runtime Status Banner */}
      <View
        style={[
          styles.banner,
          {
            backgroundColor: notificationPermission.granted ? palette.primarySoft : palette.warningSoft,
            borderColor: notificationPermission.granted ? 'rgba(57,255,20,0.35)' : palette.warning,
            borderWidth: 1,
          },
        ]}
      >
        <Ionicons
          name={notificationPermission.granted ? 'notifications' : 'alert-circle'}
          size={20}
          color={notificationPermission.granted ? palette.primary : palette.warning}
        />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ color: palette.text, fontSize: 12, fontFamily: CYBER_FONTS.body, lineHeight: 17 }}>
            {notificationPermission.granted
              ? `${capabilities.isExpoGo ? 'Expo Go Local Reminders Active' : 'Native Alerts Active'} • ${scheduledCount} scheduled OS notifications.`
              : 'Notification permission is off. Restore permission to receive scheduled reminders when Cashly is closed.'}
          </Text>
          {!notificationPermission.granted && (
            <Pressable onPress={handleRequestPermission}>
              <Text style={{ color: palette.primary, fontSize: 12, fontFamily: CYBER_FONTS.heading }}>
                Grant / Restore Permission -&gt;
              </Text>
            </Pressable>
          )}
        </View>
      </View>

      {/* Stats Strip */}
      <View style={styles.statsRow}>
        <CashlyPressable
          onPress={() => setActiveTab('upcoming')}
          style={[styles.statBox, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <Text style={{ color: palette.primary, fontSize: 17, fontFamily: CYBER_FONTS.headingBold }}>
            {upcomingReminders.length}
          </Text>
          <Text style={{ color: palette.textMuted, fontSize: 10.5, fontFamily: CYBER_FONTS.bodyBold }}>
            Upcoming
          </Text>
        </CashlyPressable>
        <CashlyPressable
          onPress={() => setActiveTab('overdue')}
          style={[styles.statBox, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <Text style={{ color: palette.expense, fontSize: 17, fontFamily: CYBER_FONTS.headingBold }}>
            {overdueReminders.length}
          </Text>
          <Text style={{ color: palette.textMuted, fontSize: 10.5, fontFamily: CYBER_FONTS.bodyBold }}>
            Overdue
          </Text>
        </CashlyPressable>
        <CashlyPressable
          onPress={() => setActiveTab('alerts')}
          style={[styles.statBox, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <Text style={{ color: palette.warning, fontSize: 17, fontFamily: CYBER_FONTS.headingBold }}>
            {unreadAlerts.length}
          </Text>
          <Text style={{ color: palette.textMuted, fontSize: 10.5, fontFamily: CYBER_FONTS.bodyBold }}>
            Alerts
          </Text>
        </CashlyPressable>
        <CashlyPressable
          onPress={() => setActiveTab('completed')}
          style={[styles.statBox, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <Text style={{ color: palette.income, fontSize: 17, fontFamily: CYBER_FONTS.headingBold }}>
            {completedReminders.length}
          </Text>
          <Text style={{ color: palette.textMuted, fontSize: 10.5, fontFamily: CYBER_FONTS.bodyBold }}>
            Done
          </Text>
        </CashlyPressable>
      </View>

      {/* Prominent Create Reminder Button */}
      <CashlyPressable
        haptic
        onPress={() => openCreateNew(null, null)}
        style={[styles.createBtn, { backgroundColor: palette.primary }]}
      >
        <Ionicons name="add-circle" size={20} color={palette.primaryText} />
        <Text style={{ color: palette.primaryText, fontSize: 13.5, fontFamily: CYBER_FONTS.headingBold }}>
          CREATE CUSTOM OR BILL REMINDER
        </Text>
      </CashlyPressable>

      {/* Spotify-Style Horizontal Bill Templates Shelf */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tplRow}>
        {BILL_TEMPLATES.map((tpl) => (
          <CashlyPressable
            key={tpl.key}
            onPress={() => openCreateNew(tpl.key, null)}
            style={[styles.tplCard, { backgroundColor: palette.surface, borderColor: palette.border }]}
          >
            <Ionicons
              name={tpl.icon as any}
              size={15}
              color={tpl.color === '#FFFFFF' && palette.mode === 'light' ? '#080808' : tpl.color}
            />
            <Text style={{ color: palette.text, fontSize: 12, fontFamily: CYBER_FONTS.bodyBold }}>
              {tpl.title}
            </Text>
          </CashlyPressable>
        ))}
      </ScrollView>

      {/* Smart Suggestions */}
      {suggestions.length > 0 && activeTab === 'upcoming' && (
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={{ color: palette.text, fontSize: 12.5, fontFamily: CYBER_FONTS.heading }}>
            SMART REMINDER SUGGESTIONS
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tplRow}>
            {suggestions.map((sug) => (
              <CashlyPressable
                key={sug.key}
                onPress={() => openCreateNew(sug.templateKey, sug)}
                style={[styles.sugChip, { backgroundColor: palette.primarySoft }]}
              >
                <Ionicons name="sparkles" size={13} color={palette.primary} />
                <Text style={{ color: palette.primary, fontSize: 11.5, fontFamily: CYBER_FONTS.bodyBold }}>
                  + {sug.title}
                </Text>
              </CashlyPressable>
            ))}
          </ScrollView>
        </View>
      )}

      {/* Section Tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
        {(
          [
            { id: 'upcoming', label: 'Upcoming' },
            { id: 'overdue', label: `Overdue (${overdueReminders.length})` },
            { id: 'alerts', label: `Alerts (${unreadAlerts.length})` },
            { id: 'completed', label: 'Completed' },
            { id: 'history', label: 'History' },
            { id: 'prefs', label: 'Preferences' },
          ] as { id: CenterTab; label: string }[]
        ).map((t) => {
          const active = activeTab === t.id;
          return (
            <CashlyPressable
              key={t.id}
              haptic
              onPress={() => setActiveTab(t.id)}
              style={[
                styles.tabChip,
                {
                  backgroundColor: active ? palette.primary : palette.surface,
                  borderColor: active ? palette.primary : palette.border,
                },
              ]}
            >
              <Text
                style={{
                  color: active ? palette.primaryText : palette.textSecondary,
                  fontSize: 11.5,
                  fontFamily: active ? CYBER_FONTS.headingBold : CYBER_FONTS.bodyBold,
                }}
              >
                {t.label}
              </Text>
            </CashlyPressable>
          );
        })}
      </ScrollView>

      {/* Search & Filter */}
      {activeTab !== 'prefs' && (
        <View style={{ gap: 8 }}>
          <View style={[styles.searchBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Ionicons name="search" size={16} color={palette.textMuted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search reminders & notifications..."
              placeholderTextColor={palette.textMuted}
              style={[styles.searchInput, { color: palette.text }]}
            />
            {search ? (
              <Pressable onPress={() => setSearch('')}>
                <Ionicons name="close" size={16} color={palette.textMuted} />
              </Pressable>
            ) : null}
          </View>

          {(activeTab === 'upcoming' || activeTab === 'overdue' || activeTab === 'completed') && (
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'high', label: 'High Priority' },
                  { id: 'bill', label: 'Bills' },
                  { id: 'custom', label: 'Custom' },
                ] as { id: FilterChip; label: string }[]
              ).map((f) => {
                const active = filterChip === f.id;
                return (
                  <CashlyPressable
                    key={f.id}
                    onPress={() => setFilterChip(f.id)}
                    style={[
                      styles.filterBtn,
                      {
                        backgroundColor: active ? palette.primarySoft : palette.surfaceMuted,
                        borderColor: active ? palette.primary : palette.border,
                        borderWidth: 1,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? palette.primary : palette.textSecondary,
                        fontSize: 11,
                        fontFamily: CYBER_FONTS.bodyBold,
                      }}
                    >
                      {f.label}
                    </Text>
                  </CashlyPressable>
                );
              })}
            </View>
          )}
        </View>
      )}

      {/* Tab Body */}
      {activeTab === 'upcoming' && (
        <View style={{ gap: 10 }}>
          {upcomingReminders.map((r) => renderReminderCard(r, false))}
          {upcomingReminders.length === 0 && (
            <View style={[styles.emptyBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Ionicons name="calendar-clear-outline" size={30} color={palette.textMuted} />
              <Text style={{ color: palette.textMuted, fontSize: 13, fontFamily: CYBER_FONTS.body, textAlign: 'center' }}>
                No upcoming reminders. Tap Create Custom or Bill Reminder above to add one.
              </Text>
            </View>
          )}
        </View>
      )}

      {activeTab === 'overdue' && (
        <View style={{ gap: 10 }}>
          {overdueReminders.map((r) => renderReminderCard(r, true))}
          {overdueReminders.length === 0 && (
            <View style={[styles.emptyBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Ionicons name="checkmark-done-circle-outline" size={30} color={palette.income} />
              <Text style={{ color: palette.textMuted, fontSize: 13, fontFamily: CYBER_FONTS.body }}>
                You have no overdue reminders.
              </Text>
            </View>
          )}
        </View>
      )}

      {activeTab === 'completed' && (
        <View style={{ gap: 10 }}>
          {completedReminders.map((r) => renderReminderCard(r, false))}
          {completedReminders.length === 0 && (
            <View style={[styles.emptyBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={{ color: palette.textMuted, fontSize: 13, fontFamily: CYBER_FONTS.body }}>
                No completed or paid reminders yet.
              </Text>
            </View>
          )}
        </View>
      )}

      {(activeTab === 'alerts' || activeTab === 'history') && (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ color: palette.textSecondary, fontSize: 12, fontFamily: CYBER_FONTS.bodyBold }}>
              {filteredLogs.length} notification(s)
            </Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {unreadAlerts.length > 0 && (
                <Pressable onPress={markAllNotificationLogsRead}>
                  <Text style={{ color: palette.primary, fontSize: 12, fontFamily: CYBER_FONTS.heading }}>
                    Mark All Read
                  </Text>
                </Pressable>
              )}
              {activeTab === 'history' && notificationLogs.length > 0 && (
                <Pressable
                  onPress={() =>
                    Alert.alert('Clear History', 'Delete all notification history logs?', [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Clear', style: 'destructive', onPress: clearNotificationHistory },
                    ])
                  }
                >
                  <Text style={{ color: palette.expense, fontSize: 12, fontFamily: CYBER_FONTS.heading }}>
                    Clear History
                  </Text>
                </Pressable>
              )}
            </View>
          </View>

          {filteredLogs.map((log) => {
            const unread = log.status === 'unread';
            return (
              <AnimatedListRow key={log.id}>
                <Pressable
                  onPress={() => {
                    if (unread) markNotificationLogStatus(log.id, 'read');
                    if (log.targetRoute) router.push(log.targetRoute as any);
                  }}
                  style={[
                    styles.remCard,
                    {
                      backgroundColor: palette.surface,
                      borderColor: unread ? palette.primary : palette.border,
                    },
                  ]}
                >
                  <View style={styles.remTop}>
                    <View style={{ flex: 1, gap: 3 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        {unread && (
                          <View style={{ width: 7, height: 7, borderRadius: 1, backgroundColor: palette.primary }} />
                        )}
                        <Text style={{ color: palette.text, fontSize: 14, fontFamily: CYBER_FONTS.bodyBold, flex: 1 }}>
                          {log.title}
                        </Text>
                      </View>
                      <Text style={{ color: palette.textSecondary, fontSize: 12, fontFamily: CYBER_FONTS.body, lineHeight: 17 }}>
                        {log.body}
                      </Text>
                      <Text style={{ color: palette.textMuted, fontSize: 11, fontFamily: CYBER_FONTS.body }}>
                        {log.alertType.replace('_', ' ').toUpperCase()} •{' '}
                        {log.deliveredAt.slice(0, 16).replace('T', ' ')} • {log.status}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.actionsWrap}>
                    {log.targetRoute && (
                      <CashlyPressable
                        onPress={() => {
                          if (unread) markNotificationLogStatus(log.id, 'read');
                          router.push(log.targetRoute as any);
                        }}
                        style={[styles.actBtn, { backgroundColor: palette.primarySoft }]}
                      >
                        <Text style={{ color: palette.primary, fontSize: 11, fontFamily: CYBER_FONTS.bodyBold }}>
                          Open Screen
                        </Text>
                      </CashlyPressable>
                    )}
                    {log.status !== 'dismissed' && (
                      <CashlyPressable
                        onPress={() => markNotificationLogStatus(log.id, 'dismissed')}
                        style={[styles.actBtn, { backgroundColor: palette.surfaceMuted }]}
                      >
                        <Text style={{ color: palette.textSecondary, fontSize: 11, fontFamily: CYBER_FONTS.bodySemi }}>
                          Dismiss
                        </Text>
                      </CashlyPressable>
                    )}
                  </View>
                </Pressable>
              </AnimatedListRow>
            );
          })}

          {filteredLogs.length === 0 && (
            <View style={[styles.emptyBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={{ color: palette.textMuted, fontSize: 13, fontFamily: CYBER_FONTS.body }}>
                No notifications recorded yet.
              </Text>
            </View>
          )}
        </View>
      )}

      {activeTab === 'prefs' && (
        <View style={{ gap: 12 }}>
          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.sectionTitle, { color: palette.text }]}>
              Daily Check-In & Diagnostics
            </Text>
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: palette.text, fontSize: 14, fontFamily: CYBER_FONTS.bodyBold }}>
                  Daily Expense Check-In
                </Text>
                <Text style={{ color: palette.textMuted, fontSize: 12, fontFamily: CYBER_FONTS.body }}>
                  Every day at {String(settings.dailyReminderHour).padStart(2, '0')}:
                  {String(settings.dailyReminderMinute).padStart(2, '0')}
                </Text>
              </View>
              <Switch
                value={settings.dailyReminderEnabled}
                onValueChange={handleToggleDaily}
                trackColor={{ false: palette.border, true: palette.primary }}
                thumbColor={palette.text}
              />
            </View>

            <CashlyPressable
              haptic
              onPress={handleTestNotification}
              style={[styles.testBtn, { backgroundColor: palette.primary }]}
            >
              <Ionicons name="paper-plane-outline" size={16} color={palette.primaryText} />
              <Text style={{ color: palette.primaryText, fontSize: 12, fontFamily: CYBER_FONTS.headingBold }}>
                SEND 2-SECOND TEST NOTIFICATION
              </Text>
            </CashlyPressable>
          </View>

          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.sectionTitle, { color: palette.text }]}>
              Quiet Hours & Do Not Disturb
            </Text>
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: palette.text, fontSize: 14, fontFamily: CYBER_FONTS.bodyBold }}>
                  Do Not Disturb (Silence All Alerts)
                </Text>
                <Text style={{ color: palette.textMuted, fontSize: 12, fontFamily: CYBER_FONTS.body }}>
                  Logs alerts silently without banners or sound
                </Text>
              </View>
              <Switch
                value={notificationPrefs.dndEnabled}
                onValueChange={(v) => updateNotificationPrefs({ dndEnabled: v })}
                trackColor={{ false: palette.border, true: palette.primary }}
                thumbColor={palette.text}
              />
            </View>

            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: palette.text, fontSize: 14, fontFamily: CYBER_FONTS.bodyBold }}>
                  Quiet Hours Scheduling
                </Text>
                <Text style={{ color: palette.textMuted, fontSize: 12, fontFamily: CYBER_FONTS.body }}>
                  Shift normal reminders outside {notificationPrefs.quietStart}–
                  {notificationPrefs.quietEnd}
                </Text>
              </View>
              <Switch
                value={notificationPrefs.quietHoursEnabled}
                onValueChange={(v) => updateNotificationPrefs({ quietHoursEnabled: v })}
                trackColor={{ false: palette.border, true: palette.primary }}
                thumbColor={palette.text}
              />
            </View>

            {notificationPrefs.quietHoursEnabled && (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <CashlyPressable
                  onPress={() => setQuietTimeTarget('start')}
                  style={[styles.timeChip, { backgroundColor: palette.surfaceMuted }]}
                >
                  <Text style={{ color: palette.text, fontFamily: CYBER_FONTS.bodyBold, fontSize: 12 }}>
                    Start: {notificationPrefs.quietStart}
                  </Text>
                </CashlyPressable>
                <CashlyPressable
                  onPress={() => setQuietTimeTarget('end')}
                  style={[styles.timeChip, { backgroundColor: palette.surfaceMuted }]}
                >
                  <Text style={{ color: palette.text, fontFamily: CYBER_FONTS.bodyBold, fontSize: 12 }}>
                    End: {notificationPrefs.quietEnd}
                  </Text>
                </CashlyPressable>
              </View>
            )}

            <Text style={{ color: palette.textSecondary, fontSize: 12, fontFamily: CYBER_FONTS.bodyBold, marginTop: 4 }}>
              Default Notification Sound
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {(
                [
                  { value: 'default', label: 'Default' },
                  { value: 'chime_high', label: 'Urgent Chime' },
                  { value: 'gentle', label: 'Gentle' },
                  { value: 'silent', label: 'Silent' },
                ] as { value: ReminderSoundKey; label: string }[]
              ).map((s) => {
                const active = notificationPrefs.defaultSound === s.value;
                return (
                  <CashlyPressable
                    key={s.value}
                    onPress={() => updateNotificationPrefs({ defaultSound: s.value })}
                    style={[
                      styles.filterBtn,
                      { backgroundColor: active ? palette.primary : palette.surfaceMuted },
                    ]}
                  >
                    <Text style={{ color: active ? palette.primaryText : palette.text, fontSize: 12, fontFamily: CYBER_FONTS.bodyBold }}>
                      {s.label}
                    </Text>
                  </CashlyPressable>
                );
              })}
            </View>
          </View>

          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.sectionTitle, { color: palette.text }]}>
              Smart Financial Alert Preferences
            </Text>

            {[
              { key: 'budgetAlertsEnabled' as const, label: 'Budget Thresholds (80%, 90%, 100%)' },
              { key: 'dailyLimitAlertEnabled' as const, label: 'Daily Spending Limit Exceeded' },
              { key: 'largeTxnAlertEnabled' as const, label: 'Large Transactions' },
              { key: 'incomeAlertsEnabled' as const, label: 'Income Received' },
              { key: 'goalAlertsEnabled' as const, label: 'Savings Goals Achieved' },
              { key: 'pendingSmsAlertsEnabled' as const, label: 'Pending Bank SMS Review Alerts' },
              { key: 'subscriptionAlertsEnabled' as const, label: 'Recurring Subscription Payments' },
              { key: 'dailySummaryEnabled' as const, label: `Daily Summary (${notificationPrefs.dailySummaryTime})` },
              { key: 'weeklySummaryEnabled' as const, label: 'Weekly Expense Summary (Sundays)' },
              { key: 'monthlySummaryEnabled' as const, label: 'Monthly Financial Summary (1st of Month)' },
            ].map((item) => (
              <View key={item.key} style={styles.switchRow}>
                <Text style={{ color: palette.text, fontSize: 13, fontFamily: CYBER_FONTS.bodySemi, flex: 1 }}>
                  {item.label}
                </Text>
                <Switch
                  value={Boolean(notificationPrefs[item.key])}
                  onValueChange={(v) => updateNotificationPrefs({ [item.key]: v })}
                  trackColor={{ false: palette.border, true: palette.primary }}
                  thumbColor={palette.text}
                />
              </View>
            ))}

            <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ color: palette.textMuted, fontSize: 10.5, fontFamily: CYBER_FONTS.heading }}>
                  DAILY LIMIT ({settings.currencySymbol})
                </Text>
                <TextInput
                  value={dailyLimitText}
                  onChangeText={setDailyLimitText}
                  onEndEditing={() => {
                    const val = Number(dailyLimitText || '3000');
                    if (!isNaN(val) && val > 0) updateNotificationPrefs({ dailySpendingLimit: val });
                  }}
                  keyboardType="decimal-pad"
                  style={[styles.numInput, { color: palette.text, backgroundColor: palette.surfaceMuted }]}
                />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ color: palette.textMuted, fontSize: 10.5, fontFamily: CYBER_FONTS.heading }}>
                  LARGE TXN ({settings.currencySymbol})
                </Text>
                <TextInput
                  value={largeTxnText}
                  onChangeText={setLargeTxnText}
                  onEndEditing={() => {
                    const val = Number(largeTxnText || '5000');
                    if (!isNaN(val) && val > 0) updateNotificationPrefs({ largeTxnThreshold: val });
                  }}
                  keyboardType="decimal-pad"
                  style={[styles.numInput, { color: palette.text, backgroundColor: palette.surfaceMuted }]}
                />
              </View>
            </View>

            {notificationPrefs.dailySummaryEnabled && (
              <CashlyPressable
                onPress={() => setQuietTimeTarget('summary')}
                style={[styles.timeChip, { backgroundColor: palette.surfaceMuted }]}
              >
                <Text style={{ color: palette.text, fontFamily: CYBER_FONTS.bodyBold, fontSize: 12 }}>
                  Daily Summary Time: {notificationPrefs.dailySummaryTime} (Tap to change)
                </Text>
              </CashlyPressable>
            )}
          </View>

          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.sectionTitle, { color: palette.text }]}>
              Custom Notification Categories
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {notificationPrefs.customCategories.map((tag) => (
                <CashlyPressable
                  key={tag}
                  onPress={() =>
                    updateNotificationPrefs({
                      customCategories: notificationPrefs.customCategories.filter((x) => x !== tag),
                    })
                  }
                  style={[styles.filterBtn, { backgroundColor: palette.primarySoft }]}
                >
                  <Text style={{ color: palette.primary, fontSize: 12, fontFamily: CYBER_FONTS.bodyBold }}>
                    #{tag} ✕
                  </Text>
                </CashlyPressable>
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                value={newTagText}
                onChangeText={setNewTagText}
                placeholder="Add custom tag (e.g. Insurance)"
                placeholderTextColor={palette.textMuted}
                style={[styles.numInput, { flex: 1, color: palette.text, backgroundColor: palette.surfaceMuted }]}
              />
              <CashlyPressable
                onPress={() => {
                  const clean = newTagText.trim();
                  if (!clean) return;
                  if (!notificationPrefs.customCategories.includes(clean)) {
                    updateNotificationPrefs({
                      customCategories: [...notificationPrefs.customCategories, clean],
                    });
                  }
                  setNewTagText('');
                }}
                style={[styles.addTagBtn, { backgroundColor: palette.primary }]}
              >
                <Text style={{ color: palette.primaryText, fontFamily: CYBER_FONTS.headingBold, fontSize: 12 }}>
                  ADD
                </Text>
              </CashlyPressable>
            </View>
          </View>

          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.sectionTitle, { color: palette.text }]}>
              Android Reliability & Background Delivery
            </Text>
            <Text style={{ color: palette.textSecondary, fontSize: 12, fontFamily: CYBER_FONTS.body, lineHeight: 18 }}>
              • Reminders are stored in SQLite and scheduled directly with Android AlarmManager via expo-notifications so they fire even when Cashly is closed.{'\n'}
              • On Android 12+ and aggressive OEM battery savers, set Cashly battery usage to Unrestricted in Android Settings for punctual alerts.{'\n'}
              • When Cashly restarts or your timezone changes, all active reminders are automatically reconciled without creating duplicate OS alarms.
            </Text>
          </View>
        </View>
      )}

      <View style={{ height: 24 }} />
    </ScrollView>
  );

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: palette.background }]}
      edges={isTab ? ['top'] : ['bottom']}
    >
      {isTab ? <CashlyTabSlide tabIndex={3}>{innerContent}</CashlyTabSlide> : innerContent}

      <ReminderFormModal
        visible={formOpen}
        editingReminder={editingReminder}
        initialTemplateKey={selectedTemplateKey}
        prefill={formPrefill}
        onClose={() => {
          setFormOpen(false);
          setEditingReminder(null);
          setSelectedTemplateKey(null);
          setFormPrefill(null);
          refreshOsCount();
        }}
      />

      <Modal
        visible={Boolean(snoozeTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setSnoozeTarget(null)}
      >
        <View style={styles.overlay}>
          <View style={[styles.dialog, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={{ color: palette.text, fontSize: 15, fontFamily: CYBER_FONTS.headingBold }}>
              Snooze &quot;{snoozeTarget?.title}&quot;
            </Text>
            {(
              [
                { preset: '5m', label: 'Snooze 5 minutes' },
                { preset: '15m', label: 'Snooze 15 minutes' },
                { preset: '1h', label: 'Snooze 1 hour' },
                { preset: 'tomorrow', label: 'Tomorrow at 9:00 AM' },
              ] as { preset: SnoozePreset; label: string }[]
            ).map((opt) => (
              <CashlyPressable
                key={opt.preset}
                onPress={async () => {
                  if (!snoozeTarget) return;
                  const title = snoozeTarget.title;
                  await snoozeReminder(snoozeTarget.id, opt.preset);
                  setSnoozeTarget(null);
                  await refreshOsCount();
                  triggerCompletionFeedback(`Snoozed (${opt.preset}): ${title}`);
                }}
                style={[styles.snoozeOption, { backgroundColor: palette.surfaceMuted }]}
              >
                <Text style={{ color: palette.text, fontSize: 13.5, fontFamily: CYBER_FONTS.bodyBold }}>
                  {opt.label}
                </Text>
              </CashlyPressable>
            ))}
            <Pressable onPress={() => setSnoozeTarget(null)} style={{ alignSelf: 'center', paddingTop: 6 }}>
              <Text style={{ color: palette.textMuted, fontFamily: CYBER_FONTS.bodyBold }}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <TimePickerModal
        visible={Boolean(quietTimeTarget)}
        value={
          quietTimeTarget === 'start'
            ? notificationPrefs.quietStart
            : quietTimeTarget === 'end'
            ? notificationPrefs.quietEnd
            : notificationPrefs.dailySummaryTime
        }
        onSelect={(hhmm) => {
          if (quietTimeTarget === 'start') updateNotificationPrefs({ quietStart: hhmm });
          else if (quietTimeTarget === 'end') updateNotificationPrefs({ quietEnd: hhmm });
          else if (quietTimeTarget === 'summary') updateNotificationPrefs({ dailySummaryTime: hhmm });
        }}
        onClose={() => setQuietTimeTarget(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, gap: 12 },
  tabTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  screenTitle: { fontSize: 20, fontFamily: CYBER_FONTS.headingExtra, letterSpacing: 1 },
  completionBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: CYBER_RADII.control,
    borderWidth: 1,
  },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 13, borderRadius: CYBER_RADII.card },
  statsRow: { flexDirection: 'row', gap: 8 },
  statBox: {
    flex: 1,
    borderRadius: CYBER_RADII.card,
    borderWidth: 1,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 2,
  },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: CYBER_RADII.control,
  },
  tplRow: { gap: 8, paddingVertical: 2 },
  tplCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: CYBER_RADII.control,
    borderWidth: 1,
  },
  sugChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: CYBER_RADII.control,
    borderWidth: 1,
    borderColor: 'rgba(57,255,20,0.35)',
  },
  tabRow: { gap: 8 },
  tabChip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: CYBER_RADII.control,
    borderWidth: 1,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: CYBER_RADII.control,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 13, fontFamily: CYBER_FONTS.body, paddingVertical: 2 },
  filterBtn: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: CYBER_RADII.control },
  card: { borderRadius: CYBER_RADII.card, borderWidth: 1, padding: 14, gap: 10 },
  sectionTitle: { fontSize: 14, fontFamily: CYBER_FONTS.headingBold, letterSpacing: 0.4 },
  remCard: { borderRadius: CYBER_RADII.card, borderWidth: 1, padding: 14, gap: 10 },
  remTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  expandedBox: { borderTopWidth: 1, paddingTop: 8, gap: 3 },
  badge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: CYBER_RADII.sharp },
  actionsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  actBtn: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: CYBER_RADII.control },
  emptyBox: { borderRadius: CYBER_RADII.card, borderWidth: 1, padding: 26, alignItems: 'center', gap: 8 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  testBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: CYBER_RADII.control,
  },
  timeChip: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: CYBER_RADII.control },
  numInput: { borderRadius: CYBER_RADII.control, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14, fontFamily: CYBER_FONTS.body },
  addTagBtn: { paddingHorizontal: 14, paddingVertical: 10, justifyContent: 'center', borderRadius: CYBER_RADII.control },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(8,8,8,0.82)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  dialog: { width: '100%', maxWidth: 340, borderRadius: CYBER_RADII.card, borderWidth: 1, padding: 18, gap: 10 },
  snoozeOption: { paddingVertical: 12, paddingHorizontal: 14, borderRadius: CYBER_RADII.control },
});
