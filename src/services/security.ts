import * as Crypto from 'expo-crypto';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { dbSetSetting, getDb } from '@/db/database';

const PIN_HASH_KEY = 'myfinance_pin_hash_v1';
const PIN_SALT = 'myfinance_local_salt_v1_';

async function hashPin(pin: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${PIN_SALT}${pin}`);
}

async function saveSecretHash(hash: string) {
  if (Platform.OS !== 'web') {
    try {
      await SecureStore.setItemAsync(PIN_HASH_KEY, hash);
      return;
    } catch {
      // Fallback to SQLite settings if SecureStore is unavailable
    }
  }
  await dbSetSetting('pin_hash_fallback', hash);
}

async function readSecretHash(): Promise<string | null> {
  if (Platform.OS !== 'web') {
    try {
      const val = await SecureStore.getItemAsync(PIN_HASH_KEY);
      if (val) return val;
    } catch {
      // Fallback below
    }
  }
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM settings WHERE key = 'pin_hash_fallback'`
  );
  return row?.value ?? null;
}

async function clearSecretHash() {
  if (Platform.OS !== 'web') {
    try {
      await SecureStore.deleteItemAsync(PIN_HASH_KEY);
    } catch {
      // ignore
    }
  }
  await dbSetSetting('pin_hash_fallback', '');
}

export async function savePinCode(pin: string): Promise<void> {
  const hash = await hashPin(pin);
  await saveSecretHash(hash);
  await dbSetSetting('pin_enabled', '1');
}

export async function verifyPinCode(pin: string): Promise<boolean> {
  const stored = await readSecretHash();
  if (!stored) return false;
  const candidate = await hashPin(pin);
  return candidate === stored;
}

export async function clearPinCode(): Promise<void> {
  await clearSecretHash();
  await dbSetSetting('pin_enabled', '0');
  await dbSetSetting('biometric_enabled', '0');
}

export async function authenticateWithBiometrics(): Promise<{
  success: boolean;
  error?: string;
}> {
  if (Platform.OS === 'web') {
    return { success: false, error: 'Biometrics are not supported on web.' };
  }
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    if (!hasHardware) {
      return { success: false, error: 'No biometric hardware found on this device.' };
    }
    const enrolled = await LocalAuthentication.isEnrolledAsync();
    if (!enrolled) {
      return {
        success: false,
        error: 'No fingerprint or face profile is enrolled in device settings.',
      };
    }
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Unlock MyFinance',
      fallbackLabel: 'Use PIN',
      cancelLabel: 'Cancel',
      disableDeviceFallback: false,
    });
    if (result.success) {
      return { success: true };
    }
    return { success: false, error: result.error || 'Authentication cancelled' };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Biometric authentication failed' };
  }
}
