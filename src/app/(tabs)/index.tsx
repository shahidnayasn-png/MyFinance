import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TransactionModal } from '@/components/TransactionModal';
import { TransactionRow } from '@/components/TransactionRow';
import { usePalette } from '@/hooks/usePalette';
import { generateOfflineInsights } from '@/services/assistant';
import { useFinanceStore } from '@/store/useFinanceStore';
import { Transaction, TransactionType } from '@/types/finance';
import { formatCurrency, formatMonthLabel, getMonthKey } from '@/utils/format';
import { computeCategoryNetSpend, summarizeTransactions } from '@/utils/transactionMetrics';
import { isReminderOverdue } from '@/services/reminderEngine';

export default function DashboardScreen() {
  const palette = usePalette();
  const router = useRouter();

  const accounts = useFinanceStore((s) => s.accounts);
  const categories = useFinanceStore((s) => s.categories);
  const transactions = useFinanceStore((s) => s.transactions);
  const budgets = useFinanceStore((s) => s.budgets);
  const goals = useFinanceStore((s) => s.goals);
  const recurringRules = useFinanceStore((s) => s.recurringRules);
  const loans = useFinanceStore((s) => s.loans);
  const settings = useFinanceStore((s) => s.settings);
  const detectedTransactions = useFinanceStore((s) => s.detectedTransactions);
  const reminders = useFinanceStore((s) => s.reminders);
  const notificationLogs = useFinanceStore((s) => s.notificationLogs);
  const lockApp = useFinanceStore((s) => s.lockApp);
  const hasUnreadAlerts = useMemo(
    () =>
      notificationLogs.some((l) => l.status === 'unread') ||
      reminders.some((r) => isReminderOverdue(r)),
    [notificationLogs, reminders]
  );

  const [modalVisible, setModalVisible] = useState(false);
  const [modalType, setModalType] = useState<TransactionType>('expense');
  const [smartFocus, setSmartFocus] = useState(false);
  const [editingTxn, setEditingTxn] = useState<Transaction | null>(null);

  const currentMonth = getMonthKey();
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const netWorth = useMemo(() => accounts.reduce((s, a) => s + a.balance, 0), [accounts]);

  const { monthIncome, monthExpense, todayExpense } = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const monthSummary = summarizeTransactions(
      transactions.filter((t) => t.date.startsWith(currentMonth))
    );
    const todaySummary = summarizeTransactions(
      transactions.filter((t) => t.date === todayStr)
    );
    return {
      monthIncome: monthSummary.income,
      monthExpense: monthSummary.expense,
      todayExpense: todaySummary.expense,
    };
  }, [transactions, currentMonth]);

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

  const assistantPreview = useMemo(
    () =>
      generateOfflineInsights({
        accounts,
        categories,
        transactions,
        budgets,
        goals,
        recurringRules,
        loans,
        currencySymbol: settings.currencySymbol,
      }),
    [accounts, categories, transactions, budgets, goals, recurringRules, loans, settings.currencySymbol]
  );

  const openQuickAdd = (type: TransactionType, smart = false) => {
    setEditingTxn(null);
    setModalType(type);
    setSmartFocus(smart);
    setModalVisible(true);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Top Bar */}
        <View style={styles.topBar}>
          <View>
            <Text style={[styles.appName, { color: palette.text }]}>MyFinance</Text>
            <Text style={{ color: palette.textMuted, fontSize: 12, fontWeight: '600' }}>
              {formatMonthLabel(currentMonth)} • Offline Vault
            </Text>
          </View>
          <View style={styles.topIcons}>
            {settings.pinEnabled && (
              <Pressable
                onPress={lockApp}
                style={[styles.iconCircle, { backgroundColor: palette.surface, borderColor: palette.border }]}
              >
                <Ionicons name="lock-closed-outline" size={19} color={palette.text} />
              </Pressable>
            )}
            <Pressable
              onPress={() => router.push('/notifications')}
              style={[styles.iconCircle, { backgroundColor: palette.surface, borderColor: palette.border }]}
            >
              <Ionicons name="notifications-outline" size={19} color={palette.text} />
              {hasUnreadAlerts && (
                <View
                  style={{
                    position: 'absolute',
                    top: 7,
                    right: 7,
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: palette.expense,
                  }}
                />
              )}
            </Pressable>
            <Pressable
              onPress={() => router.push('/settings')}
              style={[styles.iconCircle, { backgroundColor: palette.surface, borderColor: palette.border }]}
            >
              <Ionicons name="settings-outline" size={19} color={palette.text} />
            </Pressable>
          </View>
        </View>

        {/* Hero Net Worth Card */}
        <LinearGradient
          colors={[palette.heroStart, palette.heroEnd]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroCard}
        >
          <View style={styles.heroTop}>
            <Text style={styles.heroLabel}>Total Net Worth</Text>
            <View style={styles.todayPill}>
              <Text style={styles.todayPillText}>
                Today: {formatCurrency(todayExpense, settings.currencySymbol)}
              </Text>
            </View>
          </View>
          <Text style={styles.heroBalance}>
            {formatCurrency(netWorth, settings.currencySymbol)}
          </Text>

          <View style={styles.heroMetrics}>
            <View style={styles.heroMetricItem}>
              <View style={styles.metricTitleRow}>
                <Ionicons name="arrow-down-circle" size={16} color="#34D399" />
                <Text style={styles.heroMetricLabel}>Income</Text>
              </View>
              <Text style={styles.heroMetricVal}>
                {formatCurrency(monthIncome, settings.currencySymbol)}
              </Text>
            </View>
            <View style={styles.heroDivider} />
            <View style={styles.heroMetricItem}>
              <View style={styles.metricTitleRow}>
                <Ionicons name="arrow-up-circle" size={16} color="#FCA5A5" />
                <Text style={styles.heroMetricLabel}>Expense</Text>
              </View>
              <Text style={styles.heroMetricVal}>
                {formatCurrency(monthExpense, settings.currencySymbol)}
              </Text>
            </View>
            <View style={styles.heroDivider} />
            <View style={styles.heroMetricItem}>
              <View style={styles.metricTitleRow}>
                <Ionicons name="pulse" size={16} color="#93C5FD" />
                <Text style={styles.heroMetricLabel}>Net Flow</Text>
              </View>
              <Text style={styles.heroMetricVal}>
                {formatCurrency(monthIncome - monthExpense, settings.currencySymbol, true)}
              </Text>
            </View>
          </View>
        </LinearGradient>

        {/* Quick Actions */}
        <View style={styles.quickRow}>
          <Pressable
            onPress={() => openQuickAdd('expense', false)}
            style={[styles.quickBtn, { backgroundColor: palette.expenseSoft }]}
          >
            <Ionicons name="remove-circle" size={22} color={palette.expense} />
            <Text style={[styles.quickText, { color: palette.expense }]}>Expense</Text>
          </Pressable>
          <Pressable
            onPress={() => openQuickAdd('income', false)}
            style={[styles.quickBtn, { backgroundColor: palette.incomeSoft }]}
          >
            <Ionicons name="add-circle" size={22} color={palette.income} />
            <Text style={[styles.quickText, { color: palette.income }]}>Income</Text>
          </Pressable>
          <Pressable
            onPress={() => openQuickAdd('transfer', false)}
            style={[styles.quickBtn, { backgroundColor: palette.transferSoft }]}
          >
            <Ionicons name="swap-horizontal" size={22} color={palette.transfer} />
            <Text style={[styles.quickText, { color: palette.transfer }]}>Transfer</Text>
          </Pressable>
          <Pressable
            onPress={() => openQuickAdd('expense', true)}
            style={[styles.quickBtn, { backgroundColor: palette.primarySoft }]}
          >
            <Ionicons name="mic" size={22} color={palette.primary} />
            <Text style={[styles.quickText, { color: palette.primary }]}>Smart/Voice</Text>
          </Pressable>
        </View>

        {/* Accounts Strip */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>Accounts</Text>
          <Pressable onPress={() => router.push('/accounts')}>
            <Text style={{ color: palette.primary, fontWeight: '700', fontSize: 13 }}>Manage</Text>
          </Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.accountsRow}>
          {accounts.map((acc) => (
            <Pressable
              key={acc.id}
              onPress={() => router.push('/accounts')}
              style={[
                styles.accCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <View style={[styles.accIcon, { backgroundColor: `${acc.color}20` }]}>
                <Ionicons name={acc.icon as any} size={18} color={acc.color} />
              </View>
              <Text style={[styles.accName, { color: palette.textSecondary }]} numberOfLines={1}>
                {acc.name}
              </Text>
              <Text
                style={[
                  styles.accBalance,
                  { color: acc.balance < 0 ? palette.expense : palette.text },
                ]}
              >
                {formatCurrency(acc.balance, settings.currencySymbol)}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* Pending Bank SMS Review Banner (only shown when pending items exist) */}
        {detectedTransactions.length > 0 && (
          <Pressable
            onPress={() => router.push('/detected-transactions')}
            style={[
              styles.insightCard,
              { backgroundColor: palette.warningSoft, borderColor: palette.warning },
            ]}
          >
            <View style={[styles.scoreBadge, { backgroundColor: palette.surface }]}>
              <Ionicons name="chatbox-ellipses" size={20} color={palette.warning} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.insightTitle, { color: palette.text }]}>
                {detectedTransactions.length} Detected Bank SMS Pending Review
              </Text>
              <Text style={{ color: palette.textSecondary, fontSize: 12 }}>
                Tap to review, edit category, or confirm before adding to totals.
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={palette.warning} />
          </Pressable>
        )}

        {/* Offline Insight Banner */}
        <Pressable
          onPress={() => router.push('/(tabs)/analytics')}
          style={[
            styles.insightCard,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={[styles.scoreBadge, { backgroundColor: palette.primarySoft }]}>
            <Text style={{ color: palette.primary, fontWeight: '900', fontSize: 16 }}>
              {assistantPreview.healthScore}
            </Text>
            <Text style={{ color: palette.primary, fontSize: 9, fontWeight: '700' }}>SCORE</Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.insightTitle, { color: palette.text }]}>
              Offline Assistant • {assistantPreview.healthLabel}
            </Text>
            <Text style={{ color: palette.textSecondary, fontSize: 12 }} numberOfLines={2}>
              {assistantPreview.insights[0]?.body ||
                'Tap to explore spending analytics and ask offline financial questions.'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
        </Pressable>

        {/* Monthly Budgets Preview */}
        {budgetSummary.length > 0 && (
          <View style={[styles.cardBlock, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <View style={styles.sectionHeaderInline}>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>Monthly Budgets</Text>
              <Pressable onPress={() => router.push('/budgets')}>
                <Text style={{ color: palette.primary, fontWeight: '700', fontSize: 13 }}>See all</Text>
              </Pressable>
            </View>
            {budgetSummary.slice(0, 3).map((b) => {
              const barColor =
                b.pct >= 1 ? palette.expense : b.pct >= b.alertThreshold ? palette.warning : palette.income;
              return (
                <View key={b.id} style={styles.budgetItem}>
                  <View style={styles.budgetLabelRow}>
                    <Text style={{ color: palette.text, fontWeight: '700', fontSize: 13 }}>
                      {b.category?.name || 'Category'}
                    </Text>
                    <Text style={{ color: palette.textSecondary, fontSize: 12, fontWeight: '600' }}>
                      {formatCurrency(b.spent, settings.currencySymbol, true)} /{' '}
                      {formatCurrency(b.limitAmount, settings.currencySymbol, true)}
                    </Text>
                  </View>
                  <View style={[styles.progressTrack, { backgroundColor: palette.surfaceMuted }]}>
                    <View
                      style={[
                        styles.progressFill,
                        {
                          width: `${Math.min(100, Math.round(b.pct * 100))}%`,
                          backgroundColor: barColor,
                        },
                      ]}
                    />
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {/* Recent Transactions */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>Recent Transactions</Text>
          <Pressable onPress={() => router.push('/(tabs)/transactions')}>
            <Text style={{ color: palette.primary, fontWeight: '700', fontSize: 13 }}>See all</Text>
          </Pressable>
        </View>
        <View style={{ gap: 10 }}>
          {transactions.slice(0, 5).map((t) => (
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
            <View style={[styles.emptyCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={{ color: palette.textMuted, fontSize: 14 }}>
                No transactions yet. Tap + Expense or + Income above to log your first entry!
              </Text>
            </View>
          )}
        </View>

        <View style={{ height: 24 }} />
      </ScrollView>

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
  scroll: { padding: 16, gap: 14 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  appName: { fontSize: 24, fontWeight: '900', letterSpacing: -0.5 },
  topIcons: { flexDirection: 'row', gap: 8 },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCard: {
    borderRadius: 24,
    padding: 20,
    gap: 12,
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroLabel: { color: '#CBD5E1', fontSize: 13, fontWeight: '600' },
  todayPill: {
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  todayPillText: { color: '#F8FAFC', fontSize: 11, fontWeight: '700' },
  heroBalance: { color: '#FFFFFF', fontSize: 34, fontWeight: '900', letterSpacing: -0.5 },
  heroMetrics: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.09)',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 10,
  },
  heroMetricItem: { flex: 1, alignItems: 'center', gap: 4 },
  metricTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  heroMetricLabel: { color: '#CBD5E1', fontSize: 11, fontWeight: '600' },
  heroMetricVal: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  heroDivider: { width: 1, height: 28, backgroundColor: 'rgba(255,255,255,0.18)' },
  quickRow: { flexDirection: 'row', gap: 8 },
  quickBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 16,
    gap: 4,
  },
  quickText: { fontSize: 11, fontWeight: '800' },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sectionHeaderInline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sectionTitle: { fontSize: 17, fontWeight: '800' },
  accountsRow: { gap: 10, paddingRight: 4 },
  accCard: {
    width: 144,
    borderRadius: 18,
    borderWidth: 1,
    padding: 13,
    gap: 8,
  },
  accIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accName: { fontSize: 12, fontWeight: '600' },
  accBalance: { fontSize: 16, fontWeight: '800' },
  insightCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    gap: 12,
  },
  scoreBadge: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  insightTitle: { fontSize: 14, fontWeight: '800' },
  cardBlock: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  budgetItem: { gap: 6 },
  budgetLabelRow: { flexDirection: 'row', justifyContent: 'space-between' },
  progressTrack: { height: 8, borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 4 },
  emptyCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
  },
});
