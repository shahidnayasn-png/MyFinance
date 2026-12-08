import { NativeEventEmitter, NativeModules, Platform } from 'react-native';

import { isRunningInExpoGo } from '@/services/capabilities';

export interface NativeSmsMessage {
  messageId: string;
  senderId: string;
  body: string;
  timestampMs: number;
}

export interface NativeSmsPermissionStatus {
  nativeModuleAvailable: boolean;
  isExpoGo: boolean;
  readSmsGranted: boolean;
  receiveSmsGranted: boolean;
  canAskAgain: boolean;
  reason?: string;
}

interface BankSmsNativeModuleInterface {
  getPermissionStatus(): Promise<{
    readSmsGranted: boolean;
    receiveSmsGranted: boolean;
    canAskAgain: boolean;
  }>;
  requestPermissions(): Promise<{
    readSmsGranted: boolean;
    receiveSmsGranted: boolean;
    canAskAgain: boolean;
  }>;
  readHistoricalSms(
    fromTimestampMs: number,
    toTimestampMs: number,
    maxCount: number
  ): Promise<NativeSmsMessage[]>;
  setDetectionEnabled(enabled: boolean): Promise<boolean>;
  consumePendingQueuedSms(): Promise<NativeSmsMessage[]>;
  addListener?(eventName: string): void;
  removeListeners?(count: number): void;
}

function getNativeModule(): BankSmsNativeModuleInterface | null {
  if (Platform.OS !== 'android') return null;
  return (NativeModules.BankSmsModule as BankSmsNativeModuleInterface | undefined) ?? null;
}

export function isNativeBankSmsAvailable(): boolean {
  return Platform.OS === 'android' && !isRunningInExpoGo() && getNativeModule() !== null;
}

export async function getNativeSmsPermissionStatus(): Promise<NativeSmsPermissionStatus> {
  const inExpoGo = isRunningInExpoGo();
  if (Platform.OS !== 'android') {
    return {
      nativeModuleAvailable: false,
      isExpoGo: inExpoGo,
      readSmsGranted: false,
      receiveSmsGranted: false,
      canAskAgain: false,
      reason: 'Automatic SMS reading is only supported on Android devices.',
    };
  }
  const mod = getNativeModule();
  if (!mod || inExpoGo) {
    return {
      nativeModuleAvailable: false,
      isExpoGo: inExpoGo,
      readSmsGranted: false,
      receiveSmsGranted: false,
      canAskAgain: false,
      reason: inExpoGo
        ? 'Automatic Android SMS reading requires a custom development build or APK (not supported in Expo Go). Use Import Bank SMS Manually instead.'
        : 'Native BankSmsModule is not linked in this build.',
    };
  }
  try {
    const res = await mod.getPermissionStatus();
    return {
      nativeModuleAvailable: true,
      isExpoGo: false,
      readSmsGranted: Boolean(res.readSmsGranted),
      receiveSmsGranted: Boolean(res.receiveSmsGranted),
      canAskAgain: Boolean(res.canAskAgain),
    };
  } catch (err: any) {
    return {
      nativeModuleAvailable: false,
      isExpoGo: false,
      readSmsGranted: false,
      receiveSmsGranted: false,
      canAskAgain: false,
      reason: err?.message || 'Unable to inspect SMS permission status.',
    };
  }
}

export async function requestNativeSmsPermissions(): Promise<NativeSmsPermissionStatus> {
  const mod = getNativeModule();
  if (!mod || isRunningInExpoGo()) {
    return getNativeSmsPermissionStatus();
  }
  try {
    const res = await mod.requestPermissions();
    return {
      nativeModuleAvailable: true,
      isExpoGo: false,
      readSmsGranted: Boolean(res.readSmsGranted),
      receiveSmsGranted: Boolean(res.receiveSmsGranted),
      canAskAgain: Boolean(res.canAskAgain),
    };
  } catch (err: any) {
    return {
      nativeModuleAvailable: false,
      isExpoGo: false,
      readSmsGranted: false,
      receiveSmsGranted: false,
      canAskAgain: false,
      reason: err?.message || 'SMS permission request failed.',
    };
  }
}

export async function setNativeSmsEnabledFlag(enabled: boolean): Promise<void> {
  const mod = getNativeModule();
  if (!mod || isRunningInExpoGo()) return;
  try {
    await mod.setDetectionEnabled(enabled);
  } catch {
    // ignore if unavailable
  }
}

export async function readHistoricalNativeSms(
  fromTimestampMs: number,
  toTimestampMs: number,
  maxCount = 500
): Promise<NativeSmsMessage[]> {
  const mod = getNativeModule();
  if (!mod || isRunningInExpoGo()) return [];
  return mod.readHistoricalSms(fromTimestampMs, toTimestampMs, maxCount);
}

export async function consumePendingNativeQueuedSms(): Promise<NativeSmsMessage[]> {
  const mod = getNativeModule();
  if (!mod || isRunningInExpoGo()) return [];
  try {
    return await mod.consumePendingQueuedSms();
  } catch {
    return [];
  }
}

export function subscribeToIncomingNativeSms(
  onSms: (msg: NativeSmsMessage) => void
): () => void {
  const mod = getNativeModule();
  if (!mod || isRunningInExpoGo()) {
    return () => {};
  }
  const emitter = new NativeEventEmitter(mod as any);
  const sub = emitter.addListener('onBankSmsReceived', (rawPayload: unknown) => {
    const payload = rawPayload as Partial<NativeSmsMessage> | null;
    if (payload && typeof payload.body === 'string') {
      onSms({
        messageId: payload.messageId || '',
        senderId: payload.senderId || 'UNKNOWN',
        body: payload.body,
        timestampMs: Number(payload.timestampMs || Date.now()),
      });
    }
  });
  return () => sub.remove();
}
