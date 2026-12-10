import {
  BillTemplateKey,
  Budget,
  Category,
  DetectedTransaction,
  Loan,
  NotificationAlertType,
  NotificationLogItem,
  NotificationPreferences,
  RecurringRule,
  ReminderPriority,
  ReminderRepeatType,
  SavingsGoal,
  SmartReminder,
  SnoozePreset,
  Transaction,
} from '@/types/finance';
import { formatCurrency, getMonthKey, getTodayISO, toISODate } from '@/utils/format';
import { computeCategoryNetSpend, summarizeTransactions } from '@/utils/transactionMetrics';

export interface BillTemplate {
  key: BillTemplateKey;
  title: string;
  description: string;
  icon: string;
  color: string;
  categoryId: string;
  repeatType: ReminderRepeatType;
  priority: ReminderPriority;
  defaultOffsets: number[];
  linkedRoute: string;
}

export const BILL_TEMPLATES: BillTemplate[] = [
  {
    key: 'electricity',
    title: 'Electricity Bill',
    description: 'Monthly power utility bill payment',
    icon: 'flash',
    color: '#FF3131',
    categoryId: 'cat_utilities',
    repeatType: 'monthly',
    priority: 'high',
    defaultOffsets: [-3, -1, 0, 1],
    linkedRoute: '/recurring',
  },
  {
    key: 'water',
    title: 'Water Bill',
    description: 'Municipal or society water bill',
    icon: 'water',
    color: '#FFFFFF',
    categoryId: 'cat_utilities',
    repeatType: 'monthly',
    priority: 'medium',
    defaultOffsets: [-3, 0, 1],
    linkedRoute: '/recurring',
  },
  {
    key: 'internet',
    title: 'Internet Bill',
    description: 'Broadband / fiber monthly renewal',
    icon: 'wifi',
    color: '#FFFFFF',
    categoryId: 'cat_utilities',
    repeatType: 'monthly',
    priority: 'medium',
    defaultOffsets: [-2, 0, 1],
    linkedRoute: '/recurring',
  },
  {
    key: 'mobile',
    title: 'Mobile Recharge',
    description: 'Prepaid plan or postpaid mobile bill',
    icon: 'phone-portrait',
    color: '#FFFFFF',
    categoryId: 'cat_utilities',
    repeatType: 'custom_days',
    priority: 'medium',
    defaultOffsets: [-2, 0],
    linkedRoute: '/recurring',
  },
  {
    key: 'rent',
    title: 'House Rent',
    description: 'Monthly apartment / house rent',
    icon: 'home',
    color: '#FF3131',
    categoryId: 'cat_housing',
    repeatType: 'monthly',
    priority: 'high',
    defaultOffsets: [-3, -1, 0, 1],
    linkedRoute: '/recurring',
  },
  {
    key: 'credit_card',
    title: 'Credit Card Payment',
    description: 'Pay credit card statement before due date',
    icon: 'card',
    color: '#FF3131',
    categoryId: 'cat_utilities',
    repeatType: 'monthly',
    priority: 'high',
    defaultOffsets: [-5, -2, 0, 1],
    linkedRoute: '/accounts',
  },
  {
    key: 'loan_emi',
    title: 'Loan EMI',
    description: 'Monthly loan installment payment',
    icon: 'cash',
    color: '#FF3131',
    categoryId: 'cat_emi',
    repeatType: 'monthly',
    priority: 'high',
    defaultOffsets: [-3, -1, 0, 1],
    linkedRoute: '/loans',
  },
  {
    key: 'subscription',
    title: 'Subscription Renewal',
    description: 'Streaming, cloud, or app subscription',
    icon: 'repeat',
    color: '#FFFFFF',
    categoryId: 'cat_subscriptions',
    repeatType: 'monthly',
    priority: 'low',
    defaultOffsets: [-2, 0],
    linkedRoute: '/recurring',
  },
];

export interface ScheduledTriggerPlan {
  triggerAt: Date;
  offsetDays: number;
  label: string;
}

export function parseTimeHHMM(hhmm: string): { hour: number; minute: number } {
  const [hStr, mStr] = (hhmm || '09:00').split(':');
  const hour = Math.max(0, Math.min(23, Number(hStr ?? 9) || 0));
  const minute = Math.max(0, Math.min(59, Number(mStr ?? 0) || 0));
  return { hour, minute };
}

export function combineDateAndTime(dateISO: string, timeHHMM: string): Date {
  const [y, m, d] = dateISO.split('-').map(Number);
  const { hour, minute } = parseTimeHHMM(timeHHMM);
  return new Date(y || 2026, (m || 1) - 1, d || 1, hour, minute, 0, 0);
}

export function isTimeInQuietHours(date: Date, quietStart: string, quietEnd: string): boolean {
  const s = parseTimeHHMM(quietStart);
  const e = parseTimeHHMM(quietEnd);
  const currentMins = date.getHours() * 60 + date.getMinutes();
  const startMins = s.hour * 60 + s.minute;
  const endMins = e.hour * 60 + e.minute;

  if (startMins === endMins) return false;
  if (startMins < endMins) {
    return currentMins >= startMins && currentMins < endMins;
  }
  // Overnight quiet hours e.g. 22:00 -> 07:00
  return currentMins >= startMins || currentMins < endMins;
}

export function adjustForQuietHours(
  date: Date,
  prefs: Pick<NotificationPreferences, 'quietHoursEnabled' | 'quietStart' | 'quietEnd'>,
  priority: ReminderPriority
): Date {
  if (!prefs.quietHoursEnabled || priority === 'high') {
    return date;
  }
  if (!isTimeInQuietHours(date, prefs.quietStart, prefs.quietEnd)) {
    return date;
  }
  const s = parseTimeHHMM(prefs.quietStart);
  const e = parseTimeHHMM(prefs.quietEnd);
  const shifted = new Date(date);
  const currentMins = date.getHours() * 60 + date.getMinutes();
  const startMins = s.hour * 60 + s.minute;
  const endMins = e.hour * 60 + e.minute;

  if (startMins > endMins && currentMins >= startMins) {
    shifted.setDate(shifted.getDate() + 1);
  }
  shifted.setHours(e.hour, e.minute, 0, 0);
  return shifted;
}

export function computeSnoozeTargetDate(preset: SnoozePreset, now = new Date()): Date {
  const target = new Date(now);
  if (preset === '5m') {
    target.setMinutes(target.getMinutes() + 5);
  } else if (preset === '15m') {
    target.setMinutes(target.getMinutes() + 15);
  } else if (preset === '1h') {
    target.setHours(target.getHours() + 1);
  } else if (preset === 'tomorrow') {
    target.setDate(target.getDate() + 1);
    target.setHours(9, 0, 0, 0);
  }
  return target;
}

export function isReminderOverdue(reminder: SmartReminder, now = new Date()): boolean {
  if (!reminder.enabled) return false;
  if (reminder.status === 'completed' || reminder.status === 'paid' || reminder.status === 'dismissed') {
    return false;
  }
  if (reminder.status === 'snoozed' && reminder.snoozedUntil) {
    return new Date(reminder.snoozedUntil).getTime() < now.getTime();
  }
  const dueDt = combineDateAndTime(reminder.dueDate, reminder.dueTime);
  return dueDt.getTime() < now.getTime();
}

export function advanceDateByRepeat(
  dateISO: string,
  repeatType: ReminderRepeatType,
  repeatInterval: number,
  weekdays: number[]
): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const cur = new Date(y, (m || 1) - 1, d || 1);
  const interval = Math.max(1, repeatInterval || 1);

  if (repeatType === 'daily') {
    cur.setDate(cur.getDate() + interval);
    return toISODate(cur);
  }
  if (repeatType === 'weekly') {
    cur.setDate(cur.getDate() + 7 * interval);
    return toISODate(cur);
  }
  if (repeatType === 'monthly') {
    cur.setMonth(cur.getMonth() + interval);
    return toISODate(cur);
  }
  if (repeatType === 'yearly') {
    cur.setFullYear(cur.getFullYear() + interval);
    return toISODate(cur);
  }
  if (repeatType === 'custom_days') {
    cur.setDate(cur.getDate() + interval);
    return toISODate(cur);
  }
  if (repeatType === 'weekdays') {
    const allowed = new Set(weekdays.length > 0 ? weekdays : [2, 3, 4, 5, 6]); // default Mon-Fri
    for (let i = 1; i <= 14; i++) {
      const cand = new Date(cur);
      cand.setDate(cand.getDate() + i);
      const weekday1to7 = cand.getDay() + 1; // 1=Sun..7=Sat
      if (allowed.has(weekday1to7)) {
        return toISODate(cand);
      }
    }
  }
  return dateISO;
}

/**
 * Generates bounded future trigger dates (never unlimited!) for a reminder.
 * Completed, paid, dismissed, or disabled reminders yield [].
 */
export function computeUpcomingTriggersForReminder(
  reminder: SmartReminder,
  prefs: Pick<NotificationPreferences, 'quietHoursEnabled' | 'quietStart' | 'quietEnd'>,
  now = new Date(),
  maxTriggers = 5
): ScheduledTriggerPlan[] {
  if (!reminder.enabled) return [];
  if (reminder.status === 'completed' || reminder.status === 'paid' || reminder.status === 'dismissed') {
    return [];
  }

  const plans: ScheduledTriggerPlan[] = [];
  const nowMs = now.getTime();

  // If snoozed, prioritize snoozed target first
  if (reminder.status === 'snoozed' && reminder.snoozedUntil) {
    const snoozeDt = new Date(reminder.snoozedUntil);
    if (!isNaN(snoozeDt.getTime()) && snoozeDt.getTime() > nowMs) {
      plans.push({
        triggerAt: adjustForQuietHours(snoozeDt, prefs, reminder.priority),
        offsetDays: 0,
        label: 'Snoozed reminder',
      });
    }
  }

  const offsets =
    reminder.kind === 'bill' && reminder.billOffsets.length > 0
      ? [...reminder.billOffsets].sort((a, b) => a - b)
      : [0];

  const baseDates: string[] = [];
  let cursorDate = reminder.dueDate;
  const cycleCount = reminder.repeatType === 'none' ? 1 : maxTriggers;

  // Fast-forward recurring cursor if the entire cycle + max offset is already in the past
  const maxOffset = Math.max(...offsets, 0);
  if (reminder.repeatType !== 'none') {
    let safety = 0;
    while (safety < 60) {
      const cycleLast = combineDateAndTime(cursorDate, reminder.dueTime);
      cycleLast.setDate(cycleLast.getDate() + maxOffset);
      if (cycleLast.getTime() > nowMs) break;
      const next = advanceDateByRepeat(
        cursorDate,
        reminder.repeatType,
        reminder.repeatInterval,
        reminder.weekdays
      );
      if (next === cursorDate) break;
      cursorDate = next;
      safety++;
    }
  }

  for (let i = 0; i < cycleCount; i++) {
    baseDates.push(cursorDate);
    if (reminder.repeatType === 'none') break;
    const next = advanceDateByRepeat(
      cursorDate,
      reminder.repeatType,
      reminder.repeatInterval,
      reminder.weekdays
    );
    if (next === cursorDate) break;
    cursorDate = next;
  }

  for (const base of baseDates) {
    for (const offset of offsets) {
      const dt = combineDateAndTime(base, reminder.dueTime);
      dt.setDate(dt.getDate() + offset);
      const adjusted = adjustForQuietHours(dt, prefs, reminder.priority);
      if (adjusted.getTime() > nowMs) {
        const label =
          offset < 0
            ? `Due in ${Math.abs(offset)} day(s)`
            : offset === 0
            ? 'Due today'
            : `Overdue by ${offset} day(s)`;
        plans.push({ triggerAt: adjusted, offsetDays: offset, label });
        if (plans.length >= maxTriggers) {
          return plans;
        }
      }
    }
  }

  return plans.sort((a, b) => a.triggerAt.getTime() - b.triggerAt.getTime()).slice(0, maxTriggers);
}

export interface ParsedVoiceReminder {
  title: string;
  amount: number | null;
  dueDate: string;
  dueTime: string;
  repeatType: ReminderRepeatType;
  priority: ReminderPriority;
  categoryId: string | null;
  templateKey: BillTemplateKey | null;
}

export function parseVoiceReminderText(raw: string, categories: Category[]): ParsedVoiceReminder {
  const text = raw.trim();
  const lower = text.toLowerCase();

  // Amount
  const amtMatch = text.match(/(?:₹|rs\.?|inr|\$)?\s*(\d[\d,]*(?:\.\d{1,2})?)(?!\s*(?:am|pm|:))/i);
  const amount = amtMatch ? Number(amtMatch[1].replace(/,/g, '')) : null;

  // Date
  const base = new Date();
  if (/\btomorrow\b/.test(lower)) {
    base.setDate(base.getDate() + 1);
  } else if (/\bnext week\b/.test(lower)) {
    base.setDate(base.getDate() + 7);
  }
  const dueDate = toISODate(base);

  // Time
  let dueTime = '09:00';
  const timeMatch = lower.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
  if (timeMatch) {
    let h = Number(timeMatch[1]);
    const m = Number(timeMatch[2] || 0);
    const mer = timeMatch[3];
    if (mer === 'pm' && h < 12) h += 12;
    if (mer === 'am' && h === 12) h = 0;
    dueTime = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  // Repeat
  let repeatType: ReminderRepeatType = 'none';
  if (/\bevery\s+day|daily\b/.test(lower)) repeatType = 'daily';
  else if (/\bevery\s+week|weekly\b/.test(lower)) repeatType = 'weekly';
  else if (/\bevery\s+month|monthly\b/.test(lower)) repeatType = 'monthly';
  else if (/\bevery\s+year|yearly|annual\b/.test(lower)) repeatType = 'yearly';

  // Priority
  let priority: ReminderPriority = 'medium';
  if (/\b(urgent|high|important|critical)\b/.test(lower)) priority = 'high';
  else if (/\b(low|optional|whenever)\b/.test(lower)) priority = 'low';

  // Template match
  let templateKey: BillTemplateKey | null = null;
  let categoryId: string | null = null;
  for (const tpl of BILL_TEMPLATES) {
    const keyWord = tpl.key.replace('_', ' ');
    if (lower.includes(keyWord) || lower.includes(tpl.title.toLowerCase())) {
      templateKey = tpl.key;
      categoryId = tpl.categoryId;
      break;
    }
  }
  if (!categoryId) {
    const matchedCat = categories.find((c) => lower.includes(c.name.toLowerCase().split(' ')[0]));
    categoryId = matchedCat?.id || null;
  }

  let cleanedTitle = text
    .replace(/\b(remind me to|remind me|set reminder for|tomorrow|today|next week|every day|daily|weekly|monthly|yearly|high priority|urgent|low priority|at)\b/gi, ' ')
    .replace(/\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/gi, ' ')
    .replace(/(?:₹|rs\.?|inr|\$)?\s*\d[\d,]*(?:\.\d{1,2})?/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleanedTitle) {
    cleanedTitle = templateKey
      ? BILL_TEMPLATES.find((t) => t.key === templateKey)?.title || 'Bill Reminder'
      : 'Payment Reminder';
  } else {
    cleanedTitle = cleanedTitle.charAt(0).toUpperCase() + cleanedTitle.slice(1);
  }

  return {
    title: cleanedTitle,
    amount: amount && !isNaN(amount) && amount > 0 ? amount : null,
    dueDate,
    dueTime,
    repeatType,
    priority,
    categoryId,
    templateKey,
  };
}

export interface SmartReminderSuggestion {
  key: string;
  title: string;
  description: string;
  dueDate: string;
  amount: number | null;
  categoryId: string | null;
  templateKey: BillTemplateKey | null;
  repeatType: ReminderRepeatType;
  priority: ReminderPriority;
  linkedRoute: string;
}

export function generateSmartReminderSuggestions(params: {
  recurringRules: RecurringRule[];
  loans: Loan[];
  detectedTransactions: DetectedTransaction[];
  reminders: SmartReminder[];
}): SmartReminderSuggestion[] {
  const existingTitles = new Set(
    params.reminders.filter((r) => r.status === 'active').map((r) => r.title.toLowerCase())
  );
  const suggestions: SmartReminderSuggestion[] = [];

  for (const r of params.recurringRules) {
    if (!r.isActive || r.type !== 'expense') continue;
    if (existingTitles.has(r.title.toLowerCase())) continue;
    suggestions.push({
      key: `sug_rec_${r.id}`,
      title: r.title,
      description: `Recurring ${r.frequency} bill`,
      dueDate: r.nextDueDate,
      amount: r.amount,
      categoryId: r.categoryId,
      templateKey: r.categoryId === 'cat_subscriptions' ? 'subscription' : 'rent',
      repeatType: r.frequency === 'yearly' ? 'yearly' : r.frequency === 'weekly' ? 'weekly' : r.frequency === 'daily' ? 'daily' : 'monthly',
      priority: 'medium',
      linkedRoute: '/recurring',
    });
  }

  for (const loan of params.loans) {
    if (loan.status !== 'active') continue;
    const title = `EMI: ${loan.name}`;
    if (existingTitles.has(title.toLowerCase()) || existingTitles.has(loan.name.toLowerCase())) {
      continue;
    }
    const now = new Date();
    const due = new Date(now.getFullYear(), now.getMonth(), Math.min(28, loan.dueDay));
    if (due.getTime() < now.getTime()) due.setMonth(due.getMonth() + 1);
    suggestions.push({
      key: `sug_loan_${loan.id}`,
      title,
      description: `${loan.lender} monthly EMI`,
      dueDate: toISODate(due),
      amount: loan.emiAmount,
      categoryId: 'cat_emi',
      templateKey: 'loan_emi',
      repeatType: 'monthly',
      priority: 'high',
      linkedRoute: '/loans',
    });
  }

  if (params.detectedTransactions.length > 0 && !existingTitles.has('review bank sms')) {
    suggestions.push({
      key: 'sug_sms_review',
      title: 'Review Bank SMS',
      description: `${params.detectedTransactions.length} detected SMS waiting for review`,
      dueDate: getTodayISO(),
      amount: null,
      categoryId: null,
      templateKey: null,
      repeatType: 'none',
      priority: 'medium',
      linkedRoute: '/detected-transactions',
    });
  }

  return suggestions.slice(0, 6);
}

export interface GeneratedSmartAlert {
  eventKey: string;
  alertType: NotificationAlertType;
  title: string;
  body: string;
  amount: number | null;
  categoryId: string | null;
  priority: ReminderPriority;
  targetRoute: string;
}

export function evaluateFinancialSmartAlerts(params: {
  transactions: Transaction[];
  budgets: Budget[];
  categories: Category[];
  goals: SavingsGoal[];
  recurringRules: RecurringRule[];
  detectedTransactions: DetectedTransaction[];
  prefs: NotificationPreferences;
  currencySymbol: string;
  now?: Date;
}): GeneratedSmartAlert[] {
  const {
    transactions,
    budgets,
    categories,
    goals,
    recurringRules,
    detectedTransactions,
    prefs,
    currencySymbol,
    now = new Date(),
  } = params;

  const alerts: GeneratedSmartAlert[] = [];
  const todayISO = toISODate(now);
  const currentMonth = getMonthKey(todayISO);
  const catMap = new Map(categories.map((c) => [c.id, c]));

  const monthTxns = transactions.filter((t) => t.date.startsWith(currentMonth));
  const todayTxns = transactions.filter((t) => t.date === todayISO);

  // 1. Budget thresholds: 80%, 90%, 100%
  if (prefs.budgetAlertsEnabled) {
    const spentMap = computeCategoryNetSpend(monthTxns);
    for (const b of budgets.filter((x) => x.month === currentMonth)) {
      if (b.limitAmount <= 0) continue;
      const spent = spentMap.get(b.categoryId) || 0;
      const pct = Math.round((spent / b.limitAmount) * 100);
      const catName = catMap.get(b.categoryId)?.name || 'Category';

      const tiers: { threshold: number; type: NotificationAlertType; prio: ReminderPriority }[] = [
        { threshold: 100, type: 'budget_100', prio: 'high' },
        { threshold: 90, type: 'budget_90', prio: 'high' },
        { threshold: 80, type: 'budget_80', prio: 'medium' },
      ];
      for (const tier of tiers) {
        if (pct >= tier.threshold) {
          alerts.push({
            eventKey: `${tier.type}_${b.categoryId}_${currentMonth}`,
            alertType: tier.type,
            title:
              tier.threshold === 100
                ? `${catName} Budget Exceeded (100%+)`
                : `${catName} Budget at ${pct}%`,
            body: `Spent ${formatCurrency(spent, currencySymbol)} of ${formatCurrency(
              b.limitAmount,
              currencySymbol
            )} limit for ${currentMonth}.`,
            amount: spent,
            categoryId: b.categoryId,
            priority: tier.prio,
            targetRoute: '/budgets',
          });
          break; // emit highest reached threshold tier for this category
        }
      }
    }
  }

  // 2. Daily spending limit exceeded
  if (prefs.dailyLimitAlertEnabled && prefs.dailySpendingLimit > 0) {
    const todaySummary = summarizeTransactions(todayTxns);
    if (todaySummary.expense > prefs.dailySpendingLimit) {
      alerts.push({
        eventKey: `daily_limit_${todayISO}`,
        alertType: 'daily_limit',
        title: 'Daily Spending Limit Exceeded',
        body: `Today's net spend (${formatCurrency(
          todaySummary.expense,
          currencySymbol
        )}) exceeded your ${formatCurrency(prefs.dailySpendingLimit, currencySymbol)} daily limit.`,
        amount: todaySummary.expense,
        categoryId: null,
        priority: 'high',
        targetRoute: '/(tabs)/transactions',
      });
    }
  }

  // 3. Large transactions & Income received (recent 3 days)
  const threeDaysAgo = new Date(now);
  threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);
  const cutoffISO = toISODate(threeDaysAgo);

  for (const t of transactions) {
    if (t.date < cutoffISO) continue;
    if (
      prefs.largeTxnAlertEnabled &&
      t.type === 'expense' &&
      !t.isRefund &&
      t.amount >= prefs.largeTxnThreshold
    ) {
      alerts.push({
        eventKey: `large_txn_${t.id}`,
        alertType: 'large_txn',
        title: `Large Expense: ${t.title}`,
        body: `Recorded ${formatCurrency(t.amount, currencySymbol)} on ${t.date}.`,
        amount: t.amount,
        categoryId: t.categoryId,
        priority: 'high',
        targetRoute: '/(tabs)/transactions',
      });
    }

    if (prefs.incomeAlertsEnabled && t.type === 'income' && !t.isRefund) {
      alerts.push({
        eventKey: `income_${t.id}`,
        alertType: 'income_received',
        title: `Income Received: ${t.title}`,
        body: `Credited ${formatCurrency(t.amount, currencySymbol)} on ${t.date}.`,
        amount: t.amount,
        categoryId: t.categoryId,
        priority: 'low',
        targetRoute: '/(tabs)/transactions',
      });
    }
  }

  // 4. Savings goals achieved
  if (prefs.goalAlertsEnabled) {
    for (const g of goals) {
      if (g.targetAmount > 0 && g.savedAmount >= g.targetAmount) {
        alerts.push({
          eventKey: `goal_achieved_${g.id}`,
          alertType: 'goal_achieved',
          title: `Goal Achieved: ${g.name}`,
          body: `You reached your target of ${formatCurrency(g.targetAmount, currencySymbol)}!`,
          amount: g.savedAmount,
          categoryId: null,
          priority: 'medium',
          targetRoute: '/goals',
        });
      }
    }
  }

  // 5. Pending Bank SMS transactions awaiting review
  if (prefs.pendingSmsAlertsEnabled && detectedTransactions.length > 0) {
    alerts.push({
      eventKey: `pending_sms_${todayISO}_${detectedTransactions.length}`,
      alertType: 'pending_sms',
      title: `${detectedTransactions.length} Bank SMS Awaiting Review`,
      body: 'Confirm or edit detected bank transactions before adding them to your ledger.',
      amount: null,
      categoryId: null,
      priority: 'medium',
      targetRoute: '/detected-transactions',
    });
  }

  // 6. Recurring subscription payments due within 2 days
  if (prefs.subscriptionAlertsEnabled) {
    const inTwoDays = new Date(now);
    inTwoDays.setDate(inTwoDays.getDate() + 2);
    const inTwoDaysISO = toISODate(inTwoDays);
    for (const r of recurringRules) {
      if (!r.isActive || r.type !== 'expense') continue;
      if (r.nextDueDate >= todayISO && r.nextDueDate <= inTwoDaysISO) {
        alerts.push({
          eventKey: `sub_due_${r.id}_${r.nextDueDate}`,
          alertType: 'subscription_due',
          title: `Upcoming Payment: ${r.title}`,
          body: `${formatCurrency(r.amount, currencySymbol)} due on ${r.nextDueDate}.`,
          amount: r.amount,
          categoryId: r.categoryId,
          priority: 'medium',
          targetRoute: '/recurring',
        });
      }
    }
  }

  // 7. Weekly & Monthly expense summaries (deduplicated per week/month key)
  if (prefs.weeklySummaryEnabled && now.getDay() === 0) {
    const weekStart = new Date(now);
    weekStart.setDate(weekStart.getDate() - 6);
    const weekStartISO = toISODate(weekStart);
    const weekSummary = summarizeTransactions(
      transactions.filter((t) => t.date >= weekStartISO && t.date <= todayISO)
    );
    alerts.push({
      eventKey: `weekly_sum_${todayISO}`,
      alertType: 'weekly_summary',
      title: 'Weekly Financial Summary',
      body: `Last 7 days: Income ${formatCurrency(weekSummary.income, currencySymbol)} • Spend ${formatCurrency(
        weekSummary.expense,
        currencySymbol
      )}.`,
      amount: weekSummary.expense,
      categoryId: null,
      priority: 'low',
      targetRoute: '/(tabs)/analytics',
    });
  }

  if (prefs.monthlySummaryEnabled && now.getDate() === 1) {
    const monthSummary = summarizeTransactions(monthTxns);
    alerts.push({
      eventKey: `monthly_sum_${currentMonth}`,
      alertType: 'monthly_summary',
      title: `Monthly Summary (${currentMonth})`,
      body: `Month-to-date: Income ${formatCurrency(
        monthSummary.income,
        currencySymbol
      )} • Spend ${formatCurrency(monthSummary.expense, currencySymbol)}.`,
      amount: monthSummary.expense,
      categoryId: null,
      priority: 'low',
      targetRoute: '/(tabs)/analytics',
    });
  }

  return alerts;
}
