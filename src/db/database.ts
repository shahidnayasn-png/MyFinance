import * as SQLite from 'expo-sqlite';

import { CREATE_TABLES_SQL, DEFAULT_CATEGORIES, SCHEMA_VERSION } from '@/db/schema';
import {
  Account,
  AppSettings,
  BackupPayload,
  Budget,
  Category,
  DetectedTransaction,
  Loan,
  LoanPayment,
  MerchantCategoryRule,
  RecurringRule,
  SavingsGoal,
  SmsDetectionSettings,
  SmsImportPeriod,
  SmsProcessingRecord,
  ThemeMode,
  Transaction,
} from '@/types/finance';
import { calculateEMI } from '@/utils/financeMath';
import { generateId, getMonthKey, getTodayISO, shiftMonthKey, toISODate } from '@/utils/format';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function runMigrations(db: SQLite.SQLiteDatabase) {
  const versionRow = await db.getFirstAsync<{ user_version: number }>(`PRAGMA user_version`);
  const currentVersion = Number(versionRow?.user_version ?? 0);

  if (currentVersion < 2) {
    // Safely add is_refund column to existing transactions table if upgrading from v1
    const cols = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(transactions)`);
    const hasIsRefund = cols.some((c) => c.name === 'is_refund');
    if (!hasIsRefund) {
      await db.execAsync(`ALTER TABLE transactions ADD COLUMN is_refund INTEGER NOT NULL DEFAULT 0`);
    }
    const nowIso = new Date().toISOString();
    await db.runAsync(
      `INSERT OR IGNORE INTO sms_detection_settings (id, enabled, import_period, auto_scan_on_open, updated_at)
       VALUES (1, 0, 'new_only', 1, ?)`,
      [nowIso]
    );
  }

  if (currentVersion < 3) {
    const nowIso = new Date().toISOString();
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    await db.runAsync(
      `INSERT OR IGNORE INTO notification_preferences (
         id, last_reconciled_timezone, updated_at
       ) VALUES (1, ?, ?)`,
      [tz, nowIso]
    );
    await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  }
}

export async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('myfinance.db');
      await db.execAsync(CREATE_TABLES_SQL);
      await runMigrations(db);
      await seedInitialDataIfEmpty(db);
      return db;
    })();
  }
  return dbPromise;
}

const DEFAULT_SETTINGS: AppSettings = {
  themeMode: 'system',
  currencySymbol: '₹',
  pinEnabled: false,
  biometricEnabled: false,
  dailyReminderEnabled: false,
  dailyReminderHour: 20,
  dailyReminderMinute: 30,
  budgetAlertsEnabled: true,
  seededDemo: true,
};

async function seedCategories(db: SQLite.SQLiteDatabase) {
  for (const c of DEFAULT_CATEGORIES) {
    await db.runAsync(
      `INSERT OR IGNORE INTO categories (id, name, type, icon, color, is_custom) VALUES (?, ?, ?, ?, ?, ?)`,
      [c.id, c.name, c.type, c.icon, c.color, c.isCustom ? 1 : 0]
    );
  }
}

async function seedInitialDataIfEmpty(db: SQLite.SQLiteDatabase) {
  await seedCategories(db);

  const seededRow = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM settings WHERE key = 'seeded_demo'`
  );
  if (seededRow) return;

  await insertDemoDataset(db);
}

export async function insertDemoDataset(db: SQLite.SQLiteDatabase) {
  const nowIso = new Date().toISOString();
  const today = new Date();
  const monthKey = getMonthKey();
  const prevMonthKey = shiftMonthKey(monthKey, -1);

  const dateDaysAgo = (days: number): string => {
    const d = new Date(today);
    d.setDate(d.getDate() - days);
    return toISODate(d);
  };

  const dateDaysAhead = (days: number): string => {
    const d = new Date(today);
    d.setDate(d.getDate() + days);
    return toISODate(d);
  };

  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.execAsync(`
      DELETE FROM loan_payments;
      DELETE FROM loans;
      DELETE FROM recurring_rules;
      DELETE FROM goals;
      DELETE FROM budgets;
      DELETE FROM transactions;
      DELETE FROM accounts;
    `);

    await seedCategories(txn);

    const accounts: Account[] = [
      {
        id: 'acc_bank',
        name: 'Primary Bank',
        type: 'bank',
        balance: 68450,
        currency: '₹',
        color: '#FFFFFF',
        icon: 'business',
        isDefault: true,
        createdAt: nowIso,
      },
      {
        id: 'acc_cash',
        name: 'Cash Wallet',
        type: 'cash',
        balance: 4850,
        currency: '₹',
        color: '#39FF14',
        icon: 'cash',
        isDefault: false,
        createdAt: nowIso,
      },
      {
        id: 'acc_card',
        name: 'Credit Card',
        type: 'credit_card',
        balance: -8420,
        currency: '₹',
        color: '#FF3131',
        icon: 'card',
        isDefault: false,
        createdAt: nowIso,
      },
      {
        id: 'acc_savings',
        name: 'Emergency Vault',
        type: 'investment',
        balance: 145000,
        currency: '₹',
        color: '#39FF14',
        icon: 'shield-checkmark',
        isDefault: false,
        createdAt: nowIso,
      },
    ];

    for (const a of accounts) {
      await txn.runAsync(
        `INSERT INTO accounts (id, name, type, balance, currency, color, icon, is_default, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [a.id, a.name, a.type, a.balance, a.currency, a.color, a.icon, a.isDefault ? 1 : 0, a.createdAt]
      );
    }

    const demoTxns: Omit<Transaction, 'timestamp' | 'createdAt'>[] = [
      {
        id: 'txn_demo_1',
        type: 'income',
        amount: 72000,
        categoryId: 'cat_salary',
        accountId: 'acc_bank',
        toAccountId: null,
        title: 'Monthly Salary',
        note: 'Credited to Primary Bank',
        receiptUri: null,
        date: `${monthKey}-01`,
        recurringId: 'rec_salary',
      },
      {
        id: 'txn_demo_2',
        type: 'expense',
        amount: 16500,
        categoryId: 'cat_housing',
        accountId: 'acc_bank',
        toAccountId: null,
        title: 'Apartment Rent',
        note: 'Monthly rent transfer',
        receiptUri: null,
        date: `${monthKey}-02`,
        recurringId: 'rec_rent',
      },
      {
        id: 'txn_demo_3',
        type: 'expense',
        amount: 2450,
        categoryId: 'cat_groceries',
        accountId: 'acc_bank',
        toAccountId: null,
        title: 'Fresh Mart Groceries',
        note: 'Weekly fruits, vegetables & staples',
        receiptUri: null,
        date: dateDaysAgo(5),
        recurringId: null,
      },
      {
        id: 'txn_demo_4',
        type: 'expense',
        amount: 420,
        categoryId: 'cat_food',
        accountId: 'acc_cash',
        toAccountId: null,
        title: 'Cafe Lunch & Coffee',
        note: 'Quick lunch near office',
        receiptUri: null,
        date: dateDaysAgo(3),
        recurringId: null,
      },
      {
        id: 'txn_demo_5',
        type: 'expense',
        amount: 1850,
        categoryId: 'cat_utilities',
        accountId: 'acc_bank',
        toAccountId: null,
        title: 'Electricity & Fiber Internet',
        note: 'Monthly utility payment',
        receiptUri: null,
        date: dateDaysAgo(2),
        recurringId: null,
      },
      {
        id: 'txn_demo_6',
        type: 'expense',
        amount: 680,
        categoryId: 'cat_transport',
        accountId: 'acc_cash',
        toAccountId: null,
        title: 'Metro & Cab Rides',
        note: 'Commute pass + cab',
        receiptUri: null,
        date: dateDaysAgo(1),
        recurringId: null,
      },
      {
        id: 'txn_demo_7',
        type: 'income',
        amount: 9500,
        categoryId: 'cat_freelance',
        accountId: 'acc_bank',
        toAccountId: null,
        title: 'UI Consulting Sprint',
        note: 'Weekend design review',
        receiptUri: null,
        date: dateDaysAgo(1),
        recurringId: null,
      },
      {
        id: 'txn_demo_8',
        type: 'expense',
        amount: 1290,
        categoryId: 'cat_shopping',
        accountId: 'acc_card',
        toAccountId: null,
        title: 'Running Shoes Gear',
        note: 'Credit card spend',
        receiptUri: null,
        date: getTodayISO(),
        recurringId: null,
      },
      {
        id: 'txn_demo_9',
        type: 'expense',
        amount: 340,
        categoryId: 'cat_food',
        accountId: 'acc_cash',
        toAccountId: null,
        title: 'Evening Snacks',
        note: 'Bakery & juice',
        receiptUri: null,
        date: getTodayISO(),
        recurringId: null,
      },
      {
        id: 'txn_demo_10',
        type: 'income',
        amount: 72000,
        categoryId: 'cat_salary',
        accountId: 'acc_bank',
        toAccountId: null,
        title: 'Previous Month Salary',
        note: 'Salary credit',
        receiptUri: null,
        date: `${prevMonthKey}-01`,
        recurringId: null,
      },
      {
        id: 'txn_demo_11',
        type: 'expense',
        amount: 16500,
        categoryId: 'cat_housing',
        accountId: 'acc_bank',
        toAccountId: null,
        title: 'Apartment Rent',
        note: 'Previous month rent',
        receiptUri: null,
        date: `${prevMonthKey}-02`,
        recurringId: null,
      },
      {
        id: 'txn_demo_12',
        type: 'expense',
        amount: 5200,
        categoryId: 'cat_groceries',
        accountId: 'acc_bank',
        toAccountId: null,
        title: 'Monthly Pantry & Produce',
        note: 'Supermarket run',
        receiptUri: null,
        date: `${prevMonthKey}-14`,
        recurringId: null,
      },
      {
        id: 'txn_demo_13',
        type: 'expense',
        amount: 3900,
        categoryId: 'cat_food',
        accountId: 'acc_card',
        toAccountId: null,
        title: 'Dining Out',
        note: 'Family dinner',
        receiptUri: null,
        date: `${prevMonthKey}-20`,
        recurringId: null,
      },
    ];

    for (const t of demoTxns) {
      await txn.runAsync(
        `INSERT INTO transactions (id, type, amount, category_id, account_id, to_account_id, title, note, receipt_uri, date, timestamp, recurring_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          t.id,
          t.type,
          t.amount,
          t.categoryId,
          t.accountId,
          t.toAccountId,
          t.title,
          t.note,
          t.receiptUri,
          t.date,
          `${t.date}T12:00:00.000Z`,
          t.recurringId,
          nowIso,
        ]
      );
    }

    const demoBudgets: Budget[] = [
      { id: 'bdg_food', categoryId: 'cat_food', month: monthKey, limitAmount: 4500, alertThreshold: 0.8, createdAt: nowIso },
      { id: 'bdg_groceries', categoryId: 'cat_groceries', month: monthKey, limitAmount: 6000, alertThreshold: 0.8, createdAt: nowIso },
      { id: 'bdg_transport', categoryId: 'cat_transport', month: monthKey, limitAmount: 3000, alertThreshold: 0.8, createdAt: nowIso },
      { id: 'bdg_shopping', categoryId: 'cat_shopping', month: monthKey, limitAmount: 5000, alertThreshold: 0.8, createdAt: nowIso },
    ];
    for (const b of demoBudgets) {
      await txn.runAsync(
        `INSERT INTO budgets (id, category_id, month, limit_amount, alert_threshold, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [b.id, b.categoryId, b.month, b.limitAmount, b.alertThreshold, b.createdAt]
      );
    }

    const demoGoals: SavingsGoal[] = [
      {
        id: 'goal_emergency',
        name: '6-Month Emergency Fund',
        targetAmount: 250000,
        savedAmount: 145000,
        deadline: dateDaysAhead(180),
        icon: 'shield-checkmark',
        color: '#39FF14',
        accountId: 'acc_savings',
        createdAt: nowIso,
      },
      {
        id: 'goal_laptop',
        name: 'Workstation Upgrade',
        targetAmount: 90000,
        savedAmount: 36000,
        deadline: dateDaysAhead(95),
        icon: 'laptop',
        color: '#FFFFFF',
        accountId: 'acc_bank',
        createdAt: nowIso,
      },
    ];
    for (const g of demoGoals) {
      await txn.runAsync(
        `INSERT INTO goals (id, name, target_amount, saved_amount, deadline, icon, color, account_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [g.id, g.name, g.targetAmount, g.savedAmount, g.deadline, g.icon, g.color, g.accountId, g.createdAt]
      );
    }

    const demoRecurring: RecurringRule[] = [
      {
        id: 'rec_rent',
        title: 'Apartment Rent',
        type: 'expense',
        amount: 16500,
        categoryId: 'cat_housing',
        accountId: 'acc_bank',
        frequency: 'monthly',
        nextDueDate: dateDaysAhead(24),
        autoPost: true,
        reminderEnabled: true,
        notificationId: null,
        isActive: true,
        lastProcessedDate: `${monthKey}-02`,
        createdAt: nowIso,
      },
      {
        id: 'rec_wifi',
        title: 'Cloud & Streaming Bundle',
        type: 'expense',
        amount: 649,
        categoryId: 'cat_subscriptions',
        accountId: 'acc_card',
        frequency: 'monthly',
        nextDueDate: dateDaysAhead(4),
        autoPost: false,
        reminderEnabled: true,
        notificationId: null,
        isActive: true,
        lastProcessedDate: null,
        createdAt: nowIso,
      },
      {
        id: 'rec_salary',
        title: 'Monthly Salary',
        type: 'income',
        amount: 72000,
        categoryId: 'cat_salary',
        accountId: 'acc_bank',
        frequency: 'monthly',
        nextDueDate: dateDaysAhead(23),
        autoPost: true,
        reminderEnabled: false,
        notificationId: null,
        isActive: true,
        lastProcessedDate: `${monthKey}-01`,
        createdAt: nowIso,
      },
    ];
    for (const r of demoRecurring) {
      await txn.runAsync(
        `INSERT INTO recurring_rules (id, title, type, amount, category_id, account_id, frequency, next_due_date, auto_post, reminder_enabled, notification_id, is_active, last_processed_date, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          r.id,
          r.title,
          r.type,
          r.amount,
          r.categoryId,
          r.accountId,
          r.frequency,
          r.nextDueDate,
          r.autoPost ? 1 : 0,
          r.reminderEnabled ? 1 : 0,
          r.notificationId,
          r.isActive ? 1 : 0,
          r.lastProcessedDate,
          r.createdAt,
        ]
      );
    }

    const loanPrincipal = 180000;
    const loanRate = 9.5;
    const loanTenure = 24;
    const loanEmi = calculateEMI(loanPrincipal, loanRate, loanTenure);
    await txn.runAsync(
      `INSERT INTO loans (id, name, lender, principal_amount, annual_interest_rate, tenure_months, emi_amount, start_date, due_day, paid_months, remaining_principal, account_id, reminder_enabled, notification_id, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        'loan_bike',
        'Two-Wheeler Loan',
        'HDFC Bank',
        loanPrincipal,
        loanRate,
        loanTenure,
        loanEmi,
        shiftMonthKey(monthKey, -4) + '-05',
        5,
        4,
        152400,
        'acc_bank',
        1,
        null,
        'active',
        nowIso,
      ]
    );

    await setSettingRaw(txn, 'theme_mode', 'system');
    await setSettingRaw(txn, 'currency_symbol', '₹');
    await setSettingRaw(txn, 'pin_enabled', '0');
    await setSettingRaw(txn, 'biometric_enabled', '0');
    await setSettingRaw(txn, 'daily_reminder_enabled', '0');
    await setSettingRaw(txn, 'daily_reminder_hour', '20');
    await setSettingRaw(txn, 'daily_reminder_minute', '30');
    await setSettingRaw(txn, 'budget_alerts_enabled', '1');
    await setSettingRaw(txn, 'seeded_demo', '1');
  });
}

async function setSettingRaw(
  executor: Pick<SQLite.SQLiteDatabase, 'runAsync'>,
  key: string,
  value: string
) {
  await executor.runAsync(
    `INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [key, value]
  );
}

export async function clearAllDataToBlank() {
  const db = await getDb();
  const nowIso = new Date().toISOString();
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.execAsync(`
      DELETE FROM loan_payments;
      DELETE FROM loans;
      DELETE FROM recurring_rules;
      DELETE FROM goals;
      DELETE FROM budgets;
      DELETE FROM transactions;
      DELETE FROM accounts;
    `);
    await seedCategories(txn);
    await txn.runAsync(
      `INSERT INTO accounts (id, name, type, balance, currency, color, icon, is_default, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ['acc_cash_default', 'Cash Wallet', 'cash', 0, '₹', '#39FF14', 'cash', 1, nowIso]
    );
    await setSettingRaw(txn, 'seeded_demo', '0');
  });
}

export async function loadAllState(): Promise<{
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  goals: SavingsGoal[];
  recurringRules: RecurringRule[];
  loans: Loan[];
  loanPayments: LoanPayment[];
  settings: AppSettings;
}> {
  const db = await getDb();

  const accRows = await db.getAllAsync<Record<string, any>>(
    `SELECT * FROM accounts ORDER BY is_default DESC, created_at ASC`
  );
  const catRows = await db.getAllAsync<Record<string, any>>(
    `SELECT * FROM categories ORDER BY is_custom ASC, name ASC`
  );
  const txnRows = await db.getAllAsync<Record<string, any>>(
    `SELECT * FROM transactions ORDER BY date DESC, timestamp DESC`
  );
  const bdgRows = await db.getAllAsync<Record<string, any>>(
    `SELECT * FROM budgets ORDER BY month DESC`
  );
  const goalRows = await db.getAllAsync<Record<string, any>>(
    `SELECT * FROM goals ORDER BY created_at DESC`
  );
  const recRows = await db.getAllAsync<Record<string, any>>(
    `SELECT * FROM recurring_rules ORDER BY next_due_date ASC`
  );
  const loanRows = await db.getAllAsync<Record<string, any>>(
    `SELECT * FROM loans ORDER BY status ASC, created_at DESC`
  );
  const lpRows = await db.getAllAsync<Record<string, any>>(
    `SELECT * FROM loan_payments ORDER BY payment_date DESC`
  );
  const setRows = await db.getAllAsync<{ key: string; value: string }>(
    `SELECT key, value FROM settings`
  );

  const settingsMap = new Map(setRows.map((r) => [r.key, r.value]));
  const settings: AppSettings = {
    themeMode: (settingsMap.get('theme_mode') as ThemeMode) || DEFAULT_SETTINGS.themeMode,
    currencySymbol: settingsMap.get('currency_symbol') || DEFAULT_SETTINGS.currencySymbol,
    pinEnabled: settingsMap.get('pin_enabled') === '1',
    biometricEnabled: settingsMap.get('biometric_enabled') === '1',
    dailyReminderEnabled: settingsMap.get('daily_reminder_enabled') === '1',
    dailyReminderHour: Number(settingsMap.get('daily_reminder_hour') ?? DEFAULT_SETTINGS.dailyReminderHour),
    dailyReminderMinute: Number(settingsMap.get('daily_reminder_minute') ?? DEFAULT_SETTINGS.dailyReminderMinute),
    budgetAlertsEnabled: settingsMap.get('budget_alerts_enabled') !== '0',
    seededDemo: settingsMap.get('seeded_demo') === '1',
  };

  return {
    accounts: accRows.map((r) => ({
      id: r.id,
      name: r.name,
      type: r.type,
      balance: Number(r.balance),
      currency: r.currency,
      color: r.color,
      icon: r.icon,
      isDefault: Boolean(r.is_default),
      createdAt: r.created_at,
    })),
    categories: catRows.map((r) => ({
      id: r.id,
      name: r.name,
      type: r.type,
      icon: r.icon,
      color: r.color,
      isCustom: Boolean(r.is_custom),
    })),
    transactions: txnRows.map((r) => ({
      id: r.id,
      type: r.type,
      amount: Number(r.amount),
      categoryId: r.category_id,
      accountId: r.account_id,
      toAccountId: r.to_account_id ?? null,
      title: r.title,
      note: r.note ?? '',
      receiptUri: r.receipt_uri ?? null,
      date: r.date,
      timestamp: r.timestamp,
      recurringId: r.recurring_id ?? null,
      isRefund: Boolean(r.is_refund),
      createdAt: r.created_at,
    })),
    budgets: bdgRows.map((r) => ({
      id: r.id,
      categoryId: r.category_id,
      month: r.month,
      limitAmount: Number(r.limit_amount),
      alertThreshold: Number(r.alert_threshold),
      createdAt: r.created_at,
    })),
    goals: goalRows.map((r) => ({
      id: r.id,
      name: r.name,
      targetAmount: Number(r.target_amount),
      savedAmount: Number(r.saved_amount),
      deadline: r.deadline,
      icon: r.icon,
      color: r.color,
      accountId: r.account_id ?? null,
      createdAt: r.created_at,
    })),
    recurringRules: recRows.map((r) => ({
      id: r.id,
      title: r.title,
      type: r.type,
      amount: Number(r.amount),
      categoryId: r.category_id,
      accountId: r.account_id,
      frequency: r.frequency,
      nextDueDate: r.next_due_date,
      autoPost: Boolean(r.auto_post),
      reminderEnabled: Boolean(r.reminder_enabled),
      notificationId: r.notification_id ?? null,
      isActive: Boolean(r.is_active),
      lastProcessedDate: r.last_processed_date ?? null,
      createdAt: r.created_at,
    })),
    loans: loanRows.map((r) => ({
      id: r.id,
      name: r.name,
      lender: r.lender,
      principalAmount: Number(r.principal_amount),
      annualInterestRate: Number(r.annual_interest_rate),
      tenureMonths: Number(r.tenure_months),
      emiAmount: Number(r.emi_amount),
      startDate: r.start_date,
      dueDay: Number(r.due_day),
      paidMonths: Number(r.paid_months),
      remainingPrincipal: Number(r.remaining_principal),
      accountId: r.account_id,
      reminderEnabled: Boolean(r.reminder_enabled),
      notificationId: r.notification_id ?? null,
      status: r.status,
      createdAt: r.created_at,
    })),
    loanPayments: lpRows.map((r) => ({
      id: r.id,
      loanId: r.loan_id,
      amount: Number(r.amount),
      principalPart: Number(r.principal_part),
      interestPart: Number(r.interest_part),
      paymentDate: r.payment_date,
      transactionId: r.transaction_id ?? null,
      createdAt: r.created_at,
    })),
    settings,
  };
}

async function applyTransactionBalanceDelta(
  txn: SQLite.SQLiteDatabase,
  t: Pick<Transaction, 'type' | 'amount' | 'accountId' | 'toAccountId' | 'isRefund'>,
  multiplier: 1 | -1
) {
  const amt = t.amount * multiplier;
  if (t.isRefund) {
    await txn.runAsync(`UPDATE accounts SET balance = balance + ? WHERE id = ?`, [amt, t.accountId]);
    return;
  }
  if (t.type === 'expense') {
    await txn.runAsync(`UPDATE accounts SET balance = balance - ? WHERE id = ?`, [amt, t.accountId]);
  } else if (t.type === 'income') {
    await txn.runAsync(`UPDATE accounts SET balance = balance + ? WHERE id = ?`, [amt, t.accountId]);
  } else if (t.type === 'transfer') {
    await txn.runAsync(`UPDATE accounts SET balance = balance - ? WHERE id = ?`, [amt, t.accountId]);
    if (t.toAccountId) {
      await txn.runAsync(`UPDATE accounts SET balance = balance + ? WHERE id = ?`, [amt, t.toAccountId]);
    }
  }
}

export async function dbInsertTransaction(
  input: Omit<Transaction, 'id' | 'timestamp' | 'createdAt'>
): Promise<Transaction> {
  const db = await getDb();
  const nowIso = new Date().toISOString();
  const item: Transaction = {
    ...input,
    id: generateId('txn'),
    timestamp: `${input.date}T${nowIso.slice(11)}`,
    isRefund: Boolean(input.isRefund),
    createdAt: nowIso,
  };

  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync(
      `INSERT INTO transactions (id, type, amount, category_id, account_id, to_account_id, title, note, receipt_uri, date, timestamp, recurring_id, is_refund, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        item.id,
        item.type,
        item.amount,
        item.categoryId,
        item.accountId,
        item.toAccountId,
        item.title,
        item.note,
        item.receiptUri,
        item.date,
        item.timestamp,
        item.recurringId,
        item.isRefund ? 1 : 0,
        item.createdAt,
      ]
    );
    await applyTransactionBalanceDelta(txn, item, 1);
  });
  return item;
}

export async function dbUpdateTransaction(updated: Transaction) {
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (txn) => {
    const existing = await txn.getFirstAsync<Record<string, any>>(
      `SELECT * FROM transactions WHERE id = ?`,
      [updated.id]
    );
    if (existing) {
      await applyTransactionBalanceDelta(
        txn,
        {
          type: existing.type,
          amount: Number(existing.amount),
          accountId: existing.account_id,
          toAccountId: existing.to_account_id ?? null,
          isRefund: Boolean(existing.is_refund),
        },
        -1
      );
    }

    await txn.runAsync(
      `UPDATE transactions
       SET type = ?, amount = ?, category_id = ?, account_id = ?, to_account_id = ?, title = ?, note = ?, receipt_uri = ?, date = ?, timestamp = ?, is_refund = ?
       WHERE id = ?`,
      [
        updated.type,
        updated.amount,
        updated.categoryId,
        updated.accountId,
        updated.toAccountId,
        updated.title,
        updated.note,
        updated.receiptUri,
        updated.date,
        `${updated.date}T${updated.timestamp.slice(11) || '12:00:00.000Z'}`,
        updated.isRefund ? 1 : 0,
        updated.id,
      ]
    );
    await applyTransactionBalanceDelta(txn, updated, 1);
  });
}

export async function dbDeleteTransaction(id: string) {
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (txn) => {
    const existing = await txn.getFirstAsync<Record<string, any>>(
      `SELECT * FROM transactions WHERE id = ?`,
      [id]
    );
    if (!existing) return;
    await applyTransactionBalanceDelta(
      txn,
      {
        type: existing.type,
        amount: Number(existing.amount),
        accountId: existing.account_id,
        toAccountId: existing.to_account_id ?? null,
        isRefund: Boolean(existing.is_refund),
      },
      -1
    );
    await txn.runAsync(`DELETE FROM transactions WHERE id = ?`, [id]);
  });
}

export async function dbUpsertAccount(account: Account) {
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (txn) => {
    if (account.isDefault) {
      await txn.runAsync(`UPDATE accounts SET is_default = 0`);
    }
    await txn.runAsync(
      `INSERT INTO accounts (id, name, type, balance, currency, color, icon, is_default, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         type = excluded.type,
         balance = excluded.balance,
         currency = excluded.currency,
         color = excluded.color,
         icon = excluded.icon,
         is_default = excluded.is_default`,
      [
        account.id,
        account.name,
        account.type,
        account.balance,
        account.currency,
        account.color,
        account.icon,
        account.isDefault ? 1 : 0,
        account.createdAt,
      ]
    );
  });
}

export async function dbDeleteAccount(id: string) {
  const db = await getDb();
  await db.runAsync(`DELETE FROM accounts WHERE id = ?`, [id]);
}

export async function dbUpsertCategory(cat: Category) {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO categories (id, name, type, icon, color, is_custom)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, type = excluded.type, icon = excluded.icon, color = excluded.color`,
    [cat.id, cat.name, cat.type, cat.icon, cat.color, cat.isCustom ? 1 : 0]
  );
}

export async function dbUpsertBudget(budget: Budget) {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO budgets (id, category_id, month, limit_amount, alert_threshold, created_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(category_id, month) DO UPDATE SET
       limit_amount = excluded.limit_amount,
       alert_threshold = excluded.alert_threshold`,
    [
      budget.id,
      budget.categoryId,
      budget.month,
      budget.limitAmount,
      budget.alertThreshold,
      budget.createdAt,
    ]
  );
}

export async function dbDeleteBudget(id: string) {
  const db = await getDb();
  await db.runAsync(`DELETE FROM budgets WHERE id = ?`, [id]);
}

export async function dbUpsertGoal(goal: SavingsGoal) {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO goals (id, name, target_amount, saved_amount, deadline, icon, color, account_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       target_amount = excluded.target_amount,
       saved_amount = excluded.saved_amount,
       deadline = excluded.deadline,
       icon = excluded.icon,
       color = excluded.color,
       account_id = excluded.account_id`,
    [
      goal.id,
      goal.name,
      goal.targetAmount,
      goal.savedAmount,
      goal.deadline,
      goal.icon,
      goal.color,
      goal.accountId,
      goal.createdAt,
    ]
  );
}

export async function dbDeleteGoal(id: string) {
  const db = await getDb();
  await db.runAsync(`DELETE FROM goals WHERE id = ?`, [id]);
}

export async function dbUpsertRecurringRule(rule: RecurringRule) {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO recurring_rules (id, title, type, amount, category_id, account_id, frequency, next_due_date, auto_post, reminder_enabled, notification_id, is_active, last_processed_date, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       title = excluded.title,
       type = excluded.type,
       amount = excluded.amount,
       category_id = excluded.category_id,
       account_id = excluded.account_id,
       frequency = excluded.frequency,
       next_due_date = excluded.next_due_date,
       auto_post = excluded.auto_post,
       reminder_enabled = excluded.reminder_enabled,
       notification_id = excluded.notification_id,
       is_active = excluded.is_active,
       last_processed_date = excluded.last_processed_date`,
    [
      rule.id,
      rule.title,
      rule.type,
      rule.amount,
      rule.categoryId,
      rule.accountId,
      rule.frequency,
      rule.nextDueDate,
      rule.autoPost ? 1 : 0,
      rule.reminderEnabled ? 1 : 0,
      rule.notificationId,
      rule.isActive ? 1 : 0,
      rule.lastProcessedDate,
      rule.createdAt,
    ]
  );
}

export async function dbDeleteRecurringRule(id: string) {
  const db = await getDb();
  await db.runAsync(`DELETE FROM recurring_rules WHERE id = ?`, [id]);
}

export async function dbUpsertLoan(loan: Loan) {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO loans (id, name, lender, principal_amount, annual_interest_rate, tenure_months, emi_amount, start_date, due_day, paid_months, remaining_principal, account_id, reminder_enabled, notification_id, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       lender = excluded.lender,
       principal_amount = excluded.principal_amount,
       annual_interest_rate = excluded.annual_interest_rate,
       tenure_months = excluded.tenure_months,
       emi_amount = excluded.emi_amount,
       start_date = excluded.start_date,
       due_day = excluded.due_day,
       paid_months = excluded.paid_months,
       remaining_principal = excluded.remaining_principal,
       account_id = excluded.account_id,
       reminder_enabled = excluded.reminder_enabled,
       notification_id = excluded.notification_id,
       status = excluded.status`,
    [
      loan.id,
      loan.name,
      loan.lender,
      loan.principalAmount,
      loan.annualInterestRate,
      loan.tenureMonths,
      loan.emiAmount,
      loan.startDate,
      loan.dueDay,
      loan.paidMonths,
      loan.remainingPrincipal,
      loan.accountId,
      loan.reminderEnabled ? 1 : 0,
      loan.notificationId,
      loan.status,
      loan.createdAt,
    ]
  );
}

export async function dbRecordLoanPayment(
  loan: Loan,
  payment: LoanPayment,
  txnItem: Transaction | null
) {
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (txn) => {
    if (txnItem) {
      await txn.runAsync(
        `INSERT INTO transactions (id, type, amount, category_id, account_id, to_account_id, title, note, receipt_uri, date, timestamp, recurring_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          txnItem.id,
          txnItem.type,
          txnItem.amount,
          txnItem.categoryId,
          txnItem.accountId,
          txnItem.toAccountId,
          txnItem.title,
          txnItem.note,
          txnItem.receiptUri,
          txnItem.date,
          txnItem.timestamp,
          txnItem.recurringId,
          txnItem.createdAt,
        ]
      );
      await applyTransactionBalanceDelta(txn, txnItem, 1);
    }

    await txn.runAsync(
      `INSERT INTO loan_payments (id, loan_id, amount, principal_part, interest_part, payment_date, transaction_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        payment.id,
        payment.loanId,
        payment.amount,
        payment.principalPart,
        payment.interestPart,
        payment.paymentDate,
        payment.transactionId,
        payment.createdAt,
      ]
    );

    await txn.runAsync(
      `UPDATE loans SET paid_months = ?, remaining_principal = ?, status = ? WHERE id = ?`,
      [loan.paidMonths, loan.remainingPrincipal, loan.status, loan.id]
    );
  });
}

export async function dbDeleteLoan(id: string) {
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync(`DELETE FROM loan_payments WHERE loan_id = ?`, [id]);
    await txn.runAsync(`DELETE FROM loans WHERE id = ?`, [id]);
  });
}

export async function dbSetSetting(key: string, value: string) {
  const db = await getDb();
  await setSettingRaw(db, key, value);
}

export async function dbRestoreBackup(payload: BackupPayload) {
  if (
    (payload?.app !== 'Cashly' && payload?.app !== 'MyFinance') ||
    !payload?.data ||
    payload.schemaVersion > SCHEMA_VERSION
  ) {
    throw new Error('Invalid or unsupported Cashly backup file.');
  }
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.execAsync(`
      DELETE FROM loan_payments;
      DELETE FROM loans;
      DELETE FROM recurring_rules;
      DELETE FROM goals;
      DELETE FROM budgets;
      DELETE FROM transactions;
      DELETE FROM accounts;
      DELETE FROM categories;
    `);

    const categories = payload.data.categories?.length ? payload.data.categories : DEFAULT_CATEGORIES;
    for (const c of categories) {
      await txn.runAsync(
        `INSERT INTO categories (id, name, type, icon, color, is_custom) VALUES (?, ?, ?, ?, ?, ?)`,
        [c.id, c.name, c.type, c.icon, c.color, c.isCustom ? 1 : 0]
      );
    }

    for (const a of payload.data.accounts ?? []) {
      await txn.runAsync(
        `INSERT INTO accounts (id, name, type, balance, currency, color, icon, is_default, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [a.id, a.name, a.type, a.balance, a.currency, a.color, a.icon, a.isDefault ? 1 : 0, a.createdAt]
      );
    }

    for (const t of payload.data.transactions ?? []) {
      await txn.runAsync(
        `INSERT INTO transactions (id, type, amount, category_id, account_id, to_account_id, title, note, receipt_uri, date, timestamp, recurring_id, is_refund, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          t.id,
          t.type,
          t.amount,
          t.categoryId,
          t.accountId,
          t.toAccountId ?? null,
          t.title,
          t.note ?? '',
          t.receiptUri ?? null,
          t.date,
          t.timestamp,
          t.recurringId ?? null,
          t.isRefund ? 1 : 0,
          t.createdAt,
        ]
      );
    }

    for (const b of payload.data.budgets ?? []) {
      await txn.runAsync(
        `INSERT INTO budgets (id, category_id, month, limit_amount, alert_threshold, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [b.id, b.categoryId, b.month, b.limitAmount, b.alertThreshold, b.createdAt]
      );
    }

    for (const g of payload.data.goals ?? []) {
      await txn.runAsync(
        `INSERT INTO goals (id, name, target_amount, saved_amount, deadline, icon, color, account_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [g.id, g.name, g.targetAmount, g.savedAmount, g.deadline, g.icon, g.color, g.accountId ?? null, g.createdAt]
      );
    }

    for (const r of payload.data.recurringRules ?? []) {
      await txn.runAsync(
        `INSERT INTO recurring_rules (id, title, type, amount, category_id, account_id, frequency, next_due_date, auto_post, reminder_enabled, notification_id, is_active, last_processed_date, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          r.id,
          r.title,
          r.type,
          r.amount,
          r.categoryId,
          r.accountId,
          r.frequency,
          r.nextDueDate,
          r.autoPost ? 1 : 0,
          r.reminderEnabled ? 1 : 0,
          r.notificationId ?? null,
          r.isActive ? 1 : 0,
          r.lastProcessedDate ?? null,
          r.createdAt,
        ]
      );
    }

    for (const l of payload.data.loans ?? []) {
      await txn.runAsync(
        `INSERT INTO loans (id, name, lender, principal_amount, annual_interest_rate, tenure_months, emi_amount, start_date, due_day, paid_months, remaining_principal, account_id, reminder_enabled, notification_id, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          l.id,
          l.name,
          l.lender,
          l.principalAmount,
          l.annualInterestRate,
          l.tenureMonths,
          l.emiAmount,
          l.startDate,
          l.dueDay,
          l.paidMonths,
          l.remainingPrincipal,
          l.accountId,
          l.reminderEnabled ? 1 : 0,
          l.notificationId ?? null,
          l.status,
          l.createdAt,
        ]
      );
    }

    for (const p of payload.data.loanPayments ?? []) {
      await txn.runAsync(
        `INSERT INTO loan_payments (id, loan_id, amount, principal_part, interest_part, payment_date, transaction_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [p.id, p.loanId, p.amount, p.principalPart, p.interestPart, p.paymentDate, p.transactionId ?? null, p.createdAt]
      );
    }

    if (payload.data.settings) {
      if (payload.data.settings.currencySymbol) {
        await setSettingRaw(txn, 'currency_symbol', payload.data.settings.currencySymbol);
      }
      if (payload.data.settings.themeMode) {
        await setSettingRaw(txn, 'theme_mode', payload.data.settings.themeMode);
      }
    }
  });
}
