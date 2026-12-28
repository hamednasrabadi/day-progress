/**
 * The year as the diary shows it: twelve months of the user's calendar, each with the days it
 * has. A day is a YYYY-MM-DD string. Pure, so scripts/verify-notes.mjs can load it from plain Node.
 */
import { addDays, diffInDays } from './days';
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

/** How long a new diary shows its first weeks, counted from the first day with something in it. */
export const FIRST_WEEKS = 21;
const FIRST_WEEKS_SHOWN = 30;

/**
 * Which day of the first weeks `today` is (1 on the first day with something in it, or today when
 * there is none yet); null from the 30th day on, when the weeks take over.
 */
export function firstWeeksDay(first: string | null, today: string): number | null {
  const n = first ? diffInDays(first, today) + 1 : 1;
  return n < FIRST_WEEKS_SHOWN ? Math.max(1, n) : null;
}

/** The 21 days of the first weeks, from the first day with something in it (or today). */
export const firstWeeksDays = (first: string | null, today: string): string[] =>
  Array.from({ length: FIRST_WEEKS }, (_, i) => addDays(first ?? today, i));

/** Morning, the middle of the day, or evening: what Today puts first. */
export const periodOf = (hour: number): 'morning' | 'day' | 'evening' => (hour < 12 ? 'morning' : hour < 17 ? 'day' : 'evening');

/** The words of `text` around the first place `query` is found, or its start when it is not found. `width` is how many characters it keeps. */
export function excerpt(text: string, query: string, width = 80): string {
  const at = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1;
  if (at < 0 || at < width / 2) return text;
  return `…${text.slice(at - 20)}`;
}

/** `text` cut into pieces, the ones that are `query` marked: for showing why a day was found. Case does not matter. */
export function highlight(text: string, query: string): { text: string; hit: boolean }[] {
  const q = query.trim().toLowerCase();
  if (!q) return [{ text, hit: false }];
  const lower = text.toLowerCase();
  const out: { text: string; hit: boolean }[] = [];
  let from = 0;
  for (let at = lower.indexOf(q); at >= 0; at = lower.indexOf(q, from)) {
    if (at > from) out.push({ text: text.slice(from, at), hit: false });
    out.push({ text: text.slice(at, at + q.length), hit: true });
    from = at + q.length;
  }
  if (from < text.length) out.push({ text: text.slice(from), hit: false });
  return out.length ? out : [{ text, hit: false }];
}
