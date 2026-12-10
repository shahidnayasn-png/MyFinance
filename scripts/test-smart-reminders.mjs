import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import ts from 'typescript';

const projectRoot = path.resolve(import.meta.dirname, '..');
const require = createRequire(import.meta.url);

const moduleCache = new Map();
function loadTsModule(relOrAbsPath) {
  const absPath = path.isAbsolute(relOrAbsPath)
    ? relOrAbsPath
    : path.join(projectRoot, relOrAbsPath);
  const resolved = fs.existsSync(absPath) ? absPath : `${absPath}.ts`;
  if (moduleCache.has(resolved)) return moduleCache.get(resolved).exports;

  const source = fs.readFileSync(resolved, 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });

  const mod = { exports: {} };
  moduleCache.set(resolved, mod);

  const localRequire = (specifier) => {
    if (specifier.startsWith('@/')) {
      return loadTsModule(path.join(projectRoot, 'src', specifier.slice(2)));
    }
    if (specifier.startsWith('./') || specifier.startsWith('../')) {
      return loadTsModule(path.resolve(path.dirname(resolved), specifier));
    }
    return require(specifier);
  };

  const cjsFn = new Function('exports', 'require', 'module', '__filename', '__dirname', outputText);
  cjsFn(mod.exports, localRequire, mod, resolved, path.dirname(resolved));
  return mod.exports;
}

const { DEFAULT_CATEGORIES } = loadTsModule('src/db/schema.ts');
const {
  BILL_TEMPLATES,
  advanceDateByRepeat,
  computeSnoozeTargetDate,
  computeUpcomingTriggersForReminder,
  evaluateFinancialSmartAlerts,
  generateSmartReminderSuggestions,
  isReminderOverdue,
  isTimeInQuietHours,
  parseVoiceReminderText,
} = loadTsModule('src/services/reminderEngine.ts');

console.log('Running Smart Reminder & Notification Center Tests...');

const defaultPrefs = {
  quietHoursEnabled: true,
  quietStart: '22:00',
  quietEnd: '07:00',
  dndEnabled: false,
  defaultSound: 'default',
  dailyLimitAlertEnabled: true,
  dailySpendingLimit: 2000,
  largeTxnAlertEnabled: true,
  largeTxnThreshold: 5000,
  budgetAlertsEnabled: true,
  incomeAlertsEnabled: true,
  goalAlertsEnabled: true,
  pendingSmsAlertsEnabled: true,
  subscriptionAlertsEnabled: true,
  dailySummaryEnabled: false,
  dailySummaryTime: '21:00',
  weeklySummaryEnabled: true,
  monthlySummaryEnabled: true,
  customCategories: ['Bills'],
  lastReconciledTimezone: 'Asia/Kolkata',
  updatedAt: '2026-12-10T00:00:00Z',
};

const baseReminder = {
  id: 'rem_1',
  title: 'Electricity Bill',
  description: 'Monthly power bill',
  kind: 'bill',
  templateKey: 'electricity',
  dueDate: '2026-12-15',
  dueTime: '09:00',
  timezone: 'Asia/Kolkata',
  repeatType: 'none',
  repeatInterval: 1,
  weekdays: [],
  priority: 'medium',
  amount: 1850,
  categoryId: 'cat_utilities',
  customCategory: 'Bills',
  soundKey: 'default',
  billOffsets: [-3, -1, 0, 1],
  enabled: true,
  status: 'active',
  snoozedUntil: null,
  completedAt: null,
  lastTriggeredAt: null,
  scheduledIds: [],
  linkedRoute: '/notifications',
  createdAt: '2026-12-10T00:00:00Z',
  updatedAt: '2026-12-10T00:00:00Z',
};

// 1. All 8 bill templates present
assert.equal(BILL_TEMPLATES.length, 8);

// 2. One-time reminder generates bounded bill multi-offset triggers (before, on, after due date)
{
  const now = new Date(2026, 11, 10, 10, 0, 0); // Dec 10, 2026
  const triggers = computeUpcomingTriggersForReminder(baseReminder, defaultPrefs, now, 5);
  assert.equal(triggers.length, 4);
  assert.deepEqual(
    triggers.map((t) => t.offsetDays),
    [-3, -1, 0, 1]
  );
}

// 3. Completed or paid or disabled reminders MUST NEVER be rescheduled
{
  const now = new Date(2026, 11, 10, 10, 0, 0);
  assert.equal(
    computeUpcomingTriggersForReminder({ ...baseReminder, status: 'completed' }, defaultPrefs, now, 5).length,
    0
  );
  assert.equal(
    computeUpcomingTriggersForReminder({ ...baseReminder, status: 'paid' }, defaultPrefs, now, 5).length,
    0
  );
  assert.equal(
    computeUpcomingTriggersForReminder({ ...baseReminder, enabled: false }, defaultPrefs, now, 5).length,
    0
  );
}

// 4. Recurring reminders stay bounded (maxTriggers) and advance accurately
{
  const now = new Date(2026, 11, 10, 10, 0, 0);
  const recurring = {
    ...baseReminder,
    kind: 'custom',
    repeatType: 'custom_days',
    repeatInterval: 5,
    billOffsets: [0],
  };
  const triggers = computeUpcomingTriggersForReminder(recurring, defaultPrefs, now, 4);
  assert.equal(triggers.length, 4);
  assert.equal(advanceDateByRepeat('2026-12-10', 'monthly', 1, []), '2027-01-10');
  assert.equal(advanceDateByRepeat('2026-12-10', 'yearly', 1, []), '2027-12-10');
  assert.equal(advanceDateByRepeat('2026-12-10', 'weekly', 2, []), '2026-12-24');
  // Weekday selection (Mon=2, Wed=4, Fri=6); Dec 10, 2026 is Thursday -> next is Fri Dec 11
  assert.equal(advanceDateByRepeat('2026-12-10', 'weekdays', 1, [2, 4, 6]), '2026-12-11');
}

// 5. Snooze presets (5m, 15m, 1h, tomorrow) & snoozed scheduling
{
  const now = new Date(2026, 11, 10, 14, 0, 0);
  const s5 = computeSnoozeTargetDate('5m', now);
  const s15 = computeSnoozeTargetDate('15m', now);
  const s1h = computeSnoozeTargetDate('1h', now);
  const sTom = computeSnoozeTargetDate('tomorrow', now);
  assert.equal(s5.getMinutes(), 5);
  assert.equal(s15.getMinutes(), 15);
  assert.equal(s1h.getHours(), 15);
  assert.equal(sTom.getDate(), 11);
  assert.equal(sTom.getHours(), 9);

  const snoozedRem = {
    ...baseReminder,
    kind: 'custom',
    billOffsets: [0],
    status: 'snoozed',
    snoozedUntil: s15.toISOString(),
  };
  const triggers = computeUpcomingTriggersForReminder(snoozedRem, defaultPrefs, now, 4);
  assert.equal(triggers[0].label, 'Snoozed reminder');
  assert.equal(triggers[0].triggerAt.getTime(), s15.getTime());
}

// 6. Overdue detection
{
  const pastDue = { ...baseReminder, dueDate: '2026-12-09', dueTime: '09:00' };
  const now = new Date(2026, 11, 10, 10, 0, 0);
  assert.equal(isReminderOverdue(pastDue, now), true);
  assert.equal(isReminderOverdue({ ...pastDue, status: 'completed' }, now), false);
  assert.equal(isReminderOverdue({ ...pastDue, status: 'paid' }, now), false);
}

// 7. Quiet Hours (overnight 22:00 -> 07:00) shifts normal reminder, preserves high priority
{
  assert.equal(isTimeInQuietHours(new Date(2026, 11, 10, 23, 30), '22:00', '07:00'), true);
  assert.equal(isTimeInQuietHours(new Date(2026, 11, 10, 12, 0), '22:00', '07:00'), false);

  const now = new Date(2026, 11, 10, 10, 0, 0);
  const nightMed = {
    ...baseReminder,
    kind: 'custom',
    billOffsets: [0],
    dueDate: '2026-12-10',
    dueTime: '23:30',
    priority: 'medium',
  };
  const triggers = computeUpcomingTriggersForReminder(nightMed, defaultPrefs, now, 1);
  assert.equal(triggers[0].triggerAt.getDate(), 11);
  assert.equal(triggers[0].triggerAt.getHours(), 7);
  assert.equal(triggers[0].triggerAt.getMinutes(), 0);

  const nightHigh = { ...nightMed, priority: 'high' };
  const highTriggers = computeUpcomingTriggersForReminder(nightHigh, defaultPrefs, now, 1);
  assert.equal(highTriggers[0].triggerAt.getDate(), 10);
  assert.equal(highTriggers[0].triggerAt.getHours(), 23);
}

// 8. Voice / natural language reminder parser
{
  const parsed = parseVoiceReminderText(
    'Remind me to pay electricity bill 1500 tomorrow at 8:30 pm high priority',
    DEFAULT_CATEGORIES
  );
  assert.equal(parsed.amount, 1500);
  assert.equal(parsed.dueTime, '20:30');
  assert.equal(parsed.priority, 'high');
  assert.equal(parsed.templateKey, 'electricity');
}

// 9. Smart Financial Alerts (budgets 80/90/100, daily limit, large txn, income, goal, pending SMS, subscriptions, summaries)
{
  const sunday = new Date(2026, 11, 6, 18, 0, 0); // Dec 6, 2026 is Sunday
  const alerts = evaluateFinancialSmartAlerts({
    transactions: [
      {
        id: 't_inc', type: 'income', amount: 60000, categoryId: 'cat_salary',
        accountId: 'a1', toAccountId: null, title: 'Monthly Salary', note: '',
        receiptUri: null, date: '2026-12-06', timestamp: '', recurringId: null, createdAt: '',
      },
      {
        id: 't_big', type: 'expense', amount: 6000, categoryId: 'cat_food',
        accountId: 'a1', toAccountId: null, title: 'Catering', note: '',
        receiptUri: null, date: '2026-12-06', timestamp: '', recurringId: null, createdAt: '',
      },
    ],
    budgets: [
      { id: 'b1', categoryId: 'cat_food', month: '2026-12', limitAmount: 5000, alertThreshold: 0.8, createdAt: '' },
    ],
    categories: DEFAULT_CATEGORIES,
    goals: [
      { id: 'g1', name: 'Emergency', targetAmount: 10000, savedAmount: 10000, deadline: '2027-01-01', icon: 'trophy', color: '#10B981', accountId: null, createdAt: '' },
    ],
    recurringRules: [
      { id: 'r1', title: 'Fiber Internet', type: 'expense', amount: 999, categoryId: 'cat_utilities', accountId: 'a1', frequency: 'monthly', nextDueDate: '2026-12-07', autoPost: false, reminderEnabled: true, notificationId: null, isActive: true, lastProcessedDate: null, createdAt: '' },
    ],
    detectedTransactions: [{ id: 'd1' }],
    prefs: defaultPrefs,
    currencySymbol: '₹',
    now: sunday,
  });

  const types = new Set(alerts.map((a) => a.alertType));
  assert.ok(types.has('budget_100'));
  assert.ok(types.has('daily_limit'));
  assert.ok(types.has('large_txn'));
  assert.ok(types.has('income_received'));
  assert.ok(types.has('goal_achieved'));
  assert.ok(types.has('pending_sms'));
  assert.ok(types.has('subscription_due'));
  assert.ok(types.has('weekly_summary'));
  // Every alert has a unique eventKey to prevent duplicate notifications
  const keys = new Set(alerts.map((a) => a.eventKey));
  assert.equal(keys.size, alerts.length);
}

// 10. Smart Reminder Suggestions
{
  const suggestions = generateSmartReminderSuggestions({
    recurringRules: [
      { id: 'r1', title: 'Rent', type: 'expense', amount: 15000, categoryId: 'cat_housing', accountId: 'a1', frequency: 'monthly', nextDueDate: '2026-12-15', autoPost: true, reminderEnabled: true, notificationId: null, isActive: true, lastProcessedDate: null, createdAt: '' },
    ],
    loans: [
      { id: 'l1', name: 'Car Loan', lender: 'HDFC', principalAmount: 200000, annualInterestRate: 9, tenureMonths: 24, emiAmount: 9137, startDate: '2026-01-01', dueDay: 5, paidMonths: 5, remainingPrincipal: 150000, accountId: 'a1', reminderEnabled: true, notificationId: null, status: 'active', createdAt: '' },
    ],
    detectedTransactions: [],
    reminders: [],
  });
  assert.equal(suggestions.length, 2);
}

console.log('ALL 10 SMART REMINDER & NOTIFICATION ASSERTIONS PASSED!');
