import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Tabs } from 'expo-router';
import React, { useEffect, useMemo } from 'react';
import { LayoutChangeEvent, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

type TabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CYBER_FONTS, CYBER_RADII } from '@/constants/financeTheme';
import { usePalette } from '@/hooks/usePalette';
import { isReminderOverdue } from '@/services/reminderEngine';
import { useFinanceStore } from '@/store/useFinanceStore';

type TabIconName = React.ComponentProps<typeof Ionicons>['name'];

const TAB_ICONS: Record<string, { active: TabIconName; inactive: TabIconName }> = {
  index: { active: 'home', inactive: 'home-outline' },
  transactions: { active: 'receipt', inactive: 'receipt-outline' },
  analytics: { active: 'stats-chart', inactive: 'stats-chart-outline' },
  reminders: { active: 'notifications', inactive: 'notifications-outline' },
  settings: { active: 'settings', inactive: 'settings-outline' },
};

function AnimatedTabButton({
  routeName,
  label,
  focused,
  badgeDot,
  onPress,
  onLongPress,
}: {
  routeName: string;
  label: string;
  focused: boolean;
  badgeDot: boolean;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const palette = usePalette();
  const reducedMotion = useReducedMotion();
  const iconScale = useSharedValue(focused ? 1.06 : 1);
  const pressScale = useSharedValue(1);
  const bgOpacity = useSharedValue(focused ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) {
      iconScale.value = focused ? 1.04 : 1;
      bgOpacity.value = focused ? 1 : 0;
    } else {
      iconScale.value = withSpring(focused ? 1.08 : 1, { damping: 16, stiffness: 280 });
      bgOpacity.value = withTiming(focused ? 1 : 0, {
        duration: 180,
        easing: Easing.out(Easing.quad),
      });
    }
  }, [focused, reducedMotion, iconScale, bgOpacity]);

  const iconAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: iconScale.value * pressScale.value }],
  }));

  const boxAnimStyle = useAnimatedStyle(() => ({
    opacity: bgOpacity.value,
  }));

  const icons = TAB_ICONS[routeName] || { active: 'ellipse', inactive: 'ellipse-outline' };
  const color = focused
    ? palette.primary
    : palette.mode === 'dark'
    ? 'rgba(255,255,255,0.72)'
    : 'rgba(8,8,8,0.65)';

  return (
    <Pressable
      onPressIn={() => {
        if (!reducedMotion) {
          pressScale.value = withTiming(0.9, { duration: 80 });
        }
      }}
      onPressOut={() => {
        if (!reducedMotion) {
          pressScale.value = withSpring(1, { damping: 16, stiffness: 300 });
        }
      }}
      onPress={() => {
        if (Platform.OS !== 'web') {
          Haptics.selectionAsync().catch(() => {});
        }
        onPress();
      }}
      onLongPress={onLongPress}
      style={styles.tabItem}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={label}
    >
      <Animated.View style={[styles.iconWrapper, iconAnimStyle]}>
        <Animated.View
          style={[
            styles.iconActiveBox,
            {
              backgroundColor: palette.primarySoft,
              borderColor: palette.primary,
            },
            boxAnimStyle,
          ]}
          pointerEvents="none"
        />
        <Ionicons name={focused ? icons.active : icons.inactive} size={18} color={color} />
        {badgeDot && (
          <View
            style={[
              styles.badgeDot,
              { backgroundColor: palette.expense, borderColor: palette.tabBar },
            ]}
          />
        )}
      </Animated.View>
      <Text
        style={[
          styles.tabLabel,
          {
            color,
            fontFamily: focused ? CYBER_FONTS.heading : CYBER_FONTS.bodySemi,
          },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function CashlyTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets: tabInsets,
}: TabBarProps) {
  const palette = usePalette();
  const safeInsets = useSafeAreaInsets();
  const bottomPad = Math.max(tabInsets?.bottom ?? 0, safeInsets.bottom, 8);
  const reducedMotion = useReducedMotion();
  const barWidth = useSharedValue(0);
  const indicatorX = useSharedValue(0);

  const reminders = useFinanceStore((s) => s.reminders);
  const notificationLogs = useFinanceStore((s) => s.notificationLogs);
  const hasAlerts = useMemo(
    () =>
      notificationLogs.some((l) => l.status === 'unread') ||
      reminders.some((r) => isReminderOverdue(r)),
    [notificationLogs, reminders]
  );

  const count = Math.max(1, state.routes.length);

  useEffect(() => {
    if (barWidth.value <= 0) return;
    const slotW = barWidth.value / count;
    const target = state.index * slotW;
    if (reducedMotion) {
      indicatorX.value = target;
    } else {
      indicatorX.value = withSpring(target, { damping: 20, stiffness: 260 });
    }
  }, [state.index, count, reducedMotion, barWidth, indicatorX]);

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    barWidth.value = w;
    indicatorX.value = (w / count) * state.index;
  };

  const indicatorStyle = useAnimatedStyle(() => {
    const slotW = barWidth.value > 0 ? barWidth.value / count : 0;
    const lineW = Math.max(24, slotW * 0.56);
    const offset = slotW > 0 ? (slotW - lineW) / 2 : 0;
    return {
      width: lineW,
      transform: [{ translateX: indicatorX.value + offset }],
      opacity: barWidth.value > 0 ? 1 : 0,
    };
  });

  return (
    <View
      onLayout={handleLayout}
      style={[
        styles.tabBar,
        {
          backgroundColor: palette.tabBar,
          borderTopColor: palette.tabBarBorder,
          paddingBottom: bottomPad,
        },
      ]}
    >
      <Animated.View
        style={[
          styles.topIndicator,
          { backgroundColor: palette.primary },
          indicatorStyle,
        ]}
        pointerEvents="none"
      />
      {state.routes.map((route: TabBarProps['state']['routes'][number], idx: number) => {
        const { options } = descriptors[route.key];
        const label =
          typeof options.title === 'string'
            ? options.title
            : route.name;
        const focused = state.index === idx;

        const onPress = () => {
          const event = emitter.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!focused && !event.defaultPrevented) {
            navigateToTab(route.key);
          }
        };

        const onLongPress = () => {
          emitter.emit({
            type: 'tabLongPress',
            target: route.key,
          });
        };

        return (
          <AnimatedTabButton
            key={route.key}
            routeName={route.name}
            label={label}
            focused={focused}
            badgeDot={route.name === 'reminders' && hasAlerts}
            onPress={onPress}
            onLongPress={onLongPress}
          />
        );
      })}
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <CashlyTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        lazy: false,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="transactions" options={{ title: 'Transactions' }} />
      <Tabs.Screen name="analytics" options={{ title: 'Statistics' }} />
      <Tabs.Screen name="reminders" options={{ title: 'Reminders' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 8,
    position: 'relative',
  },
  topIndicator: {
    position: 'absolute',
    top: 0,
    left: 0,
    height: 2.5,
    borderRadius: 1,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 2,
  },
  iconWrapper: {
    width: 30,
    height: 30,
    borderRadius: CYBER_RADII.control,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  iconActiveBox: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: CYBER_RADII.control,
    borderWidth: 1,
  },
  badgeDot: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 6,
    height: 6,
    borderRadius: 1,
    borderWidth: 1,
  },
  tabLabel: {
    fontSize: 9.5,
    letterSpacing: 0.2,
  },
});
