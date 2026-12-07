import { Category } from '@/types/finance';

export const SCHEMA_VERSION = 1;

export const CREATE_TABLES_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  balance REAL NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT '₹',
  color TEXT NOT NULL,
  icon TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  icon TEXT NOT NULL,
  color TEXT NOT NULL,
  is_custom INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  amount REAL NOT NULL,
  category_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  to_account_id TEXT,
  title TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  receipt_uri TEXT,
  date TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  recurring_id TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_account ON transactions(account_id);
CREATE INDEX IF NOT EXISTS idx_transactions_category ON transactions(category_id);

CREATE TABLE IF NOT EXISTS budgets (
  id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL,
  month TEXT NOT NULL,
  limit_amount REAL NOT NULL,
  alert_threshold REAL NOT NULL DEFAULT 0.8,
  created_at TEXT NOT NULL,
  UNIQUE(category_id, month)
);

CREATE TABLE IF NOT EXISTS goals (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  target_amount REAL NOT NULL,
  saved_amount REAL NOT NULL DEFAULT 0,
  deadline TEXT NOT NULL,
  icon TEXT NOT NULL,
  color TEXT NOT NULL,
  account_id TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS recurring_rules (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  type TEXT NOT NULL,
  amount REAL NOT NULL,
  category_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  frequency TEXT NOT NULL,
  next_due_date TEXT NOT NULL,
  auto_post INTEGER NOT NULL DEFAULT 1,
  reminder_enabled INTEGER NOT NULL DEFAULT 1,
  notification_id TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  last_processed_date TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS loans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  lender TEXT NOT NULL,
  principal_amount REAL NOT NULL,
  annual_interest_rate REAL NOT NULL,
  tenure_months INTEGER NOT NULL,
  emi_amount REAL NOT NULL,
  start_date TEXT NOT NULL,
  due_day INTEGER NOT NULL,
  paid_months INTEGER NOT NULL DEFAULT 0,
  remaining_principal REAL NOT NULL,
  account_id TEXT NOT NULL,
  reminder_enabled INTEGER NOT NULL DEFAULT 1,
  notification_id TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS loan_payments (
  id TEXT PRIMARY KEY,
  loan_id TEXT NOT NULL,
  amount REAL NOT NULL,
  principal_part REAL NOT NULL,
  interest_part REAL NOT NULL,
  payment_date TEXT NOT NULL,
  transaction_id TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat_food', name: 'Food & Dining', type: 'expense', icon: 'restaurant', color: '#F97316', isCustom: false },
  { id: 'cat_groceries', name: 'Groceries', type: 'expense', icon: 'cart', color: '#84CC16', isCustom: false },
  { id: 'cat_transport', name: 'Transport', type: 'expense', icon: 'car', color: '#06B6D4', isCustom: false },
  { id: 'cat_housing', name: 'Housing & Rent', type: 'expense', icon: 'home', color: '#6366F1', isCustom: false },
  { id: 'cat_utilities', name: 'Utilities & Bills', type: 'expense', icon: 'flash', color: '#EAB308', isCustom: false },
  { id: 'cat_shopping', name: 'Shopping', type: 'expense', icon: 'bag-handle', color: '#EC4899', isCustom: false },
  { id: 'cat_health', name: 'Health & Medical', type: 'expense', icon: 'medkit', color: '#EF4444', isCustom: false },
  { id: 'cat_entertainment', name: 'Entertainment', type: 'expense', icon: 'film', color: '#A855F7', isCustom: false },
  { id: 'cat_subscriptions', name: 'Subscriptions', type: 'expense', icon: 'repeat', color: '#14B8A6', isCustom: false },
  { id: 'cat_emi', name: 'EMI & Loans', type: 'expense', icon: 'card', color: '#F43F5E', isCustom: false },
  { id: 'cat_education', name: 'Education', type: 'expense', icon: 'school', color: '#3B82F6', isCustom: false },
  { id: 'cat_travel', name: 'Travel', type: 'expense', icon: 'airplane', color: '#0EA5E9', isCustom: false },
  { id: 'cat_salary', name: 'Salary', type: 'income', icon: 'briefcase', color: '#10B981', isCustom: false },
  { id: 'cat_freelance', name: 'Freelance', type: 'income', icon: 'laptop', color: '#059669', isCustom: false },
  { id: 'cat_investment', name: 'Investments', type: 'both', icon: 'trending-up', color: '#22C55E', isCustom: false },
  { id: 'cat_gift', name: 'Gifts & Refunds', type: 'income', icon: 'gift', color: '#34D399', isCustom: false },
  { id: 'cat_transfer', name: 'Transfer', type: 'both', icon: 'swap-horizontal', color: '#7C3AED', isCustom: false },
  { id: 'cat_other', name: 'Other', type: 'both', icon: 'ellipsis-horizontal-circle', color: '#64748B', isCustom: false },
];
