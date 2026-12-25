/**
 * The days the diary shows: weeks and months of the calendar on top, and the pages under
 * it. A day is a YYYY-MM-DD string. Pure, so scripts/verify-notes.mjs can load it from
 * plain Node.
 */
import { addDays, dayToDate, diffInDays } from './days';
import { compareEntries, entryDateOf, toYmd } from './diaryDate';
import { g2j, j2g, shamsiMonthLength } from './shamsi';

type Calendar = 'gregorian' | 'shamsi';
type Entry = { createdAt: number; entryDate?: number | null };

/** Year, month (1-12) and day of the month in the user's calendar. */
export function partsOf(day: string, calendar: Calendar): { year: number; month: number; date: number } {
  const [y, m, d] = day.split('-').map(Number);
  const [year, month, date] = calendar === 'shamsi' ? g2j(y, m, d) : [y, m, d];
  return { year, month, date };
}

/** How many days `day` is into its week, which starts on Saturday (Shamsi) or Sunday. */
const intoWeek = (day: string, calendar: Calendar) => (dayToDate(day).getDay() + (calendar === 'shamsi' ? 1 : 0)) % 7;

/** The seven days of the week `day` is in. */
export function weekOf(day: string, calendar: Calendar): string[] {
  const first = addDays(day, -intoWeek(day, calendar));
  return [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(first, n));
}

/** The days of the month `day` is in, and how many cells stay empty before the first. */
export function monthOf(day: string, calendar: Calendar): { days: string[]; blanks: number } {
  const { year, month } = partsOf(day, calendar);
  const [y, m, d] = calendar === 'shamsi' ? j2g(year, month, 1) : [year, month, 1];
  const first = toYmd(new Date(y, m - 1, d, 12).getTime());
  const length = calendar === 'shamsi' ? shamsiMonthLength(year, month) : new Date(year, month, 0).getDate();
  return { days: Array.from({ length }, (_, n) => addDays(first, n)), blanks: intoWeek(first, calendar) };
}

/** A day in the week or month before or after the one `day` is in. Null when all of it is still to come. */
export function turnTo(day: string, by: -1 | 1, span: 'week' | 'month', calendar: Calendar, today: string): string | null {
  const days = span === 'week' ? weekOf(day, calendar) : monthOf(day, calendar).days;
  if (by < 0) return addDays(days[0], -1);
  const next = addDays(days[days.length - 1], 1);
  if (diffInDays(next, today) < 0) return null;
  // Forward again to this week or month: today is what one looks for there.
  return (span === 'week' ? weekOf(next, calendar) : monthOf(next, calendar).days).includes(today) ? today : next;
}

/** The entries of each day, the last written first. */
export function entriesByDay<T extends Entry>(entries: T[]): Map<string, T[]> {
  const days = new Map<string, T[]>();
  for (const entry of [...entries].sort(compareEntries)) {
    const day = toYmd(entryDateOf(entry));
    const there = days.get(day);
    if (there) there.push(entry); else days.set(day, [entry]);
  }
  return days;
}

export type DiaryRow<T> =
  | { kind: 'day'; day: string; entries: T[] }
  /** Above the first page of a month that has passed. `count`: its days with entries. */
  | { kind: 'month'; day: string; count: number };

/**
 * The pages of the diary, newest first. Today always has one, and so has `blank`, a day
 * without entries that was picked in the calendar: it can be written on right there.
 */
export function diaryRows<T extends Entry>(byDay: Map<string, T[]>, today: string, blank: string | null, calendar: Calendar): DiaryRow<T>[] {
  const monthKey = (day: string) => { const { year, month } = partsOf(day, calendar); return `${year}-${month}`; };
  const days = [...new Set([today, ...(blank ? [blank] : []), ...byDay.keys()])].sort().reverse();
  const counts = new Map<string, number>();
  for (const day of byDay.keys()) counts.set(monthKey(day), (counts.get(monthKey(day)) ?? 0) + 1);
  return days.flatMap((day, i): DiaryRow<T>[] => {
    const page: DiaryRow<T> = { kind: 'day', day, entries: byDay.get(day) ?? [] };
    if (i === 0 || monthKey(days[i - 1]) === monthKey(day)) return [page];
    return [{ kind: 'month', day, count: counts.get(monthKey(day)) ?? 0 }, page];
  });
}
