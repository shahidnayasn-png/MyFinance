import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

async function persistReceiptImage(sourceUri: string): Promise<string> {
  if (Platform.OS === 'web') return sourceUri;
  try {
    const dir = new Directory(Paths.document, 'receipts');
    if (!dir.exists) {
      dir.create({ intermediates: true, idempotent: true });
    }
    const extMatch = sourceUri.match(/\.([a-zA-Z0-9]+)(?:\?|$)/);
    const ext = extMatch ? extMatch[1] : 'jpg';
    const dest = new File(dir, `receipt_${Date.now()}.${ext}`);
    const src = new File(sourceUri);
    if (src.exists) {
      await src.copy(dest, { overwrite: true });
      return dest.uri;
    }
    return sourceUri;
  } catch {
    return sourceUri;
  }
}

export async function pickReceiptFromGallery(): Promise<{
  uri: string | null;
  error?: string;
}> {
  try {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      return { uri: null, error: 'Photo library permission is required to attach a receipt.' };
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.75,
    });
    if (result.canceled || !result.assets?.[0]?.uri) {
      return { uri: null };
    }
    const savedUri = await persistReceiptImage(result.assets[0].uri);
    return { uri: savedUri };
  } catch (err: any) {
    return { uri: null, error: err?.message || 'Unable to pick image from gallery.' };
  }
}

export async function captureReceiptWithCamera(): Promise<{
  uri: string | null;
  error?: string;
}> {
  if (Platform.OS === 'web') {
    return { uri: null, error: 'Camera capture is not supported on web. Use gallery picker instead.' };
  }
  try {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      return { uri: null, error: 'Camera permission is required to capture a receipt.' };
    }
    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      quality: 0.75,
    });
    if (result.canceled || !result.assets?.[0]?.uri) {
      return { uri: null };
    }
    const savedUri = await persistReceiptImage(result.assets[0].uri);
    return { uri: savedUri };
  } catch (err: any) {
    return { uri: null, error: err?.message || 'Camera capture failed.' };
  }
}
