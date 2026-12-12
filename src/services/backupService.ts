import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { SCHEMA_VERSION } from '@/db/schema';
import { BackupPayload } from '@/types/finance';
import { getTodayISO } from '@/utils/format';

export async function exportBackupToJson(
  data: BackupPayload['data']
): Promise<{ ok: boolean; fileUri?: string; error?: string }> {
  try {
    const payload: BackupPayload = {
      app: 'Cashly',
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      data,
    };
    const json = JSON.stringify(payload, null, 2);

    if (Platform.OS === 'web') {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `cashly-backup-${getTodayISO()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      return { ok: true };
    }

    const file = new File(Paths.cache, `cashly-backup-${getTodayISO()}.json`);
    file.create({ overwrite: true });
    await file.write(json);

    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, {
        mimeType: 'application/json',
        dialogTitle: 'Save Cashly Backup',
        UTI: 'public.json',
      });
    }
    return { ok: true, fileUri: file.uri };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Failed to export backup.' };
  }
}

export async function pickAndParseBackupFile(): Promise<{
  payload: BackupPayload | null;
  canceled?: boolean;
  error?: string;
}> {
  try {
    const res = await DocumentPicker.getDocumentAsync({
      type: ['application/json', 'text/plain', '*/*'],
      copyToCacheDirectory: true,
    });
    if (res.canceled || !res.assets?.[0]) {
      return { payload: null, canceled: true };
    }
    const asset = res.assets[0];
    let rawText = '';
    if (Platform.OS === 'web' && asset.file) {
      rawText = await asset.file.text();
    } else {
      const file = new File(asset.uri);
      rawText = await file.text();
    }
    const parsed = JSON.parse(rawText) as BackupPayload;
    if (
      (parsed?.app !== 'Cashly' && parsed?.app !== 'MyFinance') ||
      !parsed?.data ||
      !Array.isArray(parsed.data.accounts)
    ) {
      return { payload: null, error: 'Selected file is not a valid Cashly backup.' };
    }
    return { payload: parsed };
  } catch (err: any) {
    return { payload: null, error: err?.message || 'Unable to read or parse backup file.' };
  }
}
