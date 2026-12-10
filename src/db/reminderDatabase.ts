import { getDb } from '@/db/database';
import {
  NotificationLogItem,
  NotificationPreferences,
  ReminderPriority,
  ReminderRepeatType,
  ReminderSoundKey,
  ReminderStatus,
  SmartReminder,
} from '@/types/finance';
import { generateId } from '@/utils/format';

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  quietHoursEnabled: false,
  quietStart: '22:00',
  quietEnd: '07:00',
  dndEnabled: false,
  defaultSound: 'default',
  dailyLimitAlertEnabled: true,
  dailySpendingLimit: 3000,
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
  customCategories: ['Bills', 'Tax & Compliance', 'Family', 'Health'],
  lastReconciledTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  updatedAt: new Date().toISOString(),
};

function safeParseJsonArray<T>(raw: string | null | undefined, fallback: T[]): T[] {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export async function dbLoadReminderSystemState(): Promise<{
  reminders: SmartReminder[];
  notificationLogs: NotificationLogItem[];
  notificationPrefs: NotificationPreferences;
}> {
  const db = await getDb();

  const remRows = await db.getAllAsync<Record<string, any>>(
    `SELECT * FROM reminders ORDER BY due_date ASC, due_time ASC, created_at DESC`
  );
  const logRows = await db.getAllAsync<Record<string, any>>(
    `SELECT * FROM notification_logs ORDER BY delivered_at DESC, created_at DESC LIMIT 250`
  );
  const prefRow = await db.getFirstAsync<Record<string, any>>(
    `SELECT * FROM notification_preferences WHERE id = 1`
  );

  const reminders: SmartReminder[] = remRows.map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description ?? '',
    kind: r.kind || 'custom',
    templateKey: r.template_key ?? null,
    dueDate: r.due_date,
    dueTime: r.due_time,
    timezone: r.timezone || 'UTC',
    repeatType: (r.repeat_type as ReminderRepeatType) || 'none',
    repeatInterval: Number(r.repeat_interval ?? 1),
    weekdays: safeParseJsonArray<number>(r.weekdays_json, []),
    priority: (r.priority as ReminderPriority) || 'medium',
    amount: r.amount !== null && r.amount !== undefined ? Number(r.amount) : null,
    categoryId: r.category_id ?? null,
    customCategory: r.custom_category ?? null,
    soundKey: (r.sound_key as ReminderSoundKey) || 'default',
    billOffsets: safeParseJsonArray<number>(r.bill_offsets_json, [0]),
    enabled: Boolean(r.enabled),
    status: (r.status as ReminderStatus) || 'active',
    snoozedUntil: r.snoozed_until ?? null,
    completedAt: r.completed_at ?? null,
    lastTriggeredAt: r.last_triggered_at ?? null,
    scheduledIds: safeParseJsonArray<string>(r.scheduled_ids_json, []),
    linkedRoute: r.linked_route ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));

  const notificationLogs: NotificationLogItem[] = logRows.map((r) => ({
    id: r.id,
    eventKey: r.event_key,
    reminderId: r.reminder_id ?? null,
    alertType: r.alert_type,
    title: r.title,
    body: r.body,
    amount: r.amount !== null && r.amount !== undefined ? Number(r.amount) : null,
    categoryId: r.category_id ?? null,
    priority: (r.priority as ReminderPriority) || 'medium',
    targetRoute: r.target_route ?? null,
    status: r.status || 'unread',
    scheduledFor: r.scheduled_for ?? null,
    deliveredAt: r.delivered_at,
    actionTakenAt: r.action_taken_at ?? null,
    createdAt: r.created_at,
  }));

  const notificationPrefs: NotificationPreferences = prefRow
    ? {
        quietHoursEnabled: Boolean(prefRow.quiet_hours_enabled),
        quietStart: prefRow.quiet_start || '22:00',
        quietEnd: prefRow.quiet_end || '07:00',
        dndEnabled: Boolean(prefRow.dnd_enabled),
        defaultSound: (prefRow.default_sound as ReminderSoundKey) || 'default',
        dailyLimitAlertEnabled: prefRow.daily_limit_alert_enabled !== 0,
        dailySpendingLimit: Number(prefRow.daily_spending_limit ?? 3000),
        largeTxnAlertEnabled: prefRow.large_txn_alert_enabled !== 0,
        largeTxnThreshold: Number(prefRow.large_txn_threshold ?? 5000),
        budgetAlertsEnabled: prefRow.budget_alerts_enabled !== 0,
        incomeAlertsEnabled: prefRow.income_alerts_enabled !== 0,
        goalAlertsEnabled: prefRow.goal_alerts_enabled !== 0,
        pendingSmsAlertsEnabled: prefRow.pending_sms_alerts_enabled !== 0,
        subscriptionAlertsEnabled: prefRow.subscription_alerts_enabled !== 0,
        dailySummaryEnabled: Boolean(prefRow.daily_summary_enabled),
        dailySummaryTime: prefRow.daily_summary_time || '21:00',
        weeklySummaryEnabled: prefRow.weekly_summary_enabled !== 0,
        monthlySummaryEnabled: prefRow.monthly_summary_enabled !== 0,
        customCategories: safeParseJsonArray<string>(
          prefRow.custom_categories_json,
          DEFAULT_NOTIFICATION_PREFS.customCategories
        ),
        lastReconciledTimezone: prefRow.last_reconciled_timezone ?? null,
        updatedAt: prefRow.updated_at,
      }
    : DEFAULT_NOTIFICATION_PREFS;

  return { reminders, notificationLogs, notificationPrefs };
}

export async function dbUpsertReminder(reminder: SmartReminder): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO reminders (
       id, title, description, kind, template_key, due_date, due_time, timezone,
       repeat_type, repeat_interval, weekdays_json, priority, amount, category_id,
       custom_category, sound_key, bill_offsets_json, enabled, status, snoozed_until,
       completed_at, last_triggered_at, scheduled_ids_json, linked_route, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       title = excluded.title,
       description = excluded.description,
       kind = excluded.kind,
       template_key = excluded.template_key,
       due_date = excluded.due_date,
       due_time = excluded.due_time,
       timezone = excluded.timezone,
       repeat_type = excluded.repeat_type,
       repeat_interval = excluded.repeat_interval,
       weekdays_json = excluded.weekdays_json,
       priority = excluded.priority,
       amount = excluded.amount,
       category_id = excluded.category_id,
       custom_category = excluded.custom_category,
       sound_key = excluded.sound_key,
       bill_offsets_json = excluded.bill_offsets_json,
       enabled = excluded.enabled,
       status = excluded.status,
       snoozed_until = excluded.snoozed_until,
       completed_at = excluded.completed_at,
       last_triggered_at = excluded.last_triggered_at,
       scheduled_ids_json = excluded.scheduled_ids_json,
       linked_route = excluded.linked_route,
       updated_at = excluded.updated_at`,
    [
      reminder.id,
      reminder.title,
      reminder.description,
      reminder.kind,
      reminder.templateKey,
      reminder.dueDate,
      reminder.dueTime,
      reminder.timezone,
      reminder.repeatType,
      reminder.repeatInterval,
      JSON.stringify(reminder.weekdays),
      reminder.priority,
      reminder.amount,
      reminder.categoryId,
      reminder.customCategory,
      reminder.soundKey,
      JSON.stringify(reminder.billOffsets),
      reminder.enabled ? 1 : 0,
      reminder.status,
      reminder.snoozedUntil,
      reminder.completedAt,
      reminder.lastTriggeredAt,
      JSON.stringify(reminder.scheduledIds),
      reminder.linkedRoute,
      reminder.createdAt,
      reminder.updatedAt,
    ]
  );
}

export async function dbDeleteReminder(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(`DELETE FROM reminders WHERE id = ?`, [id]);
}

export async function dbInsertNotificationLogIfNew(
  item: Omit<NotificationLogItem, 'id' | 'createdAt'>
): Promise<NotificationLogItem | null> {
  const db = await getDb();
  const existing = await db.getFirstAsync<{ id: string }>(
    `SELECT id FROM notification_logs WHERE event_key = ?`,
    [item.eventKey]
  );
  if (existing) return null;

  const nowIso = new Date().toISOString();
  const full: NotificationLogItem = {
    ...item,
    id: generateId('nlog'),
    createdAt: nowIso,
  };

  await db.runAsync(
    `INSERT INTO notification_logs (
       id, event_key, reminder_id, alert_type, title, body, amount, category_id,
       priority, target_route, status, scheduled_for, delivered_at, action_taken_at, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      full.id,
      full.eventKey,
      full.reminderId,
      full.alertType,
      full.title,
      full.body,
      full.amount,
      full.categoryId,
      full.priority,
      full.targetRoute,
      full.status,
      full.scheduledFor,
      full.deliveredAt,
      full.actionTakenAt,
      full.createdAt,
    ]
  );
  return full;
}

export async function dbUpdateNotificationLogStatus(
  id: string,
  status: NotificationLogItem['status']
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE notification_logs SET status = ?, action_taken_at = ? WHERE id = ?`,
    [status, new Date().toISOString(), id]
  );
}

export async function dbMarkAllNotificationLogsRead(): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE notification_logs SET status = 'read' WHERE status = 'unread'`
  );
}

export async function dbClearNotificationHistory(): Promise<void> {
  const db = await getDb();
  await db.runAsync(`DELETE FROM notification_logs`);
}

export async function dbUpdateNotificationPreferences(
  patch: Partial<NotificationPreferences>
): Promise<NotificationPreferences> {
  const db = await getDb();
  const { notificationPrefs } = await dbLoadReminderSystemState();
  const next: NotificationPreferences = {
    ...notificationPrefs,
    ...patch,
    updatedAt: new Date().toISOString(),
  };

  await db.runAsync(
    `INSERT INTO notification_preferences (
       id, quiet_hours_enabled, quiet_start, quiet_end, dnd_enabled, default_sound,
       daily_limit_alert_enabled, daily_spending_limit, large_txn_alert_enabled,
       large_txn_threshold, budget_alerts_enabled, income_alerts_enabled, goal_alerts_enabled,
       pending_sms_alerts_enabled, subscription_alerts_enabled, daily_summary_enabled,
       daily_summary_time, weekly_summary_enabled, monthly_summary_enabled,
       custom_categories_json, last_reconciled_timezone, updated_at
     ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       quiet_hours_enabled = excluded.quiet_hours_enabled,
       quiet_start = excluded.quiet_start,
       quiet_end = excluded.quiet_end,
       dnd_enabled = excluded.dnd_enabled,
       default_sound = excluded.default_sound,
       daily_limit_alert_enabled = excluded.daily_limit_alert_enabled,
       daily_spending_limit = excluded.daily_spending_limit,
       large_txn_alert_enabled = excluded.large_txn_alert_enabled,
       large_txn_threshold = excluded.large_txn_threshold,
       budget_alerts_enabled = excluded.budget_alerts_enabled,
       income_alerts_enabled = excluded.income_alerts_enabled,
       goal_alerts_enabled = excluded.goal_alerts_enabled,
       pending_sms_alerts_enabled = excluded.pending_sms_alerts_enabled,
       subscription_alerts_enabled = excluded.subscription_alerts_enabled,
       daily_summary_enabled = excluded.daily_summary_enabled,
       daily_summary_time = excluded.daily_summary_time,
       weekly_summary_enabled = excluded.weekly_summary_enabled,
       monthly_summary_enabled = excluded.monthly_summary_enabled,
       custom_categories_json = excluded.custom_categories_json,
       last_reconciled_timezone = excluded.last_reconciled_timezone,
       updated_at = excluded.updated_at`,
    [
      next.quietHoursEnabled ? 1 : 0,
      next.quietStart,
      next.quietEnd,
      next.dndEnabled ? 1 : 0,
      next.defaultSound,
      next.dailyLimitAlertEnabled ? 1 : 0,
      next.dailySpendingLimit,
      next.largeTxnAlertEnabled ? 1 : 0,
      next.largeTxnThreshold,
      next.budgetAlertsEnabled ? 1 : 0,
      next.incomeAlertsEnabled ? 1 : 0,
      next.goalAlertsEnabled ? 1 : 0,
      next.pendingSmsAlertsEnabled ? 1 : 0,
      next.subscriptionAlertsEnabled ? 1 : 0,
      next.dailySummaryEnabled ? 1 : 0,
      next.dailySummaryTime,
      next.weeklySummaryEnabled ? 1 : 0,
      next.monthlySummaryEnabled ? 1 : 0,
      JSON.stringify(next.customCategories),
      next.lastReconciledTimezone,
      next.updatedAt,
    ]
  );

  return next;
}
