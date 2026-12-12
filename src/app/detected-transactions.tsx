import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AnimatedListRow, CashlyPressable } from '@/components/CashlyMotion';
import { ManualSmsImportModal } from '@/components/ManualSmsImportModal';
import {
  CYBER_FONTS,
  CYBER_RADII,
  normalizeCyberColor,
} from '@/constants/financeTheme';
import { usePalette } from '@/hooks/usePalette';
import { useFinanceStore } from '@/store/useFinanceStore';
import { DetectedTransaction, SmsClassification } from '@/types/finance';
import { formatCurrency } from '@/utils/format';

const CLASSIFICATIONS: { value: SmsClassification; label: string }[] = [
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
  { value: 'refund', label: 'Refund' },
  { value: 'transfer', label: 'Transfer' },
  { value: 'needs_review', label: 'Needs Review' },
];

export default function DetectedTransactionsScreen() {
  const palette = usePalette();
  const detectedTransactions = useFinanceStore((s) => s.detectedTransactions);
  const categories = useFinanceStore((s) => s.categories);
  const accounts = useFinanceStore((s) => s.accounts);
  const currencySymbol = useFinanceStore((s) => s.settings.currencySymbol);
  const smsSettings = useFinanceStore((s) => s.smsSettings);
  const smsPermissionStatus = useFinanceStore((s) => s.smsPermissionStatus);

  const scanHistoricalSmsNow = useFinanceStore((s) => s.scanHistoricalSmsNow);
  const updateDetectedItem = useFinanceStore((s) => s.updateDetectedItem);
  const confirmDetectedTransaction = useFinanceStore((s) => s.confirmDetectedTransaction);
  const ignoreDetectedTransaction = useFinanceStore((s) => s.ignoreDetectedTransaction);
  const deleteDetectedTransaction = useFinanceStore((s) => s.deleteDetectedTransaction);

  const [manualOpen, setManualOpen] = useState(false);
  const [scanning, setScanning] = useState(false);

  const [editingItem, setEditingItem] = useState<DetectedTransaction | null>(null);
  const [editAmount, setEditAmount] = useState('');
  const [editMerchant, setEditMerchant] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editType, setEditType] = useState<SmsClassification>('expense');
  const [editCategoryId, setEditCategoryId] = useState('cat_other');
  const [editAccountId, setEditAccountId] = useState('');

  const [catPickerItem, setCatPickerItem] = useState<DetectedTransaction | null>(null);
  const [typePickerItem, setTypePickerItem] = useState<DetectedTransaction | null>(null);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const handleScan = async () => {
    setScanning(true);
    const res = await scanHistoricalSmsNow();
    setScanning(false);
    if (!res.ok) {
      Alert.alert('SMS Scan', res.error || 'Unable to scan SMS inbox.');
    } else if (res.summary) {
      Alert.alert(
        'Scan Complete',
        `Scanned ${res.summary.scannedCount} messages • ${res.summary.detectedCount} new detected • ${res.summary.duplicateCount} duplicates skipped.`
      );
    }
  };

  const handleConfirm = async (id: string) => {
    const res = await confirmDetectedTransaction(id);
    if (!res.ok) {
      Alert.alert('Cannot Confirm', res.error || 'Error confirming transaction.');
      return;
    }
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  };

  const openEditor = (item: DetectedTransaction) => {
    setEditingItem(item);
    setEditAmount(String(item.amount));
    setEditMerchant(item.merchant);
    setEditDate(item.transactionDate);
    setEditType(item.classification);
    setEditCategoryId(item.suggestedCategoryId);
    setEditAccountId(item.suggestedAccountId || accounts[0]?.id || '');
  };

  const handleSaveEdit = async () => {
    if (!editingItem) return;
    const amt = Number(editAmount.replace(/,/g, '').trim());
    if (!amt || isNaN(amt) || amt <= 0) {
      Alert.alert('Invalid Amount', 'Enter a positive amount.');
      return;
    }
    const categoryChanged = editCategoryId !== editingItem.suggestedCategoryId;
    await updateDetectedItem(
      {
        ...editingItem,
        amount: amt,
        merchant: editMerchant.trim() || editingItem.merchant,
        transactionDate: /^\d{4}-\d{2}-\d{2}$/.test(editDate) ? editDate : editingItem.transactionDate,
        classification: editType,
        suggestedCategoryId: editCategoryId,
        suggestedAccountId: editAccountId || editingItem.suggestedAccountId,
      },
      categoryChanged
    );
    setEditingItem(null);
  };

  const getTypeStyle = (cls: SmsClassification) => {
    if (cls === 'income' || cls === 'refund') {
      return { color: palette.income, bg: palette.incomeSoft };
    }
    if (cls === 'transfer') {
      return { color: palette.transfer, bg: palette.transferSoft };
    }
    if (cls === 'needs_review') {
      return { color: palette.warning, bg: palette.warningSoft };
    }
    return { color: palette.expense, bg: palette.expenseSoft };
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {/* Top Action Bar */}
        <View style={[styles.topCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={{ color: palette.text, fontSize: 14, fontWeight: '800' }}>
            Pending Review ({detectedTransactions.length})
          </Text>
          <Text style={{ color: palette.textMuted, fontSize: 12, lineHeight: 17 }}>
            Detected SMS transactions are staged here first and never affect your balances or reports until you confirm them.
          </Text>
          <View style={styles.topBtns}>
            <Pressable
              onPress={() => setManualOpen(true)}
              style={[styles.topBtn, { backgroundColor: palette.primary }]}
            >
              <Ionicons name="clipboard-outline" size={16} color={palette.primaryText} />
              <Text style={{ color: palette.primaryText, fontSize: 12, fontFamily: CYBER_FONTS.headingBold }}>
                IMPORT BANK SMS MANUALLY
              </Text>
            </Pressable>
            {smsSettings.enabled && smsPermissionStatus.readSmsGranted && (
              <Pressable
                onPress={handleScan}
                disabled={scanning}
                style={[styles.scanBtn, { backgroundColor: palette.primarySoft }]}
              >
                <Ionicons name="refresh" size={16} color={palette.primary} />
                <Text style={{ color: palette.primary, fontSize: 13, fontWeight: '800' }}>
                  {scanning ? 'Scanning...' : 'Scan Inbox'}
                </Text>
              </Pressable>
            )}
          </View>
        </View>

        {/* Pending List */}
        {detectedTransactions.map((item) => {
          const cat = catMap.get(item.suggestedCategoryId);
          const catColor = normalizeCyberColor(
            cat?.color,
            item.classification === 'income' || item.classification === 'refund' ? 'income' : 'expense'
          );
          const acc = item.suggestedAccountId ? accMap.get(item.suggestedAccountId) : undefined;
          const badge = getTypeStyle(item.classification);

          return (
            <AnimatedListRow key={item.id}>
              <View
                style={[styles.itemCard, { backgroundColor: palette.surface, borderColor: palette.border }]}
              >
              <View style={styles.itemHeader}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: palette.text, fontSize: 15, fontFamily: CYBER_FONTS.bodyBold }}>
                    {item.merchant}
                  </Text>
                  <Text style={{ color: palette.textMuted, fontSize: 12, fontFamily: CYBER_FONTS.body }}>
                    {item.bankName || item.senderId}
                    {item.accountSuffix ? ` • A/C XX${item.accountSuffix}` : ''}
                    {acc ? ` (${acc.name})` : ''}
                  </Text>
                </View>
                <Text style={{ color: badge.color, fontSize: 16, fontFamily: CYBER_FONTS.headingBold }}>
                  {formatCurrency(item.amount, currencySymbol)}
                </Text>
              </View>

              <View style={styles.metaChips}>
                <Pressable
                  onPress={() => setTypePickerItem(item)}
                  style={[styles.chip, { backgroundColor: badge.bg }]}
                >
                  <Text style={{ color: badge.color, fontSize: 10.5, fontFamily: CYBER_FONTS.heading }}>
                    {item.classification.replace('_', ' ').toUpperCase()} ▾
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setCatPickerItem(item)}
                  style={[styles.chip, { backgroundColor: `${catColor}20` }]}
                >
                  <Ionicons name={(cat?.icon || 'pricetag') as any} size={12} color={catColor} />
                  <Text style={{ color: palette.text, fontSize: 11, fontFamily: CYBER_FONTS.bodyBold }}>
                    {cat?.name || 'Other'} ▾
                  </Text>
                </Pressable>

                <View style={[styles.chip, { backgroundColor: palette.surfaceMuted }]}>
                  <Text style={{ color: palette.textSecondary, fontSize: 11, fontFamily: CYBER_FONTS.bodyMedium }}>
                    {item.detectionSource}
                  </Text>
                </View>
              </View>

              <Text style={{ color: palette.textMuted, fontSize: 11, fontFamily: CYBER_FONTS.body }}>
                {item.transactionDate} {item.transactionTime}
                {item.referenceNumber ? ` • Ref ${item.referenceNumber}` : ''}
              </Text>

              {/* Actions */}
              <View style={styles.actionsRow}>
                <CashlyPressable
                  haptic
                  onPress={() => handleConfirm(item.id)}
                  style={[styles.confirmBtn, { backgroundColor: palette.income }]}
                >
                  <Ionicons name="checkmark-circle-outline" size={16} color={palette.primaryText} />
                  <Text style={{ color: palette.primaryText, fontSize: 11, fontFamily: CYBER_FONTS.headingBold }}>
                    CONFIRM
                  </Text>
                </CashlyPressable>
                <CashlyPressable
                  onPress={() => openEditor(item)}
                  style={[styles.secBtn, { backgroundColor: palette.surfaceMuted }]}
                >
                  <Text style={{ color: palette.text, fontSize: 12, fontFamily: CYBER_FONTS.bodyBold }}>Edit</Text>
                </CashlyPressable>
                <CashlyPressable
                  onPress={() => ignoreDetectedTransaction(item.id)}
                  style={[styles.secBtn, { backgroundColor: palette.surfaceMuted }]}
                >
                  <Text style={{ color: palette.textSecondary, fontSize: 12, fontFamily: CYBER_FONTS.bodyBold }}>
                    Ignore
                  </Text>
                </CashlyPressable>
                <CashlyPressable
                  onPress={() =>
                    Alert.alert('Delete Record', `Delete detected entry "${item.merchant}"?`, [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Delete',
                        style: 'destructive',
                        onPress: () => deleteDetectedTransaction(item.id),
                      },
                    ])
                  }
                  style={[styles.secBtn, { backgroundColor: palette.expenseSoft }]}
                >
                  <Ionicons name="trash-outline" size={14} color={palette.expense} />
                </CashlyPressable>
              </View>
            </View>
          </AnimatedListRow>
          );
        })}

        {detectedTransactions.length === 0 && (
          <View style={[styles.emptyCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Ionicons name="checkmark-done-circle-outline" size={34} color={palette.income} />
            <Text style={{ color: palette.text, fontSize: 15, fontWeight: '800' }}>
              No Pending Bank SMS Transactions
            </Text>
            <Text style={{ color: palette.textMuted, fontSize: 12, textAlign: 'center' }}>
              Tap &quot;Import Bank SMS Manually&quot; above to test or paste a bank SMS, or enable automatic SMS detection in Settings on a development build / APK.
            </Text>
          </View>
        )}
      </ScrollView>

      <ManualSmsImportModal visible={manualOpen} onClose={() => setManualOpen(false)} />

      {/* Category Picker Modal */}
      <Modal
        visible={Boolean(catPickerItem)}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setCatPickerItem(null)}
      >
        <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: palette.border }]}>
            <View style={{ width: 50 }} />
            <Text style={{ color: palette.text, fontSize: 16, fontWeight: '800' }}>Choose Category</Text>
            <Pressable onPress={() => setCatPickerItem(null)}>
              <Text style={{ color: palette.primary, fontSize: 15, fontWeight: '800' }}>Done</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.scroll}>
            <View style={styles.catGrid}>
              {categories.map((c) => {
                const active = catPickerItem?.suggestedCategoryId === c.id;
                const catColor = normalizeCyberColor(c.color, c.type === 'income' ? 'income' : 'expense');
                return (
                  <Pressable
                    key={c.id}
                    onPress={async () => {
                      if (!catPickerItem) return;
                      await updateDetectedItem(
                        { ...catPickerItem, suggestedCategoryId: c.id },
                        true
                      );
                      setCatPickerItem(null);
                    }}
                    style={[
                      styles.catOption,
                      {
                        backgroundColor: active ? `${catColor}22` : palette.surface,
                        borderColor: active ? catColor : palette.border,
                      },
                    ]}
                  >
                    <Ionicons name={c.icon as any} size={18} color={catColor} />
                    <Text style={{ color: palette.text, fontSize: 13, fontFamily: CYBER_FONTS.bodyBold }}>
                      {c.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Type Picker Modal */}
      <Modal
        visible={Boolean(typePickerItem)}
        transparent
        animationType="fade"
        onRequestClose={() => setTypePickerItem(null)}
      >
        <View style={styles.overlay}>
          <View style={[styles.dialog, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={{ color: palette.text, fontSize: 16, fontWeight: '800' }}>
              Change Transaction Type
            </Text>
            {CLASSIFICATIONS.map((opt) => (
              <Pressable
                key={opt.value}
                onPress={async () => {
                  if (!typePickerItem) return;
                  await updateDetectedItem({ ...typePickerItem, classification: opt.value }, false);
                  setTypePickerItem(null);
                }}
                style={[styles.typeRow, { backgroundColor: palette.surfaceMuted }]}
              >
                <Text style={{ color: palette.text, fontWeight: '700', fontSize: 14 }}>{opt.label}</Text>
              </Pressable>
            ))}
            <Pressable onPress={() => setTypePickerItem(null)} style={{ alignSelf: 'center', paddingTop: 6 }}>
              <Text style={{ color: palette.textMuted, fontWeight: '700' }}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Edit Detected Item Modal */}
      <Modal
        visible={Boolean(editingItem)}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setEditingItem(null)}
      >
        <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: palette.border }]}>
            <Pressable onPress={() => setEditingItem(null)}>
              <Text style={{ color: palette.textSecondary, fontSize: 15, fontWeight: '600' }}>Cancel</Text>
            </Pressable>
            <Text style={{ color: palette.text, fontSize: 16, fontWeight: '800' }}>Edit Detected SMS</Text>
            <Pressable onPress={handleSaveEdit}>
              <Text style={{ color: palette.primary, fontSize: 15, fontWeight: '800' }}>Save</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.scroll}>
            <View style={[styles.itemCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>Merchant / Title</Text>
              <TextInput
                value={editMerchant}
                onChangeText={setEditMerchant}
                style={[styles.input, { color: palette.text, backgroundColor: palette.surfaceMuted }]}
              />

              <Text style={[styles.label, { color: palette.textSecondary }]}>Amount</Text>
              <TextInput
                value={editAmount}
                onChangeText={setEditAmount}
                keyboardType="decimal-pad"
                style={[styles.input, { color: palette.text, backgroundColor: palette.surfaceMuted }]}
              />

              <Text style={[styles.label, { color: palette.textSecondary }]}>Date (YYYY-MM-DD)</Text>
              <TextInput
                value={editDate}
                onChangeText={setEditDate}
                style={[styles.input, { color: palette.text, backgroundColor: palette.surfaceMuted }]}
              />

              <Text style={[styles.label, { color: palette.textSecondary }]}>Type</Text>
              <View style={styles.wrapRow}>
                {CLASSIFICATIONS.map((c) => (
                  <Pressable
                    key={c.value}
                    onPress={() => setEditType(c.value)}
                    style={[
                      styles.pill,
                      { backgroundColor: editType === c.value ? palette.primary : palette.surfaceMuted },
                    ]}
                  >
                    <Text style={{ color: editType === c.value ? palette.primaryText : palette.text, fontSize: 12, fontFamily: CYBER_FONTS.bodyBold }}>
                      {c.label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={[styles.label, { color: palette.textSecondary }]}>Account</Text>
              <View style={styles.wrapRow}>
                {accounts.map((a) => (
                  <Pressable
                    key={a.id}
                    onPress={() => setEditAccountId(a.id)}
                    style={[
                      styles.pill,
                      { backgroundColor: editAccountId === a.id ? palette.primary : palette.surfaceMuted },
                    ]}
                  >
                    <Text style={{ color: editAccountId === a.id ? palette.primaryText : palette.text, fontSize: 12, fontFamily: CYBER_FONTS.bodyBold }}>
                      {a.name}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={[styles.label, { color: palette.textSecondary }]}>Category</Text>
              <View style={styles.wrapRow}>
                {categories.map((c) => {
                  const catColor = normalizeCyberColor(c.color, c.type === 'income' ? 'income' : 'expense');
                  return (
                    <Pressable
                      key={c.id}
                      onPress={() => setEditCategoryId(c.id)}
                      style={[
                        styles.pill,
                        {
                          backgroundColor:
                            editCategoryId === c.id ? `${catColor}28` : palette.surfaceMuted,
                          borderColor: editCategoryId === c.id ? catColor : palette.border,
                          borderWidth: 1,
                        },
                      ]}
                    >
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
  scroll: { padding: 16, gap: 12 },
  topCard: { borderRadius: CYBER_RADII.card, borderWidth: 1, padding: 14, gap: 10 },
  topBtns: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  topBtn: {
    flex: 1,
    minWidth: 180,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: CYBER_RADII.control,
  },
  scanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: CYBER_RADII.control,
    borderWidth: 1,
    borderColor: 'rgba(57,255,20,0.4)',
  },
  itemCard: { borderRadius: CYBER_RADII.card, borderWidth: 1, padding: 14, gap: 10 },
  itemHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  metaChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: CYBER_RADII.control,
  },
  actionsRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
  confirmBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    borderRadius: CYBER_RADII.control,
  },
  secBtn: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: CYBER_RADII.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCard: { borderRadius: CYBER_RADII.card, borderWidth: 1, padding: 28, alignItems: 'center', gap: 8 },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
  },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: CYBER_RADII.control,
    borderWidth: 1,
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(8,8,8,0.82)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  dialog: { width: '100%', maxWidth: 340, borderRadius: CYBER_RADII.card, borderWidth: 1, padding: 18, gap: 10 },
  typeRow: { paddingVertical: 11, paddingHorizontal: 14, borderRadius: CYBER_RADII.control },
  label: { fontSize: 11, fontFamily: CYBER_FONTS.heading, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: { borderRadius: CYBER_RADII.control, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, fontFamily: CYBER_FONTS.body },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { paddingHorizontal: 11, paddingVertical: 8, borderRadius: CYBER_RADII.control },
});
