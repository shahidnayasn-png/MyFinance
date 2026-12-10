import { Ionicons } from '@expo/vector-icons';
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

export default function AnalyticsScreen() {
  const palette = usePalette();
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
      text: 'Hi! I analyze your local SQLite data 100% offline. Ask me about budgets, categories, loans, savings goals, or upcoming bills.',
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

    return { income, expense, slices, trendValues, trendLabels };
  }, [transactions, selectedMonth, catMap, palette.primary]);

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
      <View style={styles.topHeader}>
        <Text style={[styles.screenTitle, { color: palette.text }]}>INSIGHTS & AI</Text>
        <View style={[styles.segmentWrap, { backgroundColor: palette.surfaceMuted, borderColor: palette.border, borderWidth: 1 }]}>
          <Pressable
            onPress={() => setTab('charts')}
            style={[styles.segmentBtn, tab === 'charts' && { backgroundColor: palette.primary }]}
          >
            <Text style={{ color: tab === 'charts' ? palette.primaryText : palette.textSecondary, fontFamily: CYBER_FONTS.heading, fontSize: 12 }}>
              ANALYTICS
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setTab('assistant')}
            style={[styles.segmentBtn, tab === 'assistant' && { backgroundColor: palette.primary }]}
          >
            <Text style={{ color: tab === 'assistant' ? palette.primaryText : palette.textSecondary, fontFamily: CYBER_FONTS.heading, fontSize: 12 }}>
              OFFLINE AI
            </Text>
          </Pressable>
        </View>
      </View>

      {tab === 'charts' ? (
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.monthBar}>
            <Pressable
              onPress={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}
              style={[styles.monthArrow, { backgroundColor: palette.surface, borderColor: palette.border }]}
            >
              <Ionicons name="chevron-back" size={18} color={palette.text} />
            </Pressable>
            <Text style={[styles.monthLabel, { color: palette.text }]}>
              {formatMonthLabel(selectedMonth)}
            </Text>
            <Pressable
              onPress={() => setSelectedMonth((m) => shiftMonthKey(m, 1))}
              style={[styles.monthArrow, { backgroundColor: palette.surface, borderColor: palette.border }]}
            >
              <Ionicons name="chevron-forward" size={18} color={palette.text} />
            </Pressable>
          </View>

          <View style={styles.kpiRow}>
            <View style={[styles.kpiCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={{ color: palette.textMuted, fontSize: 11, fontWeight: '700' }}>INCOME</Text>
              <Text style={{ color: palette.income, fontSize: 17, fontWeight: '800' }}>
                {formatCurrency(monthStats.income, currencySymbol, true)}
              </Text>
            </View>
            <View style={[styles.kpiCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={{ color: palette.textMuted, fontSize: 11, fontWeight: '700' }}>EXPENSE</Text>
              <Text style={{ color: palette.expense, fontSize: 17, fontWeight: '800' }}>
                {formatCurrency(monthStats.expense, currencySymbol, true)}
              </Text>
            </View>
            <View style={[styles.kpiCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={{ color: palette.textMuted, fontSize: 11, fontWeight: '700' }}>SAVED</Text>
              <Text style={{ color: palette.primary, fontSize: 17, fontWeight: '800' }}>
                {monthStats.income > 0
                  ? `${Math.round(((monthStats.income - monthStats.expense) / monthStats.income) * 100)}%`
                  : '0%'}
              </Text>
            </View>
          </View>

          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.cardTitle, { color: palette.text }]}>
              Expense Breakdown (Tap Slice)
            </Text>
            <DonutChart
              slices={monthStats.slices}
              palette={palette}
              currencySymbol={currencySymbol}
            />
          </View>

          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.cardTitle, { color: palette.text }]}>
              6-Month Cash Flow
            </Text>
            <MonthlyBarChart
              data={sixMonthBars}
              palette={palette}
              currencySymbol={currencySymbol}
            />
          </View>

          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.cardTitle, { color: palette.text }]}>
              Spending Trend ({formatMonthLabel(selectedMonth)})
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
            <View style={[styles.scoreCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <View style={[styles.scoreCircle, { borderColor: palette.primary, backgroundColor: palette.primarySoft }]}>
                <Text style={{ color: palette.primary, fontSize: 24, fontWeight: '900' }}>
                  {snapshot.healthScore}
                </Text>
                <Text style={{ color: palette.primary, fontSize: 10, fontWeight: '700' }}>/ 100</Text>
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ color: palette.text, fontSize: 16, fontWeight: '800' }}>
                  Financial Health: {snapshot.healthLabel}
                </Text>
                <Text style={{ color: palette.textSecondary, fontSize: 12 }}>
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
                    : ins.severity === 'warning'
                    ? palette.warning
                    : ins.severity === 'alert'
                    ? palette.expense
                    : palette.primary;
                return (
                  <View
                    key={ins.id}
                    style={[styles.insightBox, { backgroundColor: palette.surface, borderColor: palette.border }]}
                  >
                    <View style={styles.insightTop}>
                      <Text style={{ color: tint, fontSize: 13, fontWeight: '800', flex: 1 }}>
                        {ins.title}
                      </Text>
                      {ins.metric ? (
                        <View style={[styles.metricPill, { backgroundColor: `${tint}20` }]}>
                          <Text style={{ color: tint, fontSize: 11, fontWeight: '800' }}>
                            {ins.metric}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={{ color: palette.textSecondary, fontSize: 13, lineHeight: 18 }}>
                      {ins.body}
                    </Text>
                  </View>
                );
              })}
            </View>

            {/* Offline Chat Assistant */}
            <Text style={[styles.subHeading, { color: palette.text, marginTop: 6 }]}>
              Ask Offline Assistant
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {QUICK_PROMPTS.map((p) => (
                <Pressable
                  key={p}
                  onPress={() => sendQuestion(p)}
                  style={[styles.promptChip, { backgroundColor: palette.primarySoft }]}
                >
                  <Text style={{ color: palette.primary, fontSize: 12, fontWeight: '700' }}>{p}</Text>
                </Pressable>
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
                      <Text style={{ color: palette.primary, fontSize: 11, fontWeight: '700' }}>
                        Speak
                      </Text>
                    </Pressable>
                  )}
                </View>
              ))}
            </View>

            <View style={[styles.chatInputBar, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <TextInput
                value={question}
                onChangeText={setQuestion}
                placeholder='Ask e.g. "How much on food?"'
                placeholderTextColor={palette.textMuted}
                style={[styles.chatInput, { color: palette.text }]}
                returnKeyType="send"
                onSubmitEditing={() => sendQuestion()}
              />
              <Pressable
                onPress={() => sendQuestion()}
                style={[styles.sendBtn, { backgroundColor: palette.primary }]}
              >
                <Ionicons name="send" size={16} color={palette.primaryText} />
              </Pressable>
            </View>

            <View style={{ height: 24 }} />
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topHeader: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8, gap: 10 },
  screenTitle: { fontSize: 20, fontFamily: CYBER_FONTS.headingExtra, letterSpacing: 1 },
  segmentWrap: { flexDirection: 'row', borderRadius: CYBER_RADII.control, padding: 4, gap: 4 },
  segmentBtn: { flex: 1, paddingVertical: 9, borderRadius: CYBER_RADII.sharp, alignItems: 'center' },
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
  scoreCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: CYBER_RADII.card,
    borderWidth: 1,
    padding: 16,
    gap: 14,
  },
  scoreCircle: {
    width: 64,
    height: 64,
    borderRadius: CYBER_RADII.card,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subHeading: { fontSize: 14, fontFamily: CYBER_FONTS.headingBold, letterSpacing: 0.6 },
  insightBox: { borderRadius: CYBER_RADII.card, borderWidth: 1, padding: 14, gap: 6 },
  insightTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  metricPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: CYBER_RADII.control },
  promptChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: CYBER_RADII.control, borderWidth: 1, borderColor: 'rgba(57,255,20,0.35)' },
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
