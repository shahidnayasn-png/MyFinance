import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TransactionModal } from '@/components/TransactionModal';
import { TransactionRow } from '@/components/TransactionRow';
import { CYBER_FONTS, CYBER_RADII } from '@/constants/financeTheme';
import { usePalette } from '@/hooks/usePalette';
import { useFinanceStore } from '@/store/useFinanceStore';
import { Transaction, TransactionType } from '@/types/finance';
import { formatCurrency, formatMonthLabel, getMonthKey, shiftMonthKey } from '@/utils/format';
import { summarizeTransactions } from '@/utils/transactionMetrics';

export default function TransactionsScreen() {
  const palette = usePalette();
  const transactions = useFinanceStore((s) => s.transactions);
  const categories = useFinanceStore((s) => s.categories);
  const accounts = useFinanceStore((s) => s.accounts);
  const currencySymbol = useFinanceStore((s) => s.settings.currencySymbol);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [monthFilter, setMonthFilter] = useState<string>(getMonthKey());
  const [showAllMonths, setShowAllMonths] = useState(false);

  const [modalVisible, setModalVisible] = useState(false);
  const [editingTxn, setEditingTxn] = useState<Transaction | null>(null);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (!showAllMonths && !t.date.startsWith(monthFilter)) return false;
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (q) {
        const catName = catMap.get(t.categoryId)?.name.toLowerCase() || '';
        const accName = accMap.get(t.accountId)?.name.toLowerCase() || '';
        return (
          t.title.toLowerCase().includes(q) ||
          t.note.toLowerCase().includes(q) ||
          catName.includes(q) ||
          accName.includes(q)
        );
      }
      return true;
    });
  }, [transactions, search, typeFilter, monthFilter, showAllMonths, catMap, accMap]);

  const totals = useMemo(() => {
    const s = summarizeTransactions(filtered);
    return { inc: s.income, exp: s.expense };
  }, [filtered]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]} edges={['top']}>
      <View style={styles.headerWrap}>
        <View style={styles.titleRow}>
          <Text style={[styles.screenTitle, { color: palette.text }]}>HISTORY</Text>
          <Pressable
            onPress={() => setShowAllMonths((v) => !v)}
            style={[
              styles.allMonthsBtn,
              {
                backgroundColor: showAllMonths ? palette.primary : palette.surfaceMuted,
                borderColor: showAllMonths ? palette.primary : palette.border,
                borderWidth: 1,
              },
            ]}
          >
            <Text
              style={{
                color: showAllMonths ? palette.primaryText : palette.textSecondary,
                fontSize: 11,
                fontFamily: CYBER_FONTS.heading,
              }}
            >
              {showAllMonths ? 'ALL DATES' : 'BY MONTH'}
            </Text>
          </Pressable>
        </View>

        {!showAllMonths && (
          <View style={styles.monthBar}>
            <Pressable
              onPress={() => setMonthFilter((m) => shiftMonthKey(m, -1))}
              style={[styles.monthArrow, { backgroundColor: palette.surface, borderColor: palette.border }]}
            >
              <Ionicons name="chevron-back" size={18} color={palette.text} />
            </Pressable>
            <Text style={[styles.monthLabel, { color: palette.text }]}>
              {formatMonthLabel(monthFilter)}
            </Text>
            <Pressable
              onPress={() => setMonthFilter((m) => shiftMonthKey(m, 1))}
              style={[styles.monthArrow, { backgroundColor: palette.surface, borderColor: palette.border }]}
            >
              <Ionicons name="chevron-forward" size={18} color={palette.text} />
            </Pressable>
          </View>
        )}

        {/* Search */}
        <View style={[styles.searchBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Ionicons name="search" size={18} color={palette.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search title, category, account, note..."
            placeholderTextColor={palette.textMuted}
            style={[styles.searchInput, { color: palette.text }]}
          />
          {search.length > 0 && (
            <Pressable onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={18} color={palette.textMuted} />
            </Pressable>
          )}
        </View>

        {/* Type filter chips */}
        <View style={styles.filterRow}>
          {(['all', 'expense', 'income', 'transfer'] as const).map((item) => {
            const active = typeFilter === item;
            return (
              <Pressable
                key={item}
                onPress={() => setTypeFilter(item)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? palette.primary : palette.surface,
                    borderColor: active ? palette.primary : palette.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: active ? palette.primaryText : palette.textSecondary,
                    fontSize: 11,
                    fontFamily: active ? CYBER_FONTS.headingBold : CYBER_FONTS.bodyBold,
                  }}
                >
                  {item === 'all' ? 'ALL' : item.toUpperCase()}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Summary strip */}
        <View style={[styles.summaryStrip, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <View style={styles.summaryCol}>
            <Text style={{ color: palette.textMuted, fontSize: 11, fontWeight: '600' }}>Income</Text>
            <Text style={{ color: palette.income, fontSize: 14, fontWeight: '800' }}>
              +{formatCurrency(totals.inc, currencySymbol)}
            </Text>
          </View>
          <View style={styles.summaryCol}>
            <Text style={{ color: palette.textMuted, fontSize: 11, fontWeight: '600' }}>Expense</Text>
            <Text style={{ color: palette.expense, fontSize: 14, fontWeight: '800' }}>
              -{formatCurrency(totals.exp, currencySymbol)}
            </Text>
          </View>
          <View style={styles.summaryCol}>
            <Text style={{ color: palette.textMuted, fontSize: 11, fontWeight: '600' }}>Count</Text>
            <Text style={{ color: palette.text, fontSize: 14, fontWeight: '800' }}>
              {filtered.length}
            </Text>
          </View>
        </View>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        renderItem={({ item }) => (
          <TransactionRow
            transaction={item}
            category={catMap.get(item.categoryId)}
            account={accMap.get(item.accountId)}
            toAccount={item.toAccountId ? accMap.get(item.toAccountId) : undefined}
            currencySymbol={currencySymbol}
            palette={palette}
            onPress={() => {
              setEditingTxn(item);
              setModalVisible(true);
            }}
          />
        )}
        ListEmptyComponent={
          <View style={[styles.emptyBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Ionicons name="receipt-outline" size={32} color={palette.textMuted} />
            <Text style={{ color: palette.textMuted, fontSize: 14, textAlign: 'center' }}>
              No matching transactions found.
            </Text>
          </View>
        }
      />

      <Pressable
        onPress={() => {
          setEditingTxn(null);
          setModalVisible(true);
        }}
        style={[styles.fab, { backgroundColor: palette.primary, borderColor: palette.primary }]}
      >
        <Ionicons name="add" size={28} color={palette.primaryText} />
      </Pressable>

      <TransactionModal
        visible={modalVisible}
        editingTransaction={editingTxn}
        onClose={() => {
          setModalVisible(false);
          setEditingTxn(null);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  headerWrap: { paddingHorizontal: 16, paddingTop: 10, gap: 10 },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  screenTitle: { fontSize: 21, fontFamily: CYBER_FONTS.headingExtra, letterSpacing: 1 },
  allMonthsBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: CYBER_RADII.control },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  monthArrow: {
    width: 36,
    height: 36,
    borderRadius: CYBER_RADII.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabel: { fontSize: 14, fontFamily: CYBER_FONTS.headingBold },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: CYBER_RADII.control,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 14, fontFamily: CYBER_FONTS.body, paddingVertical: 2 },
  filterRow: { flexDirection: 'row', gap: 8 },
  filterChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: CYBER_RADII.control,
    borderWidth: 1,
  },
  summaryStrip: {
    flexDirection: 'row',
    borderRadius: CYBER_RADII.card,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  summaryCol: { flex: 1, alignItems: 'center', gap: 2 },
  listContent: { padding: 16, paddingBottom: 92 },
  emptyBox: {
    borderRadius: CYBER_RADII.card,
    borderWidth: 1,
    padding: 32,
    alignItems: 'center',
    gap: 8,
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 52,
    height: 52,
    borderRadius: CYBER_RADII.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#39FF14',
    shadowOpacity: 0.35,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
  },
});
