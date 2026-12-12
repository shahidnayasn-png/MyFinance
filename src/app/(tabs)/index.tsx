import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  AnimatedCurrencyText,
  AnimatedProgressBar,
  CashlyPressable,
  CashlyTabSlide,
  StaggerSection,
} from '@/components/CashlyMotion';
import { TransactionModal } from '@/components/TransactionModal';
import { TransactionRow } from '@/components/TransactionRow';
import {
  CYBER_FONTS,
  CYBER_RADII,
  normalizeCyberColor,
} from '@/constants/financeTheme';
import { usePalette } from '@/hooks/usePalette';
import { isReminderOverdue } from '@/services/reminderEngine';
import { useFinanceStore } from '@/store/useFinanceStore';
import { Transaction, TransactionType } from '@/types/finance';
import { formatCurrency, formatMonthLabel, getMonthKey } from '@/utils/format';
import { computeCategoryNetSpend, summarizeTransactions } from '@/utils/transactionMetrics';

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function HomeScreen() {
  const palette = usePalette();
  const router = useRouter();

  const accounts = useFinanceStore((s) => s.accounts);
  const categories = useFinanceStore((s) => s.categories);
  const transactions = useFinanceStore((s) => s.transactions);
  const budgets = useFinanceStore((s) => s.budgets);
  const reminders = useFinanceStore((s) => s.reminders);
  const notificationLogs = useFinanceStore((s) => s.notificationLogs);
  const settings = useFinanceStore((s) => s.settings);
  const detectedTransactions = useFinanceStore((s) => s.detectedTransactions);
  const lockApp = useFinanceStore((s) => s.lockApp);
  const completeReminder = useFinanceStore((s) => s.completeReminder);

  const [modalVisible, setModalVisible] = useState(false);
  const [modalType, setModalType] = useState<TransactionType>('expense');
  const [smartFocus, setSmartFocus] = useState(false);
  const [editingTxn, setEditingTxn] = useState<Transaction | null>(null);

  const currentMonth = getMonthKey();
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const hasUnreadAlerts = useMemo(
    () =>
      notificationLogs.some((l) => l.status === 'unread') ||
      reminders.some((r) => isReminderOverdue(r)),
    [notificationLogs, reminders]
  );

  const netWorth = useMemo(() => accounts.reduce((s, a) => s + a.balance, 0), [accounts]);

  const { monthIncome, monthExpense, todayExpense, topCategory } = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const monthTxns = transactions.filter((t) => t.date.startsWith(currentMonth));
    const monthSummary = summarizeTransactions(monthTxns);
    const todaySummary = summarizeTransactions(
      transactions.filter((t) => t.date === todayStr)
    );
    const catSpend = computeCategoryNetSpend(monthTxns);
    const sorted = Array.from(catSpend.entries()).sort((a, b) => b[1] - a[1]);
    const topEntry = sorted[0];
    return {
      monthIncome: monthSummary.income,
      monthExpense: monthSummary.expense,
      todayExpense: todaySummary.expense,
      topCategory: topEntry
        ? {
            name: catMap.get(topEntry[0])?.name || 'Expense',
            amount: topEntry[1],
          }
        : null,
    };
  }, [transactions, currentMonth, catMap]);

  const budgetSummary = useMemo(() => {
    const monthBudgets = budgets.filter((b) => b.month === currentMonth);
    const spentMap = computeCategoryNetSpend(
      transactions.filter((t) => t.date.startsWith(currentMonth))
    );
    return monthBudgets.map((b) => {
      const spent = spentMap.get(b.categoryId) || 0;
      const pct = b.limitAmount > 0 ? Math.min(1.5, spent / b.limitAmount) : 0;
      return {
        ...b,
        spent,
        pct,
        category: catMap.get(b.categoryId),
      };
    });
  }, [budgets, transactions, currentMonth, catMap]);

  const upcomingReminders = useMemo(() => {
    const now = new Date();
    return reminders
      .filter((r) => r.status !== 'completed' && r.status !== 'paid' && r.status !== 'dismissed')
      .sort((a, b) => {
        const ao = isReminderOverdue(a, now) ? 0 : 1;
        const bo = isReminderOverdue(b, now) ? 0 : 1;
        if (ao !== bo) return ao - bo;
        return `${a.dueDate} ${a.dueTime}`.localeCompare(`${b.dueDate} ${b.dueTime}`);
      })
      .slice(0, 3);
  }, [reminders]);

  const openQuickAdd = (type: TransactionType, smart = false) => {
    setEditingTxn(null);
    setModalType(type);
    setSmartFocus(smart);
    setModalVisible(true);
  };

  const spendRatioPct =
    monthIncome > 0
      ? Math.min(100, Math.round((monthExpense / monthIncome) * 100))
      : monthExpense > 0
      ? 100
      : 0;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]} edges={['top']}>
      <CashlyTabSlide tabIndex={0}>
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          {/* Spotify-Inspired Top Header with Exact Cashly Logo */}
          <StaggerSection index={0}>
            <View style={styles.topBar}>
              <View style={styles.brandRow}>
                <View style={[styles.logoBox, { borderColor: palette.border }]}>
                  <Image
                    source={require('../../../assets/cashly-logo.png')}
                    style={styles.logoImg}
                    contentFit="contain"
                  />
                </View>
                <View>
                  <Text style={[styles.brandName, { color: palette.text }]}>CASHLY</Text>
                  <Text style={[styles.greetingText, { color: palette.textMuted }]}>
                    {getGreeting()} • {formatMonthLabel(currentMonth)}
                  </Text>
                </View>
              </View>

              <View style={styles.topIcons}>
                {settings.pinEnabled && (
                  <CashlyPressable
                    onPress={lockApp}
                    style={[
                      styles.iconSquare,
                      { backgroundColor: palette.surface, borderColor: palette.border },
                    ]}
                  >
                    <Ionicons name="lock-closed-outline" size={18} color={palette.primary} />
                  </CashlyPressable>
                )}
                <CashlyPressable
                  onPress={() => router.push('/(tabs)/reminders' as any)}
                  style={[
                    styles.iconSquare,
                    { backgroundColor: palette.surface, borderColor: palette.border },
                  ]}
                >
                  <Ionicons name="notifications-outline" size={18} color={palette.text} />
                  {hasUnreadAlerts && (
                    <View style={[styles.unreadDot, { backgroundColor: palette.expense }]} />
                  )}
                </CashlyPressable>
                <CashlyPressable
                  onPress={() => router.push('/(tabs)/settings' as any)}
                  style={[
                    styles.iconSquare,
                    { backgroundColor: palette.surface, borderColor: palette.border },
                  ]}
                >
                  <Ionicons name="settings-outline" size={18} color={palette.text} />
                </CashlyPressable>
              </View>
            </View>
          </StaggerSection>

          {/* Spotify-Style 2x2 Quick Action Grid */}
          <StaggerSection index={1}>
            <View style={styles.quickGrid}>
              <CashlyPressable
                haptic
                onPress={() => openQuickAdd('expense', false)}
                style={[
                  styles.quickTile,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <View style={[styles.quickSquare, { backgroundColor: palette.expenseSoft }]}>
                  <Ionicons name="remove" size={18} color={palette.expense} />
                </View>
                <Text style={[styles.quickTileText, { color: palette.text }]} numberOfLines={1}>
                  Add Expense
                </Text>
              </CashlyPressable>

              <CashlyPressable
                haptic
                onPress={() => openQuickAdd('income', false)}
                style={[
                  styles.quickTile,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <View style={[styles.quickSquare, { backgroundColor: palette.incomeSoft }]}>
                  <Ionicons name="add" size={18} color={palette.income} />
                </View>
                <Text style={[styles.quickTileText, { color: palette.text }]} numberOfLines={1}>
                  Add Income
                </Text>
              </CashlyPressable>

              <CashlyPressable
                haptic
                onPress={() => openQuickAdd('transfer', false)}
                style={[
                  styles.quickTile,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <View style={[styles.quickSquare, { backgroundColor: palette.surfaceMuted }]}>
                  <Ionicons name="swap-horizontal" size={17} color={palette.text} />
                </View>
                <Text style={[styles.quickTileText, { color: palette.text }]} numberOfLines={1}>
                  Transfer
                </Text>
              </CashlyPressable>

              <CashlyPressable
                haptic
                onPress={() => openQuickAdd('expense', true)}
                style={[
                  styles.quickTile,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <View style={[styles.quickSquare, { backgroundColor: palette.primarySoft }]}>
                  <Ionicons name="mic" size={17} color={palette.primary} />
                </View>
                <Text style={[styles.quickTileText, { color: palette.text }]} numberOfLines={1}>
                  Voice / Smart
                </Text>
              </CashlyPressable>
            </View>
          </StaggerSection>

          {/* Total Balance Card */}
          <StaggerSection index={2}>
            <View
              style={[
                styles.heroCard,
                {
                  backgroundColor: '#080808',
                  borderColor: palette.mode === 'dark' ? 'rgba(57,255,20,0.45)' : '#080808',
                },
              ]}
            >
              <View style={styles.heroTop}>
                <Text style={styles.heroLabel}>TOTAL BALANCE</Text>
                <View style={[styles.todayBox, { borderColor: palette.primary }]}>
                  <Text style={styles.todayText}>
                    TODAY OUT: {formatCurrency(todayExpense, settings.currencySymbol)}
                  </Text>
                </View>
              </View>

              <AnimatedCurrencyText
                value={netWorth}
                formatter={(v) => formatCurrency(Math.round(v), settings.currencySymbol)}
                style={styles.heroBalance}
                numberOfLines={1}
              />

              <View style={styles.heroMetrics}>
                <View style={styles.heroMetricItem}>
                  <View style={styles.metricTitleRow}>
                    <Ionicons name="arrow-down" size={13} color={palette.income} />
                    <Text style={styles.heroMetricLabel}>INCOME</Text>
                  </View>
                  <AnimatedCurrencyText
                    value={monthIncome}
                    formatter={(v) => formatCurrency(Math.round(v), settings.currencySymbol)}
                    style={[styles.heroMetricVal, { color: palette.income }]}
                    numberOfLines={1}
                  />
                </View>

                <View style={styles.heroDivider} />

                <View style={styles.heroMetricItem}>
                  <View style={styles.metricTitleRow}>
                    <Ionicons name="arrow-up" size={13} color={palette.expense} />
                    <Text style={styles.heroMetricLabel}>EXPENSE</Text>
                  </View>
                  <AnimatedCurrencyText
                    value={monthExpense}
                    formatter={(v) => formatCurrency(Math.round(v), settings.currencySymbol)}
                    style={[styles.heroMetricVal, { color: palette.expense }]}
                    numberOfLines={1}
                  />
                </View>

                <View style={styles.heroDivider} />

                <View style={styles.heroMetricItem}>
                  <View style={styles.metricTitleRow}>
                    <Ionicons name="pulse" size={13} color="#FFFFFF" />
                    <Text style={styles.heroMetricLabel}>NET FLOW</Text>
                  </View>
                  <AnimatedCurrencyText
                    value={monthIncome - monthExpense}
                    formatter={(v) => formatCurrency(Math.round(v), settings.currencySymbol, true)}
                    style={[
                      styles.heroMetricVal,
                      { color: monthIncome - monthExpense >= 0 ? palette.income : palette.expense },
                    ]}
                    numberOfLines={1}
                  />
                </View>
              </View>
            </View>
          </StaggerSection>

          {/* Pending Bank SMS Alert Banner */}
          {detectedTransactions.length > 0 && (
            <CashlyPressable
              onPress={() => router.push('/detected-transactions')}
              style={[
                styles.alertCard,
                { backgroundColor: palette.expenseSoft, borderColor: palette.expense },
              ]}
            >
              <View
                style={[
                  styles.alertIcon,
                  { backgroundColor: palette.surface, borderColor: palette.expense },
                ]}
              >
                <Ionicons name="chatbox-ellipses" size={18} color={palette.expense} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.alertTitle, { color: palette.text }]}>
                  {detectedTransactions.length} Bank SMS Pending Review
                </Text>
                <Text style={{ color: palette.textSecondary, fontSize: 12, fontFamily: CYBER_FONTS.body }}>
                  Tap to confirm, edit, or ignore before updating balances.
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={palette.expense} />
            </CashlyPressable>
          )}

          {/* Spotify Horizontal Shelf: Accounts */}
          <StaggerSection index={3}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>Your Accounts</Text>
              <Pressable onPress={() => router.push('/accounts')}>
                <Text style={[styles.seeAll, { color: palette.primary }]}>Manage</Text>
              </Pressable>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.accountsShelf}
            >
              {accounts.map((acc) => {
                const accColor = normalizeCyberColor(
                  acc.color,
                  acc.balance >= 0 ? 'income' : 'expense'
                );
                const iconColor =
                  accColor === '#FFFFFF' && palette.mode === 'light' ? '#080808' : accColor;
                return (
                  <CashlyPressable
                    key={acc.id}
                    onPress={() => router.push('/accounts')}
                    style={[
                      styles.accCard,
                      { backgroundColor: palette.surface, borderColor: palette.border },
                    ]}
                  >
                    <View
                      style={[
                        styles.accIcon,
                        {
                          backgroundColor:
                            iconColor === palette.income
                              ? palette.incomeSoft
                              : iconColor === palette.expense
                              ? palette.expenseSoft
                              : palette.surfaceMuted,
                          borderColor: palette.border,
                        },
                      ]}
                    >
                      <Ionicons name={acc.icon as any} size={17} color={iconColor} />
                    </View>
                    <Text style={[styles.accName, { color: palette.textSecondary }]} numberOfLines={1}>
                      {acc.name}
                    </Text>
                    <Text
                      style={[
                        styles.accBalance,
                        { color: acc.balance < 0 ? palette.expense : palette.text },
                      ]}
                      numberOfLines={1}
                    >
                      {formatCurrency(acc.balance, settings.currencySymbol)}
                    </Text>
                  </CashlyPressable>
                );
              })}
            </ScrollView>
          </StaggerSection>

          {/* Monthly Spending Overview & Mini Expense Analytics */}
          <StaggerSection index={4}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>
                Monthly Spending Overview
              </Text>
              <Pressable onPress={() => router.push('/(tabs)/analytics')}>
                <Text style={[styles.seeAll, { color: palette.primary }]}>Statistics</Text>
              </Pressable>
            </View>
            <View
              style={[
                styles.panel,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={{ color: palette.textSecondary, fontSize: 12, fontFamily: CYBER_FONTS.bodySemi }}>
                  Income vs Expense Utilization
                </Text>
                <Text
                  style={{
                    color: spendRatioPct >= 90 ? palette.expense : palette.primary,
                    fontSize: 12,
                    fontFamily: CYBER_FONTS.headingBold,
                  }}
                >
                  {spendRatioPct}%
                </Text>
              </View>
              <AnimatedProgressBar
                percent={spendRatioPct}
                trackColor={palette.surfaceMuted}
                fillColor={spendRatioPct >= 90 ? palette.expense : palette.primary}
                height={7}
              />
              <View style={styles.analyticsMiniRow}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: palette.textMuted, fontSize: 11, fontFamily: CYBER_FONTS.body }}>
                    Top Spend Category
                  </Text>
                  <Text style={{ color: palette.text, fontSize: 13.5, fontFamily: CYBER_FONTS.bodyBold }}>
                    {topCategory ? topCategory.name : 'No spend recorded'}
                  </Text>
                </View>
                <Text
                  style={{
                    color: topCategory ? palette.expense : palette.textMuted,
                    fontSize: 14,
                    fontFamily: CYBER_FONTS.headingBold,
                  }}
                >
                  {topCategory ? formatCurrency(topCategory.amount, settings.currencySymbol) : '—'}
                </Text>
              </View>

              {budgetSummary.length > 0 && (
                <View style={[styles.budgetSubList, { borderTopColor: palette.border }]}>
                  <View style={styles.rowBetween}>
                    <Text style={{ color: palette.text, fontSize: 12.5, fontFamily: CYBER_FONTS.bodyBold }}>
                      Active Budgets ({budgetSummary.length})
                    </Text>
                    <Pressable onPress={() => router.push('/budgets')}>
                      <Text style={{ color: palette.primary, fontSize: 11.5, fontFamily: CYBER_FONTS.heading }}>
                        Manage
                      </Text>
                    </Pressable>
                  </View>
                  {budgetSummary.slice(0, 2).map((b) => {
                    const pct = Math.min(100, Math.round(b.pct * 100));
                    const barColor =
                      b.pct >= 1 || b.pct >= b.alertThreshold ? palette.expense : palette.income;
                    return (
                      <View key={b.id} style={{ gap: 5 }}>
                        <View style={styles.rowBetween}>
                          <Text style={{ color: palette.textSecondary, fontSize: 12, fontFamily: CYBER_FONTS.bodySemi }}>
                            {b.category?.name || 'Category'}
                          </Text>
                          <Text style={{ color: palette.textMuted, fontSize: 11.5, fontFamily: CYBER_FONTS.body }}>
                            {formatCurrency(b.spent, settings.currencySymbol, true)} /{' '}
                            {formatCurrency(b.limitAmount, settings.currencySymbol, true)}
                          </Text>
                        </View>
                        <AnimatedProgressBar
                          percent={pct}
                          trackColor={palette.surfaceMuted}
                          fillColor={barColor}
                          height={5}
                        />
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          </StaggerSection>

          {/* Upcoming Reminders */}
          <StaggerSection index={5}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>Upcoming Reminders</Text>
              <Pressable onPress={() => router.push('/(tabs)/reminders' as any)}>
                <Text style={[styles.seeAll, { color: palette.primary }]}>See all</Text>
              </Pressable>
            </View>
            <View style={{ gap: 8 }}>
              {upcomingReminders.map((rem) => {
                const overdue = isReminderOverdue(rem);
                return (
                  <View
                    key={rem.id}
                    style={[
                      styles.remRow,
                      {
                        backgroundColor: palette.surface,
                        borderColor: overdue ? palette.expense : palette.border,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.remIconBox,
                        {
                          backgroundColor: overdue ? palette.expenseSoft : palette.primarySoft,
                          borderColor: overdue ? palette.expense : palette.primary,
                        },
                      ]}
                    >
                      <Ionicons
                        name={overdue ? 'alert' : 'alarm-outline'}
                        size={16}
                        color={overdue ? palette.expense : palette.primary}
                      />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={{ color: palette.text, fontSize: 13.5, fontFamily: CYBER_FONTS.bodyBold }} numberOfLines={1}>
                        {rem.title}
                      </Text>
                      <Text
                        style={{
                          color: overdue ? palette.expense : palette.textMuted,
                          fontSize: 11.5,
                          fontFamily: CYBER_FONTS.body,
                        }}
                      >
                        {overdue ? 'OVERDUE • ' : ''}
                        {rem.dueDate} at {rem.dueTime}
                        {rem.amount ? ` • ${formatCurrency(rem.amount, settings.currencySymbol)}` : ''}
                      </Text>
                    </View>
                    <CashlyPressable
                      haptic
                      onPress={() => completeReminder(rem.id, rem.kind === 'bill', false)}
                      style={[
                        styles.doneMiniBtn,
                        { backgroundColor: palette.primarySoft, borderColor: palette.primary },
                      ]}
                    >
                      <Ionicons name="checkmark" size={15} color={palette.primary} />
                    </CashlyPressable>
                  </View>
                );
              })}
              {upcomingReminders.length === 0 && (
                <CashlyPressable
                  onPress={() => router.push('/(tabs)/reminders' as any)}
                  style={[
                    styles.emptyCard,
                    { backgroundColor: palette.surface, borderColor: palette.border },
                  ]}
                >
                  <Text style={{ color: palette.textMuted, fontSize: 12.5, fontFamily: CYBER_FONTS.body }}>
                    No upcoming reminders. Tap to schedule a custom or bill reminder.
                  </Text>
                </CashlyPressable>
              )}
            </View>
          </StaggerSection>

          {/* Recent Transactions */}
          <StaggerSection index={6}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>Recent Transactions</Text>
              <Pressable onPress={() => router.push('/(tabs)/transactions')}>
                <Text style={[styles.seeAll, { color: palette.primary }]}>See all</Text>
              </Pressable>
            </View>
            <View style={{ gap: 8 }}>
              {transactions.slice(0, 4).map((t) => (
                <TransactionRow
                  key={t.id}
                  transaction={t}
                  category={catMap.get(t.categoryId)}
                  account={accMap.get(t.accountId)}
                  toAccount={t.toAccountId ? accMap.get(t.toAccountId) : undefined}
                  currencySymbol={settings.currencySymbol}
                  palette={palette}
                  onPress={() => {
                    setEditingTxn(t);
                    setModalVisible(true);
                  }}
                />
              ))}
              {transactions.length === 0 && (
                <View
                  style={[
                    styles.emptyCard,
                    { backgroundColor: palette.surface, borderColor: palette.border },
                  ]}
                >
                  <Text style={{ color: palette.textMuted, fontSize: 13, fontFamily: CYBER_FONTS.body }}>
                    No transactions yet. Tap Add Expense or Add Income above to start.
                  </Text>
                </View>
              )}
            </View>
          </StaggerSection>

          <View style={{ height: 24 }} />
        </ScrollView>
      </CashlyTabSlide>

      <TransactionModal
        visible={modalVisible}
        initialType={modalType}
        editingTransaction={editingTxn}
        focusSmartEntry={smartFocus}
        onClose={() => {
          setModalVisible(false);
          setEditingTxn(null);
          setSmartFocus(false);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, gap: 16 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logoBox: {
    width: 36,
    height: 36,
    borderRadius: CYBER_RADII.control,
    borderWidth: 1,
    backgroundColor: '#080808',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logoImg: { width: 32, height: 32 },
  brandName: {
    fontSize: 18,
    fontFamily: CYBER_FONTS.headingExtra,
    letterSpacing: 1.2,
  },
  greetingText: {
    fontSize: 11.5,
    fontFamily: CYBER_FONTS.bodyMedium,
  },
  topIcons: { flexDirection: 'row', gap: 8 },
  iconSquare: {
    width: 38,
    height: 38,
    borderRadius: CYBER_RADII.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadDot: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 7,
    height: 7,
    borderRadius: 1,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  quickTile: {
    width: '48.8%',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: CYBER_RADII.control,
    borderWidth: 1,
    padding: 8,
    gap: 10,
  },
  quickSquare: {
    width: 32,
    height: 32,
    borderRadius: CYBER_RADII.sharp,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickTileText: {
    flex: 1,
    fontSize: 12.5,
    fontFamily: CYBER_FONTS.bodyBold,
  },
  heroCard: {
    borderRadius: CYBER_RADII.card,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  heroLabel: {
    color: 'rgba(255,255,255,0.68)',
    fontSize: 10.5,
    fontFamily: CYBER_FONTS.heading,
    letterSpacing: 0.9,
  },
  todayBox: {
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: CYBER_RADII.sharp,
    backgroundColor: 'rgba(57,255,20,0.08)',
  },
  todayText: { color: '#FFFFFF', fontSize: 9.5, fontFamily: CYBER_FONTS.heading },
  heroBalance: {
    color: '#FFFFFF',
    fontSize: 30,
    fontFamily: CYBER_FONTS.headingExtra,
    letterSpacing: 0.4,
  },
  heroMetrics: {
    flexDirection: 'row',
    alignItems: 'center',
    borderColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderRadius: CYBER_RADII.control,
    paddingVertical: 10,
    paddingHorizontal: 6,
  },
  heroMetricItem: { flex: 1, alignItems: 'center', gap: 4 },
  metricTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  heroMetricLabel: {
    color: 'rgba(255,255,255,0.65)',
    fontSize: 9,
    fontFamily: CYBER_FONTS.heading,
    letterSpacing: 0.5,
  },
  heroMetricVal: { fontSize: 12, fontFamily: CYBER_FONTS.headingBold },
  heroDivider: { width: 1, height: 26, backgroundColor: 'rgba(255,255,255,0.16)' },
  alertCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: CYBER_RADII.card,
    borderWidth: 1,
    gap: 12,
  },
  alertIcon: {
    width: 38,
    height: 38,
    borderRadius: CYBER_RADII.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertTitle: { fontSize: 13.5, fontFamily: CYBER_FONTS.bodyBold },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 15,
    fontFamily: CYBER_FONTS.headingBold,
    letterSpacing: 0.4,
  },
  seeAll: {
    fontSize: 11.5,
    fontFamily: CYBER_FONTS.heading,
  },
  accountsShelf: { gap: 10, paddingRight: 4 },
  accCard: {
    width: 146,
    borderRadius: CYBER_RADII.card,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  accIcon: {
    width: 34,
    height: 34,
    borderRadius: CYBER_RADII.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accName: { fontSize: 12, fontFamily: CYBER_FONTS.bodyMedium },
  accBalance: { fontSize: 14.5, fontFamily: CYBER_FONTS.headingBold },
  panel: {
    borderRadius: CYBER_RADII.card,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  analyticsMiniRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 2,
  },
  budgetSubList: {
    borderTopWidth: 1,
    paddingTop: 10,
    gap: 8,
  },
  remRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: CYBER_RADII.card,
    borderWidth: 1,
    gap: 10,
  },
  remIconBox: {
    width: 34,
    height: 34,
    borderRadius: CYBER_RADII.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneMiniBtn: {
    width: 32,
    height: 32,
    borderRadius: CYBER_RADII.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCard: {
    borderRadius: CYBER_RADII.card,
    borderWidth: 1,
    padding: 16,
    alignItems: 'center',
  },
});
