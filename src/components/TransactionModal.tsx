import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CashlyPressable } from '@/components/CashlyMotion';
import {
  CYBER_FONTS,
  CYBER_RADII,
  normalizeCyberColor,
} from '@/constants/financeTheme';
import { usePalette } from '@/hooks/usePalette';
import { captureReceiptWithCamera, pickReceiptFromGallery } from '@/services/receipts';
import {
  parseNaturalLanguageTransaction,
  speakTextSafely,
  startWebSpeechDictation,
} from '@/services/voiceEntry';
import { useFinanceStore } from '@/store/useFinanceStore';
import { Transaction, TransactionType } from '@/types/finance';
import { getTodayISO, toISODate } from '@/utils/format';

export interface TransactionModalProps {
  visible: boolean;
  initialType?: TransactionType;
  initialDate?: string;
  editingTransaction?: Transaction | null;
  focusSmartEntry?: boolean;
  onClose: () => void;
}

export function TransactionModal({
  visible,
  initialType = 'expense',
  initialDate,
  editingTransaction,
  focusSmartEntry = false,
  onClose,
}: TransactionModalProps) {
  const palette = usePalette();
  const accounts = useFinanceStore((s) => s.accounts);
  const categories = useFinanceStore((s) => s.categories);
  const currencySymbol = useFinanceStore((s) => s.settings.currencySymbol);
  const capabilities = useFinanceStore((s) => s.capabilities);
  const addTransaction = useFinanceStore((s) => s.addTransaction);
  const updateTransaction = useFinanceStore((s) => s.updateTransaction);
  const deleteTransaction = useFinanceStore((s) => s.deleteTransaction);

  const [type, setType] = useState<TransactionType>(initialType);
  const [amountText, setAmountText] = useState('');
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(initialDate || getTodayISO());
  const [accountId, setAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [receiptUri, setReceiptUri] = useState<string | null>(null);
  const [smartText, setSmartText] = useState('');
  const [smartFeedback, setSmartFeedback] = useState('');
  const [showVoiceNotice, setShowVoiceNotice] = useState(focusSmartEntry);
  const [isListening, setIsListening] = useState(false);

  const filteredCategories = useMemo(() => {
    if (type === 'transfer') {
      return categories.filter((c) => c.id === 'cat_transfer' || c.type === 'both');
    }
    return categories.filter((c) => c.type === type || c.type === 'both');
  }, [categories, type]);

  useEffect(() => {
    if (!visible) return;
    if (editingTransaction) {
      setType(editingTransaction.type);
      setAmountText(String(editingTransaction.amount));
      setTitle(editingTransaction.title);
      setNote(editingTransaction.note);
      setDate(editingTransaction.date);
      setAccountId(editingTransaction.accountId);
      setToAccountId(editingTransaction.toAccountId || '');
      setCategoryId(editingTransaction.categoryId);
      setReceiptUri(editingTransaction.receiptUri);
      setSmartText('');
      setSmartFeedback('');
      setShowVoiceNotice(false);
    } else {
      const defAcc = accounts.find((a) => a.isDefault)?.id || accounts[0]?.id || '';
      const secondAcc = accounts.find((a) => a.id !== defAcc)?.id || defAcc;
      setType(initialType);
      setAmountText('');
      setTitle('');
      setNote('');
      setDate(initialDate || getTodayISO());
      setAccountId(defAcc);
      setToAccountId(secondAcc);
      setCategoryId(initialType === 'income' ? 'cat_salary' : initialType === 'transfer' ? 'cat_transfer' : 'cat_food');
      setReceiptUri(null);
      setSmartText('');
      setSmartFeedback('');
      setShowVoiceNotice(focusSmartEntry);
    }
  }, [visible, editingTransaction, initialType, initialDate, focusSmartEntry, accounts]);

  const handleApplySmartParse = (overrideText?: string) => {
    const raw = (overrideText ?? smartText).trim();
    if (!raw) return;
    const parsed = parseNaturalLanguageTransaction(raw, categories, accounts);
    setType(parsed.type);
    if (parsed.amount !== null) setAmountText(String(parsed.amount));
    setTitle(parsed.title);
    setCategoryId(parsed.categoryId);
    if (parsed.accountId) setAccountId(parsed.accountId);
    setDate(parsed.date);

    const catName = categories.find((c) => c.id === parsed.categoryId)?.name || 'Other';
    const msg =
      parsed.amount !== null
        ? `Parsed ${parsed.type}: ${currencySymbol}${parsed.amount} for "${parsed.title}" (${catName})`
        : `Parsed title & category (${catName}). Enter amount below.`;
    setSmartFeedback(msg);
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  };

  const handleVoiceMicPress = () => {
    if (capabilities.speechRecognitionSupported) {
      setIsListening(true);
      startWebSpeechDictation(
        (transcript) => {
          setIsListening(false);
          setSmartText(transcript);
          handleApplySmartParse(transcript);
        },
        (errMsg) => {
          setIsListening(false);
          setSmartFeedback(errMsg);
        }
      );
      return;
    }

    // Expo Go Android/iOS fallback: honest explanation + keyboard mic guidance
    setShowVoiceNotice(true);
    setSmartFeedback(
      'Expo Go does not bundle native SpeechRecognizer (requires a custom dev build/APK). Tap the Smart Entry box and use your Android keyboard mic to dictate, e.g. "Spent 350 on lunch from Cash".'
    );
  };

  const handlePickGallery = async () => {
    const res = await pickReceiptFromGallery();
    if (res.error) {
      Alert.alert('Receipt Picker', res.error);
      return;
    }
    if (res.uri) setReceiptUri(res.uri);
  };

  const handleTakePhoto = async () => {
    const res = await captureReceiptWithCamera();
    if (res.error) {
      Alert.alert('Camera Receipt', res.error);
      return;
    }
    if (res.uri) setReceiptUri(res.uri);
  };

  const handleSave = async () => {
    const amount = Number(amountText.replace(/,/g, '').trim());
    if (!amount || isNaN(amount) || amount <= 0) {
      Alert.alert('Invalid Amount', 'Please enter an amount greater than 0.');
      return;
    }
    if (!accountId) {
      Alert.alert('No Account', 'Please create or select an account first.');
      return;
    }
    if (type === 'transfer' && (!toAccountId || toAccountId === accountId)) {
      Alert.alert('Invalid Transfer', 'Select a different destination account.');
      return;
    }
    const cleanTitle =
      title.trim() ||
      categories.find((c) => c.id === categoryId)?.name ||
      (type === 'transfer' ? 'Account Transfer' : 'Transaction');

    const resolvedCatId = type === 'transfer' ? 'cat_transfer' : categoryId || 'cat_other';

    if (editingTransaction) {
      await updateTransaction({
        ...editingTransaction,
        type,
        amount,
        title: cleanTitle,
        note: note.trim(),
        date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : getTodayISO(),
        accountId,
        toAccountId: type === 'transfer' ? toAccountId : null,
        categoryId: resolvedCatId,
        receiptUri,
      });
    } else {
      await addTransaction({
        type,
        amount,
        title: cleanTitle,
        note: note.trim(),
        date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : getTodayISO(),
        accountId,
        toAccountId: type === 'transfer' ? toAccountId : null,
        categoryId: resolvedCatId,
        receiptUri,
        recurringId: null,
      });
    }

    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    onClose();
  };

  const handleDelete = () => {
    if (!editingTransaction) return;
    Alert.alert('Delete Transaction', `Delete "${editingTransaction.title}"? Account balance will be updated.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteTransaction(editingTransaction.id);
          onClose();
        },
      },
    ]);
  };

  const yesterdayISO = (() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return toISODate(d);
  })();

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={[styles.container, { backgroundColor: palette.background }]}>
        <View style={[styles.header, { borderBottomColor: palette.border }]}>
          <Pressable onPress={onClose} style={styles.headerBtn}>
            <Text style={{ color: palette.textSecondary, fontSize: 15, fontWeight: '600' }}>Cancel</Text>
          </Pressable>
          <Text style={[styles.headerTitle, { color: palette.text }]}>
            {editingTransaction ? 'EDIT ENTRY' : 'NEW ENTRY'}
          </Text>
          <Pressable onPress={handleSave} style={styles.headerBtn}>
            <Text style={{ color: palette.primary, fontSize: 14, fontFamily: CYBER_FONTS.headingBold, textAlign: 'right' }}>
              SAVE
            </Text>
          </Pressable>
        </View>

        <Animated.View entering={FadeIn.duration(220)} style={{ flex: 1 }}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            {/* Smart / Voice NLP Bar */}
            {!editingTransaction && (
              <View style={[styles.smartBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                <View style={styles.smartHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name="mic-outline" size={16} color={palette.primary} />
                    <Text style={[styles.smartLabel, { color: palette.text }]}>
                      Smart / Voice Quick Entry
                    </Text>
                  </View>
                  <Pressable onPress={handleVoiceMicPress} style={[styles.micBadge, { backgroundColor: palette.primarySoft }]}>
                    <Ionicons name={isListening ? 'radio' : 'mic'} size={14} color={palette.primary} />
                    <Text style={{ color: palette.primary, fontSize: 11, fontWeight: '700' }}>
                      {isListening ? 'Listening...' : 'Voice / Info'}
                    </Text>
                  </Pressable>
                </View>

                <View style={styles.smartInputRow}>
                  <TextInput
                    value={smartText}
                    onChangeText={setSmartText}
                    placeholder='e.g. "Spent 450 on groceries via Primary Bank"'
                    placeholderTextColor={palette.textMuted}
                    style={[
                      styles.smartInput,
                      { color: palette.text, backgroundColor: palette.surfaceMuted },
                    ]}
                    returnKeyType="done"
                    onSubmitEditing={() => handleApplySmartParse()}
                  />
                  <CashlyPressable
                    haptic
                    onPress={() => handleApplySmartParse()}
                    style={[styles.parseBtn, { backgroundColor: palette.primary }]}
                  >
                    <Text style={{ color: palette.primaryText, fontFamily: CYBER_FONTS.headingBold, fontSize: 12 }}>
                      PARSE
                    </Text>
                  </CashlyPressable>
                </View>

                {(showVoiceNotice || smartFeedback) && (
                  <View style={[styles.feedbackBox, { backgroundColor: palette.primarySoft }]}>
                    <Text style={{ color: palette.text, fontSize: 12, lineHeight: 17 }}>
                      {smartFeedback ||
                        'Tip: In Expo Go, live speech-to-text uses your Android keyboard microphone icon. Tap the text field above and dictate naturally!'}
                    </Text>
                    {smartFeedback && title ? (
                      <Pressable
                        onPress={() => speakTextSafely(`${type} ${amountText} for ${title}`)}
                        style={{ marginTop: 4, flexDirection: 'row', alignItems: 'center', gap: 4 }}
                      >
                        <Ionicons name="volume-high-outline" size={14} color={palette.primary} />
                        <Text style={{ color: palette.primary, fontSize: 12, fontWeight: '700' }}>
                          Read back aloud
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                )}
              </View>
            )}

            {/* Type Selector */}
            <View style={[styles.segmentWrap, { backgroundColor: palette.surfaceMuted }]}>
              {(['expense', 'income', 'transfer'] as TransactionType[]).map((item) => {
                const active = type === item;
                const activeBg =
                  item === 'income'
                    ? palette.income
                    : item === 'transfer'
                    ? palette.transfer
                    : palette.expense;
                return (
                  <Pressable
                    key={item}
                    onPress={() => {
                      setType(item);
                      if (item === 'income') setCategoryId('cat_salary');
                      else if (item === 'transfer') setCategoryId('cat_transfer');
                      else setCategoryId('cat_food');
                    }}
                    style={[styles.segmentBtn, active && { backgroundColor: activeBg }]}
                  >
                    <Text
                      style={[
                        styles.segmentText,
                        {
                          color: active
                            ? item === 'income'
                              ? palette.primaryText
                              : item === 'transfer'
                              ? palette.background
                              : '#FFFFFF'
                            : palette.textSecondary,
                        },
                      ]}
                    >
                      {item.toUpperCase()}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Amount */}
            <View style={[styles.amountCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={{ color: palette.textMuted, fontSize: 12, fontWeight: '700' }}>AMOUNT</Text>
              <View style={styles.amountInputRow}>
                <Text style={[styles.currencyPrefix, { color: palette.text }]}>{currencySymbol}</Text>
                <TextInput
                  value={amountText}
                  onChangeText={setAmountText}
                  placeholder="0.00"
                  placeholderTextColor={palette.textMuted}
                  keyboardType="decimal-pad"
                  style={[styles.amountInput, { color: palette.text }]}
                />
              </View>
            </View>

            {/* Title & Note */}
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Title</Text>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="What was this for?"
                placeholderTextColor={palette.textMuted}
                style={[styles.input, { color: palette.text, backgroundColor: palette.surfaceMuted }]}
              />

              <Text style={[styles.fieldLabel, { color: palette.textSecondary, marginTop: 12 }]}>
                Date (YYYY-MM-DD)
              </Text>
              <View style={styles.dateRow}>
                <TextInput
                  value={date}
                  onChangeText={setDate}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={palette.textMuted}
                  style={[
                    styles.input,
                    { flex: 1, color: palette.text, backgroundColor: palette.surfaceMuted },
                  ]}
                />
                <Pressable
                  onPress={() => setDate(getTodayISO())}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: date === getTodayISO() ? palette.primary : palette.surfaceMuted,
                    },
                  ]}
                >
                  <Text style={{ color: date === getTodayISO() ? palette.primaryText : palette.text, fontSize: 12, fontFamily: CYBER_FONTS.bodyBold }}>
                    Today
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setDate(yesterdayISO)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: date === yesterdayISO ? palette.primary : palette.surfaceMuted,
                    },
                  ]}
                >
                  <Text style={{ color: date === yesterdayISO ? palette.primaryText : palette.text, fontSize: 12, fontFamily: CYBER_FONTS.bodyBold }}>
                    Yesterday
                  </Text>
                </Pressable>
              </View>

              <Text style={[styles.fieldLabel, { color: palette.textSecondary, marginTop: 12 }]}>
                Note (Optional)
              </Text>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder="Add details, merchant, or memo"
                placeholderTextColor={palette.textMuted}
                style={[styles.input, { color: palette.text, backgroundColor: palette.surfaceMuted }]}
              />
            </View>

            {/* Account Picker */}
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                {type === 'transfer' ? 'From Account' : 'Account'}
              </Text>
              <View style={styles.wrapRow}>
                {accounts.map((acc) => {
                  const active = accountId === acc.id;
                  const accColor = normalizeCyberColor(acc.color, acc.balance >= 0 ? 'income' : 'expense');
                  return (
                    <Pressable
                      key={acc.id}
                      onPress={() => setAccountId(acc.id)}
                      style={[
                        styles.pill,
                        {
                          backgroundColor: active ? palette.primary : palette.surfaceMuted,
                          borderColor: active ? palette.primary : palette.border,
                        },
                      ]}
                    >
                      <Ionicons
                        name={acc.icon as any}
                        size={14}
                        color={active ? palette.primaryText : accColor}
                      />
                      <Text
                        style={{
                          color: active ? palette.primaryText : palette.text,
                          fontSize: 13,
                          fontFamily: CYBER_FONTS.bodyBold,
                        }}
                      >
                        {acc.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {type === 'transfer' && (
                <>
                  <Text style={[styles.fieldLabel, { color: palette.textSecondary, marginTop: 14 }]}>
                    To Account
                  </Text>
                  <View style={styles.wrapRow}>
                    {accounts
                      .filter((a) => a.id !== accountId)
                      .map((acc) => {
                        const active = toAccountId === acc.id;
                        const accColor = normalizeCyberColor(acc.color, acc.balance >= 0 ? 'income' : 'expense');
                        return (
                          <Pressable
                            key={acc.id}
                            onPress={() => setToAccountId(acc.id)}
                            style={[
                              styles.pill,
                              {
                                backgroundColor: active ? palette.transfer : palette.surfaceMuted,
                                borderColor: active ? palette.transfer : palette.border,
                              },
                            ]}
                          >
                            <Ionicons
                              name={acc.icon as any}
                              size={14}
                              color={active ? palette.background : accColor}
                            />
                            <Text
                              style={{
                                color: active ? palette.background : palette.text,
                                fontSize: 13,
                                fontFamily: CYBER_FONTS.bodyBold,
                              }}
                            >
                              {acc.name}
                            </Text>
                          </Pressable>
                        );
                      })}
                  </View>
                </>
              )}
            </View>

            {/* Category Grid */}
            {type !== 'transfer' && (
              <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Category</Text>
                <View style={styles.catGrid}>
                  {filteredCategories.map((cat) => {
                    const active = categoryId === cat.id;
                    const catColor = normalizeCyberColor(
                      cat.color,
                      type === 'income' ? 'income' : 'expense'
                    );
                    return (
                      <Pressable
                        key={cat.id}
                        onPress={() => setCategoryId(cat.id)}
                        style={[
                          styles.catChip,
                          {
                            backgroundColor: active ? `${catColor}24` : palette.surfaceMuted,
                            borderColor: active ? catColor : palette.border,
                            borderWidth: active ? 1.5 : 1,
                          },
                        ]}
                      >
                        <Ionicons name={cat.icon as any} size={16} color={catColor} />
                        <Text
                          style={{
                            color: palette.text,
                            fontSize: 12,
                            fontFamily: active ? CYBER_FONTS.bodyBold : CYBER_FONTS.bodyMedium,
                          }}
                          numberOfLines={1}
                        >
                          {cat.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Receipt Attachment */}
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Receipt Photo</Text>
              <View style={styles.receiptBtns}>
                <Pressable
                  onPress={handleTakePhoto}
                  style={[styles.receiptBtn, { backgroundColor: palette.surfaceMuted }]}
                >
                  <Ionicons name="camera-outline" size={18} color={palette.primary} />
                  <Text style={{ color: palette.text, fontWeight: '700', fontSize: 13 }}>Camera</Text>
                </Pressable>
                <Pressable
                  onPress={handlePickGallery}
                  style={[styles.receiptBtn, { backgroundColor: palette.surfaceMuted }]}
                >
                  <Ionicons name="images-outline" size={18} color={palette.primary} />
                  <Text style={{ color: palette.text, fontWeight: '700', fontSize: 13 }}>Gallery</Text>
                </Pressable>
              </View>

              {receiptUri ? (
                <View style={styles.receiptPreviewWrap}>
                  <Image source={{ uri: receiptUri }} style={styles.receiptImage} contentFit="cover" />
                  <Pressable
                    onPress={() => setReceiptUri(null)}
                    style={[styles.removeReceiptBtn, { backgroundColor: palette.expense }]}
                  >
                    <Ionicons name="close" size={16} color="#FFFFFF" />
                  </Pressable>
                </View>
              ) : null}
            </View>

            {editingTransaction ? (
              <Pressable
                onPress={handleDelete}
                style={[styles.deleteBtn, { backgroundColor: palette.expenseSoft }]}
              >
                <Ionicons name="trash-outline" size={18} color={palette.expense} />
                <Text style={{ color: palette.expense, fontWeight: '800', fontSize: 15 }}>
                  Delete Transaction
                </Text>
              </Pressable>
            ) : null}

            <View style={{ height: 28 }} />
          </ScrollView>
        </KeyboardAvoidingView>
        </Animated.View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerBtn: { minWidth: 64, paddingVertical: 4 },
  headerTitle: { fontSize: 15, fontFamily: CYBER_FONTS.headingBold, letterSpacing: 0.6 },
  scrollContent: { padding: 16, gap: 14 },
  smartBox: {
    borderRadius: CYBER_RADII.card,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  smartHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  smartLabel: { fontSize: 13, fontFamily: CYBER_FONTS.bodyBold },
  micBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: CYBER_RADII.control,
  },
  smartInputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  smartInput: {
    flex: 1,
    borderRadius: CYBER_RADII.control,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    fontFamily: CYBER_FONTS.body,
  },
  parseBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: CYBER_RADII.control,
  },
  feedbackBox: {
    padding: 10,
    borderRadius: CYBER_RADII.control,
  },
  segmentWrap: {
    flexDirection: 'row',
    borderRadius: CYBER_RADII.control,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: CYBER_RADII.sharp,
    alignItems: 'center',
  },
  segmentText: { fontSize: 12, fontFamily: CYBER_FONTS.heading, letterSpacing: 0.5 },
  amountCard: {
    borderRadius: CYBER_RADII.card,
    borderWidth: 1,
    padding: 16,
    gap: 6,
  },
  amountInputRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  currencyPrefix: { fontSize: 28, fontFamily: CYBER_FONTS.headingBold },
  amountInput: {
    flex: 1,
    fontSize: 32,
    fontFamily: CYBER_FONTS.headingBold,
    paddingVertical: 4,
  },
  card: {
    borderRadius: CYBER_RADII.card,
    borderWidth: 1,
    padding: 14,
  },
  fieldLabel: { fontSize: 11, fontFamily: CYBER_FONTS.heading, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: {
    borderRadius: CYBER_RADII.control,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
    fontFamily: CYBER_FONTS.body,
  },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 11, borderRadius: CYBER_RADII.control },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: CYBER_RADII.control,
    borderWidth: 1,
  },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: CYBER_RADII.control,
  },
  receiptBtns: { flexDirection: 'row', gap: 10 },
  receiptBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: CYBER_RADII.control,
  },
  receiptPreviewWrap: { marginTop: 12, position: 'relative' },
  receiptImage: { width: '100%', height: 180, borderRadius: CYBER_RADII.control },
  removeReceiptBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: CYBER_RADII.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: CYBER_RADII.control,
    borderWidth: 1,
    borderColor: 'rgba(255,49,49,0.45)',
  },
});
