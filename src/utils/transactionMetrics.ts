import { Transaction } from '@/types/finance';

export interface TransactionSummary {
  income: number;
  grossExpense: number;
  refunds: number;
  expense: number; // net spending after refunds
  netFlow: number;
}

/**
 * Computes income, net spending (expenses reduced by refunds), and net cash flow.
 * Internal transfers never inflate income or expenses.
 * Refunds reduce net spending instead of counting as ordinary income.
 */
export function summarizeTransactions(txns: Transaction[]): TransactionSummary {
  let income = 0;
  let grossExpense = 0;
  let refunds = 0;

  for (const t of txns) {
    if (t.isRefund) {
      refunds += t.amount;
    } else if (t.type === 'income') {
      income += t.amount;
    } else if (t.type === 'expense') {
      grossExpense += t.amount;
    }
  }

  const expense = Math.max(0, grossExpense - refunds);
  const netFlow = income + refunds - grossExpense;
  return { income, grossExpense, refunds, expense, netFlow };
}

/**
 * Computes net spending by category, reducing category spend when a refund belongs to that category.
 */
export function computeCategoryNetSpend(txns: Transaction[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const t of txns) {
    if (t.isRefund) {
      map.set(t.categoryId, (map.get(t.categoryId) || 0) - t.amount);
    } else if (t.type === 'expense') {
      map.set(t.categoryId, (map.get(t.categoryId) || 0) + t.amount);
    }
  }
  for (const [key, val] of map.entries()) {
    if (val <= 0) {
      map.delete(key);
    }
  }
  return map;
}
