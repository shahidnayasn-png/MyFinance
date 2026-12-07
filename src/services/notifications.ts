import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const CHANNEL_ID = 'myfinance_reminders';

let handlerConfigured = false;

export function configureNotificationsSafely() {
  if (Platform.OS === 'web' || handlerConfigured) return;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
    handlerConfigured = true;
  } catch {
    // Graceful no-op if unavailable in runtime
  }
}

export async function ensureNotificationPermissions(): Promise<{
  granted: boolean;
  reason?: string;
}> {
  if (Platform.OS === 'web') {
    return { granted: false, reason: 'Local scheduled notifications are only supported on Android/iOS.' };
  }
  try {
    configureNotificationsSafely();
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: 'MyFinance Reminders',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 200, 150, 200],
      });
    }
    const current = await Notifications.getPermissionsAsync();
    if (current.status === 'granted') {
      return { granted: true };
    }
    const requested = await Notifications.requestPermissionsAsync();
    return {
      granted: requested.status === 'granted',
      reason: requested.status === 'granted' ? undefined : 'Notification permission was denied.',
    };
  } catch (err: any) {
    return { granted: false, reason: err?.message || 'Notifications unavailable in this environment.' };
  }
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
        data: { kind: 'daily_reminder' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
        channelId: Platform.OS === 'android' ? CHANNEL_ID : undefined,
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
        title: 'MyFinance Reminder Active',
        body: 'Local offline alerts for bills, EMIs, and daily check-ins are working!',
        data: { kind: 'test_alert' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 2,
        repeats: false,
        channelId: Platform.OS === 'android' ? CHANNEL_ID : undefined,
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
      // If today 9 AM already passed, schedule 10 seconds ahead if due today, else skip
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
            data: { kind: params.kind, refId: params.refId },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
            seconds: 5,
            repeats: false,
            channelId: Platform.OS === 'android' ? CHANNEL_ID : undefined,
          },
        });
      }
      return null;
    }

    return await Notifications.scheduleNotificationAsync({
      content: {
        title: params.title,
        body: params.body,
        data: { kind: params.kind, refId: params.refId },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: triggerDate,
        channelId: Platform.OS === 'android' ? CHANNEL_ID : undefined,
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
