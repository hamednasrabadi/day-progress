/**
 * The last five weeks, each day a tiny sky: its mood, a white dot when it has words, an empty
 * dashed sun when nothing was kept. Tapping a day goes to its page. Days to come are a dot.
 */
import React, { useMemo } from 'react';
import { View } from 'react-native';
import type { CalendarSystem } from '../../store/useAppStore';
import { Text } from '../../lib/typography';
import { tr } from '../../lib/i18n';
import { WEEKDAYS_MIN, WEEKDAYS_MIN_FROM_SATURDAY } from '../../lib/i18n/dates';
import { addDays } from '../../lib/days';
import { weekOf } from '../../lib/diaryDays';
import { DaySkies, Weeks, type DayLook } from './DaySky';
import type { Paper } from './shared';

export const WeekGrid = React.memo(function WeekGrid({ today, calSystem, paper: C, dark, look, onOpen, onYear }: {
  today: string; calSystem: CalendarSystem; paper: Paper; dark: boolean; look: (ymd: string) => DayLook; onOpen: (ymd: string) => void;
  /** Open the year. */
  onYear: () => void;
}) {
  const weeks = useMemo(() => {
    const thisWeek = weekOf(today, calSystem);
    return [4, 3, 2, 1, 0].map((n) => thisWeek.map((d) => addDays(d, -7 * n)));
  }, [today, calSystem]);
  const names = calSystem === 'shamsi' ? WEEKDAYS_MIN_FROM_SATURDAY : WEEKDAYS_MIN;
  return (
    <Weeks title={tr('Last five weeks')} paper={C} onYear={onYear}>
      <View style={{ flexDirection: 'row', marginBottom: 6 }}>
        {names.map((n, i) => <Text key={i} style={{ flex: 1, textAlign: 'center', color: C.faint, fontSize: 12, fontWeight: '700' }}>{n}</Text>)}
      </View>
      <DaySkies rows={weeks} today={today} calSystem={calSystem} paper={C} dark={dark} look={look} onOpen={onOpen} />
    </Weeks>
  );
});
