import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TransactionModal } from '@/components/TransactionModal';
import { TransactionRow } from '@/components/TransactionRow';
import { usePalette } from '@/hooks/usePalette';
import { useFinanceStore } from '@/store/useFinanceStore';
import { Transaction } from '@/types/finance';
import { formatCurrency, formatMonthLabel, getMonthKey, getTodayISO, shiftMonthKey } from '@/utils/format';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function CalendarScreen() {
  const palette = usePalette();
  const transactions = useFinanceStore((s) => s.transactions);
  const categories = useFinanceStore((s) => s.categories);
  const accounts = useFinanceStore((s) => s.accounts);
  const currencySymbol = useFinanceStore((s) => s.settings.currencySymbol);

  const [monthKey, setMonthKey] = useState(getMonthKey());
  const [selectedDate, setSelectedDate] = useState(getTodayISO());
  const [modalVisible, setModalVisible] = useState(false);
  const [editingTxn, setEditingTxn] = useState<Transaction | null>(null);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const dailyTotals = useMemo(() => {
    const map = new Map<string, { income: number; expense: number }>();
    for (const t of transactions) {
      if (!t.date.startsWith(monthKey)) continue;
      const cur = map.get(t.date) || { income: 0, expense: 0 };
      if (t.isRefund) cur.expense = Math.max(0, cur.expense - t.amount);
      else if (t.type === 'income') cur.income += t.amount;
      else if (t.type === 'expense') cur.expense += t.amount;
      map.set(t.date, cur);
    }
    return map;
  }, [transactions, monthKey]);

  const calendarCells = useMemo(() => {
    const [y, m] = monthKey.split('-').map(Number);
    const firstDay = new Date(y, m - 1, 1).getDay();
    const daysInMonth = new Date(y, m, 0).getDate();
    const cells: (string | null)[] = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(`${monthKey}-${String(d).padStart(2, '0')}`);
    }
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [monthKey]);

  const dayTxns = useMemo(
    () => transactions.filter((t) => t.date === selectedDate),
    [transactions, selectedDate]
  );

  const selectedDaySummary = dailyTotals.get(selectedDate) || { income: 0, expense: 0 };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <Text style={[styles.screenTitle, { color: palette.text }]}>Expense Calendar</Text>
          <Pressable
            onPress={() => {
              const today = getTodayISO();
              setMonthKey(getMonthKey(today));
              setSelectedDate(today);
            }}
            style={[styles.todayBtn, { backgroundColor: palette.primarySoft }]}
          >
            <Text style={{ color: palette.primary, fontSize: 12, fontWeight: '800' }}>Today</Text>
          </Pressable>
        </View>

        {/* Month Switcher */}
        <View style={styles.monthBar}>
          <Pressable
            onPress={() => {
              const next = shiftMonthKey(monthKey, -1);
              setMonthKey(next);
              setSelectedDate(`${next}-01`);
            }}
            style={[styles.monthArrow, { backgroundColor: palette.surface, borderColor: palette.border }]}
          >
            <Ionicons name="chevron-back" size={18} color={palette.text} />
          </Pressable>
          <Text style={[styles.monthLabel, { color: palette.text }]}>
            {formatMonthLabel(monthKey)}
          </Text>
          <Pressable
            onPress={() => {
              const next = shiftMonthKey(monthKey, 1);
              setMonthKey(next);
              setSelectedDate(`${next}-01`);
            }}
            style={[styles.monthArrow, { backgroundColor: palette.surface, borderColor: palette.border }]}
          >
            <Ionicons name="chevron-forward" size={18} color={palette.text} />
          </Pressable>
        </View>

        {/* Calendar Card */}
        <View style={[styles.calCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <View style={styles.weekRow}>
            {WEEKDAYS.map((w) => (
              <Text key={w} style={[styles.weekLabel, { color: palette.textMuted }]}>
                {w}
              </Text>
            ))}
          </View>

          <View style={styles.grid}>
            {calendarCells.map((dateStr, idx) => {
              if (!dateStr) {
                return <View key={`empty_${idx}`} style={styles.cell} />;
              }
              const dayNum = Number(dateStr.slice(8, 10));
              const isSelected = dateStr === selectedDate;
              const isToday = dateStr === getTodayISO();
              const info = dailyTotals.get(dateStr);

              return (
                <Pressable
                  key={dateStr}
                  onPress={() => setSelectedDate(dateStr)}
                  style={[
                    styles.cell,
                    {
                      backgroundColor: isSelected
                        ? palette.primary
                        : isToday
                        ? palette.primarySoft
                        : 'transparent',
                      borderRadius: 12,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: isSelected ? '#FFFFFF' : palette.text,
                      fontWeight: isSelected || isToday ? '800' : '600',
                      fontSize: 13,
                    }}
                  >
                    {dayNum}
                  </Text>
                  <View style={styles.dotRow}>
                    {info?.expense ? (
                      <View
                        style={[
                          styles.dot,
                          { backgroundColor: isSelected ? '#FCA5A5' : palette.expense },
                        ]}
                      />
                    ) : null}
                    {info?.income ? (
                      <View
                        style={[
                          styles.dot,
                          { backgroundColor: isSelected ? '#6EE7B7' : palette.income },
                        ]}
                      />
                    ) : null}
                  </View>
                  {info?.expense ? (
                    <Text
                      style={{
                        color: isSelected ? '#FFFFFF' : palette.expense,
                        fontSize: 9,
                        fontWeight: '700',
                      }}
                      numberOfLines={1}
                    >
                      {formatCurrency(info.expense, currencySymbol, true)}
                    </Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Selected Day Details */}
        <View style={[styles.dayHeader, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <View>
            <Text style={{ color: palette.text, fontSize: 15, fontWeight: '800' }}>
              {selectedDate}
            </Text>
            <Text style={{ color: palette.textMuted, fontSize: 12 }}>
              In: {formatCurrency(selectedDaySummary.income, currencySymbol)} • Out:{' '}
              {formatCurrency(selectedDaySummary.expense, currencySymbol)}
            </Text>
          </View>
          <Pressable
            onPress={() => {
              setEditingTxn(null);
              setModalVisible(true);
            }}
            style={[styles.addDayBtn, { backgroundColor: palette.primary }]}
          >
            <Ionicons name="add" size={16} color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>Add Entry</Text>
          </Pressable>
        </View>

        <View style={{ gap: 10 }}>
          {dayTxns.map((t) => (
            <TransactionRow
              key={t.id}
              transaction={t}
              category={catMap.get(t.categoryId)}
              account={accMap.get(t.accountId)}
              toAccount={t.toAccountId ? accMap.get(t.toAccountId) : undefined}
              currencySymbol={currencySymbol}
              palette={palette}
              onPress={() => {
                setEditingTxn(t);
                setModalVisible(true);
              }}
            />
          ))}
          {dayTxns.length === 0 && (
            <View style={[styles.emptyDay, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={{ color: palette.textMuted, fontSize: 13 }}>
                No transactions logged on {selectedDate}.
              </Text>
            </View>
          )}
        </View>

        <View style={{ height: 24 }} />
      </ScrollView>

      <TransactionModal
        visible={modalVisible}
        initialDate={selectedDate}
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
  scroll: { padding: 16, gap: 14 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  screenTitle: { fontSize: 24, fontWeight: '900' },
  todayBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  monthBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthArrow: {
    width: 36,
    height: 36,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabel: { fontSize: 16, fontWeight: '800' },
  calCard: { borderRadius: 20, borderWidth: 1, padding: 10 },
  weekRow: { flexDirection: 'row', marginBottom: 6 },
  weekLabel: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: {
    width: '14.285%',
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 2,
  },
  dotRow: { flexDirection: 'row', gap: 3, height: 6, alignItems: 'center' },
  dot: { width: 5, height: 5, borderRadius: 2.5 },
  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
  },
  addDayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  emptyDay: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
  },
});
