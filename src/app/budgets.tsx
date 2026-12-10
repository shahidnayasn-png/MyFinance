import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  CYBER_FONTS,
  CYBER_RADII,
  normalizeCyberColor,
} from '@/constants/financeTheme';
import { usePalette } from '@/hooks/usePalette';
import { useFinanceStore } from '@/store/useFinanceStore';
import { formatCurrency, formatMonthLabel, getMonthKey, shiftMonthKey } from '@/utils/format';
import { computeCategoryNetSpend } from '@/utils/transactionMetrics';

export default function BudgetsScreen() {
  const palette = usePalette();
  const budgets = useFinanceStore((s) => s.budgets);
  const categories = useFinanceStore((s) => s.categories);
  const transactions = useFinanceStore((s) => s.transactions);
  const currencySymbol = useFinanceStore((s) => s.settings.currencySymbol);
  const upsertBudget = useFinanceStore((s) => s.upsertBudget);
  const deleteBudget = useFinanceStore((s) => s.deleteBudget);

  const [monthKey, setMonthKey] = useState(getMonthKey());
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedCatId, setSelectedCatId] = useState('cat_food');
  const [limitText, setLimitText] = useState('');

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.type === 'expense' || c.type === 'both'),
    [categories]
  );
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const spentMap = useMemo(
    () => computeCategoryNetSpend(transactions.filter((t) => t.date.startsWith(monthKey))),
    [transactions, monthKey]
  );

  const monthBudgets = useMemo(
    () => budgets.filter((b) => b.month === monthKey),
    [budgets, monthKey]
  );

  const totalBudget = monthBudgets.reduce((s, b) => s + b.limitAmount, 0);
  const totalSpent = monthBudgets.reduce((s, b) => s + (spentMap.get(b.categoryId) || 0), 0);

  const handleSave = async () => {
    const limit = Number(limitText.replace(/,/g, '').trim());
    if (!limit || isNaN(limit) || limit <= 0) {
      Alert.alert('Invalid Limit', 'Enter a positive budget limit.');
      return;
    }
    await upsertBudget({ categoryId: selectedCatId, month: monthKey, limitAmount: limit });
    setModalOpen(false);
    setLimitText('');
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.monthBar}>
          <Pressable
            onPress={() => setMonthKey((m) => shiftMonthKey(m, -1))}
            style={[styles.monthArrow, { backgroundColor: palette.surface, borderColor: palette.border }]}
          >
            <Ionicons name="chevron-back" size={18} color={palette.text} />
          </Pressable>
          <Text style={{ color: palette.text, fontSize: 16, fontWeight: '800' }}>
            {formatMonthLabel(monthKey)}
          </Text>
          <Pressable
            onPress={() => setMonthKey((m) => shiftMonthKey(m, 1))}
            style={[styles.monthArrow, { backgroundColor: palette.surface, borderColor: palette.border }]}
          >
            <Ionicons name="chevron-forward" size={18} color={palette.text} />
          </Pressable>
        </View>

        <View style={[styles.summaryCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={{ color: palette.textMuted, fontSize: 12, fontWeight: '700' }}>
            TOTAL MONTHLY BUDGET
          </Text>
          <Text style={{ color: palette.text, fontSize: 24, fontWeight: '900' }}>
            {formatCurrency(totalSpent, currencySymbol)} / {formatCurrency(totalBudget, currencySymbol)}
          </Text>
          <Text style={{ color: palette.textSecondary, fontSize: 12 }}>
            {totalBudget > 0
              ? `${Math.round((totalSpent / totalBudget) * 100)}% used across ${monthBudgets.length} categories`
              : 'Add a category budget below to track spending limits.'}
          </Text>
        </View>

        <View style={{ gap: 10 }}>
          {monthBudgets.map((b) => {
            const cat = catMap.get(b.categoryId);
            const catColor = normalizeCyberColor(cat?.color, 'expense');
            const spent = spentMap.get(b.categoryId) || 0;
            const ratio = b.limitAmount > 0 ? spent / b.limitAmount : 0;
            const pct = Math.round(ratio * 100);
            const barColor =
              ratio >= 1 ? palette.expense : ratio >= b.alertThreshold ? palette.expense : palette.income;

            return (
              <Pressable
                key={b.id}
                onPress={() => {
                  setSelectedCatId(b.categoryId);
                  setLimitText(String(b.limitAmount));
                  setModalOpen(true);
                }}
                onLongPress={() =>
                  Alert.alert('Remove Budget', `Delete ${cat?.name || 'category'} budget?`, [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Delete', style: 'destructive', onPress: () => deleteBudget(b.id) },
                  ])
                }
                style={[styles.budgetCard, { backgroundColor: palette.surface, borderColor: palette.border }]}
              >
                <View style={styles.budgetTop}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View
                      style={[
                        styles.catIcon,
                        {
                          backgroundColor: catColor === palette.income ? palette.incomeSoft : palette.expenseSoft,
                          borderColor: palette.border,
                          borderWidth: 1,
                        },
                      ]}
                    >
                      <Ionicons name={(cat?.icon || 'pricetag') as any} size={17} color={catColor} />
                    </View>
                    <View>
                      <Text style={{ color: palette.text, fontSize: 14.5, fontFamily: CYBER_FONTS.bodyBold }}>
                        {cat?.name || 'Category'}
                      </Text>
                      <Text style={{ color: palette.textMuted, fontSize: 12, fontFamily: CYBER_FONTS.body }}>
                        {formatCurrency(spent, currencySymbol)} spent of{' '}
                        {formatCurrency(b.limitAmount, currencySymbol)}
                      </Text>
                    </View>
                  </View>
                  <Text style={{ color: barColor, fontSize: 14, fontFamily: CYBER_FONTS.headingBold }}>{pct}%</Text>
                </View>

                <View style={[styles.track, { backgroundColor: palette.surfaceMuted }]}>
                  <View
                    style={[
                      styles.fill,
                      { width: `${Math.min(100, pct)}%`, backgroundColor: barColor },
                    ]}
                  />
                </View>
                {ratio >= 1 && (
                  <Text style={{ color: palette.expense, fontSize: 11, fontWeight: '700' }}>
                    Over budget by {formatCurrency(spent - b.limitAmount, currencySymbol)}
                  </Text>
                )}
              </Pressable>
            );
          })}
        </View>

        <Pressable
          onPress={() => {
            setSelectedCatId('cat_food');
            setLimitText('');
            setModalOpen(true);
          }}
          style={[styles.addBtn, { backgroundColor: palette.primary }]}
        >
          <Ionicons name="add" size={20} color={palette.primaryText} />
          <Text style={{ color: palette.primaryText, fontSize: 14, fontFamily: CYBER_FONTS.headingBold }}>
            SET CATEGORY BUDGET
          </Text>
        </Pressable>
      </ScrollView>

      <Modal visible={modalOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setModalOpen(false)}>
        <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: palette.border }]}>
            <Pressable onPress={() => setModalOpen(false)}>
              <Text style={{ color: palette.textSecondary, fontSize: 15, fontWeight: '600' }}>Cancel</Text>
            </Pressable>
            <Text style={{ color: palette.text, fontSize: 16, fontWeight: '800' }}>Set Budget</Text>
            <Pressable onPress={handleSave}>
              <Text style={{ color: palette.primary, fontSize: 15, fontWeight: '800' }}>Save</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.scroll}>
            <View style={[styles.summaryCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>Monthly Limit ({currencySymbol})</Text>
              <TextInput
                value={limitText}
                onChangeText={setLimitText}
                keyboardType="decimal-pad"
                placeholder="e.g. 5000"
                placeholderTextColor={palette.textMuted}
                style={[styles.input, { color: palette.text, backgroundColor: palette.surfaceMuted }]}
              />

              <Text style={[styles.label, { color: palette.textSecondary, marginTop: 14 }]}>Category</Text>
              <View style={styles.catGrid}>
                {expenseCategories.map((c) => {
                  const active = selectedCatId === c.id;
                  const catColor = normalizeCyberColor(c.color, 'expense');
                  return (
                    <Pressable
                      key={c.id}
                      onPress={() => setSelectedCatId(c.id)}
                      style={[
                        styles.catChip,
                        {
                          backgroundColor: active ? `${catColor}22` : palette.surfaceMuted,
                          borderColor: active ? catColor : palette.border,
                          borderWidth: active ? 1.5 : 1,
                        },
                      ]}
                    >
                      <Ionicons name={c.icon as any} size={15} color={catColor} />
                      <Text style={{ color: palette.text, fontSize: 12, fontFamily: CYBER_FONTS.bodyBold }}>
                        {c.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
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
  summaryCard: { borderRadius: CYBER_RADII.card, borderWidth: 1, padding: 16, gap: 6 },
  budgetCard: { borderRadius: CYBER_RADII.card, borderWidth: 1, padding: 14, gap: 10 },
  budgetTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  catIcon: { width: 38, height: 38, borderRadius: CYBER_RADII.control, alignItems: 'center', justifyContent: 'center' },
  track: { height: 8, borderRadius: CYBER_RADII.sharp, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: CYBER_RADII.sharp },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: CYBER_RADII.control,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
  },
  label: { fontSize: 11, fontFamily: CYBER_FONTS.heading, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: { borderRadius: CYBER_RADII.control, paddingHorizontal: 12, paddingVertical: 11, fontSize: 15, fontFamily: CYBER_FONTS.body },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: CYBER_RADII.control,
  },
});
