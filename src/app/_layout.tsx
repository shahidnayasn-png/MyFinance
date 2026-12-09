import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { LockScreen } from '@/components/LockScreen';
import { usePalette } from '@/hooks/usePalette';
import { subscribeToIncomingNativeSms } from '@/services/smsNativeBridge';
import { useFinanceStore } from '@/store/useFinanceStore';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const palette = usePalette();
  const isInitialized = useFinanceStore((s) => s.isInitialized);
  const isLocked = useFinanceStore((s) => s.isLocked);
  const smsEnabled = useFinanceStore((s) => s.smsSettings.enabled);
  const initializeApp = useFinanceStore((s) => s.initializeApp);
  const handleIncomingNativeSms = useFinanceStore((s) => s.handleIncomingNativeSms);

  useEffect(() => {
    initializeApp().finally(() => {
      SplashScreen.hideAsync().catch(() => {});
    });
  }, [initializeApp]);

  useEffect(() => {
    if (!isInitialized || !smsEnabled) return;
    return subscribeToIncomingNativeSms((msg) => {
      handleIncomingNativeSms(msg);
    });
  }, [isInitialized, smsEnabled, handleIncomingNativeSms]);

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

  if (!isInitialized) {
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
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={navTheme}>
        <StatusBar style={palette.mode === 'dark' ? 'light' : 'dark'} />
        {isLocked ? (
          <LockScreen />
        ) : (
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: palette.surface },
              headerTintColor: palette.text,
              headerShadowVisible: false,
              contentStyle: { backgroundColor: palette.background },
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="accounts" options={{ title: 'Accounts & Wallets' }} />
            <Stack.Screen name="budgets" options={{ title: 'Monthly Budgets' }} />
            <Stack.Screen name="goals" options={{ title: 'Savings Goals' }} />
            <Stack.Screen name="recurring" options={{ title: 'Recurring & Bills' }} />
            <Stack.Screen name="loans" options={{ title: 'Loans & EMIs' }} />
            <Stack.Screen name="export" options={{ title: 'Export, Backup & Restore' }} />
            <Stack.Screen name="notifications" options={{ title: 'Reminders & Alerts' }} />
            <Stack.Screen name="detected-transactions" options={{ title: 'Detected Transactions' }} />
            <Stack.Screen name="settings" options={{ title: 'Security, Theme & Status' }} />
          </Stack>
        )}
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
