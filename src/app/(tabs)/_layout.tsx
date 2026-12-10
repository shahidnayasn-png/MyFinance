import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { CYBER_FONTS, CYBER_RADII } from '@/constants/financeTheme';
import { usePalette } from '@/hooks/usePalette';

function TabSquareIcon({
  name,
  focused,
  color,
  size,
  activeBg,
  activeBorder,
}: {
  name: React.ComponentProps<typeof Ionicons>['name'];
  focused: boolean;
  color: string;
  size: number;
  activeBg: string;
  activeBorder: string;
}) {
  return (
    <View
      style={[
        styles.iconSquare,
        focused && {
          backgroundColor: activeBg,
          borderColor: activeBorder,
          borderWidth: 1,
        },
      ]}
    >
      <Ionicons name={name} size={Math.max(16, size - 3)} color={color} />
    </View>
  );
}

export default function TabsLayout() {
  const palette = usePalette();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: palette.primary,
        tabBarInactiveTintColor: palette.textMuted,
        tabBarStyle: {
          backgroundColor: palette.tabBar,
          borderTopColor: palette.tabBarBorder,
          borderTopWidth: 1,
          height: Platform.OS === 'ios' ? 86 : 68,
          paddingTop: 6,
          paddingBottom: Platform.OS === 'ios' ? 24 : 8,
        },
        tabBarLabelStyle: {
          fontFamily: CYBER_FONTS.heading,
          fontSize: 9,
          letterSpacing: 0.5,
          marginTop: 2,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'HOME',
          tabBarIcon: ({ color, size, focused }) => (
            <TabSquareIcon
              name="home"
              focused={focused}
              size={size}
              color={typeof color === 'string' ? color : palette.primary}
              activeBg={palette.primarySoft}
              activeBorder={palette.primary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="transactions"
        options={{
          title: 'HISTORY',
          tabBarIcon: ({ color, size, focused }) => (
            <TabSquareIcon
              name="receipt"
              focused={focused}
              size={size}
              color={typeof color === 'string' ? color : palette.primary}
              activeBg={palette.primarySoft}
              activeBorder={palette.primary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="calendar"
        options={{
          title: 'CALENDAR',
          tabBarIcon: ({ color, size, focused }) => (
            <TabSquareIcon
              name="calendar"
              focused={focused}
              size={size}
              color={typeof color === 'string' ? color : palette.primary}
              activeBg={palette.primarySoft}
              activeBorder={palette.primary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="analytics"
        options={{
          title: 'INSIGHTS',
          tabBarIcon: ({ color, size, focused }) => (
            <TabSquareIcon
              name="pie-chart"
              focused={focused}
              size={size}
              color={typeof color === 'string' ? color : palette.primary}
              activeBg={palette.primarySoft}
              activeBorder={palette.primary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: 'SYSTEM',
          tabBarIcon: ({ color, size, focused }) => (
            <TabSquareIcon
              name="grid"
              focused={focused}
              size={size}
              color={typeof color === 'string' ? color : palette.primary}
              activeBg={palette.primarySoft}
              activeBorder={palette.primary}
            />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  iconSquare: {
    width: 30,
    height: 30,
    borderRadius: CYBER_RADII.control,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
});
