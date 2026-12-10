import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  CYBER_FONTS,
  CYBER_RADII,
  normalizeCyberColor,
} from '@/constants/financeTheme';
import { usePalette } from '@/hooks/usePalette';
import { useFinanceStore } from '@/store/useFinanceStore';
import { RecurringFrequency } from '@/types/finance';
import { formatCurrency, getTodayISO } from '@/utils/format';

export default function RecurringScreen() {
  const palette = usePalette();
  const recurringRules = useFinanceStore((s) => s.recurringRules);
  const categories = useFinanceStore((s) => s.categories);
  const accounts = useFinanceStore((s) => s.accounts);
  const currencySymbol = useFinanceStore((s) => s.settings.currencySymbol);
  const addRecurringRule = useFinanceStore((s) => s.addRecurringRule);
  const toggleRecurringRule = useFinanceStore((s) => s.toggleRecurringRule);
  const runRecurringRuleNow = useFinanceStore((s) => s.runRecurringRuleNow);
  const deleteRecurringRule = useFinanceStore((s) => s.deleteRecurringRule);

  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [amountText, setAmountText] = useState('');
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [frequency, setFrequency] = useState<RecurringFrequency>('monthly');
  const [nextDueDate, setNextDueDate] = useState(getTodayISO());
  const [categoryId, setCategoryId] = useState('cat_subscriptions');
  const [accountId, setAccountId] = useState(accounts[0]?.id || '');
  const [autoPost, setAutoPost] = useState(true);
  const [reminderEnabled, setReminderEnabled] = useState(true);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const handleSave = async () => {
    const amt = Number(amountText.replace(/,/g, '').trim());
    if (!title.trim() || !amt || isNaN(amt) || amt <= 0) {
      Alert.alert('Invalid Rule', 'Enter a title and valid positive amount.');
      return;
    }
    await addRecurringRule({
      title: title.trim(),
      type,
      amount: amt,
      categoryId,
      accountId: accountId || accounts[0]?.id || '',
      frequency,
      nextDueDate: /^\d{4}-\d{2}-\d{2}$/.test(nextDueDate) ? nextDueDate : getTodayISO(),
      autoPost,
      reminderEnabled,
      isActive: true,
    });
    setModalOpen(false);
    setTitle('');
    setAmountText('');
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={{ gap: 10 }}>
          {recurringRules.map((r) => {
            const cat = catMap.get(r.categoryId);
            const acc = accMap.get(r.accountId);
            const catColor = normalizeCyberColor(cat?.color, r.type === 'income' ? 'income' : 'expense');
            return (
              <View
                key={r.id}
                style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
              >
                <View style={styles.rowTop}>
                  <View
                    style={[
                      styles.iconBox,
                      {
                        backgroundColor: catColor === palette.income ? palette.incomeSoft : palette.expenseSoft,
                        borderColor: palette.border,
                        borderWidth: 1,
                      },
                    ]}
                  >
                    <Ionicons name={(cat?.icon || 'repeat') as any} size={19} color={catColor} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: palette.text, fontSize: 15, fontWeight: '800' }}>{r.title}</Text>
                    <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                      {r.frequency.toUpperCase()} • Next: {r.nextDueDate} • {acc?.name || 'Account'}
                    </Text>
                  </View>
                  <Text
                    style={{
                      color: r.type === 'income' ? palette.income : palette.expense,
                      fontSize: 15,
                      fontWeight: '800',
                    }}
                  >
                    {r.type === 'income' ? '+' : '-'}
                    {formatCurrency(r.amount, currencySymbol)}
                  </Text>
                </View>

                <View style={styles.actionsRow}>
                  <Pressable
                    onPress={() => runRecurringRuleNow(r.id)}
                    style={[styles.smallBtn, { backgroundColor: palette.primarySoft }]}
                  >
                    <Text style={{ color: palette.primary, fontSize: 12, fontWeight: '800' }}>Post Now</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => toggleRecurringRule(r.id)}
                    style={[styles.smallBtn, { backgroundColor: palette.surfaceMuted }]}
                  >
                    <Text style={{ color: palette.textSecondary, fontSize: 12, fontWeight: '700' }}>
                      {r.isActive ? 'Pause' : 'Resume'}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      Alert.alert('Delete Rule', `Remove "${r.title}"?`, [
                        { text: 'Cancel', style: 'cancel' },
                        { text: 'Delete', style: 'destructive', onPress: () => deleteRecurringRule(r.id) },
                      ])
                    }
                    style={[styles.smallBtn, { backgroundColor: palette.expenseSoft }]}
                  >
                    <Text style={{ color: palette.expense, fontSize: 12, fontWeight: '700' }}>Delete</Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>

        <Pressable
          onPress={() => {
            setAccountId(accounts[0]?.id || '');
            setModalOpen(true);
          }}
          style={[styles.addBtn, { backgroundColor: palette.primary }]}
        >
          <Ionicons name="add" size={20} color={palette.primaryText} />
          <Text style={{ color: palette.primaryText, fontSize: 14, fontFamily: CYBER_FONTS.headingBold }}>
            ADD RECURRING RULE
          </Text>
        </Pressable>
      </ScrollView>

      <Modal visible={modalOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setModalOpen(false)}>
        <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: palette.border }]}>
            <Pressable onPress={() => setModalOpen(false)}>
              <Text style={{ color: palette.textSecondary, fontSize: 15, fontWeight: '600' }}>Cancel</Text>
            </Pressable>
            <Text style={{ color: palette.text, fontSize: 16, fontWeight: '800' }}>New Recurring Rule</Text>
            <Pressable onPress={handleSave}>
              <Text style={{ color: palette.primary, fontSize: 15, fontWeight: '800' }}>Save</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.scroll}>
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <View style={styles.seg}>
                {(['expense', 'income'] as const).map((t) => (
                  <Pressable
                    key={t}
                    onPress={() => {
                      setType(t);
                      setCategoryId(t === 'income' ? 'cat_salary' : 'cat_subscriptions');
                    }}
                    style={[
                      styles.segBtn,
                      { backgroundColor: palette.surfaceMuted },
                      type === t && { backgroundColor: t === 'income' ? palette.income : palette.expense },
                    ]}
                  >
                    <Text
                      style={{
                        color:
                          type === t
                            ? t === 'income'
                              ? palette.primaryText
                              : '#FFFFFF'
                            : palette.textSecondary,
                        fontFamily: CYBER_FONTS.headingBold,
                        fontSize: 12,
                      }}
                    >
                      {t.toUpperCase()}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={[styles.label, { color: palette.textSecondary }]}>Title</Text>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="e.g. Internet Bill, Rent, Salary"
                placeholderTextColor={palette.textMuted}
                style={[styles.input, { color: palette.text, backgroundColor: palette.surfaceMuted }]}
              />

              <Text style={[styles.label, { color: palette.textSecondary }]}>Amount ({currencySymbol})</Text>
              <TextInput
                value={amountText}
                onChangeText={setAmountText}
                keyboardType="decimal-pad"
                placeholder="999"
                placeholderTextColor={palette.textMuted}
                style={[styles.input, { color: palette.text, backgroundColor: palette.surfaceMuted }]}
              />

              <Text style={[styles.label, { color: palette.textSecondary }]}>Frequency</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {(['daily', 'weekly', 'monthly', 'yearly'] as RecurringFrequency[]).map((f) => (
                  <Pressable
                    key={f}
                    onPress={() => setFrequency(f)}
                    style={[
                      styles.chip,
                      { backgroundColor: frequency === f ? palette.primary : palette.surfaceMuted },
                    ]}
                  >
                    <Text style={{ color: frequency === f ? palette.primaryText : palette.text, fontSize: 11, fontFamily: CYBER_FONTS.headingBold }}>
                      {f.toUpperCase()}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={[styles.label, { color: palette.textSecondary }]}>Next Due Date (YYYY-MM-DD)</Text>
              <TextInput
                value={nextDueDate}
                onChangeText={setNextDueDate}
                style={[styles.input, { color: palette.text, backgroundColor: palette.surfaceMuted }]}
              />

              <Text style={[styles.label, { color: palette.textSecondary }]}>Account</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {accounts.map((a) => (
                  <Pressable
                    key={a.id}
                    onPress={() => setAccountId(a.id)}
                    style={[
                      styles.chip,
                      { backgroundColor: accountId === a.id ? palette.primary : palette.surfaceMuted },
                    ]}
                  >
                    <Text style={{ color: accountId === a.id ? palette.primaryText : palette.text, fontSize: 12, fontFamily: CYBER_FONTS.bodyBold }}>
                      {a.name}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <View style={styles.switchRow}>
                <Text style={{ color: palette.text, fontFamily: CYBER_FONTS.bodySemi, flex: 1 }}>
                  Auto-post on due date
                </Text>
                <Switch
                  value={autoPost}
                  onValueChange={setAutoPost}
                  trackColor={{ false: palette.border, true: palette.primary }}
                  thumbColor={palette.text}
                />
              </View>
              <View style={styles.switchRow}>
                <Text style={{ color: palette.text, fontFamily: CYBER_FONTS.bodySemi, flex: 1 }}>
                  Schedule local due reminder
                </Text>
                <Switch
                  value={reminderEnabled}
                  onValueChange={setReminderEnabled}
                  trackColor={{ false: palette.border, true: palette.primary }}
                  thumbColor={palette.text}
                />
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
  card: { borderRadius: CYBER_RADII.card, borderWidth: 1, padding: 14, gap: 10 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBox: { width: 40, height: 40, borderRadius: CYBER_RADII.control, alignItems: 'center', justifyContent: 'center' },
  actionsRow: { flexDirection: 'row', gap: 8 },
  smallBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: CYBER_RADII.control },
  addBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: CYBER_RADII.control },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1 },
  seg: { flexDirection: 'row', gap: 8 },
  segBtn: { flex: 1, paddingVertical: 10, borderRadius: CYBER_RADII.control, alignItems: 'center' },
  label: { fontSize: 11, fontFamily: CYBER_FONTS.heading, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: { borderRadius: CYBER_RADII.control, paddingHorizontal: 12, paddingVertical: 11, fontSize: 15, fontFamily: CYBER_FONTS.body },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: CYBER_RADII.control },
  switchRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
});
