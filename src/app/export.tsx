import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CashlyPressable } from '@/components/CashlyMotion';
import { CYBER_FONTS, CYBER_RADII } from '@/constants/financeTheme';
import { usePalette } from '@/hooks/usePalette';
import { exportBackupToJson, pickAndParseBackupFile } from '@/services/backupService';
import { exportFinancialReportToPDF, exportTransactionsToCSV } from '@/services/exportService';
import { useFinanceStore } from '@/store/useFinanceStore';

export default function ExportBackupScreen() {
  const palette = usePalette();
  const transactions = useFinanceStore((s) => s.transactions);
  const categories = useFinanceStore((s) => s.categories);
  const accounts = useFinanceStore((s) => s.accounts);
  const currencySymbol = useFinanceStore((s) => s.settings.currencySymbol);
  const getBackupData = useFinanceStore((s) => s.getBackupData);
  const restoreFromBackup = useFinanceStore((s) => s.restoreFromBackup);

  const [busy, setBusy] = useState<string | null>(null);
  const [lastMessage, setLastMessage] = useState('');

  const handleExportPDF = async () => {
    setBusy('pdf');
    const res = await exportFinancialReportToPDF({
      transactions,
      categories,
      accounts,
      currencySymbol,
      periodLabel: 'All Recorded Transactions',
    });
    setBusy(null);
    if (!res.ok) {
      Alert.alert('PDF Export Error', res.error || 'Unknown error');
    } else {
      setLastMessage('PDF statement generated and opened in system share sheet.');
    }
  };

  const handleExportCSV = async () => {
    setBusy('csv');
    const res = await exportTransactionsToCSV({ transactions, categories, accounts });
    setBusy(null);
    if (!res.ok) {
      Alert.alert('CSV Export Error', res.error || 'Unknown error');
    } else {
      setLastMessage(`CSV exported (${transactions.length} transactions).`);
    }
  };

  const handleBackupJson = async () => {
    setBusy('backup');
    const res = await exportBackupToJson(getBackupData());
    setBusy(null);
    if (!res.ok) {
      Alert.alert('Backup Error', res.error || 'Unknown error');
    } else {
      setLastMessage('Full SQLite JSON backup exported for safe storage.');
    }
  };

  const handleRestoreJson = async () => {
    setBusy('restore');
    const picked = await pickAndParseBackupFile();
    setBusy(null);
    if (picked.canceled) return;
    if (!picked.payload) {
      Alert.alert('Restore Failed', picked.error || 'Invalid backup file.');
      return;
    }

    Alert.alert(
      'Confirm Restore',
      `Restore ${picked.payload.data.transactions?.length || 0} transactions and ${
        picked.payload.data.accounts?.length || 0
      } accounts? This replaces current local data.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore Now',
          style: 'destructive',
          onPress: async () => {
            setBusy('restore');
            try {
              await restoreFromBackup(picked.payload!);
              setLastMessage('Backup restored successfully into local SQLite database.');
            } catch (err: any) {
              Alert.alert('Restore Error', err?.message || 'Failed to restore backup.');
            } finally {
              setBusy(null);
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={[styles.infoCard, { backgroundColor: palette.primarySoft }]}>
          <Ionicons name="shield-checkmark" size={20} color={palette.primary} />
          <Text style={{ color: palette.text, fontSize: 13, flex: 1, lineHeight: 18 }}>
            All exports and backups run 100% locally on your phone using Expo FileSystem, Print, DocumentPicker, and Sharing.
          </Text>
        </View>

        <CashlyPressable
          onPress={handleExportPDF}
          disabled={Boolean(busy)}
          style={[styles.actionCard, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <View style={[styles.iconBox, { backgroundColor: palette.expenseSoft, borderColor: 'rgba(255,49,49,0.4)', borderWidth: 1 }]}>
            <Ionicons name="document-text" size={22} color={palette.expense} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: palette.text, fontSize: 15, fontFamily: CYBER_FONTS.bodyBold }}>
              Export PDF Statement
            </Text>
            <Text style={{ color: palette.textMuted, fontSize: 12, fontFamily: CYBER_FONTS.body }}>
              Formatted summary + transaction ledger via expo-print
            </Text>
          </View>
          {busy === 'pdf' ? <ActivityIndicator color={palette.primary} /> : <Ionicons name="share-outline" size={20} color={palette.primary} />}
        </CashlyPressable>

        <CashlyPressable
          onPress={handleExportCSV}
          disabled={Boolean(busy)}
          style={[styles.actionCard, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <View style={[styles.iconBox, { backgroundColor: palette.incomeSoft, borderColor: 'rgba(57,255,20,0.4)', borderWidth: 1 }]}>
            <Ionicons name="grid-outline" size={22} color={palette.income} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: palette.text, fontSize: 15, fontFamily: CYBER_FONTS.bodyBold }}>
              Export CSV Spreadsheet
            </Text>
            <Text style={{ color: palette.textMuted, fontSize: 12, fontFamily: CYBER_FONTS.body }}>
              {transactions.length} transactions ready for Excel / Google Sheets
            </Text>
          </View>
          {busy === 'csv' ? <ActivityIndicator color={palette.primary} /> : <Ionicons name="share-outline" size={20} color={palette.primary} />}
        </CashlyPressable>

        <CashlyPressable
          onPress={handleBackupJson}
          disabled={Boolean(busy)}
          style={[styles.actionCard, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <View style={[styles.iconBox, { backgroundColor: palette.surfaceMuted, borderColor: palette.border, borderWidth: 1 }]}>
            <Ionicons name="cloud-upload-outline" size={22} color={palette.transfer} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: palette.text, fontSize: 15, fontFamily: CYBER_FONTS.bodyBold }}>
              Create Full JSON Backup
            </Text>
            <Text style={{ color: palette.textMuted, fontSize: 12, fontFamily: CYBER_FONTS.body }}>
              Saves accounts, budgets, goals, recurring rules, loans & history
            </Text>
          </View>
          {busy === 'backup' ? <ActivityIndicator color={palette.primary} /> : <Ionicons name="download-outline" size={20} color={palette.primary} />}
        </CashlyPressable>

        <CashlyPressable
          onPress={handleRestoreJson}
          disabled={Boolean(busy)}
          style={[styles.actionCard, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <View style={[styles.iconBox, { backgroundColor: palette.surfaceMuted, borderColor: palette.border, borderWidth: 1 }]}>
            <Ionicons name="refresh-circle-outline" size={22} color={palette.transfer} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: palette.text, fontSize: 15, fontFamily: CYBER_FONTS.bodyBold }}>
              Restore From JSON Backup
            </Text>
            <Text style={{ color: palette.textMuted, fontSize: 12, fontFamily: CYBER_FONTS.body }}>
              Pick a previously exported Cashly or MyFinance .json file
            </Text>
          </View>
          {busy === 'restore' ? <ActivityIndicator color={palette.primary} /> : <Ionicons name="folder-open-outline" size={20} color={palette.primary} />}
        </CashlyPressable>

        {lastMessage ? (
          <View style={[styles.successBanner, { backgroundColor: palette.incomeSoft }]}>
            <Ionicons name="checkmark-circle" size={18} color={palette.income} />
            <Text style={{ color: palette.text, fontSize: 13, flex: 1 }}>{lastMessage}</Text>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, gap: 12 },
  infoCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: CYBER_RADII.card, borderWidth: 1, borderColor: 'rgba(57,255,20,0.35)' },
  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    borderRadius: CYBER_RADII.card,
    borderWidth: 1,
    gap: 14,
  },
  iconBox: { width: 44, height: 44, borderRadius: CYBER_RADII.control, alignItems: 'center', justifyContent: 'center' },
  successBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: CYBER_RADII.card, borderWidth: 1, borderColor: 'rgba(57,255,20,0.35)' },
});
