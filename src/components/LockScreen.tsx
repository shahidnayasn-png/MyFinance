import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CYBER_FONTS, CYBER_RADII } from '@/constants/financeTheme';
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
        <View
          style={[
            styles.shield,
            {
              backgroundColor: palette.primarySoft,
              borderColor: palette.primary,
              borderWidth: 1,
            },
          ]}
        >
          <Ionicons name="lock-closed" size={28} color={palette.primary} />
        </View>
        <Text style={[styles.title, { color: palette.text }]}>MYFINANCE VAULT</Text>
        <Text style={[styles.subtitle, { color: palette.textMuted }]}>
          ENTER 4-DIGIT ACCESS PIN TO DECRYPT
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
                  {
                    backgroundColor: palette.primarySoft,
                    borderColor: palette.primary,
                    borderWidth: 1,
                    opacity: pressed ? 0.7 : 1,
                  },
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
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                    borderWidth: 1,
                    opacity: pressed ? 0.7 : 1,
                  },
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
    width: 64,
    height: 64,
    borderRadius: CYBER_RADII.card,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  title: {
    fontSize: 20,
    fontFamily: CYBER_FONTS.headingBold,
    letterSpacing: 1,
  },
  subtitle: {
    fontSize: 12,
    fontFamily: CYBER_FONTS.bodyMedium,
    letterSpacing: 0.6,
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
    borderRadius: CYBER_RADII.sharp,
    borderWidth: 2,
  },
  error: {
    fontSize: 13,
    fontFamily: CYBER_FONTS.bodySemi,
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
    borderRadius: CYBER_RADII.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyEmpty: {
    width: '30%',
    aspectRatio: 1.25,
  },
  keyText: {
    fontSize: 22,
    fontFamily: CYBER_FONTS.headingBold,
  },
});
