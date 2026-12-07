import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';

import { FinancePalette } from '@/constants/financeTheme';
import { formatCurrency } from '@/utils/format';

export interface DonutSlice {
  id: string;
  label: string;
  value: number;
  color: string;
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
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const total = slices.reduce((s, x) => s + x.value, 0);

  if (total <= 0) {
    return (
      <View style={styles.emptyBox}>
        <Text style={{ color: palette.textMuted, fontSize: 13 }}>
          No expense data for this period yet.
        </Text>
      </View>
    );
  }

  const radius = size * 0.36;
  const strokeWidth = size * 0.14;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;

  let cumulativePct = 0;
  const selectedSlice = slices.find((s) => s.id === selectedId) || null;

  return (
    <View style={styles.donutWrap}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={size} height={size}>
          <G rotation="-90" origin={`${center}, ${center}`}>
            {slices.map((slice) => {
              const pct = slice.value / total;
              const dashLength = Math.max(0, pct * circumference - 2);
              const dashOffset = -cumulativePct * circumference;
              cumulativePct += pct;
              const isSelected = selectedId === slice.id;
              return (
                <Circle
                  key={slice.id}
                  cx={center}
                  cy={center}
                  r={radius}
                  stroke={slice.color}
                  strokeWidth={isSelected ? strokeWidth + 5 : strokeWidth}
                  strokeDasharray={`${dashLength} ${circumference}`}
                  strokeDashoffset={dashOffset}
                  fill="transparent"
                  strokeLinecap="butt"
                  onPress={() => setSelectedId((prev) => (prev === slice.id ? null : slice.id))}
                />
              );
            })}
          </G>
        </Svg>
        <View style={styles.donutCenter} pointerEvents="none">
          <Text style={[styles.donutCenterLabel, { color: palette.textMuted }]} numberOfLines={1}>
            {selectedSlice ? selectedSlice.label : 'Total Spend'}
          </Text>
          <Text style={[styles.donutCenterValue, { color: palette.text }]} numberOfLines={1}>
            {formatCurrency(selectedSlice ? selectedSlice.value : total, currencySymbol, true)}
          </Text>
          {selectedSlice && (
            <Text style={{ color: selectedSlice.color, fontSize: 11, fontWeight: '700' }}>
              {Math.round((selectedSlice.value / total) * 100)}%
            </Text>
          )}
        </View>
      </View>

      <View style={styles.legendList}>
        {slices.slice(0, 6).map((slice) => {
          const pct = Math.round((slice.value / total) * 100);
          const active = selectedId === slice.id;
          return (
            <Pressable
              key={slice.id}
              onPress={() => setSelectedId((prev) => (prev === slice.id ? null : slice.id))}
              style={[
                styles.legendRow,
                active && { backgroundColor: palette.surfaceMuted, borderRadius: 8 },
              ]}
            >
              <View style={[styles.dot, { backgroundColor: slice.color }]} />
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
              <Rect
                x={xCenter - barWidth - 2}
                y={padTop + chartHeight - incH}
                width={barWidth}
                height={incH}
                rx={4}
                fill={palette.income}
              />
              <Rect
                x={xCenter + 2}
                y={padTop + chartHeight - expH}
                width={barWidth}
                height={expH}
                rx={4}
                fill={palette.expense}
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
          <Text style={{ color: palette.textSecondary, fontSize: 12 }}>
            Income (peak {formatCurrency(Math.max(...data.map((d) => d.income), 0), currencySymbol, true)})
          </Text>
        </View>
        <View style={styles.barLegendItem}>
          <View style={[styles.dot, { backgroundColor: palette.expense }]} />
          <Text style={{ color: palette.textSecondary, fontSize: 12 }}>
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
  if (values.length < 2) {
    return (
      <View style={styles.emptyBox}>
        <Text style={{ color: palette.textMuted, fontSize: 13 }}>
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
    <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
      <Defs>
        <LinearGradient id="trendGrad" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor={palette.primary} stopOpacity="0.32" />
          <Stop offset="100%" stopColor={palette.primary} stopOpacity="0.02" />
        </LinearGradient>
      </Defs>
      <Path d={areaPath} fill="url(#trendGrad)" />
      <Path d={linePath} stroke={palette.primary} strokeWidth={2.5} fill="none" />
      {pts.map((p, i) => (
        <Circle key={i} cx={p.x} cy={p.y} r={3} fill={palette.primary} />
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
  );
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
    fontSize: 11,
    fontWeight: '600',
  },
  donutCenterValue: {
    fontSize: 17,
    fontWeight: '800',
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
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  legendValue: {
    fontSize: 12,
    fontWeight: '600',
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
