import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CashlyPressable } from '@/components/CashlyMotion';
import { DatePickerModal, TimePickerModal } from '@/components/DateTimePickerModal';
import {
  CYBER_FONTS,
  CYBER_RADII,
  normalizeCyberColor,
} from '@/constants/financeTheme';
import { usePalette } from '@/hooks/usePalette';
import {
  BILL_TEMPLATES,
  BillTemplate,
  parseVoiceReminderText,
} from '@/services/reminderEngine';
import { speakTextSafely, startWebSpeechDictation } from '@/services/voiceEntry';
import { useFinanceStore } from '@/store/useFinanceStore';
import {
  BillTemplateKey,
  ReminderPriority,
  ReminderRepeatType,
  ReminderSoundKey,
  SmartReminder,
} from '@/types/finance';
import { getTodayISO } from '@/utils/format';

const REPEAT_OPTIONS: { value: ReminderRepeatType; label: string }[] = [
  { value: 'none', label: 'One-time' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
  { value: 'custom_days', label: 'Every N Days' },
  { value: 'weekdays', label: 'Weekdays' },
];

const WEEKDAY_PILLS = [
  { day: 1, label: 'Sun' },
  { day: 2, label: 'Mon' },
  { day: 3, label: 'Tue' },
  { day: 4, label: 'Wed' },
  { day: 5, label: 'Thu' },
  { day: 6, label: 'Fri' },
  { day: 7, label: 'Sat' },
];

const BILL_OFFSET_OPTIONS = [
  { offset: -3, label: '3 days before' },
  { offset: -1, label: '1 day before' },
  { offset: 0, label: 'On due date' },
  { offset: 1, label: '1 day after (overdue)' },
];

const SOUND_OPTIONS: { value: ReminderSoundKey; label: string }[] = [
  { value: 'default', label: 'Default' },
  { value: 'chime_high', label: 'Urgent Chime' },
  { value: 'gentle', label: 'Gentle' },
  { value: 'silent', label: 'Silent' },
];

const LINKED_ROUTES = [
  { route: '/notifications', label: 'Notification Center' },
  { route: '/recurring', label: 'Recurring Bills' },
  { route: '/loans', label: 'Loans & EMIs' },
  { route: '/budgets', label: 'Budgets' },
  { route: '/accounts', label: 'Accounts' },
  { route: '/detected-transactions', label: 'Detected SMS' },
  { route: '/(tabs)/transactions', label: 'Transactions' },
];

export interface ReminderFormPrefill {
  title?: string;
  description?: string;
  dueDate?: string;
  amount?: number | null;
  categoryId?: string | null;
  templateKey?: BillTemplateKey | null;
  repeatType?: ReminderRepeatType;
  priority?: ReminderPriority;
  linkedRoute?: string | null;
}

export function ReminderFormModal({
  visible,
  editingReminder,
  initialTemplateKey,
  prefill,
  onClose,
}: {
  visible: boolean;
  editingReminder?: SmartReminder | null;
  initialTemplateKey?: BillTemplateKey | null;
  prefill?: ReminderFormPrefill | null;
  onClose: () => void;
}) {
  const palette = usePalette();
  const categories = useFinanceStore((s) => s.categories);
  const currencySymbol = useFinanceStore((s) => s.settings.currencySymbol);
  const capabilities = useFinanceStore((s) => s.capabilities);
  const notificationPrefs = useFinanceStore((s) => s.notificationPrefs);
  const saveReminder = useFinanceStore((s) => s.saveReminder);

  const [kind, setKind] = useState<'custom' | 'bill'>('custom');
  const [templateKey, setTemplateKey] = useState<BillTemplateKey | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState(getTodayISO());
  const [dueTime, setDueTime] = useState('09:00');
  const [repeatType, setRepeatType] = useState<ReminderRepeatType>('none');
  const [repeatIntervalText, setRepeatIntervalText] = useState('1');
  const [weekdays, setWeekdays] = useState<number[]>([2, 3, 4, 5, 6]);
  const [priority, setPriority] = useState<ReminderPriority>('medium');
  const [amountText, setAmountText] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [customCategory, setCustomCategory] = useState<string | null>(null);
  const [soundKey, setSoundKey] = useState<ReminderSoundKey>(notificationPrefs.defaultSound);
  const [billOffsets, setBillOffsets] = useState<number[]>([-1, 0]);
  const [linkedRoute, setLinkedRoute] = useState<string | null>('/notifications');
  const [enabled, setEnabled] = useState(true);

  const [voiceInput, setVoiceInput] = useState('');
  const [voiceFeedback, setVoiceFeedback] = useState('');
  const [isListening, setIsListening] = useState(false);

  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [timePickerOpen, setTimePickerOpen] = useState(false);

  const applyTemplate = (tpl: BillTemplate) => {
    setKind('bill');
    setTemplateKey(tpl.key);
    setTitle(tpl.title);
    setDescription(tpl.description);
    setCategoryId(tpl.categoryId);
    setRepeatType(tpl.repeatType);
    if (tpl.key === 'mobile') setRepeatIntervalText('28');
    else setRepeatIntervalText('1');
    setPriority(tpl.priority);
    setBillOffsets(tpl.defaultOffsets);
    setLinkedRoute(tpl.linkedRoute);
  };

  useEffect(() => {
    if (!visible) return;
    setVoiceInput('');
    setVoiceFeedback('');

    if (editingReminder) {
      setKind(editingReminder.kind === 'bill' ? 'bill' : 'custom');
      setTemplateKey(editingReminder.templateKey);
      setTitle(editingReminder.title);
      setDescription(editingReminder.description);
      setDueDate(editingReminder.dueDate);
      setDueTime(editingReminder.dueTime);
      setRepeatType(editingReminder.repeatType);
      setRepeatIntervalText(String(editingReminder.repeatInterval || 1));
      setWeekdays(editingReminder.weekdays.length ? editingReminder.weekdays : [2, 3, 4, 5, 6]);
      setPriority(editingReminder.priority);
      setAmountText(editingReminder.amount !== null ? String(editingReminder.amount) : '');
      setCategoryId(editingReminder.categoryId);
      setCustomCategory(editingReminder.customCategory);
      setSoundKey(editingReminder.soundKey);
      setBillOffsets(editingReminder.billOffsets.length ? editingReminder.billOffsets : [0]);
      setLinkedRoute(editingReminder.linkedRoute);
      setEnabled(editingReminder.enabled);
      return;
    }

    if (initialTemplateKey) {
      const tpl = BILL_TEMPLATES.find((t) => t.key === initialTemplateKey);
      if (tpl) {
        applyTemplate(tpl);
        setDueDate(getTodayISO());
        setDueTime('09:00');
        setAmountText('');
        setCustomCategory(null);
        setSoundKey(notificationPrefs.defaultSound);
        setEnabled(true);
        return;
      }
    }

    setKind(prefill?.templateKey ? 'bill' : 'custom');
    setTemplateKey(prefill?.templateKey ?? null);
    setTitle(prefill?.title ?? '');
    setDescription(prefill?.description ?? '');
    setDueDate(prefill?.dueDate ?? getTodayISO());
    setDueTime('09:00');
    setRepeatType(prefill?.repeatType ?? 'none');
    setRepeatIntervalText('1');
    setWeekdays([2, 3, 4, 5, 6]);
    setPriority(prefill?.priority ?? 'medium');
    setAmountText(prefill?.amount ? String(prefill.amount) : '');
    setCategoryId(prefill?.categoryId ?? null);
    setCustomCategory(null);
    setSoundKey(notificationPrefs.defaultSound);
    setBillOffsets([-3, -1, 0, 1]);
    setLinkedRoute(prefill?.linkedRoute ?? '/notifications');
    setEnabled(true);
  }, [visible, editingReminder, initialTemplateKey, prefill, notificationPrefs.defaultSound]);

  const handleVoiceParse = (raw?: string) => {
    const text = (raw ?? voiceInput).trim();
    if (!text) return;
    const parsed = parseVoiceReminderText(text, categories);
    setTitle(parsed.title);
    setDueDate(parsed.dueDate);
    setDueTime(parsed.dueTime);
    setRepeatType(parsed.repeatType);
    setPriority(parsed.priority);
    if (parsed.amount !== null) setAmountText(String(parsed.amount));
    if (parsed.categoryId) setCategoryId(parsed.categoryId);
    if (parsed.templateKey) {
      setKind('bill');
      setTemplateKey(parsed.templateKey);
    }
    setVoiceFeedback(
      `Parsed: "${parsed.title}" on ${parsed.dueDate} at ${parsed.dueTime} (${parsed.priority} priority)`
    );
  };

  const handleMicPress = () => {
    if (capabilities.speechRecognitionSupported) {
      setIsListening(true);
      startWebSpeechDictation(
        (transcript) => {
          setIsListening(false);
          setVoiceInput(transcript);
          handleVoiceParse(transcript);
        },
        (err) => {
          setIsListening(false);
          setVoiceFeedback(err);
        }
      );
      return;
    }
    setVoiceFeedback(
      'In Expo Go on Android, tap the box above and use your keyboard microphone icon (e.g. "Pay electricity bill 1500 tomorrow at 9am").'
    );
  };

  const toggleWeekday = (day: number) => {
    setWeekdays((prev) =>
      prev.includes(day) ? (prev.length > 1 ? prev.filter((d) => d !== day) : prev) : [...prev, day]
    );
  };

  const toggleOffset = (offset: number) => {
    setBillOffsets((prev) =>
      prev.includes(offset)
        ? prev.length > 1
          ? prev.filter((o) => o !== offset)
          : prev
        : [...prev, offset].sort((a, b) => a - b)
    );
  };

  const handleSave = async () => {
    if (!title.trim()) {
      Alert.alert('Missing Title', 'Please enter a reminder title.');
      return;
    }
    const parsedAmount = amountText.trim() ? Number(amountText.replace(/,/g, '').trim()) : null;
    if (parsedAmount !== null && (isNaN(parsedAmount) || parsedAmount < 0)) {
      Alert.alert('Invalid Amount', 'Enter a valid positive amount or leave blank.');
      return;
    }
    const repeatInterval = Math.max(1, Number(repeatIntervalText || '1') || 1);

    await saveReminder({
      id: editingReminder?.id,
      title: title.trim(),
      description: description.trim(),
      kind,
      templateKey,
      dueDate: /^\d{4}-\d{2}-\d{2}$/.test(dueDate) ? dueDate : getTodayISO(),
      dueTime,
      repeatType,
      repeatInterval,
      weekdays,
      priority,
      amount: parsedAmount,
      categoryId,
      customCategory,
      soundKey,
      billOffsets: kind === 'bill' ? billOffsets : [0],
      enabled,
      status: editingReminder?.status === 'completed' || editingReminder?.status === 'paid'
        ? 'active'
        : editingReminder?.status || 'active',
      snoozedUntil: editingReminder?.snoozedUntil ?? null,
      completedAt: null,
      lastTriggeredAt: editingReminder?.lastTriggeredAt ?? null,
      linkedRoute,
    });

    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
        <View style={[styles.header, { borderBottomColor: palette.border }]}>
          <Pressable onPress={onClose} style={styles.headerBtn}>
            <Text style={{ color: palette.textSecondary, fontSize: 15, fontWeight: '600' }}>Cancel</Text>
          </Pressable>
          <Text style={[styles.headerTitle, { color: palette.text }]}>
            {editingReminder ? 'EDIT REMINDER' : 'NEW REMINDER'}
          </Text>
          <Pressable onPress={handleSave} style={styles.headerBtn}>
            <Text
              style={{
                color: palette.primary,
                fontSize: 14,
                fontFamily: CYBER_FONTS.headingBold,
                textAlign: 'right',
              }}
            >
              SAVE
            </Text>
          </Pressable>
        </View>

        <Animated.View entering={FadeIn.duration(220)} style={{ flex: 1 }}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            {/* Voice / Natural Language Quick Fill */}
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <View style={styles.rowBetween}>
                <Text style={[styles.sectionLabel, { color: palette.text }]}>
                  Voice / Smart Reminder Entry
                </Text>
                <Pressable onPress={handleMicPress} style={[styles.micBtn, { backgroundColor: palette.primarySoft }]}>
                  <Ionicons name={isListening ? 'radio' : 'mic'} size={14} color={palette.primary} />
                  <Text style={{ color: palette.primary, fontSize: 11, fontWeight: '800' }}>
                    {isListening ? 'Listening...' : 'Voice / Info'}
                  </Text>
                </Pressable>
              </View>
              <View style={styles.voiceRow}>
                <TextInput
                  value={voiceInput}
                  onChangeText={setVoiceInput}
                  placeholder='e.g. "Electricity bill 1500 tomorrow 9am"'
                  placeholderTextColor={palette.textMuted}
                  style={[styles.input, { flex: 1, color: palette.text, backgroundColor: palette.surfaceMuted }]}
                  returnKeyType="done"
                  onSubmitEditing={() => handleVoiceParse()}
                />
                <CashlyPressable
                  haptic
                  onPress={() => handleVoiceParse()}
                  style={[styles.parseBtn, { backgroundColor: palette.primary }]}
                >
                  <Text style={{ color: palette.primaryText, fontFamily: CYBER_FONTS.headingBold, fontSize: 12 }}>
                    FILL
                  </Text>
                </CashlyPressable>
              </View>
              {voiceFeedback ? (
                <View style={[styles.feedbackBox, { backgroundColor: palette.primarySoft }]}>
                  <Text style={{ color: palette.text, fontSize: 12, flex: 1 }}>{voiceFeedback}</Text>
                  {title ? (
                    <Pressable onPress={() => speakTextSafely(`${title} scheduled on ${dueDate} at ${dueTime}`)}>
                      <Ionicons name="volume-high-outline" size={16} color={palette.primary} />
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </View>

            {/* Bill Templates */}
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={[styles.sectionLabel, { color: palette.text }]}>Smart Bill Templates</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tplRow}>
                {BILL_TEMPLATES.map((tpl) => {
                  const active = templateKey === tpl.key && kind === 'bill';
                  return (
                    <Pressable
                      key={tpl.key}
                      onPress={() => applyTemplate(tpl)}
                      style={[
                        styles.tplChip,
                        {
                          backgroundColor: active ? `${tpl.color}26` : palette.surfaceMuted,
                          borderColor: active ? tpl.color : 'transparent',
                          borderWidth: 1.5,
                        },
                      ]}
                    >
                      <Ionicons name={tpl.icon as any} size={15} color={tpl.color} />
                      <Text style={{ color: palette.text, fontSize: 12, fontWeight: '700' }}>
                        {tpl.title}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            {/* Title, Description, Amount */}
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Title</Text>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="Reminder title"
                placeholderTextColor={palette.textMuted}
                style={[styles.input, { color: palette.text, backgroundColor: palette.surfaceMuted }]}
              />

              <Text style={[styles.fieldLabel, { color: palette.textSecondary, marginTop: 10 }]}>
                Description
              </Text>
              <TextInput
                value={description}
                onChangeText={setDescription}
                placeholder="Optional details or consumer number"
                placeholderTextColor={palette.textMuted}
                style={[styles.input, { color: palette.text, backgroundColor: palette.surfaceMuted }]}
              />

              <Text style={[styles.fieldLabel, { color: palette.textSecondary, marginTop: 10 }]}>
                Optional Amount ({currencySymbol})
              </Text>
              <TextInput
                value={amountText}
                onChangeText={setAmountText}
                keyboardType="decimal-pad"
                placeholder="0.00"
                placeholderTextColor={palette.textMuted}
                style={[styles.input, { color: palette.text, backgroundColor: palette.surfaceMuted }]}
              />
            </View>

            {/* Date & Time */}
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={[styles.sectionLabel, { color: palette.text }]}>Schedule Date & Time</Text>
              <View style={styles.twoCol}>
                <Pressable
                  onPress={() => setDatePickerOpen(true)}
                  style={[styles.pickerBtn, { backgroundColor: palette.surfaceMuted }]}
                >
                  <Ionicons name="calendar-outline" size={18} color={palette.primary} />
                  <Text style={{ color: palette.text, fontWeight: '700', fontSize: 14 }}>{dueDate}</Text>
                </Pressable>
                <Pressable
                  onPress={() => setTimePickerOpen(true)}
                  style={[styles.pickerBtn, { backgroundColor: palette.surfaceMuted }]}
                >
                  <Ionicons name="time-outline" size={18} color={palette.primary} />
                  <Text style={{ color: palette.text, fontWeight: '700', fontSize: 14 }}>{dueTime}</Text>
                </Pressable>
              </View>

              {/* Repeat */}
              <Text style={[styles.fieldLabel, { color: palette.textSecondary, marginTop: 12 }]}>
                Repeat Frequency
              </Text>
              <View style={styles.wrapRow}>
                {REPEAT_OPTIONS.map((opt) => {
                  const active = repeatType === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      onPress={() => setRepeatType(opt.value)}
                      style={[
                        styles.pill,
                        { backgroundColor: active ? palette.primary : palette.surfaceMuted },
                      ]}
                    >
                      <Text style={{ color: active ? palette.primaryText : palette.text, fontSize: 12, fontFamily: CYBER_FONTS.bodyBold }}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {(repeatType === 'custom_days' || repeatType === 'weekly' || repeatType === 'monthly') && (
                <View style={styles.intervalRow}>
                  <Text style={{ color: palette.textSecondary, fontSize: 13, fontWeight: '600' }}>
                    Repeat every
                  </Text>
                  <TextInput
                    value={repeatIntervalText}
                    onChangeText={setRepeatIntervalText}
                    keyboardType="number-pad"
                    style={[
                      styles.intervalInput,
                      { color: palette.text, backgroundColor: palette.surfaceMuted },
                    ]}
                  />
                  <Text style={{ color: palette.textSecondary, fontSize: 13, fontWeight: '600' }}>
                    {repeatType === 'weekly' ? 'week(s)' : repeatType === 'monthly' ? 'month(s)' : 'day(s)'}
                  </Text>
                </View>
              )}

              {repeatType === 'weekdays' && (
                <View style={styles.wrapRow}>
                  {WEEKDAY_PILLS.map((w) => {
                    const active = weekdays.includes(w.day);
                    return (
                      <Pressable
                        key={w.day}
                        onPress={() => toggleWeekday(w.day)}
                        style={[
                          styles.dayPill,
                          { backgroundColor: active ? palette.primary : palette.surfaceMuted },
                        ]}
                      >
                        <Text style={{ color: active ? palette.primaryText : palette.text, fontSize: 12, fontFamily: CYBER_FONTS.bodyBold }}>
                          {w.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>

            {/* Bill Multi-Offsets */}
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <View style={styles.switchRow}>
                <Text style={{ color: palette.text, fontSize: 14, fontWeight: '800', flex: 1 }}>
                  Smart Bill Mode (Multiple Alerts)
                </Text>
                <Switch
                  value={kind === 'bill'}
                  onValueChange={(v) => setKind(v ? 'bill' : 'custom')}
                  trackColor={{ false: palette.border, true: palette.primary }}
                  thumbColor={palette.text}
                />
              </View>
              {kind === 'bill' && (
                <View style={styles.wrapRow}>
                  {BILL_OFFSET_OPTIONS.map((o) => {
                    const active = billOffsets.includes(o.offset);
                    return (
                      <Pressable
                        key={o.offset}
                        onPress={() => toggleOffset(o.offset)}
                        style={[
                          styles.pill,
                          {
                            backgroundColor: active ? palette.primarySoft : palette.surfaceMuted,
                            borderColor: active ? palette.primary : 'transparent',
                            borderWidth: 1.5,
                          },
                        ]}
                      >
                        <Ionicons
                          name={active ? 'checkbox' : 'square-outline'}
                          size={14}
                          color={active ? palette.primary : palette.textMuted}
                        />
                        <Text style={{ color: palette.text, fontSize: 12, fontWeight: '700' }}>
                          {o.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>

            {/* Priority, Sound, Category, Screen Link */}
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Priority</Text>
              <View style={styles.twoCol}>
                {(['low', 'medium', 'high'] as ReminderPriority[]).map((p) => {
                  const active = priority === p;
                  const activeBg =
                    p === 'high' ? palette.expense : p === 'medium' ? palette.transfer : palette.income;
                  const activeTxt =
                    p === 'high' ? '#FFFFFF' : p === 'medium' ? palette.background : palette.primaryText;
                  return (
                    <Pressable
                      key={p}
                      onPress={() => setPriority(p)}
                      style={[
                        styles.prioBtn,
                        { backgroundColor: active ? activeBg : palette.surfaceMuted },
                      ]}
                    >
                      <Text style={{ color: active ? activeTxt : palette.text, fontFamily: CYBER_FONTS.headingBold, fontSize: 11 }}>
                        {p.toUpperCase()}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.fieldLabel, { color: palette.textSecondary, marginTop: 12 }]}>
                Notification Sound
              </Text>
              <View style={styles.wrapRow}>
                {SOUND_OPTIONS.map((s) => {
                  const active = soundKey === s.value;
                  return (
                    <Pressable
                      key={s.value}
                      onPress={() => setSoundKey(s.value)}
                      style={[
                        styles.pill,
                        { backgroundColor: active ? palette.primary : palette.surfaceMuted },
                      ]}
                    >
                      <Text style={{ color: active ? palette.primaryText : palette.text, fontSize: 12, fontFamily: CYBER_FONTS.bodyBold }}>
                        {s.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.fieldLabel, { color: palette.textSecondary, marginTop: 12 }]}>
                Custom Notification Tag
              </Text>
              <View style={styles.wrapRow}>
                {notificationPrefs.customCategories.map((tag) => {
                  const active = customCategory === tag;
                  return (
                    <Pressable
                      key={tag}
                      onPress={() => setCustomCategory(active ? null : tag)}
                      style={[
                        styles.pill,
                        { backgroundColor: active ? palette.primary : palette.surfaceMuted },
                      ]}
                    >
                      <Text style={{ color: active ? palette.primaryText : palette.text, fontSize: 12, fontFamily: CYBER_FONTS.bodyBold }}>
                        {tag}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.fieldLabel, { color: palette.textSecondary, marginTop: 12 }]}>
                Category (Optional)
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tplRow}>
                {categories.map((c) => {
                  const active = categoryId === c.id;
                  const catColor = normalizeCyberColor(c.color, c.type === 'income' ? 'income' : 'expense');
                  return (
                    <Pressable
                      key={c.id}
                      onPress={() => setCategoryId(active ? null : c.id)}
                      style={[
                        styles.tplChip,
                        {
                          backgroundColor: active ? `${catColor}24` : palette.surfaceMuted,
                          borderColor: active ? catColor : 'transparent',
                          borderWidth: 1.5,
                        },
                      ]}
                    >
                      <Ionicons name={c.icon as any} size={14} color={catColor} />
                      <Text style={{ color: palette.text, fontSize: 12, fontWeight: '700' }}>
                        {c.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Text style={[styles.fieldLabel, { color: palette.textSecondary, marginTop: 12 }]}>
                Open Screen When Tapped
              </Text>
              <View style={styles.wrapRow}>
                {LINKED_ROUTES.map((lr) => {
                  const active = linkedRoute === lr.route;
                  return (
                    <Pressable
                      key={lr.route}
                      onPress={() => setLinkedRoute(lr.route)}
                      style={[
                        styles.pill,
                        { backgroundColor: active ? palette.primary : palette.surfaceMuted },
                      ]}
                    >
                      <Text style={{ color: active ? palette.primaryText : palette.text, fontSize: 12, fontFamily: CYBER_FONTS.bodyBold }}>
                        {lr.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={[styles.switchRow, { marginTop: 14 }]}>
                <Text style={{ color: palette.text, fontSize: 14, fontFamily: CYBER_FONTS.bodyBold, flex: 1 }}>
                  Reminder Enabled
                </Text>
                <Switch
                  value={enabled}
                  onValueChange={setEnabled}
                  trackColor={{ false: palette.border, true: palette.primary }}
                  thumbColor={palette.text}
                />
              </View>
            </View>

            <View style={{ height: 24 }} />
          </ScrollView>
        </KeyboardAvoidingView>
        </Animated.View>

        <DatePickerModal
          visible={datePickerOpen}
          value={dueDate}
          onSelect={setDueDate}
          onClose={() => setDatePickerOpen(false)}
        />
        <TimePickerModal
          visible={timePickerOpen}
          value={dueTime}
          onSelect={setDueTime}
          onClose={() => setTimePickerOpen(false)}
        />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerBtn: { minWidth: 56 },
  headerTitle: { fontSize: 15, fontFamily: CYBER_FONTS.headingBold, letterSpacing: 0.6 },
  scroll: { padding: 16, gap: 12 },
  card: { borderRadius: CYBER_RADII.card, borderWidth: 1, padding: 14, gap: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionLabel: { fontSize: 13, fontFamily: CYBER_FONTS.heading, letterSpacing: 0.4 },
  fieldLabel: { fontSize: 11, fontFamily: CYBER_FONTS.heading, textTransform: 'uppercase', letterSpacing: 0.4 },
  micBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: CYBER_RADII.control,
  },
  voiceRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: { borderRadius: CYBER_RADII.control, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, fontFamily: CYBER_FONTS.body },
  parseBtn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: CYBER_RADII.control },
  feedbackBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: CYBER_RADII.control,
  },
  tplRow: { gap: 8, paddingVertical: 2 },
  tplChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: CYBER_RADII.control,
  },
  twoCol: { flexDirection: 'row', gap: 8 },
  pickerBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: CYBER_RADII.control,
  },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: CYBER_RADII.control,
  },
  intervalRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  intervalInput: {
    width: 60,
    borderRadius: CYBER_RADII.control,
    paddingVertical: 8,
    textAlign: 'center',
    fontFamily: CYBER_FONTS.headingBold,
    fontSize: 14,
  },
  dayPill: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: CYBER_RADII.control },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  prioBtn: { flex: 1, paddingVertical: 10, borderRadius: CYBER_RADII.control, alignItems: 'center' },
});
