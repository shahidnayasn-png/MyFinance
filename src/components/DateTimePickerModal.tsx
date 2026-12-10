import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { CYBER_FONTS, CYBER_RADII } from '@/constants/financeTheme';
import { usePalette } from '@/hooks/usePalette';
import { formatMonthLabel, getMonthKey, getTodayISO, shiftMonthKey, toISODate } from '@/utils/format';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function DatePickerModal({
  visible,
  value,
  onSelect,
  onClose,
}: {
  visible: boolean;
  value: string; // YYYY-MM-DD
  onSelect: (dateISO: string) => void;
  onClose: () => void;
}) {
  const palette = usePalette();
  const [monthKey, setMonthKey] = useState(() => getMonthKey(value || getTodayISO()));

  const cells = useMemo(() => {
    const [y, m] = monthKey.split('-').map(Number);
    const firstDay = new Date(y, m - 1, 1).getDay();
    const daysInMonth = new Date(y, m, 0).getDate();
    const arr: (string | null)[] = [];
    for (let i = 0; i < firstDay; i++) arr.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      arr.push(`${monthKey}-${String(d).padStart(2, '0')}`);
    }
    while (arr.length % 7 !== 0) arr.push(null);
    return arr;
  }, [monthKey]);

  const tomorrowISO = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return toISODate(d);
  }, []);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.dialog, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.title, { color: palette.text }]}>Select Date</Text>

          <View style={styles.quickRow}>
            <Pressable
              onPress={() => {
                onSelect(getTodayISO());
                onClose();
              }}
              style={[
                styles.quickChip,
                { backgroundColor: palette.primarySoft, borderColor: palette.primary, borderWidth: 1 },
              ]}
            >
              <Text style={{ color: palette.primary, fontFamily: CYBER_FONTS.heading, fontSize: 11 }}>
                TODAY
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                onSelect(tomorrowISO);
                onClose();
              }}
              style={[
                styles.quickChip,
                { backgroundColor: palette.primarySoft, borderColor: palette.primary, borderWidth: 1 },
              ]}
            >
              <Text style={{ color: palette.primary, fontFamily: CYBER_FONTS.heading, fontSize: 11 }}>
                TOMORROW
              </Text>
            </Pressable>
          </View>

          <View style={styles.monthBar}>
            <Pressable
              onPress={() => setMonthKey((m) => shiftMonthKey(m, -1))}
              style={[styles.arrowBtn, { backgroundColor: palette.surfaceMuted }]}
            >
              <Ionicons name="chevron-back" size={18} color={palette.text} />
            </Pressable>
            <Text style={{ color: palette.text, fontWeight: '800', fontSize: 15 }}>
              {formatMonthLabel(monthKey)}
            </Text>
            <Pressable
              onPress={() => setMonthKey((m) => shiftMonthKey(m, 1))}
              style={[styles.arrowBtn, { backgroundColor: palette.surfaceMuted }]}
            >
              <Ionicons name="chevron-forward" size={18} color={palette.text} />
            </Pressable>
          </View>

          <View style={styles.weekRow}>
            {WEEKDAYS.map((w, idx) => (
              <Text key={idx} style={[styles.weekCell, { color: palette.textMuted }]}>
                {w}
              </Text>
            ))}
          </View>

          <View style={styles.grid}>
            {cells.map((dateStr, idx) => {
              if (!dateStr) return <View key={`e_${idx}`} style={styles.dayCell} />;
              const selected = dateStr === value;
              return (
                <Pressable
                  key={dateStr}
                  onPress={() => {
                    onSelect(dateStr);
                    onClose();
                  }}
                  style={[
                    styles.dayCell,
                    selected && { backgroundColor: palette.primary, borderRadius: CYBER_RADII.control },
                  ]}
                >
                  <Text
                    style={{
                      color: selected ? palette.primaryText : palette.text,
                      fontFamily: selected ? CYBER_FONTS.headingBold : CYBER_FONTS.bodyMedium,
                      fontSize: 13,
                    }}
                  >
                    {Number(dateStr.slice(8, 10))}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable onPress={onClose} style={[styles.closeBtn, { backgroundColor: palette.surfaceMuted }]}>
            <Text style={{ color: palette.textSecondary, fontWeight: '700' }}>Close</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

export function TimePickerModal({
  visible,
  value,
  onSelect,
  onClose,
}: {
  visible: boolean;
  value: string; // HH:mm
  onSelect: (timeHHMM: string) => void;
  onClose: () => void;
}) {
  const palette = usePalette();
  const [hInit, mInit] = (value || '09:00').split(':').map(Number);
  const [hour, setHour] = useState(isNaN(hInit) ? 9 : hInit);
  const [minute, setMinute] = useState(isNaN(mInit) ? 0 : mInit);

  const formatted = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.dialog, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.title, { color: palette.text }]}>Select Time ({formatted})</Text>

          <Text style={[styles.subLabel, { color: palette.textMuted }]}>Hour</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {HOURS.map((h) => {
              const active = h === hour;
              return (
                <Pressable
                  key={h}
                  onPress={() => setHour(h)}
                  style={[
                    styles.timeChip,
                    {
                      backgroundColor: active ? palette.primary : palette.surfaceMuted,
                      borderColor: active ? palette.primary : palette.border,
                      borderWidth: 1,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? palette.primaryText : palette.text,
                      fontFamily: active ? CYBER_FONTS.headingBold : CYBER_FONTS.bodySemi,
                      fontSize: 13,
                    }}
                  >
                    {String(h).padStart(2, '0')}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <Text style={[styles.subLabel, { color: palette.textMuted }]}>Minute</Text>
          <View style={styles.minGrid}>
            {MINUTES.map((m) => {
              const active = m === minute;
              return (
                <Pressable
                  key={m}
                  onPress={() => setMinute(m)}
                  style={[
                    styles.minChip,
                    {
                      backgroundColor: active ? palette.primary : palette.surfaceMuted,
                      borderColor: active ? palette.primary : palette.border,
                      borderWidth: 1,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? palette.primaryText : palette.text,
                      fontFamily: active ? CYBER_FONTS.headingBold : CYBER_FONTS.bodySemi,
                      fontSize: 13,
                    }}
                  >
                    :{String(m).padStart(2, '0')}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
            <Pressable
              onPress={onClose}
              style={[
                styles.closeBtn,
                { flex: 1, backgroundColor: palette.surfaceMuted, borderColor: palette.border, borderWidth: 1 },
              ]}
            >
              <Text style={{ color: palette.textSecondary, fontFamily: CYBER_FONTS.bodySemi }}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                onSelect(formatted);
                onClose();
              }}
              style={[styles.closeBtn, { flex: 1, backgroundColor: palette.primary }]}
            >
              <Text style={{ color: palette.primaryText, fontFamily: CYBER_FONTS.headingBold }}>SET TIME</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(8,8,8,0.82)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  dialog: {
    width: '100%',
    maxWidth: 360,
    borderRadius: CYBER_RADII.card,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  title: { fontSize: 15, fontFamily: CYBER_FONTS.headingBold, textAlign: 'center', letterSpacing: 0.6 },
  quickRow: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  quickChip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: CYBER_RADII.control },
  monthBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrowBtn: { width: 34, height: 34, borderRadius: CYBER_RADII.control, alignItems: 'center', justifyContent: 'center' },
  weekRow: { flexDirection: 'row' },
  weekCell: { flex: 1, textAlign: 'center', fontSize: 11, fontFamily: CYBER_FONTS.heading },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: { width: '14.285%', height: 36, alignItems: 'center', justifyContent: 'center' },
  closeBtn: { paddingVertical: 11, borderRadius: CYBER_RADII.control, alignItems: 'center' },
  subLabel: { fontSize: 11, fontFamily: CYBER_FONTS.heading, textTransform: 'uppercase' },
  chipRow: { gap: 6, paddingVertical: 2 },
  timeChip: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: CYBER_RADII.control },
  minGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  minChip: { width: '22.5%', paddingVertical: 9, borderRadius: CYBER_RADII.control, alignItems: 'center' },
});
