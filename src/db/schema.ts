import { Category } from '@/types/finance';

export const SCHEMA_VERSION = 3;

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
  is_refund INTEGER NOT NULL DEFAULT 0,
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
  is_refund INTEGER NOT NULL DEFAULT 0,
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
  is_refund INTEGER NOT NULL DEFAULT 0,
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
  is_refund INTEGER NOT NULL DEFAULT 0,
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
  is_refund INTEGER NOT NULL DEFAULT 0,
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
  is_refund INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sms_detection_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  enabled INTEGER NOT NULL DEFAULT 0,
  import_period TEXT NOT NULL DEFAULT 'new_only',
  custom_start_date TEXT,
  custom_end_date TEXT,
  last_scan_at TEXT,
  last_scan_status TEXT,
  auto_scan_on_open INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS detected_transactions (
  id TEXT PRIMARY KEY,
  dedup_key TEXT NOT NULL UNIQUE,
  sms_message_id TEXT,
  sender_id TEXT NOT NULL,
  reference_number TEXT,
  amount REAL NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'INR',
  classification TEXT NOT NULL,
  merchant TEXT NOT NULL,
  bank_name TEXT,
  account_suffix TEXT,
  suggested_category_id TEXT NOT NULL,
  suggested_account_id TEXT,
  transaction_date TEXT NOT NULL,
  transaction_time TEXT NOT NULL,
  detection_source TEXT NOT NULL DEFAULT 'Bank SMS',
  confidence TEXT NOT NULL DEFAULT 'medium',
  status TEXT NOT NULL DEFAULT 'pending',
  confirmed_transaction_id TEXT,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_detected_status ON detected_transactions(status, transaction_date DESC);

CREATE TABLE IF NOT EXISTS sms_processing_records (
  id TEXT PRIMARY KEY,
  dedup_key TEXT NOT NULL UNIQUE,
  sms_message_id TEXT,
  sender_id TEXT NOT NULL,
  reference_number TEXT,
  amount REAL,
  transaction_date TEXT,
  account_suffix TEXT,
  outcome TEXT NOT NULL,
  processed_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sms_proc_ref ON sms_processing_records(reference_number);

CREATE TABLE IF NOT EXISTS merchant_category_rules (
  id TEXT PRIMARY KEY,
  merchant_key TEXT NOT NULL UNIQUE,
  merchant_display TEXT NOT NULL,
  category_id TEXT NOT NULL,
  assign_count INTEGER NOT NULL DEFAULT 1,
  is_confirmed_rule INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reminders (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'custom',
  template_key TEXT,
  due_date TEXT NOT NULL,
  due_time TEXT NOT NULL,
  timezone TEXT NOT NULL,
  repeat_type TEXT NOT NULL DEFAULT 'none',
  repeat_interval INTEGER NOT NULL DEFAULT 1,
  weekdays_json TEXT NOT NULL DEFAULT '[]',
  priority TEXT NOT NULL DEFAULT 'medium',
  amount REAL,
  category_id TEXT,
  custom_category TEXT,
  sound_key TEXT NOT NULL DEFAULT 'default',
  bill_offsets_json TEXT NOT NULL DEFAULT '[0]',
  enabled INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'active',
  snoozed_until TEXT,
  completed_at TEXT,
  last_triggered_at TEXT,
  scheduled_ids_json TEXT NOT NULL DEFAULT '[]',
  linked_route TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_reminders_status_due ON reminders(status, due_date, due_time);

CREATE TABLE IF NOT EXISTS notification_logs (
  id TEXT PRIMARY KEY,
  event_key TEXT NOT NULL UNIQUE,
  reminder_id TEXT,
  alert_type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  amount REAL,
  category_id TEXT,
  priority TEXT NOT NULL DEFAULT 'medium',
  target_route TEXT,
  status TEXT NOT NULL DEFAULT 'unread',
  scheduled_for TEXT,
  delivered_at TEXT NOT NULL,
  action_taken_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notif_logs_created ON notification_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS notification_preferences (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  quiet_hours_enabled INTEGER NOT NULL DEFAULT 0,
  quiet_start TEXT NOT NULL DEFAULT '22:00',
  quiet_end TEXT NOT NULL DEFAULT '07:00',
  dnd_enabled INTEGER NOT NULL DEFAULT 0,
  default_sound TEXT NOT NULL DEFAULT 'default',
  daily_limit_alert_enabled INTEGER NOT NULL DEFAULT 1,
  daily_spending_limit REAL NOT NULL DEFAULT 3000,
  large_txn_alert_enabled INTEGER NOT NULL DEFAULT 1,
  large_txn_threshold REAL NOT NULL DEFAULT 5000,
  budget_alerts_enabled INTEGER NOT NULL DEFAULT 1,
  income_alerts_enabled INTEGER NOT NULL DEFAULT 1,
  goal_alerts_enabled INTEGER NOT NULL DEFAULT 1,
  pending_sms_alerts_enabled INTEGER NOT NULL DEFAULT 1,
  subscription_alerts_enabled INTEGER NOT NULL DEFAULT 1,
  daily_summary_enabled INTEGER NOT NULL DEFAULT 0,
  daily_summary_time TEXT NOT NULL DEFAULT '21:00',
  weekly_summary_enabled INTEGER NOT NULL DEFAULT 1,
  monthly_summary_enabled INTEGER NOT NULL DEFAULT 1,
  custom_categories_json TEXT NOT NULL DEFAULT '["Bills","Tax & Compliance","Family","Health"]',
  last_reconciled_timezone TEXT,
  updated_at TEXT NOT NULL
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
