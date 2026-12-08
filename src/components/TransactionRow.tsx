import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { FinancePalette } from '@/constants/financeTheme';
import { Account, Category, Transaction } from '@/types/finance';
import { formatCurrency, formatShortDate } from '@/utils/format';

export function TransactionRow({
  transaction,
  category,
  account,
  toAccount,
  currencySymbol,
  palette,
  onPress,
}: {
  transaction: Transaction;
  category?: Category;
  account?: Account;
  toAccount?: Account;
  currencySymbol: string;
  palette: FinancePalette;
  onPress?: () => void;
}) {
  const isRefund = Boolean(transaction.isRefund);
  const isIncome = transaction.type === 'income' && !isRefund;
  const isTransfer = transaction.type === 'transfer';

  const amountColor = isRefund
    ? palette.income
    : isIncome
    ? palette.income
    : isTransfer
    ? palette.transfer
    : palette.expense;

  const prefix = isIncome || isRefund ? '+' : isTransfer ? '' : '-';
  const iconName = (category?.icon || (isTransfer ? 'swap-horizontal' : 'cash')) as any;
  const badgeColor = category?.color || palette.primary;

  const subtitle = isTransfer
    ? `${account?.name || 'Account'} → ${toAccount?.name || 'Account'} • ${formatShortDate(transaction.date)}`
    : `${isRefund ? 'Refund • ' : ''}${category?.name || 'Other'} • ${account?.name || 'Account'} • ${formatShortDate(transaction.date)}`;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: palette.surface,
          borderColor: palette.border,
          opacity: pressed ? 0.78 : 1,
        },
      ]}
    >
      <View style={[styles.iconWrap, { backgroundColor: `${badgeColor}20` }]}>
        <Ionicons name={iconName} size={20} color={badgeColor} />
      </View>

      <View style={styles.info}>
        <View style={styles.titleLine}>
          <Text style={[styles.title, { color: palette.text }]} numberOfLines={1}>
            {transaction.title}
          </Text>
          {transaction.receiptUri ? (
            <Ionicons name="image-outline" size={14} color={palette.primary} />
          ) : null}
        </View>
        <Text style={[styles.sub, { color: palette.textMuted }]} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>

      <Text style={[styles.amount, { color: amountColor }]}>
        {prefix}
        {formatCurrency(transaction.amount, currencySymbol)}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
    gap: 12,
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    flex: 1,
    gap: 3,
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    flexShrink: 1,
  },
  sub: {
    fontSize: 12,
  },
  amount: {
    fontSize: 15,
    fontWeight: '800',
  },
});
