/**
 * CalendarPicker — month grid date picker. Supports Gregorian + Shamsi.
 *
 * The one calendar of the app: tasks, challenges, the diary.
 *
 * The theme prop accepts any object with the subset of color tokens this component needs.
 */

import React, { useState } from 'react';
import { View, TouchableOpacity } from 'react-native';
import { Text } from '../lib/typography';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { num } from '../lib/i18n';
import { GREGORIAN_MONTHS, SHAMSI_MONTHS, WEEKDAYS_MIN, WEEKDAYS_MIN_FROM_SATURDAY } from '../lib/i18n/dates';
import { dirIcon } from '../lib/rtl';
import { g2j, j2g, shamsiMonthLength } from '../lib/shamsi';

export type CalendarSystem = 'gregorian' | 'shamsi';

type MinimalTheme = {
  bg: string;
  border: string;
  textMain: string;
  textSub: string;
};

type Props = {
  value: string;
  onChange: (next: string) => void;
  theme: MinimalTheme;
  calSystem: CalendarSystem;
  minDate?: string; // YYYY-MM-DD; dates before this are disabled
  // Default behavior is to disable any date earlier than today — Timeline's
  // "schedule a one-time block" use case. Diary backdating wants the
  // opposite: dates BEFORE today are exactly what's selectable. Setting
  // allowPast bypasses the past-disable check; combine with `maxDate` to
  // cap the range on the other side.
  allowPast?: boolean;
  // YYYY-MM-DD; dates after this are disabled. Pair with allowPast to make
  // a "past-only" picker (e.g. diary entries can't be in the future).
  maxDate?: string;
  // Tapping the selected day clears it (onChange gets ''). Set `required` where a
  // date must always be there: the tap then just confirms the same day.
  required?: boolean;
  /** YYYY-MM-DD → color of a dot under that day. */
  marks?: Record<string, string>;
  /** Today stands out: heavier, with a small dot. */
  markToday?: boolean;
};

export const CalendarPicker: React.FC<Props> = ({ value, onChange, theme, calSystem, minDate, allowPast, maxDate, required, marks, markToday }) => {
  const isShamsi = calSystem === 'shamsi';
  const today = new Date();

  const initView = () => {
    if (value) {
      const [gy, gm, gd] = value.split('-').map(Number);
      if (isShamsi) { const [jy, jm] = g2j(gy, gm, gd); return { y: jy, m: jm }; }
      return { y: gy, m: gm };
    }
    if (isShamsi) { const [jy, jm] = g2j(today.getFullYear(), today.getMonth() + 1, today.getDate()); return { y: jy, m: jm }; }
    return { y: today.getFullYear(), m: today.getMonth() + 1 };
  };

  const init = initView();
  const [vy, setVy] = useState(init.y);
  const [vm, setVm] = useState(init.m);

  const changeMonth = (dir: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    let nm = vm + dir;
    let ny = vy;
    if (nm > 12) { nm = 1; ny++; }
    else if (nm < 1) { nm = 12; ny--; }
    setVm(nm); setVy(ny);
  };

  const buildGrid = () => {
    if (isShamsi) {
      const dim = shamsiMonthLength(vy, vm);
      const [gy, gm, gd] = j2g(vy, vm, 1);
      const first = new Date(gy, gm - 1, gd).getDay();
      const offset = (first + 1) % 7;
      return { dim, offset };
    }
    return { dim: new Date(vy, vm, 0).getDate(), offset: new Date(vy, vm - 1, 1).getDay() };
  };

  const { dim, offset } = buildGrid();
  const monthLabel = isShamsi ? `${SHAMSI_MONTHS[vm - 1]} ${num(vy)}` : `${GREGORIAN_MONTHS[vm - 1]} ${num(vy)}`;
  const wdays = isShamsi ? WEEKDAYS_MIN_FROM_SATURDAY : WEEKDAYS_MIN;

  const isSelected = (d: number): boolean => {
    let gy = vy, gm = vm, gd = d;
    if (isShamsi) [gy, gm, gd] = j2g(vy, vm, d);
    return value === `${gy}-${String(gm).padStart(2, '0')}-${String(gd).padStart(2, '0')}`;
  };

  const now = new Date();
  now.setHours(0, 0, 0, 0);

  return (
    <View style={{ backgroundColor: theme.bg, borderRadius: 12, padding: 10, borderWidth: 1, borderColor: theme.border }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <TouchableOpacity onPress={() => changeMonth(-1)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Feather name={dirIcon('chevron-left')} size={18} color={theme.textMain} />
        </TouchableOpacity>
        <Text style={{ color: theme.textMain, fontWeight: '900', fontSize: 13 }}>{monthLabel}</Text>
        <TouchableOpacity onPress={() => changeMonth(1)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Feather name={dirIcon('chevron-right')} size={18} color={theme.textMain} />
        </TouchableOpacity>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {wdays.map((d, i) => (
          <Text key={i} style={{ width: '14.28%', textAlign: 'center', color: theme.textSub, fontSize: 10, fontWeight: '900', paddingVertical: 4 }}>{d}</Text>
        ))}
        {Array.from({ length: offset }).map((_, i) => <View key={`b${i}`} style={{ width: '14.28%', height: 32 }} />)}
        {Array.from({ length: dim }, (_, i) => i + 1).map(d => {
          const sel = isSelected(d);
          let gy = vy, gm = vm, gd = d;
          if (isShamsi) [gy, gm, gd] = j2g(vy, vm, d);
          const thisStr = `${gy}-${String(gm).padStart(2, '0')}-${String(gd).padStart(2, '0')}`;
          const isPast = !allowPast && new Date(gy, gm - 1, gd).getTime() < now.getTime();
          const beforeMin = !!minDate && thisStr < minDate;
          const afterMax = !!maxDate && thisStr > maxDate;
          const isDisabled = isPast || beforeMin || afterMax;
          const isToday = !!markToday && new Date(gy, gm - 1, gd).getTime() === now.getTime();
          return (
            <TouchableOpacity
              key={d}
              disabled={isDisabled}
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onChange(sel && !required ? '' : thisStr); }}
              style={{ width: '14.28%', height: 32, justifyContent: 'center', alignItems: 'center', borderRadius: 8, backgroundColor: sel ? theme.textMain : 'transparent', opacity: isDisabled ? 0.2 : 1 }}
            >
              <Text style={{ color: sel ? theme.bg : theme.textMain, fontWeight: sel || isToday ? '900' : '600', fontSize: 13 }}>{num(d)}</Text>
              {isToday && !sel ? <View style={{ width: 3, height: 3, borderRadius: 1.5, backgroundColor: theme.textMain, marginTop: 1 }} /> : null}
              {marks?.[thisStr] ? <View style={{ position: 'absolute', bottom: 2, width: 5, height: 5, borderRadius: 3, backgroundColor: marks[thisStr] }} /> : null}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};
