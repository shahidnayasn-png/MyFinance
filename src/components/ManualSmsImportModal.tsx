import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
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
import { SafeAreaView } from 'react-native-safe-area-context';

import { CYBER_FONTS, CYBER_RADII } from '@/constants/financeTheme';
import { usePalette } from '@/hooks/usePalette';
import { useFinanceStore } from '@/store/useFinanceStore';

const SAMPLE_MESSAGES = [
  {
    label: 'Debit',
    sender: 'AD-HDFCBK',
    body: 'Your A/C XXXX1234 has been debited by INR 500.00 on 08-12-2026 at Swiggy. UPI Ref 634128901234.',
  },
  {
    label: 'Salary',
    sender: 'VM-ICICIB',
    body: 'Salary credited: INR 45,000.00 to your A/C XX5678 on 01-12-2026. Ref NEFT99881234.',
  },
  {
    label: 'Refund',
    sender: 'AX-SBIINB',
    body: 'Refund of Rs. 500.00 credited to your account XX1234 from Amazon. Ref RFD772211.',
  },
];

export function ManualSmsImportModal({
  visible,
  onClose,
  onImported,
}: {
  visible: boolean;
  onClose: () => void;
  onImported?: () => void;
}) {
  const palette = usePalette();
  const importManualSms = useFinanceStore((s) => s.importManualSms);

  const [senderId, setSenderId] = useState('');
  const [body, setBody] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const handleImport = async () => {
    const res = await importManualSms(senderId, body);
    setFeedback({ ok: res.ok && res.detectedCount > 0, text: res.message });
    if (res.ok && res.detectedCount > 0) {
      setBody('');
      onImported?.();
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
        <View style={[styles.header, { borderBottomColor: palette.border }]}>
          <Pressable onPress={onClose} style={styles.headerBtn}>
            <Text style={{ color: palette.textSecondary, fontSize: 14, fontFamily: CYBER_FONTS.bodySemi }}>
              Close
            </Text>
          </Pressable>
          <Text style={[styles.headerTitle, { color: palette.text }]}>IMPORT BANK SMS</Text>
          <Pressable onPress={handleImport} style={styles.headerBtn}>
            <Text style={{ color: palette.primary, fontSize: 14, fontFamily: CYBER_FONTS.headingBold, textAlign: 'right' }}>
              PARSE
            </Text>
          </Pressable>
        </View>

        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <View style={[styles.infoBanner, { backgroundColor: palette.primarySoft }]}>
              <Ionicons name="shield-checkmark-outline" size={18} color={palette.primary} />
              <Text style={{ color: palette.text, fontSize: 12, flex: 1, lineHeight: 17 }}>
                Works without SMS permissions (including Expo Go). Messages are parsed locally on your device and raw SMS text is never stored permanently or uploaded.
              </Text>
            </View>

            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>
                Sender ID (Optional)
              </Text>
              <TextInput
                value={senderId}
                onChangeText={setSenderId}
                placeholder="e.g. AD-HDFCBK, VM-ICICIB"
                placeholderTextColor={palette.textMuted}
                style={[styles.input, { color: palette.text, backgroundColor: palette.surfaceMuted }]}
              />

              <Text style={[styles.label, { color: palette.textSecondary, marginTop: 12 }]}>
                Paste Bank Transaction SMS
              </Text>
              <TextInput
                value={body}
                onChangeText={setBody}
                multiline
                numberOfLines={5}
                textAlignVertical="top"
                placeholder='e.g. "Your A/C XXXX1234 has been debited by INR 500.00."'
                placeholderTextColor={palette.textMuted}
                style={[styles.textArea, { color: palette.text, backgroundColor: palette.surfaceMuted }]}
              />

              <Text style={[styles.label, { color: palette.textMuted, marginTop: 12 }]}>
                Quick Test Samples
              </Text>
              <View style={styles.sampleRow}>
                {SAMPLE_MESSAGES.map((s) => (
                  <Pressable
                    key={s.label}
                    onPress={() => {
                      setSenderId(s.sender);
                      setBody(s.body);
                      setFeedback(null);
                    }}
                    style={[styles.sampleChip, { backgroundColor: palette.surfaceMuted }]}
                  >
                    <Text style={{ color: palette.primary, fontSize: 12, fontWeight: '700' }}>
                      {s.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {feedback && (
              <View
                style={[
                  styles.feedbackBox,
                  {
                    backgroundColor: feedback.ok ? palette.incomeSoft : palette.warningSoft,
                  },
                ]}
              >
                <Text style={{ color: palette.text, fontSize: 13, lineHeight: 18 }}>
                  {feedback.text}
                </Text>
              </View>
            )}

            <Pressable onPress={handleImport} style={[styles.submitBtn, { backgroundColor: palette.primary }]}>
              <Ionicons name="sparkles-outline" size={18} color={palette.primaryText} />
              <Text style={{ color: palette.primaryText, fontSize: 14, fontFamily: CYBER_FONTS.headingBold }}>
                DETECT TRANSACTION LOCALLY
              </Text>
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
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
  scroll: { padding: 16, gap: 14 },
  infoBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 13, borderRadius: CYBER_RADII.card, borderWidth: 1, borderColor: 'rgba(57,255,20,0.35)' },
  card: { borderRadius: CYBER_RADII.card, borderWidth: 1, padding: 14 },
  label: { fontSize: 11, fontFamily: CYBER_FONTS.heading, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.6 },
  input: { borderRadius: CYBER_RADII.control, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, fontFamily: CYBER_FONTS.body },
  textArea: { borderRadius: CYBER_RADII.control, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, fontFamily: CYBER_FONTS.body, minHeight: 110 },
  sampleRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  sampleChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: CYBER_RADII.control, borderWidth: 1, borderColor: 'rgba(57,255,20,0.3)' },
  feedbackBox: { padding: 13, borderRadius: CYBER_RADII.card },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: CYBER_RADII.control,
  },
});
