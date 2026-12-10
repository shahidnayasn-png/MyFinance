import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import {
  computeUpcomingTriggersForReminder,
  parseTimeHHMM,
} from '@/services/reminderEngine';
import {
  NotificationPreferences,
  ReminderPriority,
  ReminderSoundKey,
  SmartReminder,
} from '@/types/finance';

export const CHANNEL_DEFAULT = 'myfinance_reminders';
export const CHANNEL_HIGH = 'myfinance_reminders_high';
export const CHANNEL_GENTLE = 'myfinance_reminders_gentle';
export const CHANNEL_SILENT = 'myfinance_reminders_silent';

export const CATEGORY_BILL = 'myfinance_bill';
export const CATEGORY_REMINDER = 'myfinance_reminder';
export const CATEGORY_ALERT = 'myfinance_alert';

export const ACTION_MARK_COMPLETED = 'mark_completed';
export const ACTION_MARK_PAID = 'mark_paid';
export const ACTION_SNOOZE_5M = 'snooze_5m';
export const ACTION_SNOOZE_15M = 'snooze_15m';
export const ACTION_SNOOZE_1H = 'snooze_1h';
export const ACTION_SNOOZE_TOMORROW = 'snooze_tomorrow';
export const ACTION_DISMISS = 'dismiss';
export const ACTION_OPEN = 'open_screen';

let handlerConfigured = false;
let categoriesRegistered = false;
let currentDndFlag = false;

export function setNotificationDndState(dnd: boolean) {
  currentDndFlag = dnd;
}

export function configureNotificationsSafely() {
  if (Platform.OS === 'web' || handlerConfigured) return;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: !currentDndFlag,
        shouldShowList: true,
        shouldPlaySound: !currentDndFlag,
        shouldSetBadge: false,
      }),
    });
    handlerConfigured = true;
  } catch {
    // Graceful no-op if unavailable in runtime
  }
}

export async function ensureNotificationChannelsAndCategories(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_DEFAULT, {
        name: 'MyFinance Reminders',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 200, 150, 200],
        sound: 'default',
      });
      await Notifications.setNotificationChannelAsync(CHANNEL_HIGH, {
        name: 'MyFinance Urgent Bills & Alerts',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 350, 150, 350],
        sound: 'default',
        bypassDnd: false,
      });
      await Notifications.setNotificationChannelAsync(CHANNEL_GENTLE, {
        name: 'MyFinance Gentle Reminders',
        importance: Notifications.AndroidImportance.DEFAULT,
        sound: 'default',
      });
      await Notifications.setNotificationChannelAsync(CHANNEL_SILENT, {
        name: 'MyFinance Silent Reminders',
        importance: Notifications.AndroidImportance.LOW,
        sound: null,
        enableVibrate: false,
      });
    }

    if (!categoriesRegistered) {
      await Notifications.setNotificationCategoryAsync(CATEGORY_BILL, [
        {
          identifier: ACTION_MARK_PAID,
          buttonTitle: 'Mark Paid',
          options: { opensAppToForeground: true },
        },
        {
          identifier: ACTION_SNOOZE_15M,
          buttonTitle: 'Snooze 15m',
          options: { opensAppToForeground: true },
        },
        {
          identifier: ACTION_SNOOZE_TOMORROW,
          buttonTitle: 'Tomorrow',
          options: { opensAppToForeground: true },
        },
      ]);

      await Notifications.setNotificationCategoryAsync(CATEGORY_REMINDER, [
        {
          identifier: ACTION_MARK_COMPLETED,
          buttonTitle: 'Complete',
          options: { opensAppToForeground: true },
        },
        {
          identifier: ACTION_SNOOZE_15M,
          buttonTitle: 'Snooze 15m',
          options: { opensAppToForeground: true },
        },
        {
          identifier: ACTION_DISMISS,
          buttonTitle: 'Dismiss',
          options: { opensAppToForeground: true },
        },
      ]);

      await Notifications.setNotificationCategoryAsync(CATEGORY_ALERT, [
        {
          identifier: ACTION_OPEN,
          buttonTitle: 'Open Screen',
          options: { opensAppToForeground: true },
        },
        {
          identifier: ACTION_DISMISS,
          buttonTitle: 'Dismiss',
          options: { opensAppToForeground: true },
        },
      ]);

      categoriesRegistered = true;
    }
  } catch {
    // Graceful fallback if categories/channels fail in restricted runtime
  }
}

export async function checkNotificationPermissionStatus(): Promise<{
  granted: boolean;
  canAskAgain: boolean;
  status: string;
}> {
  if (Platform.OS === 'web') {
    return { granted: false, canAskAgain: false, status: 'unavailable' };
  }
  try {
    const current = await Notifications.getPermissionsAsync();
    return {
      granted: current.status === 'granted',
      canAskAgain: current.canAskAgain ?? true,
      status: current.status,
    };
  } catch {
    return { granted: false, canAskAgain: false, status: 'error' };
  }
}

export async function ensureNotificationPermissions(): Promise<{
  granted: boolean;
  reason?: string;
}> {
  if (Platform.OS === 'web') {
    return {
      granted: false,
      reason: 'Local scheduled notifications are only supported on Android/iOS.',
    };
  }
  try {
    configureNotificationsSafely();
    await ensureNotificationChannelsAndCategories();
    const current = await Notifications.getPermissionsAsync();
    if (current.status === 'granted') {
      return { granted: true };
    }
    const requested = await Notifications.requestPermissionsAsync();
    return {
      granted: requested.status === 'granted',
      reason:
        requested.status === 'granted'
          ? undefined
          : 'Notification permission was denied. Enable notifications in Android App Settings.',
    };
  } catch (err: any) {
    return {
      granted: false,
      reason: err?.message || 'Notifications unavailable in this environment.',
    };
  }
}

function resolveChannelId(
  soundKey: ReminderSoundKey,
  priority: ReminderPriority,
  dndEnabled: boolean
): string | undefined {
  if (Platform.OS !== 'android') return undefined;
  if (dndEnabled || soundKey === 'silent') return CHANNEL_SILENT;
  if (soundKey === 'chime_high' || priority === 'high') return CHANNEL_HIGH;
  if (soundKey === 'gentle' || priority === 'low') return CHANNEL_GENTLE;
  return CHANNEL_DEFAULT;
}

function resolveSoundOption(soundKey: ReminderSoundKey, dndEnabled: boolean): boolean | 'default' {
  if (dndEnabled || soundKey === 'silent') return false;
  return 'default';
}

export async function scheduleDailyExpenseReminder(
  hour: number,
  minute: number
): Promise<{ ok: boolean; error?: string }> {
  const perm = await ensureNotificationPermissions();
  if (!perm.granted) return { ok: false, error: perm.reason };

  try {
    const existing = await Notifications.getAllScheduledNotificationsAsync();
    for (const item of existing) {
      if (item.content.data?.kind === 'daily_reminder') {
        await Notifications.cancelScheduledNotificationAsync(item.identifier);
      }
    }

    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Log today’s expenses',
        body: 'Take 10 seconds to record today’s spending and stay on top of your budget.',
        categoryIdentifier: CATEGORY_REMINDER,
        data: { kind: 'daily_reminder', targetRoute: '/(tabs)/transactions' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
        channelId: Platform.OS === 'android' ? CHANNEL_DEFAULT : undefined,
      },
    });
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Failed to schedule daily reminder' };
  }
}

export async function cancelDailyExpenseReminder(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const existing = await Notifications.getAllScheduledNotificationsAsync();
    for (const item of existing) {
      if (item.content.data?.kind === 'daily_reminder') {
        await Notifications.cancelScheduledNotificationAsync(item.identifier);
      }
    }
  } catch {
    // ignore
  }
}

export async function sendImmediateTestNotification(): Promise<{ ok: boolean; error?: string }> {
  const perm = await ensureNotificationPermissions();
  if (!perm.granted) return { ok: false, error: perm.reason };
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'MyFinance Smart Alerts Active',
        body: 'Action buttons (Complete, Snooze, Dismiss) and offline schedules are working.',
        categoryIdentifier: CATEGORY_REMINDER,
        data: { kind: 'test_alert', targetRoute: '/notifications' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 2,
        repeats: false,
        channelId: Platform.OS === 'android' ? CHANNEL_HIGH : undefined,
      },
    });
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Unable to trigger notification' };
  }
}

export async function scheduleDueDateReminder(params: {
  title: string;
  body: string;
  dueDateISO: string; // YYYY-MM-DD
  kind: 'recurring_bill' | 'loan_emi';
  refId: string;
}): Promise<string | null> {
  const perm = await ensureNotificationPermissions();
  if (!perm.granted) return null;

  try {
    const [y, m, d] = params.dueDateISO.split('-').map(Number);
    const triggerDate = new Date(y, (m || 1) - 1, d || 1, 9, 0, 0);
    if (triggerDate.getTime() <= Date.now()) {
      const today = new Date();
      if (
        triggerDate.getFullYear() === today.getFullYear() &&
        triggerDate.getMonth() === today.getMonth() &&
        triggerDate.getDate() === today.getDate()
      ) {
        return await Notifications.scheduleNotificationAsync({
          content: {
            title: params.title,
            body: params.body,
            categoryIdentifier: CATEGORY_BILL,
            data: {
              kind: params.kind,
              refId: params.refId,
              targetRoute: params.kind === 'loan_emi' ? '/loans' : '/recurring',
            },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
            seconds: 5,
            repeats: false,
            channelId: Platform.OS === 'android' ? CHANNEL_HIGH : undefined,
          },
        });
      }
      return null;
    }

    return await Notifications.scheduleNotificationAsync({
      content: {
        title: params.title,
        body: params.body,
        categoryIdentifier: CATEGORY_BILL,
        data: {
          kind: params.kind,
          refId: params.refId,
          targetRoute: params.kind === 'loan_emi' ? '/loans' : '/recurring',
        },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: triggerDate,
        channelId: Platform.OS === 'android' ? CHANNEL_HIGH : undefined,
      },
    });
  } catch {
    return null;
  }
}

export async function cancelScheduledById(notificationId: string | null) {
  if (!notificationId || Platform.OS === 'web') return;
  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch {
    // ignore
  }
}

export async function getScheduledReminderCount(): Promise<number> {
  if (Platform.OS === 'web') return 0;
  try {
    const list = await Notifications.getAllScheduledNotificationsAsync();
    return list.length;
  } catch {
    return 0;
  }
}

/**
 * Reconciles all SmartReminder schedules against the OS notification queue:
 * - Cancels completed, paid, dismissed, disabled, or stale smart reminder notifications
 * - Schedules bounded upcoming triggers (max 4 per active reminder) so recurring reminders never bloat the OS alarm limit
 * - Schedules daily financial summary if enabled
 */
export async function reconcileAllSmartNotifications(params: {
  reminders: SmartReminder[];
  prefs: NotificationPreferences;
  currencySymbol: string;
}): Promise<Record<string, string[]>> {
  const scheduledMap: Record<string, string[]> = {};
  if (Platform.OS === 'web') return scheduledMap;

  setNotificationDndState(params.prefs.dndEnabled);
  const perm = await checkNotificationPermissionStatus();
  if (!perm.granted) return scheduledMap;

  await ensureNotificationChannelsAndCategories();

  try {
    // Cancel all previously managed smart_reminder & daily_summary triggers cleanly before re-registering
    const existing = await Notifications.getAllScheduledNotificationsAsync();
    for (const item of existing) {
      const k = item.content.data?.kind;
      if (k === 'smart_reminder' || k === 'daily_summary') {
        await Notifications.cancelScheduledNotificationAsync(item.identifier);
      }
    }

    const now = new Date();
    for (const rem of params.reminders) {
      const triggers = computeUpcomingTriggersForReminder(rem, params.prefs, now, 4);
      const ids: string[] = [];
      if (triggers.length === 0) {
        scheduledMap[rem.id] = [];
        continue;
      }

      const channelId = resolveChannelId(rem.soundKey, rem.priority, params.prefs.dndEnabled);
      const sound = resolveSoundOption(rem.soundKey, params.prefs.dndEnabled);
      const amountSuffix =
        rem.amount !== null && rem.amount > 0
          ? ` (${params.currencySymbol}${rem.amount.toLocaleString('en-IN')})`
          : '';

      for (const plan of triggers) {
        const id = await Notifications.scheduleNotificationAsync({
          content: {
            title: `${rem.title}${amountSuffix}`,
            body: rem.description ? `${rem.description} • ${plan.label}` : plan.label,
            sound,
            categoryIdentifier: rem.kind === 'bill' ? CATEGORY_BILL : CATEGORY_REMINDER,
            priority:
              rem.priority === 'high'
                ? Notifications.AndroidNotificationPriority.MAX
                : rem.priority === 'low'
                ? Notifications.AndroidNotificationPriority.LOW
                : Notifications.AndroidNotificationPriority.HIGH,
            data: {
              kind: 'smart_reminder',
              reminderId: rem.id,
              reminderKind: rem.kind,
              targetRoute: rem.linkedRoute || '/notifications',
            },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: plan.triggerAt,
            channelId,
            delivery: rem.priority === 'high' ? 'alarmClock' : 'bestEffort',
          },
        });
        ids.push(id);
      }
      scheduledMap[rem.id] = ids;
    }

    // Daily Financial Summary schedule
    if (params.prefs.dailySummaryEnabled) {
      const { hour, minute } = parseTimeHHMM(params.prefs.dailySummaryTime);
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Daily Financial Summary',
          body: 'Tap to review today’s income, expenses, and budget status in MyFinance.',
          sound: resolveSoundOption(params.prefs.defaultSound, params.prefs.dndEnabled),
          categoryIdentifier: CATEGORY_ALERT,
          data: {
            kind: 'daily_summary',
            targetRoute: '/(tabs)/analytics',
          },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour,
          minute,
          channelId: resolveChannelId(params.prefs.defaultSound, 'low', params.prefs.dndEnabled),
        },
      });
    }
  } catch {
    // Graceful fallback if OS restricts exact alarms or permission changes mid-run
  }

  return scheduledMap;
}

export async function deliverSmartAlertNotification(params: {
  title: string;
  body: string;
  priority: ReminderPriority;
  targetRoute: string;
  logId: string;
  prefs: NotificationPreferences;
}): Promise<void> {
  if (Platform.OS === 'web' || params.prefs.dndEnabled) return;
  const perm = await checkNotificationPermissionStatus();
  if (!perm.granted) return;

  await ensureNotificationChannelsAndCategories();
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: params.title,
        body: params.body,
        sound: resolveSoundOption(params.prefs.defaultSound, params.prefs.dndEnabled),
        categoryIdentifier: CATEGORY_ALERT,
        data: {
          kind: 'smart_alert',
          logId: params.logId,
          targetRoute: params.targetRoute,
        },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 1,
        repeats: false,
        channelId: resolveChannelId(
          params.prefs.defaultSound,
          params.priority,
          params.prefs.dndEnabled
        ),
      },
    });
  } catch {
    // ignore
  }
}
