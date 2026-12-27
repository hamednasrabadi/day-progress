/**
 * The year as the diary shows it: twelve months of the user's calendar, each with the days it
 * has. A day is a YYYY-MM-DD string. Pure, so scripts/verify-notes.mjs can load it from plain Node.
 */
import { monthOf, partsOf } from './diaryDays';
import { j2g } from './shamsi';

type Calendar = 'gregorian' | 'shamsi';

const pad = (n: number, width: number) => String(n).padStart(width, '0');

/** The first day of a month (1-12) of a year in the user's calendar. */
export function monthStart(year: number, month: number, calendar: Calendar): string {
  const [y, m, d] = calendar === 'shamsi' ? j2g(year, month, 1) : [year, month, 1];
  return `${pad(y, 4)}-${pad(m, 2)}-${pad(d, 2)}`;
}

/** The year `day` is in, in the user's calendar. */
export const yearOf = (day: string, calendar: Calendar): number => partsOf(day, calendar).year;

/** Its twelve months: the days, and how many cells stay empty before the first (weeks start on Saturday in Shamsi). */
export function monthsOfYear(year: number, calendar: Calendar): { month: number; days: string[]; blanks: number }[] {
  return Array.from({ length: 12 }, (_, n) => ({ month: n + 1, ...monthOf(monthStart(year, n + 1, calendar), calendar) }));
}

/** The first year a diary with days on `days` goes back to, never later than `thisYear`. */
export function firstYear(days: Iterable<string>, thisYear: number, calendar: Calendar): number {
  let first = thisYear;
  for (const day of days) first = Math.min(first, yearOf(day, calendar));
  return first;
}
