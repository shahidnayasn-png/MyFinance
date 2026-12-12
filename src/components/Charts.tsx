import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  SharedValue,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';

import { CYBER_FONTS, CYBER_RADII, FinancePalette } from '@/constants/financeTheme';
import { formatCurrency } from '@/utils/format';

const AnimatedRect = Animated.createAnimatedComponent(Rect);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export interface DonutSlice {
  id: string;
  label: string;
  value: number;
  color: string;
}

function getCyberSliceColor(index: number, palette: FinancePalette): string {
  // Strictly derive from palette's 4 colors (red, white/black, green with opacity steps for visual separation)
  const neutral = palette.text;
  const isDark = palette.mode === 'dark';
  const neutralMid = isDark ? 'rgba(255, 255, 255, 0.62)' : 'rgba(8, 8, 8, 0.62)';
  const neutralDim = isDark ? 'rgba(255, 255, 255, 0.34)' : 'rgba(8, 8, 8, 0.34)';
  const steps = [
    palette.expense,
    neutral,
    'rgba(255, 49, 49, 0.65)',
    neutralMid,
    'rgba(57, 255, 20, 0.85)',
    neutralDim,
    'rgba(255, 49, 49, 0.38)',
  ];
  return steps[index % steps.length];
}

export function DonutChart({
  slices,
  palette,
  currencySymbol,
  size = 188,
}: {
  slices: DonutSlice[];
  palette: FinancePalette;
  currencySymbol: string;
  size?: number;
}) {
  const reducedMotion = useReducedMotion();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const total = slices.reduce((s, x) => s + x.value, 0);
  const sweep = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) {
      sweep.value = 1;
    } else {
      sweep.value = 0;
      sweep.value = withTiming(1, { duration: 540, easing: Easing.out(Easing.cubic) });
    }
  }, [total, slices.length, reducedMotion, sweep]);

  if (total <= 0) {
    return (
      <View style={styles.emptyBox}>
        <Text style={{ color: palette.textMuted, fontSize: 13, fontFamily: CYBER_FONTS.body }}>
          No expense data for this period yet.
        </Text>
      </View>
    );
  }

  const coloredSlices = slices.map((s, idx) => ({
    ...s,
    cyberColor: getCyberSliceColor(idx, palette),
  }));

  const radius = size * 0.36;
  const strokeWidth = size * 0.14;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;

  let cumulativePct = 0;
  const selectedSlice = coloredSlices.find((s) => s.id === selectedId) || null;

  return (
    <View style={styles.donutWrap}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={size} height={size}>
          <G rotation="-90" origin={`${center}, ${center}`}>
            {coloredSlices.map((slice) => {
              const pct = slice.value / total;
              const dashLength = Math.max(0, pct * circumference - 2);
              const dashOffset = -cumulativePct * circumference;
              cumulativePct += pct;
              const isSelected = selectedId === slice.id;
              return (
                <AnimatedDonutSlice
                  key={slice.id}
                  cx={center}
                  cy={center}
                  r={radius}
                  stroke={slice.cyberColor}
                  strokeWidth={isSelected ? strokeWidth + 5 : strokeWidth}
                  dashLength={dashLength}
                  circumference={circumference}
                  dashOffset={dashOffset}
                  sweep={sweep}
                  onPress={() => setSelectedId((prev) => (prev === slice.id ? null : slice.id))}
                />
              );
            })}
          </G>
        </Svg>
        <View style={styles.donutCenter} pointerEvents="none">
          <Text style={[styles.donutCenterLabel, { color: palette.textMuted }]} numberOfLines={1}>
            {selectedSlice ? selectedSlice.label : 'TOTAL SPEND'}
          </Text>
          <Text style={[styles.donutCenterValue, { color: palette.text }]} numberOfLines={1}>
            {formatCurrency(selectedSlice ? selectedSlice.value : total, currencySymbol, true)}
          </Text>
          {selectedSlice && (
            <Text style={{ color: selectedSlice.cyberColor, fontSize: 11, fontFamily: CYBER_FONTS.heading }}>
              {Math.round((selectedSlice.value / total) * 100)}%
            </Text>
          )}
        </View>
      </View>

      <View style={styles.legendList}>
        {coloredSlices.slice(0, 6).map((slice) => {
          const pct = Math.round((slice.value / total) * 100);
          const active = selectedId === slice.id;
          return (
            <Pressable
              key={slice.id}
              onPress={() => setSelectedId((prev) => (prev === slice.id ? null : slice.id))}
              style={[
                styles.legendRow,
                active && {
                  backgroundColor: palette.surfaceMuted,
                  borderColor: palette.border,
                  borderWidth: 1,
                  borderRadius: CYBER_RADII.control,
                },
              ]}
            >
              <View style={[styles.dot, { backgroundColor: slice.cyberColor }]} />
              <Text style={[styles.legendLabel, { color: palette.text }]} numberOfLines={1}>
                {slice.label}
              </Text>
              <Text style={[styles.legendValue, { color: palette.textSecondary }]}>
                {pct}% • {formatCurrency(slice.value, currencySymbol, true)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export interface MonthlyBarItem {
  label: string;
  income: number;
  expense: number;
}

export function MonthlyBarChart({
  data,
  palette,
  currencySymbol,
}: {
  data: MonthlyBarItem[];
  palette: FinancePalette;
  currencySymbol: string;
}) {
  const reducedMotion = useReducedMotion();
  const barProgress = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) {
      barProgress.value = 1;
    } else {
      barProgress.value = 0;
      barProgress.value = withTiming(1, { duration: 480, easing: Easing.out(Easing.cubic) });
    }
  }, [data, reducedMotion, barProgress]);

  const width = 320;
  const height = 165;
  const padBottom = 26;
  const padTop = 18;
  const chartHeight = height - padBottom - padTop;
  const maxVal = Math.max(100, ...data.flatMap((d) => [d.income, d.expense]));
  const groupWidth = width / Math.max(1, data.length);
  const barWidth = Math.min(14, (groupWidth - 14) / 2);

  return (
    <View style={{ alignItems: 'center' }}>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {data.map((item, idx) => {
          const xCenter = idx * groupWidth + groupWidth / 2;
          const incH = Math.max(3, (item.income / maxVal) * chartHeight);
          const expH = Math.max(3, (item.expense / maxVal) * chartHeight);
          return (
            <G key={item.label}>
              <AnimatedBarRect
                x={xCenter - barWidth - 2}
                baseBottom={padTop + chartHeight}
                targetHeight={incH}
                width={barWidth}
                fill={palette.income}
                progress={barProgress}
              />
              <AnimatedBarRect
                x={xCenter + 2}
                baseBottom={padTop + chartHeight}
                targetHeight={expH}
                width={barWidth}
                fill={palette.expense}
                progress={barProgress}
              />
              <SvgText
                x={xCenter}
                y={height - 6}
                fontSize="10"
                fontWeight="600"
                fill={palette.textMuted}
                textAnchor="middle"
              >
                {item.label}
              </SvgText>
            </G>
          );
        })}
      </Svg>
      <View style={styles.barLegend}>
        <View style={styles.barLegendItem}>
          <View style={[styles.dot, { backgroundColor: palette.income }]} />
          <Text style={{ color: palette.textSecondary, fontSize: 12, fontFamily: CYBER_FONTS.body }}>
            Income (peak {formatCurrency(Math.max(...data.map((d) => d.income), 0), currencySymbol, true)})
          </Text>
        </View>
        <View style={styles.barLegendItem}>
          <View style={[styles.dot, { backgroundColor: palette.expense }]} />
          <Text style={{ color: palette.textSecondary, fontSize: 12, fontFamily: CYBER_FONTS.body }}>
            Expense (peak {formatCurrency(Math.max(...data.map((d) => d.expense), 0), currencySymbol, true)})
          </Text>
        </View>
      </View>
    </View>
  );
}

export function TrendLineChart({
  values,
  labels,
  palette,
}: {
  values: number[];
  labels: string[];
  palette: FinancePalette;
}) {
  const reducedMotion = useReducedMotion();
  const reveal = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) {
      reveal.value = 1;
    } else {
      reveal.value = 0;
      reveal.value = withTiming(1, { duration: 480, easing: Easing.out(Easing.cubic) });
    }
  }, [values, reducedMotion, reveal]);

  const revealStyle = useAnimatedStyle(() => ({
    opacity: reveal.value,
    transform: [{ scaleY: 0.7 + 0.3 * reveal.value }],
  }));

  if (values.length < 2) {
    return (
      <View style={styles.emptyBox}>
        <Text style={{ color: palette.textMuted, fontSize: 13, fontFamily: CYBER_FONTS.body }}>
          Add more transactions to view trend line.
        </Text>
      </View>
    );
  }
  const width = 320;
  const height = 130;
  const padX = 12;
  const padY = 16;
  const padBottom = 22;
  const innerW = width - padX * 2;
  const innerH = height - padY - padBottom;
  const maxVal = Math.max(10, ...values);

  const pts = values.map((v, i) => {
    const x = padX + (i / (values.length - 1)) * innerW;
    const y = padY + innerH - (v / maxVal) * innerH;
    return { x, y };
  });

  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(padY + innerH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padY + innerH).toFixed(1)} Z`;

  return (
    <Animated.View style={revealStyle}>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        <Defs>
          <LinearGradient id="trendGrad" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor={palette.primary} stopOpacity="0.28" />
            <Stop offset="100%" stopColor={palette.primary} stopOpacity="0.02" />
          </LinearGradient>
        </Defs>
        <Path d={areaPath} fill="url(#trendGrad)" />
        <Path d={linePath} stroke={palette.primary} strokeWidth={2} fill="none" />
        {pts.map((p, i) => (
          <Rect key={i} x={p.x - 2.5} y={p.y - 2.5} width={5} height={5} fill={palette.primary} />
        ))}
        {labels.map((lbl, i) => {
          if (!lbl) return null;
          const x = padX + (i / (labels.length - 1)) * innerW;
          return (
            <SvgText
              key={i}
              x={x}
              y={height - 5}
              fontSize="9.5"
              fill={palette.textMuted}
              textAnchor="middle"
            >
              {lbl}
            </SvgText>
          );
        })}
      </Svg>
    </Animated.View>
  );
}

function AnimatedDonutSlice({
  cx,
  cy,
  r,
  stroke,
  strokeWidth,
  dashLength,
  circumference,
  dashOffset,
  sweep,
  onPress,
}: {
  cx: number;
  cy: number;
  r: number;
  stroke: string;
  strokeWidth: number;
  dashLength: number;
  circumference: number;
  dashOffset: number;
  sweep: SharedValue<number>;
  onPress: () => void;
}) {
  const animatedProps = useAnimatedProps(() => ({
    strokeDasharray: [Math.max(0, dashLength * sweep.value), circumference],
    strokeDashoffset: dashOffset * sweep.value,
  }));

  return (
    <AnimatedCircle
      cx={cx}
      cy={cy}
      r={r}
      stroke={stroke}
      strokeWidth={strokeWidth}
      fill="transparent"
      strokeLinecap="butt"
      animatedProps={animatedProps}
      onPress={onPress}
    />
  );
}

function AnimatedBarRect({
  x,
  baseBottom,
  targetHeight,
  width,
  fill,
  progress,
}: {
  x: number;
  baseBottom: number;
  targetHeight: number;
  width: number;
  fill: string;
  progress: SharedValue<number>;
}) {
  const animatedProps = useAnimatedProps(() => {
    const h = Math.max(2, targetHeight * progress.value);
    return {
      y: baseBottom - h,
      height: h,
    };
  });

  return <AnimatedRect x={x} width={width} rx={1} fill={fill} animatedProps={animatedProps} />;
}

const styles = StyleSheet.create({
  emptyBox: {
    paddingVertical: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  donutWrap: {
    alignItems: 'center',
    gap: 14,
  },
  donutCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    width: '56%',
  },
  donutCenterLabel: {
    fontSize: 9.5,
    fontFamily: CYBER_FONTS.heading,
    letterSpacing: 0.6,
  },
  donutCenterValue: {
    fontSize: 15,
    fontFamily: CYBER_FONTS.headingBold,
    marginTop: 2,
  },
  legendList: {
    width: '100%',
    gap: 6,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 5,
    paddingHorizontal: 8,
    gap: 8,
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 1,
  },
  legendLabel: {
    flex: 1,
    fontSize: 12.5,
    fontFamily: CYBER_FONTS.bodyMedium,
  },
  legendValue: {
    fontSize: 12,
    fontFamily: CYBER_FONTS.bodySemi,
  },
  barLegend: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 18,
    marginTop: 4,
  },
  barLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
});
