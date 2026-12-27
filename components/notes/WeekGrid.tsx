/**
 * The last five weeks, each day a tiny sky: its mood, a white dot when it has words, an empty
 * dashed sun when nothing was kept. Tapping a day goes to its page. Days to come are a dot.
 */
import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import type { CalendarSystem } from '../../store/useAppStore';
import { Text } from '../../lib/typography';
import { num, tr } from '../../lib/i18n';
import { WEEKDAYS, WEEKDAYS_MIN, WEEKDAYS_MIN_FROM_SATURDAY } from '../../lib/i18n/dates';
import { addDays, dayToDate } from '../../lib/days';
import { weekOf, partsOf } from '../../lib/diaryDays';
import type { Paper } from './shared';
import { SkyTile } from './SkyTile';

/** How a day shows: its mood and whether it has words. */
export type DayLook = { mood: string | null; words: boolean };

export function WeekGrid({ today, calSystem, paper: C, dark, look, onOpen, onYear }: {
  today: string; calSystem: CalendarSystem; paper: Paper; dark: boolean; look: (ymd: string) => DayLook; onOpen: (ymd: string) => void;
  /** Open the year. */
  onYear: () => void;
}) {
  const thisWeek = weekOf(today, calSystem);
  const weeks = [4, 3, 2, 1, 0].map((n) => thisWeek.map((d) => addDays(d, -7 * n)));
  const names = calSystem === 'shamsi' ? WEEKDAYS_MIN_FROM_SATURDAY : WEEKDAYS_MIN;
  return (
    <View style={{ marginTop: 18 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
        <Text style={{ flex: 1, color: C.ink, fontSize: 17, fontWeight: '700' }}>{tr('Last five weeks')}</Text>
        <TouchableOpacity onPress={() => { Haptics.selectionAsync(); onYear(); }} hitSlop={8} accessibilityRole="button" style={{ paddingHorizontal: 12, paddingVertical: 5, borderRadius: 99, borderWidth: 1, borderColor: C.line }}>
          <Text style={{ color: C.sub, fontSize: 12.5, fontWeight: '700' }}>{tr('Year')}</Text>
        </TouchableOpacity>
      </View>
      <View style={{ flexDirection: 'row', marginBottom: 6 }}>
        {names.map((n, i) => <Text key={i} style={{ flex: 1, textAlign: 'center', color: C.faint, fontSize: 12, fontWeight: '700' }}>{n}</Text>)}
      </View>
      <View style={{ gap: 7 }}>
        {weeks.map((week, w) => (
          <View key={w} style={{ flexDirection: 'row', gap: 7 }}>
            {week.map((ymd) => {
              const future = ymd > today;
              if (future) return <View key={ymd} style={{ flex: 1, aspectRatio: 1, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: 3, height: 3, borderRadius: 2, backgroundColor: C.line }} /></View>;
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
