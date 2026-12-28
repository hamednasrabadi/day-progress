/**
 * A new diary's first three weeks: day N of 21, each day a tiny sky, today ringed. It stands in for the last five weeks
 * until the diary is a month old.
 */
import React, { useMemo } from 'react';
import type { CalendarSystem } from '../../store/useAppStore';
import { tr } from '../../lib/i18n';
import { FIRST_WEEKS, firstWeeksDay, firstWeeksDays } from '../../lib/diaryYear';
import { DaySkies, Weeks, type DayLook } from './DaySky';
import type { Paper } from './shared';

export const FirstWeeks = React.memo(function FirstWeeks({ first, today, calSystem, paper: C, dark, look, onOpen, onYear }: {
  /** The first day with something in it, or null. */
  first: string | null; today: string; calSystem: CalendarSystem; paper: Paper; dark: boolean; look: (ymd: string) => DayLook; onOpen: (ymd: string) => void;
  /** Open the year. */
  onYear: () => void;
}) {
  const n = firstWeeksDay(first, today) ?? FIRST_WEEKS;
  const rows = useMemo(() => {
    const days = firstWeeksDays(first, today);
    return [0, 1, 2].map((r) => days.slice(r * 7, r * 7 + 7));
  }, [first, today]);
  return (
    <Weeks title={n <= FIRST_WEEKS ? tr('Day {n} of {total}', { n, total: FIRST_WEEKS }) : tr('The first three weeks')} paper={C} onYear={onYear}>
      <DaySkies rows={rows} today={today} calSystem={calSystem} paper={C} dark={dark} look={look} onOpen={onOpen} />
    </Weeks>
  );
});
