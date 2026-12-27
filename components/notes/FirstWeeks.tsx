/**
 * A new diary's first three weeks: day N of 21, each day a tiny sky, today ringed. It stands in for the last five weeks
 * until the diary is a month old.
 */
import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import type { CalendarSystem } from '../../store/useAppStore';
import { Text } from '../../lib/typography';
import { num, tr } from '../../lib/i18n';
import { WEEKDAYS } from '../../lib/i18n/dates';
import { dayToDate } from '../../lib/days';
import { partsOf } from '../../lib/diaryDays';
import { FIRST_WEEKS, firstWeeksDay, firstWeeksDays } from '../../lib/diaryYear';
import type { Paper } from './shared';
import { SkyTile } from './SkyTile';
import type { DayLook } from './WeekGrid';

export function FirstWeeks({ first, today, calSystem, paper: C, dark, look, onOpen, onYear }: {
  /** The first day with something in it, or null. */
  first: string | null; today: string; calSystem: CalendarSystem; paper: Paper; dark: boolean; look: (ymd: string) => DayLook; onOpen: (ymd: string) => void;
  /** Open the year. */
  onYear: () => void;
}) {
  const n = firstWeeksDay(first, today) ?? FIRST_WEEKS;
  const days = firstWeeksDays(first, today);
  const rows = [0, 1, 2].map((r) => days.slice(r * 7, r * 7 + 7));
  return (
    <View style={{ marginTop: 18 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
        <Text style={{ flex: 1, color: C.ink, fontSize: 17, fontWeight: '700' }}>{n <= FIRST_WEEKS ? tr('Day {n} of {total}', { n, total: FIRST_WEEKS }) : tr('The first three weeks')}</Text>
        <TouchableOpacity onPress={() => { Haptics.selectionAsync(); onYear(); }} hitSlop={8} accessibilityRole="button" style={{ paddingHorizontal: 12, paddingVertical: 5, borderRadius: 99, borderWidth: 1, borderColor: C.line }}>
          <Text style={{ color: C.sub, fontSize: 12.5, fontWeight: '700' }}>{tr('Year')}</Text>
        </TouchableOpacity>
      </View>
      <View style={{ gap: 7 }}>
        {rows.map((row, r) => (
          <View key={r} style={{ flexDirection: 'row', gap: 7 }}>
            {row.map((ymd) => {
              if (ymd > today) return <View key={ymd} style={{ flex: 1, aspectRatio: 1, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: 3, height: 3, borderRadius: 2, backgroundColor: C.line }} /></View>;
              const l = look(ymd);
              const here = ymd === today;
              return (
                <TouchableOpacity key={ymd} onPress={() => { Haptics.selectionAsync(); onOpen(ymd); }} activeOpacity={0.7} accessibilityRole="button"
                  accessibilityLabel={`${WEEKDAYS[dayToDate(ymd).getDay()]} ${num(partsOf(ymd, calSystem).date)}. ${l.mood ? tr('Written') : tr('Nothing written')}`}
                  style={{ flex: 1, aspectRatio: 1, borderRadius: 11, borderWidth: 2, borderColor: here ? C.ink : 'transparent', padding: here ? 2 : 0 }}>
                  <SkyTile mood={l.mood} words={l.words} dark={dark} radius={9} />
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}
