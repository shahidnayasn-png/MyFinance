import * as Notifications from 'expo-notifications';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import {
  Orbitron_600SemiBold,
  Orbitron_700Bold,
  Orbitron_800ExtraBold,
} from '@expo-google-fonts/orbitron';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, useRouter } from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, AppState, Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { TabTransitionProvider } from '@/components/CashlyMotion';
import { ScanlineOverlay } from '@/components/CyberHud';
import { LockScreen } from '@/components/LockScreen';
import { CYBER_FONTS } from '@/constants/financeTheme';
import { usePalette } from '@/hooks/usePalette';
import {
  ACTION_DISMISS,
  ACTION_MARK_COMPLETED,
  ACTION_MARK_PAID,
  ACTION_OPEN,
  ACTION_SNOOZE_15M,
  ACTION_SNOOZE_1H,
  ACTION_SNOOZE_5M,
  ACTION_SNOOZE_TOMORROW,
} from '@/services/notifications';
import { subscribeToIncomingNativeSms } from '@/services/smsNativeBridge';
import { useFinanceStore } from '@/store/useFinanceStore';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const palette = usePalette();
  const router = useRouter();
  const [fontsLoaded, fontError] = useFonts({
    Orbitron_600SemiBold,
    Orbitron_700Bold,
    Orbitron_800ExtraBold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });
  const isInitialized = useFinanceStore((s) => s.isInitialized);
  const isLocked = useFinanceStore((s) => s.isLocked);
  const smsEnabled = useFinanceStore((s) => s.smsSettings.enabled);
  const initializeApp = useFinanceStore((s) => s.initializeApp);
  const handleIncomingNativeSms = useFinanceStore((s) => s.handleIncomingNativeSms);
  const completeReminder = useFinanceStore((s) => s.completeReminder);
  const snoozeReminder = useFinanceStore((s) => s.snoozeReminder);
  const dismissReminder = useFinanceStore((s) => s.dismissReminder);
  const markNotificationLogStatus = useFinanceStore((s) => s.markNotificationLogStatus);
  const refreshReminderSystem = useFinanceStore((s) => s.refreshReminderSystem);
  const reconcileRemindersNow = useFinanceStore((s) => s.reconcileRemindersNow);
  const handledResponseIds = useRef<Set<string>>(new Set());

  useEffect(() => {
    initializeApp();
  }, [initializeApp]);

  useEffect(() => {
    if (isInitialized && (fontsLoaded || fontError)) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [isInitialized, fontsLoaded, fontError]);

  useEffect(() => {
    if (!isInitialized || !smsEnabled) return;
    return subscribeToIncomingNativeSms((msg) => {
      handleIncomingNativeSms(msg);
    });
  }, [isInitialized, smsEnabled, handleIncomingNativeSms]);

  // Re-check permissions & reconcile schedules when returning to foreground
  useEffect(() => {
    if (!isInitialized || Platform.OS === 'web') return;
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        refreshReminderSystem().then(() => reconcileRemindersNow());
      }
    });
    return () => sub.remove();
  }, [isInitialized, refreshReminderSystem, reconcileRemindersNow]);

  // Handle notification taps and action buttons (foreground, background, cold start)
  useEffect(() => {
    if (!isInitialized || Platform.OS === 'web') return;

    const handleResponse = async (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const key = `${response.notification.request.identifier}:${response.actionIdentifier}`;
      if (handledResponseIds.current.has(key)) return;
      handledResponseIds.current.add(key);

      const data = (response.notification.request.content.data || {}) as Record<string, any>;
      const action = response.actionIdentifier;
      const reminderId = typeof data.reminderId === 'string' ? data.reminderId : null;
      const logId = typeof data.logId === 'string' ? data.logId : null;
      const targetRoute = typeof data.targetRoute === 'string' ? data.targetRoute : '/notifications';

      if (reminderId) {
        if (action === ACTION_MARK_COMPLETED) {
          await completeReminder(reminderId, false, false);
          return;
        }
        if (action === ACTION_MARK_PAID) {
          await completeReminder(reminderId, true, false);
          return;
        }
        if (action === ACTION_SNOOZE_5M) {
          await snoozeReminder(reminderId, '5m');
          return;
        }
        if (action === ACTION_SNOOZE_15M) {
          await snoozeReminder(reminderId, '15m');
          return;
        }
        if (action === ACTION_SNOOZE_1H) {
          await snoozeReminder(reminderId, '1h');
          return;
        }
        if (action === ACTION_SNOOZE_TOMORROW) {
          await snoozeReminder(reminderId, 'tomorrow');
          return;
        }
        if (action === ACTION_DISMISS) {
          await dismissReminder(reminderId);
          return;
        }
      }

      if (logId) {
        if (action === ACTION_DISMISS) {
          await markNotificationLogStatus(logId, 'dismissed');
          return;
        }
        await markNotificationLogStatus(logId, 'read');
      }

      if (action === Notifications.DEFAULT_ACTION_IDENTIFIER || action === ACTION_OPEN) {
        router.push(targetRoute as any);
      }
    };

    Notifications.getLastNotificationResponseAsync()
      .then((last) => handleResponse(last))
      .catch(() => {});

    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      handleResponse(response);
    });
    return () => sub.remove();
  }, [
    isInitialized,
    completeReminder,
    snoozeReminder,
    dismissReminder,
    markNotificationLogStatus,
    router,
  ]);

  const navTheme =
    palette.mode === 'dark'
      ? {
          ...DarkTheme,
          colors: {
            ...DarkTheme.colors,
            background: palette.background,
            card: palette.surface,
            text: palette.text,
            border: palette.border,
            primary: palette.primary,
          },
        }
      : {
          ...DefaultTheme,
          colors: {
            ...DefaultTheme.colors,
            background: palette.background,
            card: palette.surface,
            text: palette.text,
            border: palette.border,
            primary: palette.primary,
          },
        };

  if (!isInitialized || (!fontsLoaded && !fontError)) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: palette.background,
        }}
      >
        <ActivityIndicator size="large" color={palette.primary} />
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: palette.background }}>
      <TabTransitionProvider>
        <ThemeProvider value={navTheme}>
          <StatusBar style={palette.mode === 'dark' ? 'light' : 'dark'} />
          {isLocked ? (
            <LockScreen />
          ) : (
            <Stack
              screenOptions={{
                animation: 'slide_from_right',
                animationDuration: 250,
                gestureEnabled: true,
                headerStyle: { backgroundColor: palette.background },
                headerTintColor: palette.primary,
                headerTitleStyle: {
                  fontFamily: CYBER_FONTS.heading,
                  fontSize: 15,
                  color: palette.text,
                },
                headerShadowVisible: false,
                contentStyle: { backgroundColor: palette.background },
              }}
            >
              <Stack.Screen name="(tabs)" options={{ headerShown: false, animation: 'none' }} />
              <Stack.Screen name="accounts" options={{ title: 'Accounts & Wallets' }} />
              <Stack.Screen name="budgets" options={{ title: 'Monthly Budgets' }} />
              <Stack.Screen name="goals" options={{ title: 'Savings Goals' }} />
              <Stack.Screen name="recurring" options={{ title: 'Recurring & Bills' }} />
              <Stack.Screen name="loans" options={{ title: 'Loans & EMIs' }} />
              <Stack.Screen name="calendar" options={{ title: 'Expense Calendar' }} />
              <Stack.Screen name="export" options={{ title: 'Export, Backup & Restore' }} />
              <Stack.Screen name="notifications" options={{ title: 'Reminders & Alerts' }} />
              <Stack.Screen name="detected-transactions" options={{ title: 'Detected Bank SMS' }} />
              <Stack.Screen name="settings" options={{ title: 'Cashly Settings' }} />
            </Stack>
          )}
          <ScanlineOverlay palette={palette} />
        </ThemeProvider>
      </TabTransitionProvider>
    </GestureHandlerRootView>
  );
}
