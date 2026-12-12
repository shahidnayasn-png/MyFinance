import * as Haptics from 'expo-haptics';
import { useFocusEffect } from 'expo-router';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  PressableProps,
  StyleProp,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { CYBER_RADII } from '@/constants/financeTheme';

interface TabTransitionState {
  currentIndex: number;
  prevIndex: number;
  setActiveIndex: (idx: number) => void;
}

const TabTransitionContext = createContext<TabTransitionState>({
  currentIndex: 0,
  prevIndex: 0,
  setActiveIndex: () => {},
});

export function TabTransitionProvider({ children }: { children: React.ReactNode }) {
  const [indices, setIndices] = useState({ currentIndex: 0, prevIndex: 0 });

  const setActiveIndex = (idx: number) => {
    setIndices((prev) =>
      prev.currentIndex === idx
        ? prev
        : { currentIndex: idx, prevIndex: prev.currentIndex }
    );
  };

  return (
    <TabTransitionContext.Provider value={{ ...indices, setActiveIndex }}>
      {children}
    </TabTransitionContext.Provider>
  );
}

export function useTabTransition() {
  return useContext(TabTransitionContext);
}

/**
 * Provides directional 60 FPS horizontal slide transitions between bottom tabs
 * without unmounting or reloading tab screens.
 */
export function CashlyTabSlide({
  tabIndex,
  children,
  style,
}: {
  tabIndex: number;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const reducedMotion = useReducedMotion();
  const { currentIndex, prevIndex, setActiveIndex } = useTabTransition();
  const translateX = useSharedValue(0);
  const opacity = useSharedValue(1);
  const firstRenderRef = useRef(true);

  useFocusEffect(
    useCallback(() => {
      if (currentIndex !== tabIndex) {
        setActiveIndex(tabIndex);
      }

      if (firstRenderRef.current) {
        firstRenderRef.current = false;
        return;
      }

      if (reducedMotion) {
        translateX.value = 0;
        opacity.value = 1;
        return;
      }

      const fromRight = tabIndex >= prevIndex;
      translateX.value = fromRight ? 26 : -26;
      opacity.value = 0.82;
      translateX.value = withTiming(0, {
        duration: 230,
        easing: Easing.out(Easing.cubic),
      });
      opacity.value = withTiming(1, {
        duration: 200,
        easing: Easing.out(Easing.quad),
      });
    }, [tabIndex, prevIndex, currentIndex, reducedMotion, setActiveIndex, translateX, opacity])
  );

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
    opacity: opacity.value,
  }));

  return <Animated.View style={[{ flex: 1 }, style, animStyle]}>{children}</Animated.View>;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * Rectangular/square tactile button with spring scale-down micro-interaction.
 */
export function CashlyPressable({
  children,
  style,
  haptic = false,
  onPressIn,
  onPressOut,
  onPress,
  disabled,
  ...rest
}: PressableProps & {
  style?: StyleProp<ViewStyle>;
  haptic?: boolean;
}) {
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={(e) => {
        if (!reducedMotion && !disabled) {
          scale.value = withTiming(0.96, { duration: 85 });
          opacity.value = withTiming(0.84, { duration: 85 });
        }
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        if (!reducedMotion) {
          scale.value = withSpring(1, { damping: 18, stiffness: 320 });
          opacity.value = withTiming(1, { duration: 140 });
        }
        onPressOut?.(e);
      }}
      onPress={(e) => {
        if (haptic && Platform.OS !== 'web') {
          Haptics.selectionAsync().catch(() => {});
        }
        onPress?.(e);
      }}
      style={[style, animStyle]}
    >
      {children}
    </AnimatedPressable>
  );
}

/**
 * Smoothly animates dashboard KPI / balance numbers without replaying on tab focus.
 */
export function AnimatedCurrencyText({
  value,
  formatter,
  style,
  numberOfLines,
}: {
  value: number;
  formatter: (v: number) => string;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
}) {
  const reducedMotion = useReducedMotion();
  const [displayValue, setDisplayValue] = useState(value);
  const prevValueRef = useRef(0);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (reducedMotion) {
      prevValueRef.current = value;
      setDisplayValue(value);
      return;
    }

    const startVal = initializedRef.current ? prevValueRef.current : 0;
    initializedRef.current = true;
    const endVal = value;
    if (Math.abs(endVal - startVal) < 0.01) {
      setDisplayValue(endVal);
      prevValueRef.current = endVal;
      return;
    }

    const duration = 520;
    const startTime = Date.now();
    let rafId = 0;

    const tick = () => {
      const elapsed = Date.now() - startTime;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = startVal + (endVal - startVal) * eased;
      setDisplayValue(current);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        prevValueRef.current = endVal;
        setDisplayValue(endVal);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      prevValueRef.current = endVal;
    };
  }, [value, reducedMotion]);

  return (
    <Text style={style} numberOfLines={numberOfLines}>
      {formatter(displayValue)}
    </Text>
  );
}

/**
 * Sharp 2px progress bar that smoothly animates width from 0 to target percentage.
 */
export function AnimatedProgressBar({
  percent,
  trackColor,
  fillColor,
  height = 6,
}: {
  percent: number;
  trackColor: string;
  fillColor: string;
  height?: number;
}) {
  const reducedMotion = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, percent));
  const progress = useSharedValue(reducedMotion ? clamped : 0);

  useEffect(() => {
    if (reducedMotion) {
      progress.value = clamped;
    } else {
      progress.value = withTiming(clamped, {
        duration: 520,
        easing: Easing.out(Easing.cubic),
      });
    }
  }, [clamped, reducedMotion, progress]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${progress.value}%`,
  }));

  return (
    <View
      style={{
        height,
        borderRadius: CYBER_RADII.sharp,
        backgroundColor: trackColor,
        overflow: 'hidden',
      }}
    >
      <Animated.View
        style={[
          {
            height: '100%',
            borderRadius: CYBER_RADII.sharp,
            backgroundColor: fillColor,
          },
          fillStyle,
        ]}
      />
    </View>
  );
}

/**
 * Subtle staggered mount animation for dashboard sections (runs once per mount).
 */
export function StaggerSection({
  index = 0,
  children,
  style,
}: {
  index?: number;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const reducedMotion = useReducedMotion();
  const opacity = useSharedValue(reducedMotion ? 1 : 0);
  const translateY = useSharedValue(reducedMotion ? 0 : 10);

  useEffect(() => {
    if (reducedMotion) return;
    const delay = Math.min(index * 45, 225);
    opacity.value = withDelay(
      delay,
      withTiming(1, { duration: 240, easing: Easing.out(Easing.cubic) })
    );
    translateY.value = withDelay(
      delay,
      withTiming(0, { duration: 240, easing: Easing.out(Easing.cubic) })
    );
    // Run only once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return <Animated.View style={[style, animStyle]}>{children}</Animated.View>;
}

/**
 * Smooth entrance/exit + layout transition wrapper for list items (transactions/reminders).
 */
export function AnimatedListRow({
  children,
}: {
  children: React.ReactNode;
}) {
  const reducedMotion = useReducedMotion();

  if (reducedMotion) {
    return <View>{children}</View>;
  }

  return (
    <Animated.View
      entering={FadeIn.duration(180)}
      exiting={FadeOut.duration(150)}
      layout={LinearTransition.duration(180)}
    >
      {children}
    </Animated.View>
  );
}
