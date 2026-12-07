import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as LocalAuthentication from 'expo-local-authentication';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { RuntimeCapabilities } from '@/types/finance';

export function isRunningInExpoGo(): boolean {
  return (
    Constants.executionEnvironment === ExecutionEnvironment.StoreClient ||
    Constants.appOwnership === 'expo'
  );
}

export function isWebSpeechRecognitionAvailable(): boolean {
  if (Platform.OS !== 'web') return false;
  const g = globalThis as any;
  return Boolean(g?.SpeechRecognition || g?.webkitSpeechRecognition);
}

export async function detectRuntimeCapabilities(): Promise<RuntimeCapabilities> {
  const isExpoGo = isRunningInExpoGo();
  const platform = Platform.OS;

  let biometricsHardware = false;
  let biometricsEnrolled = false;
  let biometricLabel = 'Biometrics Unavailable';

  if (platform !== 'web') {
    try {
      biometricsHardware = await LocalAuthentication.hasHardwareAsync();
      if (biometricsHardware) {
        biometricsEnrolled = await LocalAuthentication.isEnrolledAsync();
        const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
        if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
          biometricLabel = platform === 'ios' ? 'Face ID' : 'Face Unlock';
        } else if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
          biometricLabel = 'Fingerprint';
        } else if (types.includes(LocalAuthentication.AuthenticationType.IRIS)) {
          biometricLabel = 'Iris Unlock';
        } else {
          biometricLabel = 'Biometric Unlock';
        }
      }
    } catch {
      biometricsHardware = false;
      biometricsEnrolled = false;
    }
  }

  let sharingSupported = false;
  try {
    sharingSupported = await Sharing.isAvailableAsync();
  } catch {
    sharingSupported = false;
  }

  return {
    isExpoGo,
    platform,
    notificationsSupported: platform !== 'web',
    remotePushSupported: !isExpoGo && platform !== 'web',
    biometricsHardware,
    biometricsEnrolled,
    biometricLabel,
    speechRecognitionSupported: isWebSpeechRecognitionAvailable(),
    speechOutputSupported: true,
    sharingSupported,
    filePickerSupported: true,
    cameraSupported: platform !== 'web',
  };
}
