import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { Account, Category, Transaction } from '@/types/finance';
import { formatCurrency, getTodayISO } from '@/utils/format';
import { summarizeTransactions } from '@/utils/transactionMetrics';

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function exportTransactionsToCSV(params: {
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
}): Promise<{ ok: boolean; fileUri?: string; error?: string }> {
  try {
    const catMap = new Map(params.categories.map((c) => [c.id, c.name]));
    const accMap = new Map(params.accounts.map((a) => [a.id, a.name]));

    const headers = ['Date', 'Type', 'Title', 'Category', 'Account', 'To Account', 'Amount', 'Note'];
    const rows = params.transactions.map((t) => [
      t.date,
      t.type.toUpperCase(),
      t.title,
      catMap.get(t.categoryId) || 'Other',
      accMap.get(t.accountId) || 'Account',
      t.toAccountId ? accMap.get(t.toAccountId) || '' : '',
      t.amount.toFixed(2),
      t.note,
    ]);

    const csv = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');

    if (Platform.OS === 'web') {
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `myfinance-transactions-${getTodayISO()}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      return { ok: true };
    }

    const file = new File(Paths.cache, `myfinance-transactions-${getTodayISO()}.csv`);
    file.create({ overwrite: true });
    await file.write(csv);

    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, {
        mimeType: 'text/csv',
        dialogTitle: 'Export MyFinance CSV',
        UTI: 'public.comma-separated-values-text',
      });
    }
    return { ok: true, fileUri: file.uri };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Failed to export CSV.' };
  }
}

export async function exportFinancialReportToPDF(params: {
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  currencySymbol: string;
  periodLabel: string;
}): Promise<{ ok: boolean; fileUri?: string; error?: string }> {
  try {
    const catMap = new Map(params.categories.map((c) => [c.id, c.name]));
    const accMap = new Map(params.accounts.map((a) => [a.id, a.name]));

    const summary = summarizeTransactions(params.transactions);
    const totalIncome = summary.income;
    const totalExpense = summary.expense;
    const netBalance = params.accounts.reduce((sum, a) => sum + a.balance, 0);

    const rowsHtml = params.transactions
      .slice(0, 200)
      .map(
        (t) => `
        <tr>
          <td>${t.date}</td>
          <td>${t.title.replace(/</g, '&lt;')}</td>
          <td>${(catMap.get(t.categoryId) || 'Other').replace(/</g, '&lt;')}</td>
          <td>${(accMap.get(t.accountId) || 'Account').replace(/</g, '&lt;')}</td>
          <td style="text-align:right;font-weight:600;color:${
            t.type === 'income' ? '#39FF14' : t.type === 'expense' ? '#FF3131' : '#FFFFFF'
          }">
            ${t.type === 'income' ? '+' : t.type === 'expense' ? '-' : ''}${formatCurrency(
              t.amount,
              params.currencySymbol
            )}
          </td>
        </tr>`
      )
      .join('');

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <style>
            body { font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif; background: #080808; color: #FFFFFF; padding: 28px; }
            h1 { margin: 0 0 4px 0; color: #39FF14; font-size: 24px; letter-spacing: 1px; text-transform: uppercase; }
            .sub { color: rgba(255, 255, 255, 0.72); font-size: 13px; margin-bottom: 20px; }
            .cards { display: flex; gap: 12px; margin-bottom: 24px; }
            .card { flex: 1; background: #080808; border: 1px solid rgba(255, 255, 255, 0.28); border-radius: 4px; padding: 12px 14px; }
            .card-label { font-size: 11px; color: rgba(255, 255, 255, 0.65); text-transform: uppercase; letter-spacing: 0.8px; }
            .card-value { font-size: 18px; font-weight: 700; margin-top: 4px; color: #FFFFFF; }
            table { width: 100%; border-collapse: collapse; font-size: 12px; border: 1px solid rgba(255, 255, 255, 0.22); }
            th { text-align: left; background: #080808; padding: 8px; border-bottom: 2px solid #39FF14; color: #FFFFFF; text-transform: uppercase; letter-spacing: 0.6px; }
            td { padding: 8px; border-bottom: 1px solid rgba(255, 255, 255, 0.14); color: #FFFFFF; }
          </style>
        </head>
        <body>
          <h1>MyFinance Statement</h1>
          <div class="sub">Period: ${params.periodLabel} • Generated on ${getTodayISO()} (Offline Local Report)</div>
          <div class="cards">
            <div class="card">
              <div class="card-label">Net Worth</div>
              <div class="card-value">${formatCurrency(netBalance, params.currencySymbol)}</div>
            </div>
            <div class="card">
              <div class="card-label">Total Income</div>
              <div class="card-value" style="color:#39FF14">${formatCurrency(totalIncome, params.currencySymbol)}</div>
            </div>
            <div class="card">
              <div class="card-label">Total Expense</div>
              <div class="card-value" style="color:#FF3131">${formatCurrency(totalExpense, params.currencySymbol)}</div>
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Title</th>
                <th>Category</th>
                <th>Account</th>
                <th style="text-align:right">Amount</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml || '<tr><td colspan="5">No transactions in this period.</td></tr>'}
            </tbody>
          </table>
        </body>
      </html>
    `;

    if (Platform.OS === 'web') {
      await Print.printAsync({ html });
      return { ok: true };
    }

    const { uri } = await Print.printToFileAsync({ html });
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        dialogTitle: 'Share MyFinance PDF Statement',
        UTI: 'com.adobe.pdf',
      });
    }
    return { ok: true, fileUri: uri };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Failed to generate PDF report.' };
  }
}
