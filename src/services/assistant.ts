import {
  Account,
  Budget,
  Category,
  Loan,
  RecurringRule,
  SavingsGoal,
  Transaction,
} from '@/types/finance';
import { formatCurrency, getMonthKey, shiftMonthKey } from '@/utils/format';

export interface FinancialInsight {
  id: string;
  severity: 'good' | 'warning' | 'alert' | 'info';
  title: string;
  body: string;
  metric?: string;
}

export interface AssistantSnapshot {
  healthScore: number;
  healthLabel: string;
  monthlyIncome: number;
  monthlyExpense: number;
  savingsRate: number;
  insights: FinancialInsight[];
}

export function generateOfflineInsights(params: {
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  goals: SavingsGoal[];
  recurringRules: RecurringRule[];
  loans: Loan[];
  currencySymbol: string;
}): AssistantSnapshot {
  const {
    accounts,
    categories,
    transactions,
    budgets,
    goals,
    recurringRules,
    loans,
    currencySymbol,
  } = params;

  const currentMonth = getMonthKey();
  const prevMonth = shiftMonthKey(currentMonth, -1);
  const catMap = new Map(categories.map((c) => [c.id, c]));

  const curTxns = transactions.filter((t) => t.date.startsWith(currentMonth));
  const prevTxns = transactions.filter((t) => t.date.startsWith(prevMonth));

  const monthlyIncome = curTxns
    .filter((t) => t.type === 'income')
    .reduce((s, t) => s + t.amount, 0);
  const monthlyExpense = curTxns
    .filter((t) => t.type === 'expense')
    .reduce((s, t) => s + t.amount, 0);
  const prevExpense = prevTxns
    .filter((t) => t.type === 'expense')
    .reduce((s, t) => s + t.amount, 0);

  const savingsRate =
    monthlyIncome > 0 ? Math.round(((monthlyIncome - monthlyExpense) / monthlyIncome) * 100) : 0;

  const insights: FinancialInsight[] = [];

  // 1. Savings rate check
  if (monthlyIncome > 0) {
    if (savingsRate >= 25) {
      insights.push({
        id: 'ins_savings_good',
        severity: 'good',
        title: 'Strong Monthly Savings Rate',
        body: `You are saving ${savingsRate}% of your income this month (${formatCurrency(
          monthlyIncome - monthlyExpense,
          currencySymbol
        )} surplus).`,
        metric: `${savingsRate}%`,
      });
    } else if (savingsRate >= 0) {
      insights.push({
        id: 'ins_savings_mid',
        severity: 'warning',
        title: 'Savings Margin Is Tight',
        body: `You have saved ${savingsRate}% of this month's income. Trimming discretionary categories could lift you toward the 20% benchmark.`,
        metric: `${savingsRate}%`,
      });
    } else {
      insights.push({
        id: 'ins_savings_neg',
        severity: 'alert',
        title: 'Monthly Deficit Detected',
        body: `Your spending exceeds this month's income by ${formatCurrency(
          monthlyExpense - monthlyIncome,
          currencySymbol
        )}. Review top expenses immediately.`,
        metric: `${savingsRate}%`,
      });
    }
  }

  // 2. Top spending category & MoM delta
  const byCategory = new Map<string, number>();
  for (const t of curTxns) {
    if (t.type === 'expense') {
      byCategory.set(t.categoryId, (byCategory.get(t.categoryId) || 0) + t.amount);
    }
  }
  const sortedCats = Array.from(byCategory.entries()).sort((a, b) => b[1] - a[1]);
  if (sortedCats.length > 0) {
    const [topCatId, topAmt] = sortedCats[0];
    const topCatName = catMap.get(topCatId)?.name || 'Other';
    const share = monthlyExpense > 0 ? Math.round((topAmt / monthlyExpense) * 100) : 0;
    insights.push({
      id: 'ins_top_cat',
      severity: 'info',
      title: `Top Spend: ${topCatName}`,
      body: `${topCatName} accounts for ${share}% (${formatCurrency(
        topAmt,
        currencySymbol
      )}) of your expenses this month.`,
      metric: `${share}%`,
    });
  }

  if (prevExpense > 0 && monthlyExpense > 0) {
    const deltaPct = Math.round(((monthlyExpense - prevExpense) / prevExpense) * 100);
    if (deltaPct > 15) {
      insights.push({
        id: 'ins_mom_up',
        severity: 'warning',
        title: 'Spending Up vs Last Month',
        body: `Expenses are ${deltaPct}% higher than last month (${formatCurrency(
          prevExpense,
          currencySymbol
        )}).`,
        metric: `+${deltaPct}%`,
      });
    } else if (deltaPct < -10) {
      insights.push({
        id: 'ins_mom_down',
        severity: 'good',
        title: 'Spending Down vs Last Month',
        body: `You spent ${Math.abs(deltaPct)}% less so far compared to last month.`,
        metric: `${deltaPct}%`,
      });
    }
  }

  // 3. Budget alerts
  const monthBudgets = budgets.filter((b) => b.month === currentMonth);
  let overBudgetCount = 0;
  for (const b of monthBudgets) {
    const spent = byCategory.get(b.categoryId) || 0;
    const ratio = b.limitAmount > 0 ? spent / b.limitAmount : 0;
    const catName = catMap.get(b.categoryId)?.name || 'Category';
    if (ratio >= 1) {
      overBudgetCount++;
      insights.push({
        id: `ins_bdg_over_${b.id}`,
        severity: 'alert',
        title: `${catName} Budget Exceeded`,
        body: `Spent ${formatCurrency(spent, currencySymbol)} of ${formatCurrency(
          b.limitAmount,
          currencySymbol
        )} limit.`,
        metric: `${Math.round(ratio * 100)}%`,
      });
    } else if (ratio >= b.alertThreshold) {
      insights.push({
        id: `ins_bdg_warn_${b.id}`,
        severity: 'warning',
        title: `${catName} Near Limit`,
        body: `Used ${Math.round(ratio * 100)}% of your ${catName} budget with ${formatCurrency(
          b.limitAmount - spent,
          currencySymbol
        )} left.`,
        metric: `${Math.round(ratio * 100)}%`,
      });
    }
  }

  // 4. Debt / EMI load
  const activeLoans = loans.filter((l) => l.status === 'active');
  const totalMonthlyEmi = activeLoans.reduce((s, l) => s + l.emiAmount, 0);
  if (totalMonthlyEmi > 0 && monthlyIncome > 0) {
    const dti = Math.round((totalMonthlyEmi / monthlyIncome) * 100);
    insights.push({
      id: 'ins_dti',
      severity: dti > 40 ? 'alert' : dti > 25 ? 'warning' : 'good',
      title: 'EMI-to-Income Ratio',
      body: `Active EMIs total ${formatCurrency(
        totalMonthlyEmi,
        currencySymbol
      )}/mo (${dti}% of monthly income). Keeping this under 30% preserves cash-flow flexibility.`,
      metric: `${dti}%`,
    });
  }

  // 5. Upcoming 7-day recurring bills
  const todayMs = Date.now();
  const in7DaysMs = todayMs + 7 * 86400_000;
  const upcomingBills = recurringRules.filter((r) => {
    if (!r.isActive || r.type !== 'expense') return false;
    const dueMs = new Date(`${r.nextDueDate}T00:00:00`).getTime();
    return dueMs >= todayMs - 86400_000 && dueMs <= in7DaysMs;
  });
  if (upcomingBills.length > 0) {
    const dueSum = upcomingBills.reduce((s, r) => s + r.amount, 0);
    insights.push({
      id: 'ins_upcoming_bills',
      severity: 'info',
      title: `${upcomingBills.length} Bill(s) Due Within 7 Days`,
      body: `Upcoming recurring expenses total ${formatCurrency(dueSum, currencySymbol)} (${upcomingBills
        .map((b) => b.title)
        .join(', ')}).`,
      metric: formatCurrency(dueSum, currencySymbol, true),
    });
  }

  // 6. Net worth & credit card utilization check
  const creditBalance = accounts
    .filter((a) => a.type === 'credit_card' && a.balance < 0)
    .reduce((s, a) => s + Math.abs(a.balance), 0);
  if (creditBalance > 0) {
    insights.push({
      id: 'ins_cc',
      severity: 'info',
      title: 'Credit Card Payable Balance',
      body: `Current outstanding across credit cards is ${formatCurrency(
        creditBalance,
        currencySymbol
      )}. Pay in full before the due date to avoid high APR interest.`,
      metric: formatCurrency(creditBalance, currencySymbol, true),
    });
  }

  // Health score calculation (0-100)
  let score = 60;
  if (savingsRate >= 25) score += 20;
  else if (savingsRate >= 10) score += 10;
  else if (savingsRate < 0) score -= 20;

  if (overBudgetCount === 0 && monthBudgets.length > 0) score += 10;
  else score -= Math.min(20, overBudgetCount * 8);

  if (goals.length > 0) score += 5;
  if (totalMonthlyEmi > 0 && monthlyIncome > 0 && totalMonthlyEmi / monthlyIncome <= 0.3) score += 5;

  const healthScore = Math.max(15, Math.min(100, score));
  const healthLabel =
    healthScore >= 80
      ? 'Excellent'
      : healthScore >= 65
      ? 'Healthy'
      : healthScore >= 45
      ? 'Fair'
      : 'Needs Attention';

  return {
    healthScore,
    healthLabel,
    monthlyIncome,
    monthlyExpense,
    savingsRate,
    insights,
  };
}

export function answerOfflineAssistantQuery(
  query: string,
  params: {
    accounts: Account[];
    categories: Category[];
    transactions: Transaction[];
    budgets: Budget[];
    goals: SavingsGoal[];
    recurringRules: RecurringRule[];
    loans: Loan[];
    currencySymbol: string;
  }
): string {
  const q = query.trim().toLowerCase();
  const { accounts, categories, transactions, budgets, goals, recurringRules, loans, currencySymbol } =
    params;
  const currentMonth = getMonthKey();
  const curTxns = transactions.filter((t) => t.date.startsWith(currentMonth));
  const catMap = new Map(categories.map((c) => [c.id, c]));

  const income = curTxns.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const expense = curTxns.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  const netWorth = accounts.reduce((s, a) => s + a.balance, 0);

  // Category-specific query
  const matchedCat = categories.find((c) =>
    c.name
      .toLowerCase()
      .split(/[\s&]+/)
      .some((w) => w.length >= 3 && q.includes(w))
  );
  if (matchedCat) {
    const catTotal = curTxns
      .filter((t) => t.type === 'expense' && t.categoryId === matchedCat.id)
      .reduce((s, t) => s + t.amount, 0);
    const budget = budgets.find((b) => b.month === currentMonth && b.categoryId === matchedCat.id);
    let reply = `This month you spent ${formatCurrency(catTotal, currencySymbol)} on ${matchedCat.name}.`;
    if (budget) {
      const left = budget.limitAmount - catTotal;
      reply +=
        left >= 0
          ? ` You have ${formatCurrency(left, currencySymbol)} left in your ${formatCurrency(
              budget.limitAmount,
              currencySymbol
            )} budget.`
          : ` You are over your ${formatCurrency(budget.limitAmount, currencySymbol)} budget by ${formatCurrency(
              Math.abs(left),
              currencySymbol
            )}.`;
    }
    return reply;
  }

  if (/\b(budget|over|limit)\b/.test(q)) {
    const monthBudgets = budgets.filter((b) => b.month === currentMonth);
    if (monthBudgets.length === 0) {
      return 'You have not set any monthly budgets for this month yet. Open Planning -> Monthly Budgets to set category limits.';
    }
    const lines = monthBudgets.map((b) => {
      const spent = curTxns
        .filter((t) => t.type === 'expense' && t.categoryId === b.categoryId)
        .reduce((s, t) => s + t.amount, 0);
      const pct = Math.round((spent / b.limitAmount) * 100);
      return `• ${catMap.get(b.categoryId)?.name || 'Category'}: ${formatCurrency(
        spent,
        currencySymbol
      )} / ${formatCurrency(b.limitAmount, currencySymbol)} (${pct}%)`;
    });
    return `Here is your budget status for ${currentMonth}:\n${lines.join('\n')}`;
  }

  if (/\b(loan|emi|debt)\b/.test(q)) {
    const activeLoans = loans.filter((l) => l.status === 'active');
    if (activeLoans.length === 0) {
      return 'You currently have no active loans or EMIs tracked.';
    }
    const totalRem = activeLoans.reduce((s, l) => s + l.remainingPrincipal, 0);
    const totalEmi = activeLoans.reduce((s, l) => s + l.emiAmount, 0);
    const list = activeLoans
      .map(
        (l) =>
          `• ${l.name} (${l.lender}): EMI ${formatCurrency(l.emiAmount, currencySymbol)}/mo, ${
            l.tenureMonths - l.paidMonths
          } months left`
      )
      .join('\n');
    return `Active loans: ${activeLoans.length}. Total monthly EMI is ${formatCurrency(
      totalEmi,
      currencySymbol
    )} with ${formatCurrency(totalRem, currencySymbol)} principal remaining:\n${list}`;
  }

  if (/\b(goal|save|target)\b/.test(q)) {
    if (goals.length === 0) {
      return 'No savings goals yet. You can create one under Planning -> Savings Goals.';
    }
    const surplus = Math.max(0, income - expense);
    const lines = goals.map((g) => {
      const rem = Math.max(0, g.targetAmount - g.savedAmount);
      const pct = Math.min(100, Math.round((g.savedAmount / g.targetAmount) * 100));
      const eta =
        rem === 0
          ? 'Completed!'
          : surplus > 0
          ? `~${Math.ceil(rem / surplus)} mo at current surplus`
          : 'Add surplus to estimate ETA';
      return `• ${g.name}: ${pct}% (${formatCurrency(rem, currencySymbol)} left • ${eta})`;
    });
    return `Your savings goals:\n${lines.join('\n')}`;
  }

  if (/\b(bill|recurring|due|upcoming)\b/.test(q)) {
    const active = recurringRules.filter((r) => r.isActive);
    if (active.length === 0) {
      return 'No active recurring bills or income rules configured.';
    }
    const lines = active
      .slice(0, 6)
      .map(
        (r) =>
          `• ${r.title}: ${formatCurrency(r.amount, currencySymbol)} (${r.frequency}, next ${r.nextDueDate})`
      );
    return `Your active recurring schedule:\n${lines.join('\n')}`;
  }

  if (/\b(balance|account|worth|cash|bank)\b/.test(q)) {
    const lines = accounts.map(
      (a) => `• ${a.name}: ${formatCurrency(a.balance, currencySymbol)}`
    );
    return `Total net worth across ${accounts.length} accounts is ${formatCurrency(
      netWorth,
      currencySymbol
    )}:\n${lines.join('\n')}`;
  }

  // Default comprehensive offline summary
  const surplus = income - expense;
  return `Offline Summary (${currentMonth}):\n• Net Worth: ${formatCurrency(
    netWorth,
    currencySymbol
  )}\n• Monthly Income: ${formatCurrency(income, currencySymbol)}\n• Monthly Expense: ${formatCurrency(
    expense,
    currencySymbol
  )}\n• Net Cash Flow: ${formatCurrency(
    surplus,
    currencySymbol
  )}\n\nAsk me about any category (e.g. "food"), "budgets", "loans", "goals", "upcoming bills", or "balances".`;
}
