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

import { AnimatedProgressBar, CashlyPressable } from '@/components/CashlyMotion';
import { CYBER_FONTS, CYBER_RADII } from '@/constants/financeTheme';
import { usePalette } from '@/hooks/usePalette';
import { useFinanceStore } from '@/store/useFinanceStore';
import { Loan } from '@/types/finance';
import { buildAmortizationSchedule, calculateEMI } from '@/utils/financeMath';
import { formatCurrency, getTodayISO } from '@/utils/format';

export default function LoansScreen() {
  const palette = usePalette();
  const loans = useFinanceStore((s) => s.loans);
  const accounts = useFinanceStore((s) => s.accounts);
  const currencySymbol = useFinanceStore((s) => s.settings.currencySymbol);
  const addLoan = useFinanceStore((s) => s.addLoan);
  const payLoanEmi = useFinanceStore((s) => s.payLoanEmi);
  const deleteLoan = useFinanceStore((s) => s.deleteLoan);

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [lender, setLender] = useState('');
  const [principalText, setPrincipalText] = useState('');
  const [rateText, setRateText] = useState('9.5');
  const [tenureText, setTenureText] = useState('24');
  const [dueDayText, setDueDayText] = useState('5');
  const [accountId, setAccountId] = useState(accounts[0]?.id || '');
  const [reminderEnabled, setReminderEnabled] = useState(true);

  const [scheduleLoan, setScheduleLoan] = useState<Loan | null>(null);

  const previewEmi = useMemo(() => {
    const p = Number(principalText || 0);
    const r = Number(rateText || 0);
    const n = Number(tenureText || 0);
    return calculateEMI(p, r, n);
  }, [principalText, rateText, tenureText]);

  const scheduleRows = useMemo(
    () => (scheduleLoan ? buildAmortizationSchedule(scheduleLoan) : []),
    [scheduleLoan]
  );

  const handleSave = async () => {
    const p = Number(principalText.replace(/,/g, '').trim());
    const r = Number(rateText.trim());
    const n = Number(tenureText.trim());
    const due = Math.min(28, Math.max(1, Number(dueDayText.trim() || '5')));
    if (!name.trim() || !p || p <= 0 || isNaN(r) || !n || n <= 0) {
      Alert.alert('Invalid Loan', 'Enter loan name, principal, interest rate, and tenure in months.');
      return;
    }
    await addLoan({
      name: name.trim(),
      lender: lender.trim() || 'Bank / Lender',
      principalAmount: p,
      annualInterestRate: r,
      tenureMonths: Math.round(n),
      startDate: getTodayISO(),
      dueDay: due,
      accountId: accountId || accounts[0]?.id || '',
      reminderEnabled,
    });
    setCreateOpen(false);
    setName('');
    setLender('');
    setPrincipalText('');
  };

  const handlePayEmi = (loan: Loan) => {
    Alert.alert(
      'Record EMI Payment',
      `Pay ${formatCurrency(loan.emiAmount, currencySymbol)} for "${loan.name}"? This also logs an expense transaction.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Pay EMI', onPress: () => payLoanEmi(loan.id) },
      ]
    );
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {loans.map((loan) => {
          const pct = Math.min(100, Math.round((loan.paidMonths / Math.max(1, loan.tenureMonths)) * 100));
          return (
            <View
              key={loan.id}
              style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
            >
              <View style={styles.topRow}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: palette.text, fontSize: 16, fontWeight: '800' }}>{loan.name}</Text>
                  <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                    {loan.lender} • {loan.annualInterestRate}% p.a. • Due day {loan.dueDay}
                  </Text>
                </View>
                <View
                  style={[
                    styles.statusPill,
                    { backgroundColor: loan.status === 'closed' ? palette.incomeSoft : palette.warningSoft },
                  ]}
                >
                  <Text
                    style={{
                      color: loan.status === 'closed' ? palette.income : palette.warning,
                      fontSize: 11,
                      fontWeight: '800',
                    }}
                  >
                    {loan.status.toUpperCase()}
                  </Text>
                </View>
              </View>

              <View style={styles.statsGrid}>
                <View style={styles.statCol}>
                  <Text style={{ color: palette.textMuted, fontSize: 11 }}>Monthly EMI</Text>
                  <Text style={{ color: palette.text, fontSize: 15, fontWeight: '800' }}>
                    {formatCurrency(loan.emiAmount, currencySymbol)}
                  </Text>
                </View>
                <View style={styles.statCol}>
                  <Text style={{ color: palette.textMuted, fontSize: 11 }}>Remaining</Text>
                  <Text style={{ color: palette.expense, fontSize: 15, fontWeight: '800' }}>
                    {formatCurrency(loan.remainingPrincipal, currencySymbol)}
                  </Text>
                </View>
                <View style={styles.statCol}>
                  <Text style={{ color: palette.textMuted, fontSize: 11 }}>Progress</Text>
                  <Text style={{ color: palette.primary, fontSize: 15, fontWeight: '800' }}>
                    {loan.paidMonths}/{loan.tenureMonths} mo
                  </Text>
                </View>
              </View>

              <AnimatedProgressBar
                percent={pct}
                trackColor={palette.surfaceMuted}
                fillColor={palette.primary}
                height={8}
              />

              <View style={styles.btnRow}>
                {loan.status === 'active' && (
                  <CashlyPressable
                    haptic
                    onPress={() => handlePayEmi(loan)}
                    style={[styles.actionBtn, { backgroundColor: palette.primary }]}
                  >
                    <Text style={{ color: palette.primaryText, fontSize: 11, fontFamily: CYBER_FONTS.headingBold }}>
                      PAY EMI
                    </Text>
                  </CashlyPressable>
                )}
                <Pressable
                  onPress={() => setScheduleLoan(loan)}
                  style={[styles.actionBtn, { backgroundColor: palette.surfaceMuted }]}
                >
                  <Text style={{ color: palette.text, fontSize: 12, fontWeight: '700' }}>Schedule</Text>
                </Pressable>
                <Pressable
                  onPress={() =>
                    Alert.alert('Delete Loan', `Remove "${loan.name}"?`, [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Delete', style: 'destructive', onPress: () => deleteLoan(loan.id) },
                    ])
                  }
                  style={[styles.actionBtn, { backgroundColor: palette.expenseSoft }]}
                >
                  <Text style={{ color: palette.expense, fontSize: 12, fontWeight: '700' }}>Delete</Text>
                </Pressable>
              </View>
            </View>
          );
        })}

        <Pressable
          onPress={() => {
            setAccountId(accounts[0]?.id || '');
            setCreateOpen(true);
          }}
          style={[styles.addBtn, { backgroundColor: palette.primary }]}
        >
          <Ionicons name="add" size={20} color={palette.primaryText} />
          <Text style={{ color: palette.primaryText, fontSize: 14, fontFamily: CYBER_FONTS.headingBold }}>
            ADD LOAN / EMI
          </Text>
        </Pressable>
      </ScrollView>

      {/* Add Loan Modal */}
      <Modal visible={createOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setCreateOpen(false)}>
        <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: palette.border }]}>
            <Pressable onPress={() => setCreateOpen(false)}>
              <Text style={{ color: palette.textSecondary, fontSize: 15, fontWeight: '600' }}>Cancel</Text>
            </Pressable>
            <Text style={{ color: palette.text, fontSize: 16, fontWeight: '800' }}>Add Loan / EMI</Text>
            <Pressable onPress={handleSave}>
              <Text style={{ color: palette.primary, fontSize: 15, fontWeight: '800' }}>Save</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.scroll}>
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>Loan Name</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="e.g. Car Loan, Home Loan"
                placeholderTextColor={palette.textMuted}
                style={[styles.input, { color: palette.text, backgroundColor: palette.surfaceMuted }]}
              />

              <Text style={[styles.label, { color: palette.textSecondary }]}>Lender</Text>
              <TextInput
                value={lender}
                onChangeText={setLender}
                placeholder="e.g. HDFC Bank"
                placeholderTextColor={palette.textMuted}
                style={[styles.input, { color: palette.text, backgroundColor: palette.surfaceMuted }]}
              />

              <Text style={[styles.label, { color: palette.textSecondary }]}>Principal Amount ({currencySymbol})</Text>
              <TextInput
                value={principalText}
                onChangeText={setPrincipalText}
                keyboardType="decimal-pad"
                placeholder="200000"
                placeholderTextColor={palette.textMuted}
                style={[styles.input, { color: palette.text, backgroundColor: palette.surfaceMuted }]}
              />

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, { color: palette.textSecondary }]}>Annual Rate (%)</Text>
                  <TextInput
                    value={rateText}
                    onChangeText={setRateText}
                    keyboardType="decimal-pad"
                    style={[styles.input, { color: palette.text, backgroundColor: palette.surfaceMuted }]}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, { color: palette.textSecondary }]}>Tenure (Months)</Text>
                  <TextInput
                    value={tenureText}
                    onChangeText={setTenureText}
                    keyboardType="number-pad"
                    style={[styles.input, { color: palette.text, backgroundColor: palette.surfaceMuted }]}
                  />
                </View>
              </View>

              <View style={[styles.emiPreview, { backgroundColor: palette.primarySoft }]}>
                <Text style={{ color: palette.primary, fontSize: 12, fontWeight: '700' }}>
                  CALCULATED MONTHLY EMI
                </Text>
                <Text style={{ color: palette.primary, fontSize: 22, fontWeight: '900' }}>
                  {formatCurrency(previewEmi, currencySymbol)} / mo
                </Text>
              </View>

              <Text style={[styles.label, { color: palette.textSecondary }]}>Due Day of Month (1-28)</Text>
              <TextInput
                value={dueDayText}
                onChangeText={setDueDayText}
                keyboardType="number-pad"
                style={[styles.input, { color: palette.text, backgroundColor: palette.surfaceMuted }]}
              />

              <Text style={[styles.label, { color: palette.textSecondary }]}>Payment Account</Text>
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
                  Schedule EMI due reminder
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

      {/* Amortization Schedule Modal */}
      <Modal visible={Boolean(scheduleLoan)} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setScheduleLoan(null)}>
        <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: palette.border }]}>
            <View style={{ width: 50 }} />
            <Text style={{ color: palette.text, fontSize: 16, fontWeight: '800' }}>Amortization Schedule</Text>
            <Pressable onPress={() => setScheduleLoan(null)}>
              <Text style={{ color: palette.primary, fontSize: 15, fontWeight: '800' }}>Done</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.scroll}>
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <View style={styles.schedHeader}>
                <Text style={[styles.schedCell, { color: palette.textMuted, fontWeight: '800' }]}>Mo</Text>
                <Text style={[styles.schedCell, { color: palette.textMuted, fontWeight: '800' }]}>Principal</Text>
                <Text style={[styles.schedCell, { color: palette.textMuted, fontWeight: '800' }]}>Interest</Text>
                <Text style={[styles.schedCell, { color: palette.textMuted, fontWeight: '800' }]}>Balance</Text>
              </View>
              {scheduleRows.map((row) => (
                <View key={row.month} style={[styles.schedRow, { borderTopColor: palette.border }]}>
                  <Text style={[styles.schedCell, { color: palette.text }]}>#{row.month}</Text>
                  <Text style={[styles.schedCell, { color: palette.income }]}>
                    {formatCurrency(row.principal, currencySymbol, true)}
                  </Text>
                  <Text style={[styles.schedCell, { color: palette.expense }]}>
                    {formatCurrency(row.interest, currencySymbol, true)}
                  </Text>
                  <Text style={[styles.schedCell, { color: palette.textSecondary }]}>
                    {formatCurrency(row.balance, currencySymbol, true)}
                  </Text>
                </View>
              ))}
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
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: CYBER_RADII.control },
  statsGrid: { flexDirection: 'row' },
  statCol: { flex: 1, gap: 2 },
  track: { height: 8, borderRadius: CYBER_RADII.sharp, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: CYBER_RADII.sharp },
  btnRow: { flexDirection: 'row', gap: 8 },
  actionBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: CYBER_RADII.control },
  addBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: CYBER_RADII.control },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1 },
  label: { fontSize: 11, fontFamily: CYBER_FONTS.heading, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: { borderRadius: CYBER_RADII.control, paddingHorizontal: 12, paddingVertical: 11, fontSize: 15, fontFamily: CYBER_FONTS.body },
  emiPreview: { padding: 12, borderRadius: CYBER_RADII.control, borderWidth: 1, borderColor: 'rgba(57,255,20,0.35)', alignItems: 'center', gap: 2 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: CYBER_RADII.control },
  switchRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  schedHeader: { flexDirection: 'row', paddingBottom: 6 },
  schedRow: { flexDirection: 'row', paddingVertical: 8, borderTopWidth: 1 },
  schedCell: { flex: 1, fontSize: 12 },
});
