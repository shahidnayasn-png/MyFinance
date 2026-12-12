import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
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

import { CashlyPressable, CashlyTabSlide } from '@/components/CashlyMotion';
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

export function SettingsView({ isTab = false }: { isTab?: boolean }) {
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
    Alert.alert('PIN Enabled', 'Cashly will require your 4-digit PIN on startup.');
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

  const planningModules = [
    { title: 'Accounts & Wallets', icon: 'wallet-outline', color: palette.text, route: '/accounts' as const },
    { title: 'Monthly Budgets', icon: 'pie-chart-outline', color: palette.income, route: '/budgets' as const },
    { title: 'Savings Goals', icon: 'trophy-outline', color: palette.income, route: '/goals' as const },
    { title: 'Recurring & Bills', icon: 'repeat-outline', color: palette.text, route: '/recurring' as const },
    { title: 'Loans & EMIs', icon: 'card-outline', color: palette.expense, route: '/loans' as const },
    { title: 'Expense Calendar', icon: 'calendar-outline', color: palette.income, route: '/calendar' as const },
    {
      title: `Detected Bank SMS (${detectedTransactions.length})`,
      icon: 'chatbox-ellipses-outline',
      color: detectedTransactions.length > 0 ? palette.expense : palette.income,
      route: '/detected-transactions' as const,
    },
    { title: 'Export, Backup & Restore', icon: 'cloud-download-outline', color: palette.text, route: '/export' as const },
  ];

  const content = (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      {isTab && (
        <Text style={[styles.screenTitle, { color: palette.text }]}>SETTINGS</Text>
      )}

      {/* Cashly Planning & Financial Modules Hub */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>
          Cashly Financial Modules
        </Text>
        <View style={styles.toolsGrid}>
          {planningModules.map((mod) => (
            <CashlyPressable
              key={mod.route}
              onPress={() => router.push(mod.route)}
              style={[
                styles.toolTile,
                { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
              ]}
            >
              <Ionicons name={mod.icon as any} size={17} color={mod.color} />
              <Text style={{ color: palette.text, fontSize: 12, fontFamily: CYBER_FONTS.bodyBold, flex: 1 }} numberOfLines={1}>
                {mod.title}
              </Text>
              <Ionicons name="chevron-forward" size={14} color={palette.textMuted} />
            </CashlyPressable>
          ))}
        </View>
      </View>

      {/* Appearance Theme */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>Appearance Theme</Text>
        <View style={styles.rowWrap}>
          {(['system', 'light', 'dark'] as ThemeMode[]).map((mode) => {
            const active = settings.themeMode === mode;
            return (
              <CashlyPressable
                key={mode}
                haptic
                onPress={() => setThemeMode(mode)}
                style={[
                  styles.choiceBtn,
                  { backgroundColor: active ? palette.primary : palette.surfaceMuted },
                ]}
              >
                <Text
                  style={{
                    color: active ? palette.primaryText : palette.text,
                    fontFamily: active ? CYBER_FONTS.headingBold : CYBER_FONTS.bodyBold,
                    fontSize: 12,
                  }}
                >
                  {mode.toUpperCase()}
                </Text>
              </CashlyPressable>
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
              <CashlyPressable
                key={c.code}
                onPress={() => setCurrencySymbol(c.symbol)}
                style={[
                  styles.currencyChip,
                  { backgroundColor: active ? palette.primary : palette.surfaceMuted },
                ]}
              >
                <Text
                  style={{
                    color: active ? palette.primaryText : palette.text,
                    fontFamily: active ? CYBER_FONTS.headingBold : CYBER_FONTS.bodyBold,
                    fontSize: 12,
                  }}
                >
                  {c.label}
                </Text>
              </CashlyPressable>
            );
          })}
        </View>
      </View>

      {/* Security */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>App Lock & Security</Text>
        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: palette.text, fontSize: 15, fontFamily: CYBER_FONTS.bodyBold }}>
              4-Digit PIN Lock
            </Text>
            <Text style={{ color: palette.textMuted, fontSize: 12, fontFamily: CYBER_FONTS.body }}>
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
            <Text style={{ color: palette.text, fontSize: 15, fontFamily: CYBER_FONTS.bodyBold }}>
              {capabilities.biometricLabel}
            </Text>
            <Text style={{ color: palette.textMuted, fontSize: 12, fontFamily: CYBER_FONTS.body }}>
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
            <Text style={{ color: palette.text, fontSize: 15, fontFamily: CYBER_FONTS.bodyBold }}>
              Enable SMS Detection
            </Text>
            <Text style={{ color: palette.textMuted, fontSize: 12, fontFamily: CYBER_FONTS.body }}>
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
          <Text style={{ color: palette.text, fontSize: 12, fontFamily: CYBER_FONTS.bodyBold }}>
            Permission Status:{' '}
            {!smsPermissionStatus.nativeModuleAvailable
              ? 'Unavailable in Expo Go (Dev Build / APK required)'
              : smsPermissionStatus.readSmsGranted
              ? 'Granted (READ_SMS + RECEIVE_SMS)'
              : 'Not Granted'}
          </Text>
          <Text style={{ color: palette.textSecondary, fontSize: 12, fontFamily: CYBER_FONTS.body }}>
            Detection Status:{' '}
            {smsSettings.enabled
              ? smsPermissionStatus.readSmsGranted
                ? 'Active'
                : 'Waiting for Permission'
              : 'Disabled (Default)'}
          </Text>
          <Text style={{ color: palette.textSecondary, fontSize: 12, fontFamily: CYBER_FONTS.body }}>
            Historical Import Period:{' '}
            {SMS_IMPORT_PERIODS.find((p) => p.value === smsSettings.importPeriod)?.label ||
              'New messages only'}
          </Text>
          <Text style={{ color: palette.textSecondary, fontSize: 12, fontFamily: CYBER_FONTS.body }}>
            Pending Review Count: {detectedTransactions.length}
          </Text>
          <Text style={{ color: palette.textSecondary, fontSize: 12, fontFamily: CYBER_FONTS.body }}>
            Last Successful Scan:{' '}
            {smsSettings.lastScanAt
              ? `${smsSettings.lastScanAt.slice(0, 16).replace('T', ' ')} (${
                  smsSettings.lastScanStatus || 'OK'
                })`
              : 'Not scanned yet'}
          </Text>
        </View>

        <Text style={{ color: palette.textSecondary, fontSize: 12, fontFamily: CYBER_FONTS.bodyBold }}>
          Historical Import Window
        </Text>
        <View style={styles.rowWrap}>
          {SMS_IMPORT_PERIODS.map((opt) => {
            const active = smsSettings.importPeriod === opt.value;
            return (
              <CashlyPressable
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
              </CashlyPressable>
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
          <CashlyPressable
            onPress={() => router.push('/detected-transactions')}
            style={[styles.choiceBtn, { backgroundColor: palette.primarySoft }]}
          >
            <Text style={{ color: palette.primary, fontFamily: CYBER_FONTS.heading, fontSize: 11.5 }}>
              Detected ({detectedTransactions.length})
            </Text>
          </CashlyPressable>
          <CashlyPressable
            onPress={() => setManualSmsOpen(true)}
            style={[styles.choiceBtn, { backgroundColor: palette.primary }]}
          >
            <Text style={{ color: palette.primaryText, fontFamily: CYBER_FONTS.headingBold, fontSize: 11 }}>
              IMPORT SMS MANUALLY
            </Text>
          </CashlyPressable>
          {smsSettings.enabled && smsPermissionStatus.readSmsGranted && (
            <CashlyPressable
              onPress={handleScanNow}
              disabled={scanningSms}
              style={[styles.choiceBtn, { backgroundColor: palette.incomeSoft }]}
            >
              <Text style={{ color: palette.income, fontFamily: CYBER_FONTS.heading, fontSize: 11.5 }}>
                {scanningSms ? 'Scanning...' : 'Scan Now'}
              </Text>
            </CashlyPressable>
          )}
        </View>

        <View style={[styles.privacyBox, { backgroundColor: palette.primarySoft }]}>
          <Ionicons name="shield-checkmark" size={16} color={palette.primary} />
          <Text style={{ color: palette.text, fontSize: 11, fontFamily: CYBER_FONTS.body, flex: 1, lineHeight: 16 }}>
            Privacy Guarantee: Bank SMS are parsed 100% locally on your device. Cashly never uploads SMS content, never uses cloud AI on SMS, never stores raw SMS bodies permanently, ignores OTPs/personal chats, and never sends, modifies, or deletes SMS.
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
              <Text style={{ color: palette.text, fontSize: 13, fontFamily: CYBER_FONTS.bodyBold }}>
                {cap.name}
              </Text>
              <Text style={{ color: palette.textMuted, fontSize: 12, fontFamily: CYBER_FONTS.body }}>
                {cap.note}
              </Text>
            </View>
          </View>
        ))}
      </View>

      {/* Data Management */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>Local Database Controls</Text>
        <View style={styles.rowWrap}>
          <CashlyPressable
            onPress={() =>
              Alert.alert('Load Sample Data', 'Replace current data with realistic demo records?', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Load Demo', onPress: () => loadDemoData() },
              ])
            }
            style={[styles.choiceBtn, { backgroundColor: palette.primarySoft }]}
          >
            <Text style={{ color: palette.primary, fontFamily: CYBER_FONTS.heading, fontSize: 12 }}>
              Reload Demo Data
            </Text>
          </CashlyPressable>
          <CashlyPressable
            onPress={() =>
              Alert.alert('Reset to Blank', 'Delete all transactions, budgets, goals, and loans?', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Clear All', style: 'destructive', onPress: () => resetToBlank() },
              ])
            }
            style={[styles.choiceBtn, { backgroundColor: palette.expenseSoft }]}
          >
            <Text style={{ color: palette.expense, fontFamily: CYBER_FONTS.heading, fontSize: 12 }}>
              Start Blank
            </Text>
          </CashlyPressable>
        </View>
      </View>

      {/* About Cashly */}
      <View style={[styles.aboutCard, { backgroundColor: '#080808', borderColor: palette.border }]}>
        <Image
          source={require('../../assets/cashly-logo.png')}
          style={{ width: 42, height: 42 }}
          contentFit="contain"
        />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: '#FFFFFF', fontSize: 14, fontFamily: CYBER_FONTS.headingBold }}>
            CASHLY v1.0.0
          </Text>
          <Text style={{ color: 'rgba(255,255,255,0.68)', fontSize: 11.5, fontFamily: CYBER_FONTS.body }}>
            Offline-first personal finance tracker, bank SMS parser & smart reminder system powered by SQLite.
          </Text>
        </View>
      </View>

      <View style={{ height: 24 }} />
    </ScrollView>
  );

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: palette.background }]}
      edges={isTab ? ['top'] : ['bottom']}
    >
      {isTab ? <CashlyTabSlide tabIndex={4}>{content}</CashlyTabSlide> : content}

      <ManualSmsImportModal
        visible={manualSmsOpen}
        onClose={() => setManualSmsOpen(false)}
        onImported={() => {
          setManualSmsOpen(false);
          router.push('/detected-transactions');
        }}
      />

      <Modal
        visible={smsConsentOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setSmsConsentOpen(false)}
      >
        <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
          <View style={[styles.consentHeader, { borderBottomColor: palette.border }]}>
            <Pressable onPress={() => setSmsConsentOpen(false)}>
              <Text style={{ color: palette.textSecondary, fontSize: 15, fontFamily: CYBER_FONTS.bodySemi }}>
                Cancel
              </Text>
            </Pressable>
            <Text style={{ color: palette.text, fontSize: 15, fontFamily: CYBER_FONTS.headingBold }}>
              Enable Smart Bank SMS
            </Text>
            <Pressable onPress={handleConfirmEnableSms}>
              <Text style={{ color: palette.primary, fontSize: 14, fontFamily: CYBER_FONTS.headingBold }}>
                Agree
              </Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.scroll}>
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={{ color: palette.text, fontSize: 15, fontFamily: CYBER_FONTS.bodyBold }}>
                Explicit Consent & Privacy
              </Text>
              <Text style={{ color: palette.textSecondary, fontSize: 13, fontFamily: CYBER_FONTS.body, lineHeight: 19 }}>
                Cashly will request Android SMS read/receive permissions only to identify bank transaction messages locally on your device. OTPs, personal chats, promotional offers, and failed transactions are ignored, and complete SMS bodies are never stored permanently or uploaded.
              </Text>
            </View>

            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={{ color: palette.text, fontSize: 15, fontFamily: CYBER_FONTS.bodyBold }}>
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
                    <Text style={{ color: palette.text, fontSize: 14, fontFamily: CYBER_FONTS.bodyBold }}>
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

            <CashlyPressable
              onPress={handleConfirmEnableSms}
              style={[styles.choiceBtn, { backgroundColor: palette.primary, paddingVertical: 15 }]}
            >
              <Text style={{ color: palette.primaryText, fontFamily: CYBER_FONTS.headingBold, fontSize: 14 }}>
                GRANT PERMISSION & ENABLE
              </Text>
            </CashlyPressable>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      <Modal visible={pinModalOpen} animationType="fade" transparent onRequestClose={() => setPinModalOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.pinDialog, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={{ color: palette.text, fontSize: 16, fontFamily: CYBER_FONTS.headingBold }}>
              Set 4-Digit PIN
            </Text>
            <Text style={{ color: palette.textMuted, fontSize: 13, fontFamily: CYBER_FONTS.body }}>
              Choose a 4-digit PIN to lock Cashly.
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
                <Text style={{ color: palette.textSecondary, fontFamily: CYBER_FONTS.bodyBold }}>Cancel</Text>
              </Pressable>
              <CashlyPressable
                onPress={handleSavePin}
                style={[styles.dialogBtn, { backgroundColor: palette.primary }]}
              >
                <Text style={{ color: palette.primaryText, fontFamily: CYBER_FONTS.headingBold }}>
                  ENABLE PIN
                </Text>
              </CashlyPressable>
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
  screenTitle: { fontSize: 20, fontFamily: CYBER_FONTS.headingExtra, letterSpacing: 1 },
  card: { borderRadius: CYBER_RADII.card, borderWidth: 1, padding: 16, gap: 12 },
  sectionTitle: { fontSize: 14, fontFamily: CYBER_FONTS.headingBold, letterSpacing: 0.5 },
  toolsGrid: { gap: 8 },
  toolTile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: CYBER_RADII.control,
    borderWidth: 1,
  },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choiceBtn: { flex: 1, minWidth: 96, alignItems: 'center', paddingVertical: 11, borderRadius: CYBER_RADII.control },
  currencyChip: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: CYBER_RADII.control },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  capRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingTop: 10, borderTopWidth: 1 },
  aboutCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: CYBER_RADII.card,
    borderWidth: 1,
    padding: 14,
  },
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
