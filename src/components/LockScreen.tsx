import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { usePalette } from '@/hooks/usePalette';
import { authenticateWithBiometrics, verifyPinCode } from '@/services/security';
import { useFinanceStore } from '@/store/useFinanceStore';

export function LockScreen() {
  const palette = usePalette();
  const settings = useFinanceStore((s) => s.settings);
  const capabilities = useFinanceStore((s) => s.capabilities);
  const unlockApp = useFinanceStore((s) => s.unlockApp);

  const [pin, setPin] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const canBiometric =
    settings.biometricEnabled &&
    capabilities.biometricsHardware &&
    capabilities.biometricsEnrolled;

  const tryBiometric = async () => {
    const res = await authenticateWithBiometrics();
    if (res.success) {
      if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      unlockApp();
    } else if (res.error) {
      setErrorMsg(res.error);
    }
  };

  useEffect(() => {
    if (canBiometric) {
      tryBiometric();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDigit = async (digit: string) => {
    if (pin.length >= 4) return;
    if (Platform.OS !== 'web') Haptics.selectionAsync();
    const next = pin + digit;
    setPin(next);
    setErrorMsg('');

    if (next.length === 4) {
      const ok = await verifyPinCode(next);
      if (ok) {
        if (Platform.OS !== 'web') {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }
        unlockApp();
      } else {
        if (Platform.OS !== 'web') {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        }
        setErrorMsg('Incorrect PIN. Try again.');
        setPin('');
      }
    }
  };

  const handleBackspace = () => {
    if (pin.length === 0) return;
    setPin((p) => p.slice(0, -1));
  };

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', canBiometric ? 'bio' : '', '0', 'del'];

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: palette.background }]}>
      <View style={styles.header}>
        <View style={[styles.shield, { backgroundColor: palette.primarySoft }]}>
          <Ionicons name="lock-closed" size={30} color={palette.primary} />
        </View>
        <Text style={[styles.title, { color: palette.text }]}>MyFinance Locked</Text>
        <Text style={[styles.subtitle, { color: palette.textMuted }]}>
          Enter your 4-digit PIN to access your offline vault
        </Text>

        <View style={styles.dotsRow}>
          {[0, 1, 2, 3].map((idx) => (
            <View
              key={idx}
              style={[
                styles.dot,
                {
                  borderColor: pin.length > idx ? palette.primary : palette.border,
                  backgroundColor: pin.length > idx ? palette.primary : 'transparent',
                },
              ]}
            />
          ))}
        </View>

        {errorMsg ? (
          <Text style={[styles.error, { color: palette.expense }]}>{errorMsg}</Text>
        ) : (
          <View style={{ height: 18 }} />
        )}
      </View>

      <View style={styles.keypad}>
        {keys.map((k, idx) => {
          if (!k) {
            return <View key={idx} style={styles.keyEmpty} />;
          }
          if (k === 'bio') {
            return (
              <Pressable
                key={idx}
                onPress={tryBiometric}
                style={({ pressed }) => [
                  styles.keyBtn,
                  { backgroundColor: palette.primarySoft, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <Ionicons name="finger-print" size={26} color={palette.primary} />
              </Pressable>
            );
          }
          if (k === 'del') {
            return (
              <Pressable
                key={idx}
                onPress={handleBackspace}
                style={({ pressed }) => [
                  styles.keyBtn,
                  { backgroundColor: palette.surface, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <Ionicons name="backspace-outline" size={24} color={palette.text} />
              </Pressable>
            );
          }
          return (
            <Pressable
              key={idx}
              onPress={() => handleDigit(k)}
              style={({ pressed }) => [
                styles.keyBtn,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                  borderWidth: 1,
                  opacity: pressed ? 0.65 : 1,
                },
              ]}
            >
              <Text style={[styles.keyText, { color: palette.text }]}>{k}</Text>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'space-between',
    paddingVertical: 32,
    paddingHorizontal: 28,
  },
  header: {
    alignItems: 'center',
    marginTop: 28,
    gap: 10,
  },
  shield: {
    width: 68,
    height: 68,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 14,
    textAlign: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 18,
    marginTop: 18,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
  },
  error: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 4,
  },
  keypad: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 14,
    maxWidth: 320,
    alignSelf: 'center',
    width: '100%',
    marginBottom: 16,
  },
  keyBtn: {
    width: '30%',
    aspectRatio: 1.25,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyEmpty: {
    width: '30%',
    aspectRatio: 1.25,
  },
  keyText: {
    fontSize: 24,
    fontWeight: '700',
  },
});
