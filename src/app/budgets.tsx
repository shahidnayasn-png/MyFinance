import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { usePalette } from '@/hooks/usePalette';
import { useFinanceStore } from '@/store/useFinanceStore';
import { formatCurrency, formatMonthLabel, getMonthKey, shiftMonthKey } from '@/utils/format';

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

  const spentMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of transactions) {
      if (t.type === 'expense' && t.date.startsWith(monthKey)) {
        map.set(t.categoryId, (map.get(t.categoryId) || 0) + t.amount);
      }
    }
    return map;
  }, [transactions, monthKey]);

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
            const spent = spentMap.get(b.categoryId) || 0;
            const ratio = b.limitAmount > 0 ? spent / b.limitAmount : 0;
            const pct = Math.round(ratio * 100);
            const barColor =
              ratio >= 1 ? palette.expense : ratio >= b.alertThreshold ? palette.warning : palette.income;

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
                    <View style={[styles.catIcon, { backgroundColor: `${cat?.color || palette.primary}20` }]}>
                      <Ionicons name={(cat?.icon || 'pricetag') as any} size={18} color={cat?.color || palette.primary} />
                    </View>
                    <View>
                      <Text style={{ color: palette.text, fontSize: 15, fontWeight: '800' }}>
                        {cat?.name || 'Category'}
                      </Text>
                      <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                        {formatCurrency(spent, currencySymbol)} spent of{' '}
                        {formatCurrency(b.limitAmount, currencySymbol)}
                      </Text>
                    </View>
                  </View>
                  <Text style={{ color: barColor, fontSize: 14, fontWeight: '900' }}>{pct}%</Text>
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
          <Ionicons name="add" size={20} color="#FFFFFF" />
          <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '800' }}>Set Category Budget</Text>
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
                  return (
                    <Pressable
                      key={c.id}
                      onPress={() => setSelectedCatId(c.id)}
                      style={[
                        styles.catChip,
                        {
                          backgroundColor: active ? `${c.color}22` : palette.surfaceMuted,
                          borderColor: active ? c.color : 'transparent',
                          borderWidth: 1.5,
                        },
                      ]}
                    >
                      <Ionicons name={c.icon as any} size={15} color={c.color} />
                      <Text style={{ color: palette.text, fontSize: 12, fontWeight: '700' }}>{c.name}</Text>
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
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryCard: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 6 },
  budgetCard: { borderRadius: 18, borderWidth: 1, padding: 14, gap: 10 },
  budgetTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  catIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  track: { height: 9, borderRadius: 5, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 5 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 15,
    borderRadius: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
  },
  label: { fontSize: 12, fontWeight: '700', marginBottom: 6, textTransform: 'uppercase' },
  input: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, fontSize: 16 },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 11,
  },
});
