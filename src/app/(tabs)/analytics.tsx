import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  AnimatedProgressBar,
  CashlyPressable,
  CashlyTabSlide,
} from '@/components/CashlyMotion';
import { DonutChart, DonutSlice, MonthlyBarChart, TrendLineChart } from '@/components/Charts';
import { CYBER_FONTS, CYBER_RADII } from '@/constants/financeTheme';
import { usePalette } from '@/hooks/usePalette';
import { answerOfflineAssistantQuery, generateOfflineInsights } from '@/services/assistant';
import { speakTextSafely } from '@/services/voiceEntry';
import { useFinanceStore } from '@/store/useFinanceStore';
import { formatCurrency, formatMonthLabel, getMonthKey, shiftMonthKey } from '@/utils/format';
import { computeCategoryNetSpend, summarizeTransactions } from '@/utils/transactionMetrics';

interface ChatMessage {
  id: string;
  role: 'assistant' | 'user';
  text: string;
}

const QUICK_PROMPTS = [
  'Monthly summary',
  'How are my budgets?',
  'Analyze my loans',
  'Savings goals ETA',
  'Upcoming bills',
];

export default function StatisticsScreen() {
  const palette = usePalette();
  const router = useRouter();
  const accounts = useFinanceStore((s) => s.accounts);
  const categories = useFinanceStore((s) => s.categories);
  const transactions = useFinanceStore((s) => s.transactions);
  const budgets = useFinanceStore((s) => s.budgets);
  const goals = useFinanceStore((s) => s.goals);
  const recurringRules = useFinanceStore((s) => s.recurringRules);
  const loans = useFinanceStore((s) => s.loans);
  const currencySymbol = useFinanceStore((s) => s.settings.currencySymbol);

  const [tab, setTab] = useState<'charts' | 'assistant'>('charts');
  const [selectedMonth, setSelectedMonth] = useState(getMonthKey());
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Hi! I analyze your local Cashly SQLite vault 100% offline. Ask me about budgets, categories, loans, savings goals, or upcoming bills.',
    },
  ]);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const monthStats = useMemo(() => {
    const monthTxns = transactions.filter((t) => t.date.startsWith(selectedMonth));
    const summary = summarizeTransactions(monthTxns);
    const income = summary.income;
    const expense = summary.expense;

    const byCat = computeCategoryNetSpend(monthTxns);
    const slices: DonutSlice[] = Array.from(byCat.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([catId, value]) => {
        const cat = catMap.get(catId);
        return {
          id: catId,
          label: cat?.name || 'Other',
          value,
          color: cat?.color || palette.primary,
        };
      });

    // Weekly buckets inside selectedMonth (W1: 1-7, W2: 8-14, W3: 15-21, W4: 22-31)
    const weekBuckets = [
      { label: 'W1', txns: [] as typeof monthTxns },
      { label: 'W2', txns: [] as typeof monthTxns },
      { label: 'W3', txns: [] as typeof monthTxns },
      { label: 'W4', txns: [] as typeof monthTxns },
    ];
    for (const t of monthTxns) {
      const day = Number(t.date.slice(8, 10)) || 1;
      const idx = day <= 7 ? 0 : day <= 14 ? 1 : day <= 21 ? 2 : 3;
      weekBuckets[idx].txns.push(t);
    }
    const weeklyBars = weekBuckets.map((b) => {
      const sum = summarizeTransactions(b.txns);
      return { label: b.label, income: sum.income, expense: sum.expense };
    });

    // Daily trend for selected month (net daily spend)
    const dailyMap = new Map<string, number>();
    for (const t of monthTxns) {
      if (t.isRefund) {
        dailyMap.set(t.date, Math.max(0, (dailyMap.get(t.date) || 0) - t.amount));
      } else if (t.type === 'expense') {
        dailyMap.set(t.date, (dailyMap.get(t.date) || 0) + t.amount);
      }
    }
    const sortedDays = Array.from(dailyMap.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    const trendValues = sortedDays.map((d) => d[1]);
    const trendLabels = sortedDays.map((d, idx) =>
      idx === 0 || idx === sortedDays.length - 1 || idx === Math.floor(sortedDays.length / 2)
        ? d[0].slice(5)
        : ''
    );

    // Budget progress for selected month
    const monthBudgets = budgets
      .filter((b) => b.month === selectedMonth)
      .map((b) => {
        const spent = byCat.get(b.categoryId) || 0;
        const pct = b.limitAmount > 0 ? Math.round((spent / b.limitAmount) * 100) : 0;
        return {
          ...b,
          spent,
          pct,
          name: catMap.get(b.categoryId)?.name || 'Category',
        };
      });

    return { income, expense, slices, weeklyBars, trendValues, trendLabels, monthBudgets };
  }, [transactions, budgets, selectedMonth, catMap, palette.primary]);

  const sixMonthBars = useMemo(() => {
    const keys: string[] = [];
    for (let i = -5; i <= 0; i++) {
      keys.push(shiftMonthKey(selectedMonth, i));
    }
    return keys.map((k) => {
      const mTxns = transactions.filter((t) => t.date.startsWith(k));
      const sum = summarizeTransactions(mTxns);
      const [y, m] = k.split('-').map(Number);
      const label = new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'short' });
      return { label, income: sum.income, expense: sum.expense };
    });
  }, [transactions, selectedMonth]);

  const snapshot = useMemo(
    () =>
      generateOfflineInsights({
        accounts,
        categories,
        transactions,
        budgets,
        goals,
        recurringRules,
        loans,
        currencySymbol,
      }),
    [accounts, categories, transactions, budgets, goals, recurringRules, loans, currencySymbol]
  );

  const sendQuestion = (textToAsk?: string) => {
    const q = (textToAsk ?? question).trim();
    if (!q) return;
    const reply = answerOfflineAssistantQuery(q, {
      accounts,
      categories,
      transactions,
      budgets,
      goals,
      recurringRules,
      loans,
      currencySymbol,
    });
    setMessages((prev) => [
      ...prev,
      { id: `u_${Date.now()}`, role: 'user', text: q },
      { id: `a_${Date.now() + 1}`, role: 'assistant', text: reply },
    ]);
    if (!textToAsk) setQuestion('');
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]} edges={['top']}>
      <CashlyTabSlide tabIndex={2}>
        <View style={styles.topHeader}>
          <Text style={[styles.screenTitle, { color: palette.text }]}>STATISTICS</Text>
          <View
            style={[
              styles.segmentWrap,
              {
                backgroundColor: palette.surfaceMuted,
                borderColor: palette.border,
                borderWidth: 1,
              },
            ]}
          >
            <Pressable
              onPress={() => setTab('charts')}
              style={[styles.segmentBtn, tab === 'charts' && { backgroundColor: palette.primary }]}
            >
              <Text
                style={{
                  color: tab === 'charts' ? palette.primaryText : palette.textSecondary,
                  fontFamily: CYBER_FONTS.heading,
                  fontSize: 11.5,
                }}
              >
                ANALYTICS
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setTab('assistant')}
              style={[styles.segmentBtn, tab === 'assistant' && { backgroundColor: palette.primary }]}
            >
              <Text
                style={{
                  color: tab === 'assistant' ? palette.primaryText : palette.textSecondary,
                  fontFamily: CYBER_FONTS.heading,
                  fontSize: 11.5,
                }}
              >
                OFFLINE AI
              </Text>
            </Pressable>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.shortcutRow}
          >
            {(
              [
                { label: 'Budgets', route: '/budgets', icon: 'pie-chart-outline' },
                { label: 'Goals', route: '/goals', icon: 'trophy-outline' },
                { label: 'Loans', route: '/loans', icon: 'card-outline' },
                { label: 'Recurring', route: '/recurring', icon: 'repeat-outline' },
                { label: 'Export', route: '/export', icon: 'download-outline' },
              ] as const
            ).map((s) => (
              <CashlyPressable
                key={s.route}
                onPress={() => router.push(s.route)}
                style={[
                  styles.shortcutBtn,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Ionicons name={s.icon} size={14} color={palette.primary} />
                <Text style={{ color: palette.text, fontSize: 11.5, fontFamily: CYBER_FONTS.bodySemi }}>
                  {s.label}
                </Text>
              </CashlyPressable>
            ))}
          </ScrollView>
        </View>

        {tab === 'charts' ? (
          <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
            <View style={styles.monthBar}>
              <CashlyPressable
                onPress={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}
                style={[
                  styles.monthArrow,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Ionicons name="chevron-back" size={18} color={palette.text} />
              </CashlyPressable>
              <Text style={[styles.monthLabel, { color: palette.text }]}>
                {formatMonthLabel(selectedMonth)}
              </Text>
              <CashlyPressable
                onPress={() => setSelectedMonth((m) => shiftMonthKey(m, 1))}
                style={[
                  styles.monthArrow,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Ionicons name="chevron-forward" size={18} color={palette.text} />
              </CashlyPressable>
            </View>

            <View style={styles.kpiRow}>
              <View
                style={[
                  styles.kpiCard,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Text style={{ color: palette.textMuted, fontSize: 10.5, fontFamily: CYBER_FONTS.heading }}>
                  INCOME
                </Text>
                <Text style={{ color: palette.income, fontSize: 15, fontFamily: CYBER_FONTS.headingBold }}>
                  {formatCurrency(monthStats.income, currencySymbol, true)}
                </Text>
              </View>
              <View
                style={[
                  styles.kpiCard,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Text style={{ color: palette.textMuted, fontSize: 10.5, fontFamily: CYBER_FONTS.heading }}>
                  EXPENSE
                </Text>
                <Text style={{ color: palette.expense, fontSize: 15, fontFamily: CYBER_FONTS.headingBold }}>
                  {formatCurrency(monthStats.expense, currencySymbol, true)}
                </Text>
              </View>
              <View
                style={[
                  styles.kpiCard,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Text style={{ color: palette.textMuted, fontSize: 10.5, fontFamily: CYBER_FONTS.heading }}>
                  SAVED
                </Text>
                <Text style={{ color: palette.primary, fontSize: 15, fontFamily: CYBER_FONTS.headingBold }}>
                  {monthStats.income > 0
                    ? `${Math.round(((monthStats.income - monthStats.expense) / monthStats.income) * 100)}%`
                    : '0%'}
                </Text>
              </View>
            </View>

            {/* Category-Wise Expenses */}
            <View
              style={[
                styles.card,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.cardTitle, { color: palette.text }]}>
                Category-Wise Expenses
              </Text>
              <DonutChart
                slices={monthStats.slices}
                palette={palette}
                currencySymbol={currencySymbol}
              />
            </View>

            {/* Weekly Spending */}
            <View
              style={[
                styles.card,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.cardTitle, { color: palette.text }]}>
                Weekly Spending ({formatMonthLabel(selectedMonth)})
              </Text>
              <MonthlyBarChart
                data={monthStats.weeklyBars}
                palette={palette}
                currencySymbol={currencySymbol}
              />
            </View>

            {/* Monthly Income & Expenses */}
            <View
              style={[
                styles.card,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.cardTitle, { color: palette.text }]}>
                Monthly Income & Expenses (6 Months)
              </Text>
              <MonthlyBarChart
                data={sixMonthBars}
                palette={palette}
                currencySymbol={currencySymbol}
              />
            </View>

            {/* Budget Progress */}
            <View
              style={[
                styles.card,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={[styles.cardTitle, { color: palette.text }]}>Budget Progress</Text>
                <Pressable onPress={() => router.push('/budgets')}>
                  <Text style={{ color: palette.primary, fontSize: 11.5, fontFamily: CYBER_FONTS.heading }}>
                    Edit
                  </Text>
                </Pressable>
              </View>
              {monthStats.monthBudgets.map((b) => (
                <View key={b.id} style={{ gap: 5 }}>
                  <View style={styles.rowBetween}>
                    <Text style={{ color: palette.text, fontSize: 12.5, fontFamily: CYBER_FONTS.bodyBold }}>
                      {b.name}
                    </Text>
                    <Text
                      style={{
                        color: b.pct >= 100 ? palette.expense : palette.textSecondary,
                        fontSize: 11.5,
                        fontFamily: CYBER_FONTS.headingBold,
                      }}
                    >
                      {b.pct}% ({formatCurrency(b.spent, currencySymbol, true)} /{' '}
                      {formatCurrency(b.limitAmount, currencySymbol, true)})
                    </Text>
                  </View>
                  <AnimatedProgressBar
                    percent={b.pct}
                    trackColor={palette.surfaceMuted}
                    fillColor={b.pct >= 100 || b.pct >= b.alertThreshold * 100 ? palette.expense : palette.income}
                    height={6}
                  />
                </View>
              ))}
              {monthStats.monthBudgets.length === 0 && (
                <Text style={{ color: palette.textMuted, fontSize: 12.5, fontFamily: CYBER_FONTS.body }}>
                  No budgets set for {formatMonthLabel(selectedMonth)}. Tap Edit to configure limits.
                </Text>
              )}
            </View>

            {/* Financial Trends */}
            <View
              style={[
                styles.card,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.cardTitle, { color: palette.text }]}>
                Daily Spending Trend ({formatMonthLabel(selectedMonth)})
              </Text>
              <TrendLineChart
                values={monthStats.trendValues}
                labels={monthStats.trendLabels}
                palette={palette}
              />
            </View>

            <View style={{ height: 24 }} />
          </ScrollView>
        ) : (
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
              {/* Financial Health Score Card */}
              <View
                style={[
                  styles.scoreCard,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <View
                  style={[
                    styles.scoreBox,
                    { borderColor: palette.primary, backgroundColor: palette.primarySoft },
                  ]}
                >
                  <Text style={{ color: palette.primary, fontSize: 22, fontFamily: CYBER_FONTS.headingBold }}>
                    {snapshot.healthScore}
                  </Text>
                  <Text style={{ color: palette.primary, fontSize: 9, fontFamily: CYBER_FONTS.heading }}>
                    / 100
                  </Text>
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={{ color: palette.text, fontSize: 15, fontFamily: CYBER_FONTS.bodyBold }}>
                    Financial Health: {snapshot.healthLabel}
                  </Text>
                  <Text style={{ color: palette.textSecondary, fontSize: 12, fontFamily: CYBER_FONTS.body }}>
                    Savings rate: {snapshot.savingsRate}% • Computed offline from SQLite records.
                  </Text>
                </View>
              </View>

              {/* Proactive Insights */}
              <Text style={[styles.subHeading, { color: palette.text }]}>Smart Offline Insights</Text>
              <View style={{ gap: 10 }}>
                {snapshot.insights.map((ins) => {
                  const tint =
                    ins.severity === 'good'
                      ? palette.income
                      : ins.severity === 'warning' || ins.severity === 'alert'
                      ? palette.expense
                      : palette.primary;
                  return (
                    <View
                      key={ins.id}
                      style={[
                        styles.insightBox,
                        { backgroundColor: palette.surface, borderColor: palette.border },
                      ]}
                    >
                      <View style={styles.insightTop}>
                        <Text
                          style={{
                            color: tint,
                            fontSize: 13,
                            fontFamily: CYBER_FONTS.bodyBold,
                            flex: 1,
                          }}
                        >
                          {ins.title}
                        </Text>
                        {ins.metric ? (
                          <View style={[styles.metricPill, { backgroundColor: `${tint}20` }]}>
                            <Text style={{ color: tint, fontSize: 11, fontFamily: CYBER_FONTS.headingBold }}>
                              {ins.metric}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <Text
                        style={{
                          color: palette.textSecondary,
                          fontSize: 12.5,
                          fontFamily: CYBER_FONTS.body,
                          lineHeight: 18,
                        }}
                      >
                        {ins.body}
                      </Text>
                    </View>
                  );
                })}
              </View>

              {/* Offline Chat Assistant */}
              <Text style={[styles.subHeading, { color: palette.text, marginTop: 4 }]}>
                Ask Cashly Offline Assistant
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8 }}
              >
                {QUICK_PROMPTS.map((p) => (
                  <CashlyPressable
                    key={p}
                    onPress={() => sendQuestion(p)}
                    style={[styles.promptChip, { backgroundColor: palette.primarySoft }]}
                  >
                    <Text style={{ color: palette.primary, fontSize: 11.5, fontFamily: CYBER_FONTS.bodyBold }}>
                      {p}
                    </Text>
                  </CashlyPressable>
                ))}
              </ScrollView>

              <View style={{ gap: 10 }}>
                {messages.map((m) => (
                  <View
                    key={m.id}
                    style={[
                      styles.chatBubble,
                      m.role === 'user'
                        ? { alignSelf: 'flex-end', backgroundColor: palette.primary }
                        : {
                            alignSelf: 'flex-start',
                            backgroundColor: palette.surface,
                            borderColor: palette.border,
                            borderWidth: 1,
                          },
                    ]}
                  >
                    <Text
                      style={{
                        color: m.role === 'user' ? palette.primaryText : palette.text,
                        fontSize: 13,
                        fontFamily: CYBER_FONTS.body,
                        lineHeight: 19,
                      }}
                    >
                      {m.text}
                    </Text>
                    {m.role === 'assistant' && (
                      <Pressable
                        onPress={() => speakTextSafely(m.text)}
                        style={{ marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: 4 }}
                      >
                        <Ionicons name="volume-medium-outline" size={14} color={palette.primary} />
                        <Text style={{ color: palette.primary, fontSize: 11, fontFamily: CYBER_FONTS.bodyBold }}>
                          Speak
                        </Text>
                      </Pressable>
                    )}
                  </View>
                ))}
              </View>

              <View
                style={[
                  styles.chatInputBar,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <TextInput
                  value={question}
                  onChangeText={setQuestion}
                  placeholder='Ask e.g. "How much on food?"'
                  placeholderTextColor={palette.textMuted}
                  style={[styles.chatInput, { color: palette.text }]}
                  returnKeyType="send"
                  onSubmitEditing={() => sendQuestion()}
                />
                <CashlyPressable
                  haptic
                  onPress={() => sendQuestion()}
                  style={[styles.sendBtn, { backgroundColor: palette.primary }]}
                >
                  <Ionicons name="send" size={16} color={palette.primaryText} />
                </CashlyPressable>
              </View>

              <View style={{ height: 24 }} />
            </ScrollView>
          </KeyboardAvoidingView>
        )}
      </CashlyTabSlide>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topHeader: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, gap: 10 },
  screenTitle: { fontSize: 20, fontFamily: CYBER_FONTS.headingExtra, letterSpacing: 1 },
  segmentWrap: { flexDirection: 'row', borderRadius: CYBER_RADII.control, padding: 4, gap: 4 },
  segmentBtn: { flex: 1, paddingVertical: 9, borderRadius: CYBER_RADII.sharp, alignItems: 'center' },
  shortcutRow: { gap: 8, paddingVertical: 2 },
  shortcutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: CYBER_RADII.control,
    borderWidth: 1,
  },
  scroll: { padding: 16, gap: 14 },
  monthBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthArrow: {
    width: 36,
    height: 36,
    borderRadius: CYBER_RADII.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabel: { fontSize: 15, fontFamily: CYBER_FONTS.headingBold },
  kpiRow: { flexDirection: 'row', gap: 8 },
  kpiCard: {
    flex: 1,
    borderRadius: CYBER_RADII.card,
    borderWidth: 1,
    padding: 12,
    gap: 4,
    alignItems: 'center',
  },
  card: { borderRadius: CYBER_RADII.card, borderWidth: 1, padding: 16, gap: 12 },
  cardTitle: { fontSize: 14, fontFamily: CYBER_FONTS.headingBold, letterSpacing: 0.4 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  scoreCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: CYBER_RADII.card,
    borderWidth: 1,
    padding: 16,
    gap: 14,
  },
  scoreBox: {
    width: 62,
    height: 62,
    borderRadius: CYBER_RADII.control,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subHeading: { fontSize: 14, fontFamily: CYBER_FONTS.headingBold, letterSpacing: 0.5 },
  insightBox: { borderRadius: CYBER_RADII.card, borderWidth: 1, padding: 14, gap: 6 },
  insightTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  metricPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: CYBER_RADII.control },
  promptChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: CYBER_RADII.control,
    borderWidth: 1,
    borderColor: 'rgba(57,255,20,0.35)',
  },
  chatBubble: { maxWidth: '88%', borderRadius: CYBER_RADII.card, padding: 12 },
  chatInputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: CYBER_RADII.control,
    borderWidth: 1,
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 6,
    gap: 8,
  },
  chatInput: { flex: 1, fontSize: 14, fontFamily: CYBER_FONTS.body, paddingVertical: 6 },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: CYBER_RADII.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
