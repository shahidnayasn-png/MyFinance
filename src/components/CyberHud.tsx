import React from 'react';
import { StyleProp, StyleSheet, Text, TextProps, View, ViewStyle } from 'react-native';

import {
  CYBER_FONTS,
  CYBER_GREEN,
  CYBER_RADII,
  CYBER_RED,
  FinancePalette,
} from '@/constants/financeTheme';

/**
 * Subtle non-interactive HUD scanlines overlay for Cyberpunk aesthetic.
 */
export function ScanlineOverlay({ palette }: { palette: FinancePalette }) {
  const lines = Array.from({ length: 28 }, (_, i) => i);
  return (
    <View style={styles.scanWrap} pointerEvents="none">
      {lines.map((idx) => (
        <View
          key={idx}
          style={{
            height: 1,
            width: '100%',
            backgroundColor: palette.scanline,
          }}
        />
      ))}
    </View>
  );
}

/**
 * Futuristic sharp-edged HUD container (4-6px radius) with corner reticles and optional neon glow.
 */
export function HudCard({
  children,
  palette,
  accent = 'neutral',
  glow = false,
  style,
}: {
  children: React.ReactNode;
  palette: FinancePalette;
  accent?: 'green' | 'red' | 'neutral';
  glow?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const borderColor =
    accent === 'green'
      ? CYBER_GREEN
      : accent === 'red'
      ? CYBER_RED
      : palette.border;

  const glowStyle: ViewStyle = glow
    ? {
        shadowColor: accent === 'red' ? CYBER_RED : CYBER_GREEN,
        shadowOpacity: 0.16,
        shadowRadius: 5,
        shadowOffset: { width: 0, height: 0 },
        elevation: 3,
      }
    : {};

  const cornerColor =
    accent === 'green'
      ? CYBER_GREEN
      : accent === 'red'
      ? CYBER_RED
      : palette.text;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: palette.surface,
          borderColor,
        },
        glowStyle,
        style,
      ]}
    >
      <View style={[styles.cornerTL, { borderColor: cornerColor }]} pointerEvents="none" />
      <View style={[styles.cornerBR, { borderColor: cornerColor }]} pointerEvents="none" />
      {children}
    </View>
  );
}

export function CyberHeading({
  children,
  style,
  ...props
}: TextProps) {
  return (
    <Text {...props} style={[{ fontFamily: CYBER_FONTS.heading }, style]}>
      {children}
    </Text>
  );
}

export function CyberText({
  children,
  style,
  ...props
}: TextProps) {
  return (
    <Text {...props} style={[{ fontFamily: CYBER_FONTS.body }, style]}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  scanWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'space-between',
    paddingVertical: 8,
    opacity: 0.75,
  },
  card: {
    borderRadius: CYBER_RADII.card,
    borderWidth: 1,
    padding: 14,
    position: 'relative',
  },
  cornerTL: {
    position: 'absolute',
    top: -1,
    left: -1,
    width: 8,
    height: 8,
    borderTopWidth: 2,
    borderLeftWidth: 2,
  },
  cornerBR: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 8,
    height: 8,
    borderBottomWidth: 2,
    borderRightWidth: 2,
  },
});
