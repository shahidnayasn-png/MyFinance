import { Ionicons } from '@expo/vector-icons';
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

import { CURRENCY_OPTIONS } from '@/constants/financeTheme';
import { usePalette } from '@/hooks/usePalette';
import { authenticateWithBiometrics } from '@/services/security';
import { useFinanceStore } from '@/store/useFinanceStore';
import { ThemeMode } from '@/types/finance';

export default function SettingsScreen() {
  const palette = usePalette();
  const settings = useFinanceStore((s) => s.settings);
  const capabilities = useFinanceStore((s) => s.capabilities);
  const setThemeMode = useFinanceStore((s) => s.setThemeMode);
  const setCurrencySymbol = useFinanceStore((s) => s.setCurrencySymbol);
  const enablePin = useFinanceStore((s) => s.enablePin);
  const disablePin = useFinanceStore((s) => s.disablePin);
  const setBiometricEnabled = useFinanceStore((s) => s.setBiometricEnabled);
  const loadDemoData = useFinanceStore((s) => s.loadDemoData);
  const resetToBlank = useFinanceStore((s) => s.resetToBlank);

  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinInput, setPinInput] = useState('');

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
                  <Text style={{ color: active ? '#FFFFFF' : palette.text, fontWeight: '700', fontSize: 13 }}>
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
                  <Text style={{ color: active ? '#FFFFFF' : palette.text, fontWeight: '700', fontSize: 12 }}>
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
            <Switch value={settings.pinEnabled} onValueChange={handleTogglePin} />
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
            />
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
                <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>Enable PIN</Text>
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
  card: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 12 },
  sectionTitle: { fontSize: 15, fontWeight: '800' },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choiceBtn: { flex: 1, minWidth: 96, alignItems: 'center', paddingVertical: 11, borderRadius: 12 },
  currencyChip: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 11 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  capRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingTop: 10, borderTopWidth: 1 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  pinDialog: { width: '100%', maxWidth: 340, borderRadius: 20, borderWidth: 1, padding: 20, gap: 12 },
  pinField: {
    borderRadius: 12,
    padding: 14,
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: 12,
  },
  dialogBtn: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 12 },
});
