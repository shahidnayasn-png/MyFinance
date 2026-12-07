export type TransactionType = 'expense' | 'income' | 'transfer';

export type AccountType = 'cash' | 'bank' | 'credit_card' | 'wallet' | 'investment';

export type RecurringFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly';

export type ThemeMode = 'system' | 'light' | 'dark';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  balance: number;
  currency: string;
  color: string;
  icon: string;
  isDefault: boolean;
  createdAt: string;
}

export interface Category {
  id: string;
  name: string;
  type: 'expense' | 'income' | 'both';
  icon: string;
  color: string;
  isCustom: boolean;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  categoryId: string;
  accountId: string;
  toAccountId: string | null;
  title: string;
  note: string;
  receiptUri: string | null;
  date: string; // YYYY-MM-DD
  timestamp: string; // ISO datetime
  recurringId: string | null;
  createdAt: string;
}

export interface Budget {
  id: string;
  categoryId: string;
  month: string; // YYYY-MM
  limitAmount: number;
  alertThreshold: number; // e.g., 0.8
  createdAt: string;
}

export interface SavingsGoal {
  id: string;
  name: string;
  targetAmount: number;
  savedAmount: number;
  deadline: string; // YYYY-MM-DD
  icon: string;
  color: string;
  accountId: string | null;
  createdAt: string;
}

export interface RecurringRule {
  id: string;
  title: string;
  type: 'expense' | 'income';
  amount: number;
  categoryId: string;
  accountId: string;
  frequency: RecurringFrequency;
  nextDueDate: string; // YYYY-MM-DD
  autoPost: boolean;
  reminderEnabled: boolean;
  notificationId: string | null;
  isActive: boolean;
  lastProcessedDate: string | null;
  createdAt: string;
}

export interface Loan {
  id: string;
  name: string;
  lender: string;
  principalAmount: number;
  annualInterestRate: number;
  tenureMonths: number;
  emiAmount: number;
  startDate: string; // YYYY-MM-DD
  dueDay: number; // 1-28
  paidMonths: number;
  remainingPrincipal: number;
  accountId: string;
  reminderEnabled: boolean;
  notificationId: string | null;
  status: 'active' | 'closed';
  createdAt: string;
}

export interface LoanPayment {
  id: string;
  loanId: string;
  amount: number;
  principalPart: number;
  interestPart: number;
  paymentDate: string; // YYYY-MM-DD
  transactionId: string | null;
  createdAt: string;
}

export interface AppSettings {
  themeMode: ThemeMode;
  currencySymbol: string;
  pinEnabled: boolean;
  biometricEnabled: boolean;
  dailyReminderEnabled: boolean;
  dailyReminderHour: number;
  dailyReminderMinute: number;
  budgetAlertsEnabled: boolean;
  seededDemo: boolean;
}

export interface RuntimeCapabilities {
  isExpoGo: boolean;
  platform: string;
  notificationsSupported: boolean;
  remotePushSupported: boolean;
  biometricsHardware: boolean;
  biometricsEnrolled: boolean;
  biometricLabel: string;
  speechRecognitionSupported: boolean;
  speechOutputSupported: boolean;
  sharingSupported: boolean;
  filePickerSupported: boolean;
  cameraSupported: boolean;
}

export interface BackupPayload {
  app: 'MyFinance';
  schemaVersion: number;
  exportedAt: string;
  data: {
    accounts: Account[];
    categories: Category[];
    transactions: Transaction[];
    budgets: Budget[];
    goals: SavingsGoal[];
    recurringRules: RecurringRule[];
    loans: Loan[];
    loanPayments: LoanPayment[];
    settings: Partial<AppSettings>;
  };
}
