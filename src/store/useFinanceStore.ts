import { create } from 'zustand';

import {
  clearAllDataToBlank,
  dbDeleteAccount,
  dbDeleteBudget,
  dbDeleteGoal,
  dbDeleteLoan,
  dbDeleteRecurringRule,
  dbDeleteTransaction,
  dbInsertTransaction,
  dbRecordLoanPayment,
  dbRestoreBackup,
  dbSetSetting,
  dbUpdateTransaction,
  dbUpsertAccount,
  dbUpsertBudget,
  dbUpsertCategory,
  dbUpsertGoal,
  dbUpsertLoan,
  dbUpsertRecurringRule,
  getDb,
  insertDemoDataset,
  loadAllState,
} from '@/db/database';
import {
  dbClearNotificationHistory,
  dbDeleteReminder,
  dbInsertNotificationLogIfNew,
  dbLoadReminderSystemState,
  dbMarkAllNotificationLogsRead,
  dbUpdateNotificationLogStatus,
  dbUpdateNotificationPreferences,
  dbUpsertReminder,
  DEFAULT_NOTIFICATION_PREFS,
} from '@/db/reminderDatabase';
import {
  dbCheckTransactionDuplicateForConfirm,
  dbClearSmsProcessingData,
  dbLearnMerchantCategoryRule,
  dbLoadSmsState,
  dbMarkDetectedStatus,
  dbUpdateDetectedTransaction,
  dbUpdateSmsSettings,
  DEFAULT_SMS_SETTINGS,
} from '@/db/smsDatabase';
import { detectRuntimeCapabilities } from '@/services/capabilities';
import {
  cancelDailyExpenseReminder,
  cancelScheduledById,
  checkNotificationPermissionStatus,
  configureNotificationsSafely,
  deliverSmartAlertNotification,
  ensureNotificationPermissions,
  reconcileAllSmartNotifications,
  scheduleDailyExpenseReminder,
  scheduleDueDateReminder,
  setNotificationDndState,
} from '@/services/notifications';
import {
  advanceDateByRepeat,
  computeSnoozeTargetDate,
  evaluateFinancialSmartAlerts,
} from '@/services/reminderEngine';
import { clearPinCode, savePinCode } from '@/services/security';
import {
  importBankSmsManually,
  processSmsBatchLocally,
  scanHistoricalAndroidSms,
  SmsScanSummary,
} from '@/services/smsDetectionService';
import {
  consumePendingNativeQueuedSms,
  getNativeSmsPermissionStatus,
  NativeSmsMessage,
  NativeSmsPermissionStatus,
  requestNativeSmsPermissions,
  setNativeSmsEnabledFlag,
} from '@/services/smsNativeBridge';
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
  NotificationLogItem,
  NotificationPreferences,
  RecurringRule,
  RuntimeCapabilities,
  SavingsGoal,
  SmartReminder,
  SmsDetectionSettings,
  SmsImportPeriod,
  SnoozePreset,
  ThemeMode,
  Transaction,
} from '@/types/finance';
import { calculateEMI, calculateEmiSplit } from '@/utils/financeMath';
import { addFrequencyToDate, generateId, getTodayISO } from '@/utils/format';

interface FinanceStoreState {
  isInitialized: boolean;
  isLocked: boolean;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  goals: SavingsGoal[];
  recurringRules: RecurringRule[];
  loans: Loan[];
  loanPayments: LoanPayment[];
  settings: AppSettings;
  capabilities: RuntimeCapabilities;
  smsSettings: SmsDetectionSettings;
  detectedTransactions: DetectedTransaction[];
  merchantCategoryRules: MerchantCategoryRule[];
  smsPermissionStatus: NativeSmsPermissionStatus;
  reminders: SmartReminder[];
  notificationLogs: NotificationLogItem[];
  notificationPrefs: NotificationPreferences;
  notificationPermission: { granted: boolean; canAskAgain: boolean; status: string };

  initializeApp: () => Promise<void>;
  refreshAll: () => Promise<void>;
  unlockApp: () => void;
  lockApp: () => void;

  addTransaction: (input: Omit<Transaction, 'id' | 'timestamp' | 'createdAt'>) => Promise<void>;
  updateTransaction: (updated: Transaction) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;

  addAccount: (input: Omit<Account, 'id' | 'createdAt'>) => Promise<void>;
  updateAccount: (account: Account) => Promise<void>;
  deleteAccount: (id: string) => Promise<void>;

  addCustomCategory: (input: Omit<Category, 'id' | 'isCustom'>) => Promise<Category>;

  upsertBudget: (input: { categoryId: string; month: string; limitAmount: number; alertThreshold?: number }) => Promise<void>;
  deleteBudget: (id: string) => Promise<void>;

  addGoal: (input: Omit<SavingsGoal, 'id' | 'createdAt'>) => Promise<void>;
  contributeToGoal: (goalId: string, amount: number, sourceAccountId?: string | null) => Promise<void>;
  deleteGoal: (id: string) => Promise<void>;

  addRecurringRule: (
    input: Omit<RecurringRule, 'id' | 'createdAt' | 'notificationId' | 'lastProcessedDate'>
  ) => Promise<void>;
  toggleRecurringRule: (id: string) => Promise<void>;
  runRecurringRuleNow: (id: string) => Promise<void>;
  deleteRecurringRule: (id: string) => Promise<void>;

  addLoan: (input: {
    name: string;
    lender: string;
    principalAmount: number;
    annualInterestRate: number;
    tenureMonths: number;
    startDate: string;
    dueDay: number;
    accountId: string;
    reminderEnabled: boolean;
  }) => Promise<void>;
  payLoanEmi: (loanId: string, paymentDate?: string) => Promise<void>;
  deleteLoan: (id: string) => Promise<void>;

  setThemeMode: (mode: ThemeMode) => Promise<void>;
  setCurrencySymbol: (symbol: string) => Promise<void>;
  setDailyReminder: (enabled: boolean, hour?: number, minute?: number) => Promise<{ ok: boolean; error?: string }>;
  setBudgetAlertsEnabled: (enabled: boolean) => Promise<void>;
  enablePin: (pin: string) => Promise<void>;
  disablePin: () => Promise<void>;
  setBiometricEnabled: (enabled: boolean) => Promise<void>;

  getBackupData: () => BackupPayload['data'];
  restoreFromBackup: (payload: BackupPayload) => Promise<void>;
  loadDemoData: () => Promise<void>;
  resetToBlank: () => Promise<void>;

  refreshSmsState: () => Promise<void>;
  enableSmsDetection: (params: {
    importPeriod: SmsImportPeriod;
    customStartDate?: string | null;
    customEndDate?: string | null;
  }) => Promise<{ ok: boolean; summary?: SmsScanSummary; error?: string }>;
  disableSmsDetection: (clearPending?: boolean) => Promise<void>;
  updateSmsImportPeriod: (
    importPeriod: SmsImportPeriod,
    customStartDate?: string | null,
    customEndDate?: string | null
  ) => Promise<void>;
  scanHistoricalSmsNow: () => Promise<{ ok: boolean; summary?: SmsScanSummary; error?: string }>;
  handleIncomingNativeSms: (msg: NativeSmsMessage) => Promise<void>;
  importManualSms: (senderId: string, body: string) => Promise<{
    ok: boolean;
    detectedCount: number;
    duplicate: boolean;
    message: string;
  }>;
  updateDetectedItem: (item: DetectedTransaction, userChangedCategory?: boolean) => Promise<void>;
  confirmDetectedTransaction: (id: string) => Promise<{ ok: boolean; error?: string }>;
  ignoreDetectedTransaction: (id: string) => Promise<void>;
  deleteDetectedTransaction: (id: string) => Promise<void>;

  refreshReminderSystem: () => Promise<void>;
  saveReminder: (
    input: Omit<SmartReminder, 'id' | 'createdAt' | 'updatedAt' | 'scheduledIds' | 'timezone'> & {
      id?: string;
    }
  ) => Promise<{ ok: boolean; reminder?: SmartReminder; error?: string }>;
  toggleReminderEnabled: (id: string) => Promise<void>;
  completeReminder: (
    id: string,
    asPaid?: boolean,
    logAsExpense?: boolean
  ) => Promise<void>;
  snoozeReminder: (id: string, preset: SnoozePreset) => Promise<void>;
  dismissReminder: (id: string) => Promise<void>;
  deleteReminder: (id: string) => Promise<void>;
  reconcileRemindersNow: () => Promise<void>;
  evaluateSmartAlertsNow: () => Promise<void>;
  markNotificationLogStatus: (
    id: string,
    status: NotificationLogItem['status']
  ) => Promise<void>;
  markAllNotificationLogsRead: () => Promise<void>;
  clearNotificationHistory: () => Promise<void>;
  updateNotificationPrefs: (patch: Partial<NotificationPreferences>) => Promise<void>;
  requestAndRestoreNotificationPermissions: () => Promise<{ granted: boolean; reason?: string }>;
}

const DEFAULT_CAPABILITIES: RuntimeCapabilities = {
  isExpoGo: true,
  platform: 'android',
  notificationsSupported: true,
  remotePushSupported: false,
  biometricsHardware: false,
  biometricsEnrolled: false,
  biometricLabel: 'Checking...',
  speechRecognitionSupported: false,
  speechOutputSupported: true,
  sharingSupported: true,
  filePickerSupported: true,
  cameraSupported: true,
};

export const useFinanceStore = create<FinanceStoreState>((set, get) => ({
  isInitialized: false,
  isLocked: false,
  accounts: [],
  categories: [],
  transactions: [],
  budgets: [],
  goals: [],
  recurringRules: [],
  loans: [],
  loanPayments: [],
  settings: {
    themeMode: 'system',
    currencySymbol: '₹',
    pinEnabled: false,
    biometricEnabled: false,
    dailyReminderEnabled: false,
    dailyReminderHour: 20,
    dailyReminderMinute: 30,
    budgetAlertsEnabled: true,
    seededDemo: true,
  },
  capabilities: DEFAULT_CAPABILITIES,
  smsSettings: DEFAULT_SMS_SETTINGS,
  detectedTransactions: [],
  merchantCategoryRules: [],
  smsPermissionStatus: {
    nativeModuleAvailable: false,
    isExpoGo: true,
    readSmsGranted: false,
    receiveSmsGranted: false,
    canAskAgain: false,
  },
  reminders: [],
  notificationLogs: [],
  notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
  notificationPermission: { granted: false, canAskAgain: true, status: 'undetermined' },

  initializeApp: async () => {
    if (get().isInitialized) return;
    configureNotificationsSafely();
    const [loaded, smsLoaded, remLoaded, capabilities, smsPermStatus, notifPerm] = await Promise.all([
      loadAllState(),
      dbLoadSmsState(),
      dbLoadReminderSystemState(),
      detectRuntimeCapabilities(),
      getNativeSmsPermissionStatus(),
      checkNotificationPermissionStatus(),
    ]);

    setNotificationDndState(remLoaded.notificationPrefs.dndEnabled);

    set({
      ...loaded,
      ...smsLoaded,
      ...remLoaded,
      capabilities,
      smsPermissionStatus: smsPermStatus,
      notificationPermission: notifPerm,
      isLocked: loaded.settings.pinEnabled,
      isInitialized: true,
    });

    // Only sync native background queue if user explicitly enabled SMS detection AND granted permission
    if (
      smsLoaded.smsSettings.enabled &&
      smsPermStatus.nativeModuleAvailable &&
      smsPermStatus.readSmsGranted
    ) {
      await setNativeSmsEnabledFlag(true);
      const queued = await consumePendingNativeQueuedSms();
      if (queued.length > 0) {
        await processSmsBatchLocally(queued, 'Bank SMS', {
          categories: loaded.categories,
          accounts: loaded.accounts,
          rules: smsLoaded.merchantCategoryRules,
        });
        await get().refreshSmsState();
      }
    }

    // Auto-process any due autoPost recurring rules
    const today = getTodayISO();
    const dueAuto = loaded.recurringRules.filter(
      (r) => r.isActive && r.autoPost && r.nextDueDate <= today
    );
    if (dueAuto.length > 0) {
      for (const rule of dueAuto) {
        let nextDate = rule.nextDueDate;
        let safety = 0;
        while (nextDate <= today && safety < 12) {
          await dbInsertTransaction({
            type: rule.type,
            amount: rule.amount,
            categoryId: rule.categoryId,
            accountId: rule.accountId,
            toAccountId: null,
            title: rule.title,
            note: `Auto-posted (${rule.frequency})`,
            receiptUri: null,
            date: nextDate,
            recurringId: rule.id,
          });
          const prevDate = nextDate;
          nextDate = addFrequencyToDate(nextDate, rule.frequency);
          await dbUpsertRecurringRule({
            ...rule,
            nextDueDate: nextDate,
            lastProcessedDate: prevDate,
          });
          safety++;
        }
      }
      await get().refreshAll();
    }

    const currentTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    if (remLoaded.notificationPrefs.lastReconciledTimezone !== currentTz) {
      await dbUpdateNotificationPreferences({ lastReconciledTimezone: currentTz });
    }
    await get().reconcileRemindersNow();
    await get().evaluateSmartAlertsNow();
  },

  refreshAll: async () => {
    const [loaded, smsLoaded, remLoaded] = await Promise.all([
      loadAllState(),
      dbLoadSmsState(),
      dbLoadReminderSystemState(),
    ]);
    set({ ...loaded, ...smsLoaded, ...remLoaded });
  },

  unlockApp: () => set({ isLocked: false }),
  lockApp: () => {
    if (get().settings.pinEnabled) {
      set({ isLocked: true });
    }
  },

  addTransaction: async (input) => {
    await dbInsertTransaction(input);
    await get().refreshAll();
    await get().evaluateSmartAlertsNow();
  },

  updateTransaction: async (updated) => {
    await dbUpdateTransaction(updated);
    await get().refreshAll();
    await get().evaluateSmartAlertsNow();
  },

  deleteTransaction: async (id) => {
    await dbDeleteTransaction(id);
    await get().refreshAll();
  },

  addAccount: async (input) => {
    const account: Account = {
      ...input,
      id: generateId('acc'),
      createdAt: new Date().toISOString(),
    };
    await dbUpsertAccount(account);
    await get().refreshAll();
  },

  updateAccount: async (account) => {
    await dbUpsertAccount(account);
    await get().refreshAll();
  },

  deleteAccount: async (id) => {
    await dbDeleteAccount(id);
    await get().refreshAll();
  },

  addCustomCategory: async (input) => {
    const cat: Category = {
      ...input,
      id: generateId('cat'),
      isCustom: true,
    };
    await dbUpsertCategory(cat);
    await get().refreshAll();
    return cat;
  },

  upsertBudget: async ({ categoryId, month, limitAmount, alertThreshold = 0.8 }) => {
    const existing = get().budgets.find(
      (b) => b.categoryId === categoryId && b.month === month
    );
    const budget: Budget = {
      id: existing?.id || generateId('bdg'),
      categoryId,
      month,
      limitAmount,
      alertThreshold,
      createdAt: existing?.createdAt || new Date().toISOString(),
    };
    await dbUpsertBudget(budget);
    await get().refreshAll();
    await get().evaluateSmartAlertsNow();
  },

  deleteBudget: async (id) => {
    await dbDeleteBudget(id);
    await get().refreshAll();
  },

  addGoal: async (input) => {
    const goal: SavingsGoal = {
      ...input,
      id: generateId('goal'),
      createdAt: new Date().toISOString(),
    };
    await dbUpsertGoal(goal);
    await get().refreshAll();
  },

  contributeToGoal: async (goalId, amount, sourceAccountId) => {
    const goal = get().goals.find((g) => g.id === goalId);
    if (!goal || amount <= 0) return;

    const updatedGoal: SavingsGoal = {
      ...goal,
      savedAmount: Math.round((goal.savedAmount + amount) * 100) / 100,
    };
    await dbUpsertGoal(updatedGoal);

    if (sourceAccountId) {
      await dbInsertTransaction({
        type: 'expense',
        amount,
        categoryId: 'cat_investment',
        accountId: sourceAccountId,
        toAccountId: null,
        title: `Goal: ${goal.name}`,
        note: 'Savings goal contribution',
        receiptUri: null,
        date: getTodayISO(),
        recurringId: null,
      });
    }
    await get().refreshAll();
    await get().evaluateSmartAlertsNow();
  },

  deleteGoal: async (id) => {
    await dbDeleteGoal(id);
    await get().refreshAll();
  },

  addRecurringRule: async (input) => {
    const id = generateId('rec');
    let notificationId: string | null = null;
    if (input.reminderEnabled && input.isActive) {
      notificationId = await scheduleDueDateReminder({
        title: `Upcoming Bill: ${input.title}`,
        body: `Amount ${get().settings.currencySymbol}${input.amount} is due today.`,
        dueDateISO: input.nextDueDate,
        kind: 'recurring_bill',
        refId: id,
      });
    }
    const rule: RecurringRule = {
      ...input,
      id,
      notificationId,
      lastProcessedDate: null,
      createdAt: new Date().toISOString(),
    };
    await dbUpsertRecurringRule(rule);
    await get().refreshAll();
  },

  toggleRecurringRule: async (id) => {
    const rule = get().recurringRules.find((r) => r.id === id);
    if (!rule) return;
    const nextActive = !rule.isActive;
    if (!nextActive && rule.notificationId) {
      await cancelScheduledById(rule.notificationId);
    }
    await dbUpsertRecurringRule({
      ...rule,
      isActive: nextActive,
      notificationId: nextActive ? rule.notificationId : null,
    });
    await get().refreshAll();
  },

  runRecurringRuleNow: async (id) => {
    const rule = get().recurringRules.find((r) => r.id === id);
    if (!rule) return;
    const today = getTodayISO();
    await dbInsertTransaction({
      type: rule.type,
      amount: rule.amount,
      categoryId: rule.categoryId,
      accountId: rule.accountId,
      toAccountId: null,
      title: rule.title,
      note: `Recurring (${rule.frequency})`,
      receiptUri: null,
      date: today,
      recurringId: rule.id,
    });
    const nextDue = addFrequencyToDate(rule.nextDueDate, rule.frequency);
    await dbUpsertRecurringRule({
      ...rule,
      nextDueDate: nextDue,
      lastProcessedDate: today,
    });
    await get().refreshAll();
  },

  deleteRecurringRule: async (id) => {
    const rule = get().recurringRules.find((r) => r.id === id);
    if (rule?.notificationId) {
      await cancelScheduledById(rule.notificationId);
    }
    await dbDeleteRecurringRule(id);
    await get().refreshAll();
  },

  addLoan: async (input) => {
    const id = generateId('loan');
    const emiAmount = calculateEMI(
      input.principalAmount,
      input.annualInterestRate,
      input.tenureMonths
    );
    let notificationId: string | null = null;
    if (input.reminderEnabled) {
      const now = new Date();
      const target = new Date(now.getFullYear(), now.getMonth(), Math.min(28, input.dueDay));
      if (target.getTime() < now.getTime()) {
        target.setMonth(target.getMonth() + 1);
      }
      const dueISO = `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(
        2,
        '0'
      )}-${String(target.getDate()).padStart(2, '0')}`;
      notificationId = await scheduleDueDateReminder({
        title: `EMI Due: ${input.name}`,
        body: `EMI of ${get().settings.currencySymbol}${emiAmount} for ${input.lender} is due.`,
        dueDateISO: dueISO,
        kind: 'loan_emi',
        refId: id,
      });
    }

    const loan: Loan = {
      id,
      name: input.name,
      lender: input.lender,
      principalAmount: input.principalAmount,
      annualInterestRate: input.annualInterestRate,
      tenureMonths: input.tenureMonths,
      emiAmount,
      startDate: input.startDate,
      dueDay: input.dueDay,
      paidMonths: 0,
      remainingPrincipal: input.principalAmount,
      accountId: input.accountId,
      reminderEnabled: input.reminderEnabled,
      notificationId,
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    await dbUpsertLoan(loan);
    await get().refreshAll();
  },

  payLoanEmi: async (loanId, paymentDate = getTodayISO()) => {
    const loan = get().loans.find((l) => l.id === loanId);
    if (!loan || loan.status === 'closed') return;

    const split = calculateEmiSplit(
      loan.remainingPrincipal,
      loan.annualInterestRate,
      loan.emiAmount
    );
    const actualAmount = Math.round((split.principalPart + split.interestPart) * 100) / 100;
    const nowIso = new Date().toISOString();
    const txnId = generateId('txn');

    const txnItem: Transaction = {
      id: txnId,
      type: 'expense',
      amount: actualAmount,
      categoryId: 'cat_emi',
      accountId: loan.accountId,
      toAccountId: null,
      title: `EMI: ${loan.name}`,
      note: `Principal ${split.principalPart.toFixed(0)} + Interest ${split.interestPart.toFixed(0)}`,
      receiptUri: null,
      date: paymentDate,
      timestamp: `${paymentDate}T${nowIso.slice(11)}`,
      recurringId: null,
      createdAt: nowIso,
    };

    const payment: LoanPayment = {
      id: generateId('lp'),
      loanId: loan.id,
      amount: actualAmount,
      principalPart: split.principalPart,
      interestPart: split.interestPart,
      paymentDate,
      transactionId: txnId,
      createdAt: nowIso,
    };

    const nextPaidMonths = loan.paidMonths + 1;
    const isClosed = split.newRemaining <= 0.5 || nextPaidMonths >= loan.tenureMonths;
    const updatedLoan: Loan = {
      ...loan,
      paidMonths: nextPaidMonths,
      remainingPrincipal: isClosed ? 0 : split.newRemaining,
      status: isClosed ? 'closed' : 'active',
    };

    await dbRecordLoanPayment(updatedLoan, payment, txnItem);
    await get().refreshAll();
  },

  deleteLoan: async (id) => {
    const loan = get().loans.find((l) => l.id === id);
    if (loan?.notificationId) {
      await cancelScheduledById(loan.notificationId);
    }
    await dbDeleteLoan(id);
    await get().refreshAll();
  },

  setThemeMode: async (mode) => {
    await dbSetSetting('theme_mode', mode);
    set((s) => ({ settings: { ...s.settings, themeMode: mode } }));
  },

  setCurrencySymbol: async (symbol) => {
    await dbSetSetting('currency_symbol', symbol);
    set((s) => ({ settings: { ...s.settings, currencySymbol: symbol } }));
  },

  setDailyReminder: async (enabled, hour = 20, minute = 30) => {
    if (enabled) {
      const res = await scheduleDailyExpenseReminder(hour, minute);
      if (!res.ok) {
        return res;
      }
      await dbSetSetting('daily_reminder_enabled', '1');
      await dbSetSetting('daily_reminder_hour', String(hour));
      await dbSetSetting('daily_reminder_minute', String(minute));
      set((s) => ({
        settings: {
          ...s.settings,
          dailyReminderEnabled: true,
          dailyReminderHour: hour,
          dailyReminderMinute: minute,
        },
      }));
      return { ok: true };
    } else {
      await cancelDailyExpenseReminder();
      await dbSetSetting('daily_reminder_enabled', '0');
      set((s) => ({
        settings: { ...s.settings, dailyReminderEnabled: false },
      }));
      return { ok: true };
    }
  },

  setBudgetAlertsEnabled: async (enabled) => {
    await dbSetSetting('budget_alerts_enabled', enabled ? '1' : '0');
    set((s) => ({ settings: { ...s.settings, budgetAlertsEnabled: enabled } }));
  },

  enablePin: async (pin) => {
    await savePinCode(pin);
    set((s) => ({ settings: { ...s.settings, pinEnabled: true } }));
  },

  disablePin: async () => {
    await clearPinCode();
    set((s) => ({
      isLocked: false,
      settings: { ...s.settings, pinEnabled: false, biometricEnabled: false },
    }));
  },

  setBiometricEnabled: async (enabled) => {
    await dbSetSetting('biometric_enabled', enabled ? '1' : '0');
    set((s) => ({ settings: { ...s.settings, biometricEnabled: enabled } }));
  },

  getBackupData: () => {
    const s = get();
    return {
      accounts: s.accounts,
      categories: s.categories,
      transactions: s.transactions,
      budgets: s.budgets,
      goals: s.goals,
      recurringRules: s.recurringRules,
      loans: s.loans,
      loanPayments: s.loanPayments,
      settings: {
        themeMode: s.settings.themeMode,
        currencySymbol: s.settings.currencySymbol,
        budgetAlertsEnabled: s.settings.budgetAlertsEnabled,
      },
    };
  },

  restoreFromBackup: async (payload) => {
    await dbRestoreBackup(payload);
    await get().refreshAll();
  },

  loadDemoData: async () => {
    const db = await getDb();
    await insertDemoDataset(db);
    await get().refreshAll();
  },

  resetToBlank: async () => {
    await clearAllDataToBlank();
    await get().refreshAll();
  },

  refreshSmsState: async () => {
    const [smsLoaded, smsPermStatus] = await Promise.all([
      dbLoadSmsState(),
      getNativeSmsPermissionStatus(),
    ]);
    set({ ...smsLoaded, smsPermissionStatus: smsPermStatus });
  },

  enableSmsDetection: async ({ importPeriod, customStartDate = null, customEndDate = null }) => {
    const permStatus = await requestNativeSmsPermissions();
    set({ smsPermissionStatus: permStatus });

    if (!permStatus.nativeModuleAvailable) {
      return {
        ok: false,
        error:
          permStatus.reason ||
          'Automatic Android SMS reading requires a custom development build or APK. Use Manual SMS Import in Expo Go.',
      };
    }

    if (!permStatus.readSmsGranted) {
      return {
        ok: false,
        error: 'SMS permission was denied. Enable SMS permission in Android App Settings or use Import Bank SMS Manually.',
      };
    }

    await setNativeSmsEnabledFlag(true);
    const updatedSettings = await dbUpdateSmsSettings({
      enabled: true,
      importPeriod,
      customStartDate,
      customEndDate,
      lastScanStatus: importPeriod === 'new_only' ? 'Listening for new bank SMS' : 'Scanning...',
    });
    set({ smsSettings: updatedSettings });

    if (importPeriod !== 'new_only') {
      const s = get();
      const scanRes = await scanHistoricalAndroidSms({
        period: importPeriod,
        customStartDate,
        customEndDate,
        categories: s.categories,
        accounts: s.accounts,
        rules: s.merchantCategoryRules,
      });
      await get().refreshSmsState();
      return scanRes;
    }

    await get().refreshSmsState();
    return {
      ok: true,
      summary: { scannedCount: 0, detectedCount: 0, duplicateCount: 0, ignoredCount: 0 },
    };
  },

  disableSmsDetection: async (clearPending = false) => {
    await setNativeSmsEnabledFlag(false);
    await dbUpdateSmsSettings({
      enabled: false,
      lastScanStatus: 'Disabled by user',
    });
    if (clearPending) {
      await dbClearSmsProcessingData();
    }
    await get().refreshSmsState();
  },

  updateSmsImportPeriod: async (importPeriod, customStartDate = null, customEndDate = null) => {
    const updated = await dbUpdateSmsSettings({
      importPeriod,
      customStartDate,
      customEndDate,
    });
    set({ smsSettings: updated });
  },

  scanHistoricalSmsNow: async () => {
    const s = get();
    if (!s.smsSettings.enabled) {
      return { ok: false, error: 'Enable Smart Bank SMS Detection first.' };
    }
    const scanRes = await scanHistoricalAndroidSms({
      period: s.smsSettings.importPeriod === 'new_only' ? '7d' : s.smsSettings.importPeriod,
      customStartDate: s.smsSettings.customStartDate,
      customEndDate: s.smsSettings.customEndDate,
      categories: s.categories,
      accounts: s.accounts,
      rules: s.merchantCategoryRules,
    });
    await get().refreshSmsState();
    return scanRes;
  },

  handleIncomingNativeSms: async (msg) => {
    const s = get();
    if (!s.smsSettings.enabled) return;
    await processSmsBatchLocally([msg], 'Bank SMS', {
      categories: s.categories,
      accounts: s.accounts,
      rules: s.merchantCategoryRules,
    });
    await dbUpdateSmsSettings({
      lastScanAt: new Date().toISOString(),
      lastScanStatus: 'Processed incoming bank SMS',
    });
    await get().refreshSmsState();
    await get().evaluateSmartAlertsNow();
  },

  importManualSms: async (senderId, body) => {
    const s = get();
    const res = await importBankSmsManually({
      senderId,
      body,
      categories: s.categories,
      accounts: s.accounts,
      rules: s.merchantCategoryRules,
    });
    await get().refreshSmsState();
    await get().evaluateSmartAlertsNow();
    return res;
  },

  updateDetectedItem: async (item, userChangedCategory = false) => {
    await dbUpdateDetectedTransaction(item);
    if (userChangedCategory) {
      await dbLearnMerchantCategoryRule(item.merchant, item.suggestedCategoryId, true);
    }
    await get().refreshSmsState();
  },

  confirmDetectedTransaction: async (id) => {
    const s = get();
    const item = s.detectedTransactions.find((d) => d.id === id);
    if (!item) return { ok: false, error: 'Detected transaction not found.' };
    if (item.amount <= 0) {
      return { ok: false, error: 'Enter an amount greater than 0 before confirming.' };
    }

    const accountId =
      item.suggestedAccountId ||
      s.accounts.find((a) => a.isDefault)?.id ||
      s.accounts[0]?.id;
    if (!accountId) {
      return { ok: false, error: 'Create at least one account before confirming.' };
    }

    const isDup = await dbCheckTransactionDuplicateForConfirm({
      amount: item.amount,
      date: item.transactionDate,
      title: item.merchant,
    });
    if (isDup && item.referenceNumber) {
      // Allow user confirmation only if distinct; mark duplicate safely if identical ref already exists
    }

    const isRefund = item.classification === 'refund';
    const txnType =
      item.classification === 'transfer'
        ? 'transfer'
        : item.classification === 'income' || isRefund
        ? 'income'
        : 'expense';

    const toAccountId =
      txnType === 'transfer'
        ? s.accounts.find((a) => a.id !== accountId)?.id || null
        : null;

    const inserted = await dbInsertTransaction({
      type: txnType,
      amount: item.amount,
      categoryId:
        txnType === 'transfer' ? 'cat_transfer' : item.suggestedCategoryId || 'cat_other',
      accountId,
      toAccountId,
      title: item.merchant,
      note: item.notes,
      receiptUri: null,
      date: item.transactionDate,
      recurringId: null,
      isRefund,
    });

    await dbMarkDetectedStatus(item.id, 'confirmed', inserted.id);
    await dbLearnMerchantCategoryRule(item.merchant, item.suggestedCategoryId, false);
    await get().refreshAll();
    await get().evaluateSmartAlertsNow();
    return { ok: true };
  },

  ignoreDetectedTransaction: async (id) => {
    await dbMarkDetectedStatus(id, 'ignored');
    await get().refreshSmsState();
  },

  deleteDetectedTransaction: async (id) => {
    await dbMarkDetectedStatus(id, 'deleted');
    await get().refreshSmsState();
  },

  refreshReminderSystem: async () => {
    const [remLoaded, notifPerm] = await Promise.all([
      dbLoadReminderSystemState(),
      checkNotificationPermissionStatus(),
    ]);
    set({ ...remLoaded, notificationPermission: notifPerm });
  },

  saveReminder: async (input) => {
    const nowIso = new Date().toISOString();
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const existing = input.id ? get().reminders.find((r) => r.id === input.id) : undefined;

    const reminder: SmartReminder = {
      ...input,
      id: existing?.id || generateId('rem'),
      timezone: tz,
      scheduledIds: existing?.scheduledIds || [],
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    await dbUpsertReminder(reminder);
    await get().refreshReminderSystem();
    await get().reconcileRemindersNow();
    return { ok: true, reminder };
  },

  toggleReminderEnabled: async (id) => {
    const rem = get().reminders.find((r) => r.id === id);
    if (!rem) return;
    await dbUpsertReminder({
      ...rem,
      enabled: !rem.enabled,
      updatedAt: new Date().toISOString(),
    });
    await get().refreshReminderSystem();
    await get().reconcileRemindersNow();
  },

  completeReminder: async (id, asPaid = false, logAsExpense = false) => {
    const s = get();
    const rem = s.reminders.find((r) => r.id === id);
    if (!rem) return;
    const nowIso = new Date().toISOString();

    if (logAsExpense && rem.amount && rem.amount > 0) {
      const accountId = s.accounts.find((a) => a.isDefault)?.id || s.accounts[0]?.id;
      if (accountId) {
        await dbInsertTransaction({
          type: 'expense',
          amount: rem.amount,
          categoryId: rem.categoryId || 'cat_utilities',
          accountId,
          toAccountId: null,
          title: rem.title,
          note: 'Paid via Smart Reminder',
          receiptUri: null,
          date: getTodayISO(),
          recurringId: null,
        });
      }
    }

    if (rem.repeatType === 'none') {
      await dbUpsertReminder({
        ...rem,
        status: asPaid ? 'paid' : 'completed',
        enabled: false,
        snoozedUntil: null,
        completedAt: nowIso,
        scheduledIds: [],
        updatedAt: nowIso,
      });
    } else {
      const nextDueDate = advanceDateByRepeat(
        rem.dueDate,
        rem.repeatType,
        rem.repeatInterval,
        rem.weekdays
      );
      await dbUpsertReminder({
        ...rem,
        dueDate: nextDueDate,
        status: 'active',
        snoozedUntil: null,
        completedAt: nowIso,
        lastTriggeredAt: nowIso,
        updatedAt: nowIso,
      });
    }

    await dbInsertNotificationLogIfNew({
      eventKey: `rem_done_${rem.id}_${nowIso}`,
      reminderId: rem.id,
      alertType: rem.kind === 'bill' ? 'bill' : 'reminder',
      title: `${rem.title} (${asPaid ? 'Marked Paid' : 'Completed'})`,
      body:
        rem.repeatType === 'none'
          ? 'One-time reminder completed.'
          : 'Completed for current cycle; scheduled for next cycle.',
      amount: rem.amount,
      categoryId: rem.categoryId,
      priority: rem.priority,
      targetRoute: rem.linkedRoute || '/notifications',
      status: asPaid ? 'paid' : 'completed',
      scheduledFor: `${rem.dueDate} ${rem.dueTime}`,
      deliveredAt: nowIso,
      actionTakenAt: nowIso,
    });

    await get().refreshAll();
    await get().reconcileRemindersNow();
  },

  snoozeReminder: async (id, preset) => {
    const rem = get().reminders.find((r) => r.id === id);
    if (!rem) return;
    const now = new Date();
    const target = computeSnoozeTargetDate(preset, now);
    const nowIso = now.toISOString();

    await dbUpsertReminder({
      ...rem,
      status: 'snoozed',
      enabled: true,
      snoozedUntil: target.toISOString(),
      updatedAt: nowIso,
    });

    await dbInsertNotificationLogIfNew({
      eventKey: `rem_snooze_${rem.id}_${nowIso}`,
      reminderId: rem.id,
      alertType: rem.kind === 'bill' ? 'bill' : 'reminder',
      title: `Snoozed: ${rem.title}`,
      body: `Snoozed until ${target.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`,
      amount: rem.amount,
      categoryId: rem.categoryId,
      priority: rem.priority,
      targetRoute: rem.linkedRoute || '/notifications',
      status: 'snoozed',
      scheduledFor: target.toISOString(),
      deliveredAt: nowIso,
      actionTakenAt: nowIso,
    });

    await get().refreshReminderSystem();
    await get().reconcileRemindersNow();
  },

  dismissReminder: async (id) => {
    const rem = get().reminders.find((r) => r.id === id);
    if (!rem) return;
    const nowIso = new Date().toISOString();
    await dbUpsertReminder({
      ...rem,
      status: 'dismissed',
      enabled: false,
      snoozedUntil: null,
      scheduledIds: [],
      updatedAt: nowIso,
    });
    await get().refreshReminderSystem();
    await get().reconcileRemindersNow();
  },

  deleteReminder: async (id) => {
    await dbDeleteReminder(id);
    await get().refreshReminderSystem();
    await get().reconcileRemindersNow();
  },

  reconcileRemindersNow: async () => {
    const s = get();
    const scheduledMap = await reconcileAllSmartNotifications({
      reminders: s.reminders,
      prefs: s.notificationPrefs,
      currencySymbol: s.settings.currencySymbol,
    });

    for (const rem of s.reminders) {
      const newIds = scheduledMap[rem.id] || [];
      if (JSON.stringify(newIds) !== JSON.stringify(rem.scheduledIds)) {
        await dbUpsertReminder({ ...rem, scheduledIds: newIds });
      }
    }
    await get().refreshReminderSystem();
  },

  evaluateSmartAlertsNow: async () => {
    const s = get();
    const alerts = evaluateFinancialSmartAlerts({
      transactions: s.transactions,
      budgets: s.budgets,
      categories: s.categories,
      goals: s.goals,
      recurringRules: s.recurringRules,
      detectedTransactions: s.detectedTransactions,
      prefs: s.notificationPrefs,
      currencySymbol: s.settings.currencySymbol,
    });

    let insertedAny = false;
    const nowIso = new Date().toISOString();
    for (const a of alerts) {
      const inserted = await dbInsertNotificationLogIfNew({
        eventKey: a.eventKey,
        reminderId: null,
        alertType: a.alertType,
        title: a.title,
        body: a.body,
        amount: a.amount,
        categoryId: a.categoryId,
        priority: a.priority,
        targetRoute: a.targetRoute,
        status: 'unread',
        scheduledFor: null,
        deliveredAt: nowIso,
        actionTakenAt: null,
      });
      if (inserted) {
        insertedAny = true;
        await deliverSmartAlertNotification({
          title: a.title,
          body: a.body,
          priority: a.priority,
          targetRoute: a.targetRoute,
          logId: inserted.id,
          prefs: s.notificationPrefs,
        });
      }
    }

    if (insertedAny) {
      await get().refreshReminderSystem();
    }
  },

  markNotificationLogStatus: async (id, status) => {
    await dbUpdateNotificationLogStatus(id, status);
    await get().refreshReminderSystem();
  },

  markAllNotificationLogsRead: async () => {
    await dbMarkAllNotificationLogsRead();
    await get().refreshReminderSystem();
  },

  clearNotificationHistory: async () => {
    await dbClearNotificationHistory();
    await get().refreshReminderSystem();
  },

  updateNotificationPrefs: async (patch) => {
    const next = await dbUpdateNotificationPreferences(patch);
    setNotificationDndState(next.dndEnabled);
    set({ notificationPrefs: next });
    await get().reconcileRemindersNow();
  },

  requestAndRestoreNotificationPermissions: async () => {
    const res = await ensureNotificationPermissions();
    const perm = await checkNotificationPermissionStatus();
    set({ notificationPermission: perm });
    if (res.granted) {
      await get().reconcileRemindersNow();
      if (get().settings.dailyReminderEnabled) {
        await scheduleDailyExpenseReminder(
          get().settings.dailyReminderHour,
          get().settings.dailyReminderMinute
        );
      }
    }
    return res;
  },
}));
