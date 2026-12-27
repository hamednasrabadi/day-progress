/**
 * The week of the day on screen, seven tiny skies under the header of a day's page: the day itself
 * ringed, days to come greyed out. The arrows turn the week; under them it says how many of the
 * seven have a sky.
 */
import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import type { CalendarSystem } from '../../store/useAppStore';
import { Text } from '../../lib/typography';
import { num, tr } from '../../lib/i18n';
import { GREGORIAN_MONTHS, SHAMSI_MONTHS, WEEKDAYS, WEEKDAYS_MIN, WEEKDAYS_MIN_FROM_SATURDAY } from '../../lib/i18n/dates';
import { dayToDate } from '../../lib/days';
import { partsOf, weekOf } from '../../lib/diaryDays';
import { dirIcon } from '../../lib/rtl';
import type { Paper } from './shared';
import { SkyTile } from './SkyTile';
import type { DayLook } from './WeekGrid';

/** "21 to 27 Azar", with the month on both ends when the week crosses one. */
export function weekLabel(week: string[], calSystem: CalendarSystem): string {
  const [a, b] = [partsOf(week[0], calSystem), partsOf(week[6], calSystem)];
  const names = calSystem === 'shamsi' ? SHAMSI_MONTHS : GREGORIAN_MONTHS;
  const from = a.month === b.month ? num(a.date) : `${num(a.date)} ${names[a.month - 1]}`;
  return tr('week|{a} to {b}', { a: from, b: `${num(b.date)} ${names[b.month - 1]}` });
}

export function WeekStrip({ day, today, calSystem, paper: C, dark, look, onPick, onWeek }: {
  day: string; today: string; calSystem: CalendarSystem; paper: Paper; dark: boolean;
  look: (ymd: string) => DayLook;
  onPick: (ymd: string) => void;
  /** Turn the week: -1 earlier, 1 later. */
  onWeek: (by: -1 | 1) => void;
}) {
  const week = weekOf(day, calSystem);
  const names = calSystem === 'shamsi' ? WEEKDAYS_MIN_FROM_SATURDAY : WEEKDAYS_MIN;
  const kept = week.filter((d) => d <= today && look(d).mood).length;
  const total = week.filter((d) => d <= today).length;
  const later = week[6] < today;
  const arrow = (by: -1 | 1, icon: 'chevron-left' | 'chevron-right', label: string, enabled: boolean) => (
    <TouchableOpacity onPress={() => { Haptics.selectionAsync(); onWeek(by); }} disabled={!enabled} hitSlop={8} accessibilityRole="button" accessibilityLabel={label}
      style={{ width: 40, height: 36, alignItems: 'center', justifyContent: 'center', opacity: enabled ? 1 : 0.25 }}>
      <Feather name={dirIcon(icon)} size={20} color={C.sub} />
    </TouchableOpacity>
  );
  return (
    <View style={{ paddingHorizontal: 14, paddingBottom: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {arrow(-1, 'chevron-left', tr('week|Earlier week'), true)}
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={{ color: C.ink, fontSize: 14, fontWeight: '700' }}>{weekLabel(week, calSystem)}</Text>
          <Text style={{ color: C.sub, fontSize: 12, fontWeight: '600' }}>{tr('week|{kept} of {total}', { kept, total })}</Text>
        </View>
        {arrow(1, 'chevron-right', tr('week|Later week'), later)}
      </View>
      <View style={{ flexDirection: 'row', gap: 4, marginTop: 4 }}>
        {week.map((ymd, i) => {
          const future = ymd > today;
          const here = ymd === day;
          const l = look(ymd);
          return (
            <TouchableOpacity key={ymd} onPress={() => { Haptics.selectionAsync(); onPick(ymd); }} disabled={future} accessibilityRole="button" accessibilityState={{ selected: here, disabled: future }}
              accessibilityLabel={`${WEEKDAYS[dayToDate(ymd).getDay()]} ${num(partsOf(ymd, calSystem).date)}. ${l.mood ? tr('Written') : tr('Nothing written')}`}
              style={{ flex: 1, alignItems: 'center', gap: 4, paddingTop: 5, paddingBottom: 4, borderRadius: 14, backgroundColor: here ? C.soft : 'transparent', opacity: future ? 0.35 : 1 }}>
              <Text style={{ color: C.faint, fontSize: 12, fontWeight: '700' }}>{names[i]}</Text>
              <View style={{ width: '82%', aspectRatio: 1 }}>{future ? null : <SkyTile mood={l.mood} words={l.words} dark={dark} radius={9} />}</View>
              <Text style={{ color: here ? C.ink : C.sub, fontSize: 12, fontWeight: '700' }}>{num(partsOf(ymd, calSystem).date)}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}
