import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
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

import { ManualSmsImportModal } from '@/components/ManualSmsImportModal';
import {
  CURRENCY_OPTIONS,
  CYBER_FONTS,
  CYBER_RADII,
} from '@/constants/financeTheme';
import { usePalette } from '@/hooks/usePalette';
import { authenticateWithBiometrics } from '@/services/security';
import { useFinanceStore } from '@/store/useFinanceStore';
import { SmsImportPeriod, ThemeMode } from '@/types/finance';

const SMS_IMPORT_PERIODS: { value: SmsImportPeriod; label: string }[] = [
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
  { value: 'custom', label: 'Custom date range' },
  { value: 'new_only', label: 'Start with new messages only' },
];

export default function SettingsScreen() {
  const palette = usePalette();
  const router = useRouter();
  const settings = useFinanceStore((s) => s.settings);
  const capabilities = useFinanceStore((s) => s.capabilities);
  const smsSettings = useFinanceStore((s) => s.smsSettings);
  const smsPermissionStatus = useFinanceStore((s) => s.smsPermissionStatus);
  const detectedTransactions = useFinanceStore((s) => s.detectedTransactions);
  const setThemeMode = useFinanceStore((s) => s.setThemeMode);
  const setCurrencySymbol = useFinanceStore((s) => s.setCurrencySymbol);
  const enablePin = useFinanceStore((s) => s.enablePin);
  const disablePin = useFinanceStore((s) => s.disablePin);
  const setBiometricEnabled = useFinanceStore((s) => s.setBiometricEnabled);
  const enableSmsDetection = useFinanceStore((s) => s.enableSmsDetection);
  const disableSmsDetection = useFinanceStore((s) => s.disableSmsDetection);
  const updateSmsImportPeriod = useFinanceStore((s) => s.updateSmsImportPeriod);
  const scanHistoricalSmsNow = useFinanceStore((s) => s.scanHistoricalSmsNow);
  const loadDemoData = useFinanceStore((s) => s.loadDemoData);
  const resetToBlank = useFinanceStore((s) => s.resetToBlank);

  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [smsConsentOpen, setSmsConsentOpen] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState<SmsImportPeriod>(smsSettings.importPeriod);
  const [customStart, setCustomStart] = useState(smsSettings.customStartDate || '2026-11-01');
  const [customEnd, setCustomEnd] = useState(smsSettings.customEndDate || '2026-12-09');
  const [manualSmsOpen, setManualSmsOpen] = useState(false);
  const [scanningSms, setScanningSms] = useState(false);

  const handleTogglePin = (nextVal: boolean) => {
    if (nextVal) {
      setPinInput('');
      setPinModalOpen(true);
    } else {
      Alert.alert('Disable PIN Lock', 'Remove PIN and biometric lock?', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Disable', style: 'destructive', onPress: () => disablePin() },
      ]);
    }
  };

  const handleSavePin = async () => {
    if (!/^\d{4}$/.test(pinInput)) {
      Alert.alert('Invalid PIN', 'Enter exactly 4 numeric digits.');
      return;
    }
    await enablePin(pinInput);
    setPinModalOpen(false);
    Alert.alert('PIN Enabled', 'MyFinance will require your 4-digit PIN on startup.');
  };

  const handleToggleBiometric = async (nextVal: boolean) => {
    if (!settings.pinEnabled) {
      Alert.alert('Enable PIN First', 'Please enable a 4-digit fallback PIN before enabling biometrics.');
      return;
    }
    if (!capabilities.biometricsHardware || !capabilities.biometricsEnrolled) {
      Alert.alert(
        'Biometrics Unavailable',
        capabilities.biometricsHardware
          ? 'No fingerprint or face profile is enrolled on this device.'
          : 'This device does not support biometric hardware authentication.'
      );
      return;
    }
    if (nextVal) {
      const res = await authenticateWithBiometrics();
      if (!res.success) {
        Alert.alert('Biometric Verification Failed', res.error || 'Could not verify.');
        return;
      }
    }
    await setBiometricEnabled(nextVal);
  };

  const handleToggleSmsDetection = (nextVal: boolean) => {
    if (nextVal) {
      setSelectedPeriod(smsSettings.importPeriod || '30d');
      setSmsConsentOpen(true);
    } else {
      Alert.alert(
        'Disable Smart Bank SMS Detection',
        'Stop monitoring incoming bank SMS? You can keep or clear pending detected items.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Disable Only', onPress: () => disableSmsDetection(false) },
          {
            text: 'Disable & Clear Pending',
            style: 'destructive',
            onPress: () => disableSmsDetection(true),
          },
        ]
      );
    }
  };

  const handleConfirmEnableSms = async () => {
    setSmsConsentOpen(false);
    setScanningSms(true);
    const res = await enableSmsDetection({
      importPeriod: selectedPeriod,
      customStartDate: selectedPeriod === 'custom' ? customStart : null,
      customEndDate: selectedPeriod === 'custom' ? customEnd : null,
    });
    setScanningSms(false);
    if (!res.ok) {
      Alert.alert('Smart Bank SMS Detection', res.error || 'Could not enable automatic SMS detection.');
    } else if (res.summary) {
      Alert.alert(
        'Smart Bank SMS Detection Enabled',
        selectedPeriod === 'new_only'
          ? 'Listening for new incoming bank transaction SMS.'
          : `Scanned ${res.summary.scannedCount} messages and detected ${res.summary.detectedCount} transaction(s) for review.`
      );
    }
  };

  const handleScanNow = async () => {
    setScanningSms(true);
    const res = await scanHistoricalSmsNow();
    setScanningSms(false);
    if (!res.ok) {
      Alert.alert('SMS Scan', res.error || 'Unable to scan SMS inbox.');
    } else if (res.summary) {
      Alert.alert(
        'Scan Complete',
        `Scanned ${res.summary.scannedCount} messages • ${res.summary.detectedCount} new detected.`
      );
    }
  };

  const capabilityRows = [
    {
      name: 'SQLite Offline Storage',
      supported: true,
      note: 'expo-sqlite active locally on device',
    },
    {
      name: 'Local Scheduled Notifications',
      supported: capabilities.notificationsSupported,
      note: capabilities.notificationsSupported
        ? 'Daily check-ins, bill & EMI reminders supported in Expo Go'
        : 'Only supported on Android/iOS devices',
    },
    {
      name: 'Remote Push Notifications',
      supported: capabilities.remotePushSupported,
      note: capabilities.remotePushSupported
        ? 'Supported in dev/production build'
        : 'Requires custom development build / APK (disabled in Expo Go Android SDK 53+)',
    },
    {
      name: 'Biometric Lock (Fingerprint / Face)',
      supported: capabilities.biometricsHardware && capabilities.biometricsEnrolled,
      note:
        capabilities.biometricsHardware && capabilities.biometricsEnrolled
          ? `${capabilities.biometricLabel} ready`
          : 'Falls back cleanly to 4-digit PIN',
    },
    {
      name: 'Hands-Free Continuous Voice STT',
      supported: capabilities.speechRecognitionSupported,
      note: capabilities.speechRecognitionSupported
        ? 'Browser Web Speech API active'
        : 'Requires custom dev build/APK for native SpeechRecognizer; uses Android keyboard mic + offline NLP parser in Expo Go',
    },
    {
      name: 'PDF, CSV, Backup & Receipts',
      supported: capabilities.sharingSupported,
      note: 'expo-print, expo-file-system, expo-sharing, expo-image-picker ready',
    },
    {
      name: 'Smart Bank SMS Detection (Auto)',
      supported: smsPermissionStatus.nativeModuleAvailable,
      note: smsPermissionStatus.nativeModuleAvailable
        ? 'Native Android Kotlin SMS module available in this build'
        : 'Requires custom development build / APK (unavailable in Expo Go). Manual SMS Import works in Expo Go.',
    },
  ];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {/* Theme */}
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>Appearance Theme</Text>
          <View style={styles.rowWrap}>
            {(['system', 'light', 'dark'] as ThemeMode[]).map((mode) => {
              const active = settings.themeMode === mode;
              return (
                <Pressable
                  key={mode}
                  onPress={() => setThemeMode(mode)}
                  style={[
                    styles.choiceBtn,
                    {
                      backgroundColor: active ? palette.primary : palette.surfaceMuted,
                    },
                  ]}
                >
                  <Text style={{ color: active ? palette.primaryText : palette.text, fontFamily: active ? CYBER_FONTS.headingBold : CYBER_FONTS.bodyBold, fontSize: 12 }}>
                    {mode.toUpperCase()}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Currency */}
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>Currency Symbol</Text>
          <View style={styles.rowWrap}>
            {CURRENCY_OPTIONS.map((c) => {
              const active = settings.currencySymbol === c.symbol;
              return (
                <Pressable
                  key={c.code}
                  onPress={() => setCurrencySymbol(c.symbol)}
                  style={[
                    styles.currencyChip,
                    { backgroundColor: active ? palette.primary : palette.surfaceMuted },
                  ]}
                >
                  <Text style={{ color: active ? palette.primaryText : palette.text, fontFamily: active ? CYBER_FONTS.headingBold : CYBER_FONTS.bodyBold, fontSize: 12 }}>
                    {c.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Security */}
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>App Lock & Security</Text>
          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: palette.text, fontSize: 15, fontWeight: '700' }}>4-Digit PIN Lock</Text>
              <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                SHA-256 salted hash stored locally
              </Text>
            </View>
            <Switch
              value={settings.pinEnabled}
              onValueChange={handleTogglePin}
              trackColor={{ false: palette.border, true: palette.primary }}
              thumbColor={palette.text}
            />
          </View>

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: palette.text, fontSize: 15, fontWeight: '700' }}>
                {capabilities.biometricLabel}
              </Text>
              <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                {capabilities.biometricsHardware && capabilities.biometricsEnrolled
                  ? 'Unlock quickly with device biometrics'
                  : 'Unavailable or not enrolled on this device'}
              </Text>
            </View>
            <Switch
              value={settings.biometricEnabled}
              onValueChange={handleToggleBiometric}
              disabled={!settings.pinEnabled}
              trackColor={{ false: palette.border, true: palette.primary }}
              thumbColor={palette.text}
            />
          </View>
        </View>

        {/* Smart Bank SMS Detection */}
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            Smart Bank SMS Detection
          </Text>

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: palette.text, fontSize: 15, fontWeight: '700' }}>
                Enable SMS Detection
              </Text>
              <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                {smsPermissionStatus.nativeModuleAvailable
                  ? 'Reads only eligible bank transaction SMS locally'
                  : 'Automatic SMS requires Dev Build/APK • Manual import works now'}
              </Text>
            </View>
            <Switch
              value={smsSettings.enabled}
              onValueChange={handleToggleSmsDetection}
              trackColor={{ false: palette.border, true: palette.primary }}
              thumbColor={palette.text}
            />
          </View>

          <View style={[styles.smsStatusBox, { backgroundColor: palette.surfaceMuted }]}>
            <Text style={{ color: palette.text, fontSize: 12, fontWeight: '700' }}>
              Permission Status:{' '}
              {!smsPermissionStatus.nativeModuleAvailable
                ? 'Unavailable in Expo Go (Dev Build / APK required)'
                : smsPermissionStatus.readSmsGranted
                ? 'Granted (READ_SMS + RECEIVE_SMS)'
                : 'Not Granted'}
            </Text>
            <Text style={{ color: palette.textSecondary, fontSize: 12 }}>
              Detection Status:{' '}
              {smsSettings.enabled
                ? smsPermissionStatus.readSmsGranted
                  ? 'Active'
                  : 'Waiting for Permission'
                : 'Disabled (Default)'}
            </Text>
            <Text style={{ color: palette.textSecondary, fontSize: 12 }}>
              Historical Import Period:{' '}
              {SMS_IMPORT_PERIODS.find((p) => p.value === smsSettings.importPeriod)?.label ||
                'New messages only'}
            </Text>
            <Text style={{ color: palette.textSecondary, fontSize: 12 }}>
              Pending Review Count: {detectedTransactions.length}
            </Text>
            <Text style={{ color: palette.textSecondary, fontSize: 12 }}>
              Last Successful Scan:{' '}
              {smsSettings.lastScanAt
                ? `${smsSettings.lastScanAt.slice(0, 16).replace('T', ' ')} (${
                    smsSettings.lastScanStatus || 'OK'
                  })`
                : 'Not scanned yet'}
            </Text>
          </View>

          <Text style={{ color: palette.textSecondary, fontSize: 12, fontWeight: '700' }}>
            Historical Import Window
          </Text>
          <View style={styles.rowWrap}>
            {SMS_IMPORT_PERIODS.map((opt) => {
              const active = smsSettings.importPeriod === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() =>
                    updateSmsImportPeriod(
                      opt.value,
                      opt.value === 'custom' ? customStart : null,
                      opt.value === 'custom' ? customEnd : null
                    )
                  }
                  style={[
                    styles.currencyChip,
                    { backgroundColor: active ? palette.primary : palette.surfaceMuted },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? palette.primaryText : palette.text,
                      fontFamily: active ? CYBER_FONTS.bodyBold : CYBER_FONTS.bodySemi,
                      fontSize: 12,
                    }}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {smsSettings.importPeriod === 'custom' && (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                value={customStart}
                onChangeText={(v) => {
                  setCustomStart(v);
                  updateSmsImportPeriod('custom', v, customEnd);
                }}
                placeholder="Start YYYY-MM-DD"
                placeholderTextColor={palette.textMuted}
                style={[
                  styles.currencyChip,
                  { flex: 1, color: palette.text, backgroundColor: palette.surfaceMuted },
                ]}
              />
              <TextInput
                value={customEnd}
                onChangeText={(v) => {
                  setCustomEnd(v);
                  updateSmsImportPeriod('custom', customStart, v);
                }}
                placeholder="End YYYY-MM-DD"
                placeholderTextColor={palette.textMuted}
                style={[
                  styles.currencyChip,
                  { flex: 1, color: palette.text, backgroundColor: palette.surfaceMuted },
                ]}
              />
            </View>
          )}

          <View style={styles.rowWrap}>
            <Pressable
              onPress={() => router.push('/detected-transactions')}
              style={[styles.choiceBtn, { backgroundColor: palette.primarySoft }]}
            >
              <Text style={{ color: palette.primary, fontWeight: '800', fontSize: 12 }}>
                Detected ({detectedTransactions.length})
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setManualSmsOpen(true)}
              style={[styles.choiceBtn, { backgroundColor: palette.primary }]}
            >
              <Text style={{ color: palette.primaryText, fontFamily: CYBER_FONTS.headingBold, fontSize: 11 }}>
                IMPORT SMS MANUALLY
              </Text>
            </Pressable>
            {smsSettings.enabled && smsPermissionStatus.readSmsGranted && (
              <Pressable
                onPress={handleScanNow}
                disabled={scanningSms}
                style={[styles.choiceBtn, { backgroundColor: palette.incomeSoft }]}
              >
                <Text style={{ color: palette.income, fontWeight: '800', fontSize: 12 }}>
                  {scanningSms ? 'Scanning...' : 'Scan Now'}
                </Text>
              </Pressable>
            )}
          </View>

          <View style={[styles.privacyBox, { backgroundColor: palette.primarySoft }]}>
            <Ionicons name="shield-checkmark" size={16} color={palette.primary} />
            <Text style={{ color: palette.text, fontSize: 11, flex: 1, lineHeight: 16 }}>
              Privacy Guarantee: Bank SMS are parsed 100% locally on your device. MyFinance never uploads SMS content, never uses cloud AI on SMS, never stores raw SMS bodies permanently, ignores OTPs/personal chats, and never sends, modifies, or deletes SMS.
            </Text>
          </View>
        </View>

        {/* Expo Go Compatibility Matrix */}
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            Expo Go Runtime Capability Check
          </Text>
          {capabilityRows.map((cap) => (
            <View key={cap.name} style={[styles.capRow, { borderTopColor: palette.border }]}>
              <Ionicons
                name={cap.supported ? 'checkmark-circle' : 'information-circle'}
                size={20}
                color={cap.supported ? palette.income : palette.warning}
              />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: palette.text, fontSize: 13, fontWeight: '800' }}>{cap.name}</Text>
                <Text style={{ color: palette.textMuted, fontSize: 12 }}>{cap.note}</Text>
              </View>
            </View>
          ))}
        </View>

        {/* Data Management */}
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>Local Database Controls</Text>
          <View style={styles.rowWrap}>
            <Pressable
              onPress={() =>
                Alert.alert('Load Sample Data', 'Replace current data with realistic demo records?', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Load Demo', onPress: () => loadDemoData() },
                ])
              }
              style={[styles.choiceBtn, { backgroundColor: palette.primarySoft }]}
            >
              <Text style={{ color: palette.primary, fontWeight: '800', fontSize: 13 }}>
                Reload Demo Data
              </Text>
            </Pressable>
            <Pressable
              onPress={() =>
                Alert.alert('Reset to Blank', 'Delete all transactions, budgets, goals, and loans?', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Clear All', style: 'destructive', onPress: () => resetToBlank() },
                ])
              }
              style={[styles.choiceBtn, { backgroundColor: palette.expenseSoft }]}
            >
              <Text style={{ color: palette.expense, fontWeight: '800', fontSize: 13 }}>
                Start Blank
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={{ height: 24 }} />
      </ScrollView>

      <ManualSmsImportModal
        visible={manualSmsOpen}
        onClose={() => setManualSmsOpen(false)}
        onImported={() => {
          setManualSmsOpen(false);
          router.push('/detected-transactions');
        }}
      />

      {/* SMS Permission & Historical Import Consent Modal */}
      <Modal
        visible={smsConsentOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setSmsConsentOpen(false)}
      >
        <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
          <View style={[styles.consentHeader, { borderBottomColor: palette.border }]}>
            <Pressable onPress={() => setSmsConsentOpen(false)}>
              <Text style={{ color: palette.textSecondary, fontSize: 15, fontWeight: '600' }}>Cancel</Text>
            </Pressable>
            <Text style={{ color: palette.text, fontSize: 16, fontWeight: '800' }}>
              Enable Smart Bank SMS
            </Text>
            <Pressable onPress={handleConfirmEnableSms}>
              <Text style={{ color: palette.primary, fontSize: 15, fontWeight: '800' }}>Agree</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.scroll}>
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={{ color: palette.text, fontSize: 15, fontWeight: '800' }}>
                Explicit Consent & Privacy
              </Text>
              <Text style={{ color: palette.textSecondary, fontSize: 13, lineHeight: 19 }}>
                MyFinance will request Android SMS read/receive permissions only to identify bank transaction messages locally on your device. OTPs, personal chats, promotional offers, and failed transactions are ignored, and complete SMS bodies are never stored permanently or uploaded.
              </Text>
            </View>

            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={{ color: palette.text, fontSize: 15, fontWeight: '800' }}>
                Import Historical Bank Transactions?
              </Text>
              {SMS_IMPORT_PERIODS.map((opt) => {
                const active = selectedPeriod === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => setSelectedPeriod(opt.value)}
                    style={[
                      styles.periodOption,
                      {
                        backgroundColor: active ? palette.primarySoft : palette.surfaceMuted,
                        borderColor: active ? palette.primary : 'transparent',
                      },
                    ]}
                  >
                    <Ionicons
                      name={active ? 'radio-button-on' : 'radio-button-off'}
                      size={18}
                      color={active ? palette.primary : palette.textMuted}
                    />
                    <Text style={{ color: palette.text, fontSize: 14, fontWeight: '700' }}>
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}

              {selectedPeriod === 'custom' && (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput
                    value={customStart}
                    onChangeText={setCustomStart}
                    placeholder="Start YYYY-MM-DD"
                    placeholderTextColor={palette.textMuted}
                    style={[
                      styles.currencyChip,
                      { flex: 1, color: palette.text, backgroundColor: palette.surfaceMuted },
                    ]}
                  />
                  <TextInput
                    value={customEnd}
                    onChangeText={setCustomEnd}
                    placeholder="End YYYY-MM-DD"
                    placeholderTextColor={palette.textMuted}
                    style={[
                      styles.currencyChip,
                      { flex: 1, color: palette.text, backgroundColor: palette.surfaceMuted },
                    ]}
                  />
                </View>
              )}
            </View>

            <Pressable
              onPress={handleConfirmEnableSms}
              style={[styles.choiceBtn, { backgroundColor: palette.primary, paddingVertical: 15 }]}
            >
              <Text style={{ color: palette.primaryText, fontFamily: CYBER_FONTS.headingBold, fontSize: 14 }}>
                GRANT PERMISSION & ENABLE
              </Text>
            </Pressable>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      <Modal visible={pinModalOpen} animationType="fade" transparent onRequestClose={() => setPinModalOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.pinDialog, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={{ color: palette.text, fontSize: 17, fontWeight: '800' }}>Set 4-Digit PIN</Text>
            <Text style={{ color: palette.textMuted, fontSize: 13 }}>
              Choose a 4-digit PIN to lock MyFinance.
            </Text>
            <TextInput
              value={pinInput}
              onChangeText={setPinInput}
              keyboardType="number-pad"
              maxLength={4}
              secureTextEntry
              placeholder="••••"
              placeholderTextColor={palette.textMuted}
              style={[styles.pinField, { color: palette.text, backgroundColor: palette.surfaceMuted }]}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable
                onPress={() => setPinModalOpen(false)}
                style={[styles.dialogBtn, { backgroundColor: palette.surfaceMuted }]}
              >
                <Text style={{ color: palette.textSecondary, fontWeight: '700' }}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={handleSavePin}
                style={[styles.dialogBtn, { backgroundColor: palette.primary }]}
              >
                <Text style={{ color: palette.primaryText, fontFamily: CYBER_FONTS.headingBold }}>
                  ENABLE PIN
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, gap: 14 },
  card: { borderRadius: CYBER_RADII.card, borderWidth: 1, padding: 16, gap: 12 },
  sectionTitle: { fontSize: 14, fontFamily: CYBER_FONTS.headingBold, letterSpacing: 0.5 },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choiceBtn: { flex: 1, minWidth: 96, alignItems: 'center', paddingVertical: 11, borderRadius: CYBER_RADII.control },
  currencyChip: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: CYBER_RADII.control },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  capRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingTop: 10, borderTopWidth: 1 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(8,8,8,0.82)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  pinDialog: { width: '100%', maxWidth: 340, borderRadius: CYBER_RADII.card, borderWidth: 1, padding: 20, gap: 12 },
  pinField: {
    borderRadius: CYBER_RADII.control,
    padding: 14,
    fontSize: 22,
    fontFamily: CYBER_FONTS.headingBold,
    textAlign: 'center',
    letterSpacing: 12,
  },
  dialogBtn: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: CYBER_RADII.control },
  smsStatusBox: { borderRadius: CYBER_RADII.control, padding: 12, gap: 4 },
  privacyBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 11, borderRadius: CYBER_RADII.card, borderWidth: 1, borderColor: 'rgba(57,255,20,0.35)' },
  consentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
  },
  periodOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: CYBER_RADII.control,
    borderWidth: 1.5,
  },
});
