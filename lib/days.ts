/**
 * Calendar days as YYYY-MM-DD strings in the user's own time zone, and which days
 * the Habits tab shows and lets you change. Pure, so scripts/verify-habits.mjs can
 * load it from plain Node.
 */

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar day of `date` (today by default). */
export function getFormatDateStr(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Local noon of a day: the same calendar day whatever daylight saving does to its midnight. */
export function dayToDate(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

// UTC day numbers, so a short or long daylight-saving day never skips or repeats a date.
const dayNumber = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
};

export const diffInDays = (from: string, to: string) => dayNumber(to) - dayNumber(from);
export const addDays = (day: string, n: number) => new Date((dayNumber(day) + n) * 86400000).toISOString().slice(0, 10);

/** The Habits tab scrolls from a month back to a year ahead. */
export const DAYS_BACK = 30;
export const DAYS_AHEAD = 365;
/** Habits can be changed today and on this many days before it; older days are a record. */
export const EDITABLE_DAYS_BACK = 3;

export const isEditableDay = (day: string, today: string) => day <= today && diffInDays(day, today) <= EDITABLE_DAYS_BACK;
