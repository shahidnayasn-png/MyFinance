import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { usePalette } from '@/hooks/usePalette';
import { useFinanceStore } from '@/store/useFinanceStore';
import { Account, AccountType } from '@/types/finance';
import { formatCurrency } from '@/utils/format';

const ACCOUNT_TYPES: { type: AccountType; label: string; icon: string; color: string }[] = [
  { type: 'bank', label: 'Bank', icon: 'business', color: '#2563EB' },
  { type: 'cash', label: 'Cash', icon: 'cash', color: '#059669' },
  { type: 'credit_card', label: 'Credit Card', icon: 'card', color: '#DC2626' },
  { type: 'wallet', label: 'Wallet / UPI', icon: 'wallet', color: '#0EA5E9' },
  { type: 'investment', label: 'Savings / Vault', icon: 'shield-checkmark', color: '#7C3AED' },
];

export default function AccountsScreen() {
  const palette = usePalette();
  const accounts = useFinanceStore((s) => s.accounts);
  const currencySymbol = useFinanceStore((s) => s.settings.currencySymbol);
  const addAccount = useFinanceStore((s) => s.addAccount);
  const updateAccount = useFinanceStore((s) => s.updateAccount);
  const deleteAccount = useFinanceStore((s) => s.deleteAccount);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
  const [name, setName] = useState('');
  const [balanceText, setBalanceText] = useState('0');
  const [accType, setAccType] = useState<AccountType>('bank');
  const [isDefault, setIsDefault] = useState(false);

  const netWorth = accounts.reduce((s, a) => s + a.balance, 0);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setBalanceText('0');
    setAccType('bank');
    setIsDefault(accounts.length === 0);
    setModalOpen(true);
  };

  const openEdit = (acc: Account) => {
    setEditing(acc);
    setName(acc.name);
    setBalanceText(String(acc.balance));
    setAccType(acc.type);
    setIsDefault(acc.isDefault);
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Missing Name', 'Please enter an account name.');
      return;
    }
    const bal = Number(balanceText.replace(/,/g, '').trim() || '0');
    if (isNaN(bal)) {
      Alert.alert('Invalid Balance', 'Enter a valid numeric balance.');
      return;
    }
    const meta = ACCOUNT_TYPES.find((t) => t.type === accType) || ACCOUNT_TYPES[0];
    if (editing) {
      await updateAccount({
        ...editing,
        name: name.trim(),
        type: accType,
        balance: bal,
        icon: meta.icon,
        color: meta.color,
        isDefault,
      });
    } else {
      await addAccount({
        name: name.trim(),
        type: accType,
        balance: bal,
        currency: currencySymbol,
        icon: meta.icon,
        color: meta.color,
        isDefault,
      });
    }
    setModalOpen(false);
  };

  const handleDelete = (acc: Account) => {
    if (accounts.length <= 1) {
      Alert.alert('Cannot Delete', 'At least one account is required.');
      return;
    }
    Alert.alert('Delete Account', `Remove "${acc.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteAccount(acc.id) },
    ]);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={[styles.summaryCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={{ color: palette.textMuted, fontSize: 12, fontWeight: '700' }}>TOTAL NET WORTH</Text>
          <Text style={{ color: palette.text, fontSize: 28, fontWeight: '900' }}>
            {formatCurrency(netWorth, currencySymbol)}
          </Text>
          <Text style={{ color: palette.textSecondary, fontSize: 12 }}>
            Across {accounts.length} account(s)
          </Text>
        </View>

        <View style={{ gap: 10 }}>
          {accounts.map((acc) => (
            <Pressable
              key={acc.id}
              onPress={() => openEdit(acc)}
              onLongPress={() => handleDelete(acc)}
              style={[styles.accRow, { backgroundColor: palette.surface, borderColor: palette.border }]}
            >
              <View style={[styles.iconWrap, { backgroundColor: `${acc.color}20` }]}>
                <Ionicons name={acc.icon as any} size={22} color={acc.color} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{ color: palette.text, fontSize: 15, fontWeight: '800' }}>{acc.name}</Text>
                  {acc.isDefault && (
                    <View style={[styles.badge, { backgroundColor: palette.primarySoft }]}>
                      <Text style={{ color: palette.primary, fontSize: 10, fontWeight: '800' }}>DEFAULT</Text>
                    </View>
                  )}
                </View>
                <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                  {acc.type.replace('_', ' ').toUpperCase()} • Tap to edit, hold to delete
                </Text>
              </View>
              <Text
                style={{
                  color: acc.balance < 0 ? palette.expense : palette.text,
                  fontSize: 16,
                  fontWeight: '800',
                }}
              >
                {formatCurrency(acc.balance, currencySymbol)}
              </Text>
            </Pressable>
          ))}
        </View>

        <Pressable onPress={openCreate} style={[styles.addBtn, { backgroundColor: palette.primary }]}>
          <Ionicons name="add" size={20} color="#FFFFFF" />
          <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '800' }}>Add New Account</Text>
        </Pressable>
      </ScrollView>

      <Modal visible={modalOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setModalOpen(false)}>
        <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: palette.border }]}>
            <Pressable onPress={() => setModalOpen(false)}>
              <Text style={{ color: palette.textSecondary, fontSize: 15, fontWeight: '600' }}>Cancel</Text>
            </Pressable>
            <Text style={{ color: palette.text, fontSize: 16, fontWeight: '800' }}>
              {editing ? 'Edit Account' : 'New Account'}
            </Text>
            <Pressable onPress={handleSave}>
              <Text style={{ color: palette.primary, fontSize: 15, fontWeight: '800' }}>Save</Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.scroll}>
            <View style={[styles.formCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>Account Name</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="e.g. HDFC Savings, Wallet, Amex"
                placeholderTextColor={palette.textMuted}
                style={[styles.input, { color: palette.text, backgroundColor: palette.surfaceMuted }]}
              />

              <Text style={[styles.label, { color: palette.textSecondary, marginTop: 14 }]}>
                Current Balance (use negative for credit card dues)
              </Text>
              <TextInput
                value={balanceText}
                onChangeText={setBalanceText}
                keyboardType="numbers-and-punctuation"
                style={[styles.input, { color: palette.text, backgroundColor: palette.surfaceMuted }]}
              />

              <Text style={[styles.label, { color: palette.textSecondary, marginTop: 14 }]}>Account Type</Text>
              <View style={styles.typeWrap}>
                {ACCOUNT_TYPES.map((t) => {
                  const active = accType === t.type;
                  return (
                    <Pressable
                      key={t.type}
                      onPress={() => setAccType(t.type)}
                      style={[
                        styles.typeChip,
                        {
                          backgroundColor: active ? `${t.color}22` : palette.surfaceMuted,
                          borderColor: active ? t.color : 'transparent',
                          borderWidth: 1.5,
                        },
                      ]}
                    >
                      <Ionicons name={t.icon as any} size={15} color={t.color} />
                      <Text style={{ color: palette.text, fontSize: 12, fontWeight: '700' }}>{t.label}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <Pressable
                onPress={() => setIsDefault((v) => !v)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16 }}
              >
                <Ionicons
                  name={isDefault ? 'checkbox' : 'square-outline'}
                  size={22}
                  color={palette.primary}
                />
                <Text style={{ color: palette.text, fontSize: 14, fontWeight: '600' }}>
                  Set as default account
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, gap: 14 },
  summaryCard: { borderRadius: 20, borderWidth: 1, padding: 18, gap: 4 },
  accRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    gap: 12,
  },
  iconWrap: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  badge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 15,
    borderRadius: 16,
    marginTop: 6,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
  },
  formCard: { borderRadius: 18, borderWidth: 1, padding: 16 },
  label: { fontSize: 12, fontWeight: '700', marginBottom: 6, textTransform: 'uppercase' },
  input: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, fontSize: 15 },
  typeWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  typeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
  },
});
