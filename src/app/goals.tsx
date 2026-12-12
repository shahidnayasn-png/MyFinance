import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AnimatedProgressBar, CashlyPressable } from '@/components/CashlyMotion';
import {
  CYBER_FONTS,
  CYBER_RADII,
  normalizeCyberColor,
} from '@/constants/financeTheme';
import { usePalette } from '@/hooks/usePalette';
import { useFinanceStore } from '@/store/useFinanceStore';
import { SavingsGoal } from '@/types/finance';
import { formatCurrency } from '@/utils/format';

export default function GoalsScreen() {
  const palette = usePalette();
  const goals = useFinanceStore((s) => s.goals);
  const accounts = useFinanceStore((s) => s.accounts);
  const currencySymbol = useFinanceStore((s) => s.settings.currencySymbol);
  const addGoal = useFinanceStore((s) => s.addGoal);
  const contributeToGoal = useFinanceStore((s) => s.contributeToGoal);
  const deleteGoal = useFinanceStore((s) => s.deleteGoal);

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [targetText, setTargetText] = useState('');
  const [savedText, setSavedText] = useState('0');
  const [deadline, setDeadline] = useState('2027-06-01');

  const [contribGoal, setContribGoal] = useState<SavingsGoal | null>(null);
  const [contribAmount, setContribAmount] = useState('');
  const [contribAccountId, setContribAccountId] = useState<string>('');

  const handleCreate = async () => {
    const target = Number(targetText.replace(/,/g, '').trim());
    const saved = Number(savedText.replace(/,/g, '').trim() || '0');
    if (!name.trim() || !target || isNaN(target) || target <= 0) {
      Alert.alert('Invalid Goal', 'Enter a goal name and positive target amount.');
      return;
    }
    await addGoal({
      name: name.trim(),
      targetAmount: target,
      savedAmount: isNaN(saved) ? 0 : saved,
      deadline: /^\d{4}-\d{2}-\d{2}$/.test(deadline) ? deadline : '2027-06-01',
      icon: 'trophy',
      color: '#39FF14',
      accountId: accounts[0]?.id || null,
    });
    setCreateOpen(false);
    setName('');
    setTargetText('');
    setSavedText('0');
  };

  const handleContribute = async () => {
    if (!contribGoal) return;
    const amt = Number(contribAmount.replace(/,/g, '').trim());
    if (!amt || isNaN(amt) || amt <= 0) {
      Alert.alert('Invalid Amount', 'Enter an amount greater than 0.');
      return;
    }
    await contributeToGoal(contribGoal.id, amt, contribAccountId || null);
    setContribGoal(null);
    setContribAmount('');
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {goals.map((g) => {
          const pct = Math.min(100, Math.round((g.savedAmount / Math.max(1, g.targetAmount)) * 100));
          const rem = Math.max(0, g.targetAmount - g.savedAmount);
          const goalColor = normalizeCyberColor(g.color, 'income');
          return (
            <View
              key={g.id}
              style={[styles.goalCard, { backgroundColor: palette.surface, borderColor: palette.border }]}
            >
              <View style={styles.goalTop}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                  <View
                    style={[
                      styles.iconBox,
                      {
                        backgroundColor: goalColor === palette.income ? palette.incomeSoft : palette.surfaceMuted,
                        borderColor: palette.border,
                        borderWidth: 1,
                      },
                    ]}
                  >
                    <Ionicons name={g.icon as any} size={19} color={goalColor} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: palette.text, fontSize: 15, fontFamily: CYBER_FONTS.bodyBold }}>
                      {g.name}
                    </Text>
                    <Text style={{ color: palette.textMuted, fontSize: 12, fontFamily: CYBER_FONTS.body }}>
                      Target date: {g.deadline}
                    </Text>
                  </View>
                </View>
                <Pressable
                  onPress={() =>
                    Alert.alert('Delete Goal', `Delete "${g.name}"?`, [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Delete', style: 'destructive', onPress: () => deleteGoal(g.id) },
                    ])
                  }
                >
                  <Ionicons name="trash-outline" size={18} color={palette.expense} />
                </Pressable>
              </View>

              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: palette.text, fontSize: 13.5, fontFamily: CYBER_FONTS.bodyBold }}>
                  {formatCurrency(g.savedAmount, currencySymbol)} /{' '}
                  {formatCurrency(g.targetAmount, currencySymbol)}
                </Text>
                <Text style={{ color: goalColor, fontSize: 14, fontFamily: CYBER_FONTS.headingBold }}>{pct}%</Text>
              </View>

              <AnimatedProgressBar
                percent={pct}
                trackColor={palette.surfaceMuted}
                fillColor={goalColor}
                height={8}
              />

              <View style={styles.goalFooter}>
                <Text style={{ color: palette.textSecondary, fontSize: 12, fontFamily: CYBER_FONTS.body }}>
                  {rem === 0 ? 'Goal achieved!' : `${formatCurrency(rem, currencySymbol)} remaining`}
                </Text>
                <Pressable
                  onPress={() => {
                    setContribGoal(g);
                    setContribAmount('');
                    setContribAccountId(accounts[0]?.id || '');
                  }}
                  style={[
                    styles.contribBtn,
                    { backgroundColor: palette.primarySoft, borderColor: palette.primary, borderWidth: 1 },
                  ]}
                >
                  <Ionicons name="add" size={15} color={palette.primary} />
                  <Text style={{ color: palette.primary, fontSize: 11, fontFamily: CYBER_FONTS.headingBold }}>
                    ADD FUNDS
                  </Text>
                </Pressable>
              </View>
            </View>
          );
        })}

        <Pressable onPress={() => setCreateOpen(true)} style={[styles.addBtn, { backgroundColor: palette.primary }]}>
          <Ionicons name="add" size={20} color={palette.primaryText} />
          <Text style={{ color: palette.primaryText, fontSize: 14, fontFamily: CYBER_FONTS.headingBold }}>
            CREATE SAVINGS GOAL
          </Text>
        </Pressable>
      </ScrollView>

      {/* Create Goal Modal */}
      <Modal visible={createOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setCreateOpen(false)}>
        <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: palette.border }]}>
            <Pressable onPress={() => setCreateOpen(false)}>
              <Text style={{ color: palette.textSecondary, fontSize: 15, fontWeight: '600' }}>Cancel</Text>
            </Pressable>
            <Text style={{ color: palette.text, fontSize: 16, fontWeight: '800' }}>New Savings Goal</Text>
            <Pressable onPress={handleCreate}>
              <Text style={{ color: palette.primary, fontSize: 15, fontWeight: '800' }}>Save</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.scroll}>
            <View style={[styles.goalCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>Goal Name</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="e.g. Vacation Fund, New Phone"
                placeholderTextColor={palette.textMuted}
                style={[styles.input, { color: palette.text, backgroundColor: palette.surfaceMuted }]}
              />
              <Text style={[styles.label, { color: palette.textSecondary, marginTop: 10 }]}>Target Amount</Text>
              <TextInput
                value={targetText}
                onChangeText={setTargetText}
                keyboardType="decimal-pad"
                placeholder="50000"
                placeholderTextColor={palette.textMuted}
                style={[styles.input, { color: palette.text, backgroundColor: palette.surfaceMuted }]}
              />
              <Text style={[styles.label, { color: palette.textSecondary, marginTop: 10 }]}>Already Saved</Text>
              <TextInput
                value={savedText}
                onChangeText={setSavedText}
                keyboardType="decimal-pad"
                style={[styles.input, { color: palette.text, backgroundColor: palette.surfaceMuted }]}
              />
              <Text style={[styles.label, { color: palette.textSecondary, marginTop: 10 }]}>Target Date (YYYY-MM-DD)</Text>
              <TextInput
                value={deadline}
                onChangeText={setDeadline}
                style={[styles.input, { color: palette.text, backgroundColor: palette.surfaceMuted }]}
              />
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Contribute Modal */}
      <Modal visible={Boolean(contribGoal)} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setContribGoal(null)}>
        <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: palette.border }]}>
            <Pressable onPress={() => setContribGoal(null)}>
              <Text style={{ color: palette.textSecondary, fontSize: 15, fontWeight: '600' }}>Cancel</Text>
            </Pressable>
            <Text style={{ color: palette.text, fontSize: 16, fontWeight: '800' }}>Contribute to Goal</Text>
            <Pressable onPress={handleContribute}>
              <Text style={{ color: palette.primary, fontSize: 15, fontWeight: '800' }}>Add</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.scroll}>
            <View style={[styles.goalCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={{ color: palette.text, fontSize: 16, fontWeight: '800' }}>{contribGoal?.name}</Text>
              <Text style={[styles.label, { color: palette.textSecondary, marginTop: 8 }]}>Amount ({currencySymbol})</Text>
              <TextInput
                value={contribAmount}
                onChangeText={setContribAmount}
                keyboardType="decimal-pad"
                placeholder="2000"
                placeholderTextColor={palette.textMuted}
                style={[styles.input, { color: palette.text, backgroundColor: palette.surfaceMuted }]}
              />
              <Text style={[styles.label, { color: palette.textSecondary, marginTop: 10 }]}>
                Deduct from Account (Optional)
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Pressable
                  onPress={() => setContribAccountId('')}
                  style={[
                    styles.accChip,
                    { backgroundColor: contribAccountId === '' ? palette.primary : palette.surfaceMuted },
                  ]}
                >
                  <Text style={{ color: contribAccountId === '' ? palette.primaryText : palette.text, fontSize: 12, fontFamily: CYBER_FONTS.bodyBold }}>
                    Track Only
                  </Text>
                </Pressable>
                {accounts.map((a) => (
                  <Pressable
                    key={a.id}
                    onPress={() => setContribAccountId(a.id)}
                    style={[
                      styles.accChip,
                      { backgroundColor: contribAccountId === a.id ? palette.primary : palette.surfaceMuted },
                    ]}
                  >
                    <Text style={{ color: contribAccountId === a.id ? palette.primaryText : palette.text, fontSize: 12, fontFamily: CYBER_FONTS.bodyBold }}>
                      {a.name}
                    </Text>
                  </Pressable>
                ))}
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
  goalCard: { borderRadius: CYBER_RADII.card, borderWidth: 1, padding: 16, gap: 10 },
  goalTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  iconBox: { width: 40, height: 40, borderRadius: CYBER_RADII.control, alignItems: 'center', justifyContent: 'center' },
  track: { height: 8, borderRadius: CYBER_RADII.sharp, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: CYBER_RADII.sharp },
  goalFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  contribBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 7, borderRadius: CYBER_RADII.control },
  addBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: CYBER_RADII.control },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1 },
  label: { fontSize: 11, fontFamily: CYBER_FONTS.heading, marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: { borderRadius: CYBER_RADII.control, paddingHorizontal: 12, paddingVertical: 11, fontSize: 15, fontFamily: CYBER_FONTS.body },
  accChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: CYBER_RADII.control },
});
