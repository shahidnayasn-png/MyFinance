import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { CashlyPressable } from '@/components/CashlyMotion';
import {
  CYBER_FONTS,
  CYBER_RADII,
  FinancePalette,
  normalizeCyberColor,
} from '@/constants/financeTheme';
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
  const badgeColor = normalizeCyberColor(
    category?.color,
    isTransfer ? 'transfer' : isIncome || isRefund ? 'income' : 'expense'
  );
  const iconColor =
    badgeColor === '#FFFFFF' && palette.mode === 'light'
      ? '#080808'
      : badgeColor === '#080808' && palette.mode === 'dark'
      ? '#FFFFFF'
      : badgeColor;

  const timeTag = transaction.createdAt?.includes('T')
    ? ` • ${transaction.createdAt.slice(11, 16)}`
    : '';
  const subtitle = isTransfer
    ? `${account?.name || 'Account'} -> ${toAccount?.name || 'Account'} • ${formatShortDate(transaction.date)}${timeTag}`
    : `${isRefund ? 'REFUND • ' : ''}${category?.name || 'Other'} • ${account?.name || 'Account'} • ${formatShortDate(transaction.date)}${timeTag}`;

  return (
    <CashlyPressable
      onPress={onPress}
      style={[
        styles.row,
        {
          backgroundColor: palette.surface,
          borderColor: palette.border,
        },
      ]}
    >
      <View
        style={[
          styles.iconWrap,
          {
            backgroundColor:
              iconColor === palette.income
                ? palette.incomeSoft
                : iconColor === palette.expense
                ? palette.expenseSoft
                : palette.surfaceMuted,
            borderColor:
              iconColor === palette.income
                ? 'rgba(57, 255, 20, 0.35)'
                : iconColor === palette.expense
                ? 'rgba(255, 49, 49, 0.35)'
                : palette.border,
          },
        ]}
      >
        <Ionicons name={iconName} size={18} color={iconColor} />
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
    </CashlyPressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: CYBER_RADII.card,
    borderWidth: 1,
    gap: 12,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: CYBER_RADII.control,
    borderWidth: 1,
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
    fontSize: 14,
    fontFamily: CYBER_FONTS.bodySemi,
    flexShrink: 1,
  },
  sub: {
    fontSize: 11.5,
    fontFamily: CYBER_FONTS.body,
  },
  amount: {
    fontSize: 13.5,
    fontFamily: CYBER_FONTS.heading,
    letterSpacing: 0.3,
  },
});
