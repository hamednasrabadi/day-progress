/**
 * Month / weekday names and date formats for the UI language.
 * English output is exactly what each screen printed before i18n.
 *
 * These arrays are DISPLAY names. Schedules store English keys ('Sat', 'Sun'…),
 * see JS_DAY_SHORT in lib/recurrence.ts.
 */
import { dayToDate } from '../days';
import { g2j } from '../shamsi';
import { IS_FA, num } from './index';

const pick = <T,>(en: T, fa: T): T => (IS_FA ? fa : en);

const SHAMSI_FA = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
const SHAMSI_EN = ['Farvardin', 'Ordibehesht', 'Khordad', 'Tir', 'Mordad', 'Shahrivar', 'Mehr', 'Aban', 'Azar', 'Dey', 'Bahman', 'Esfand'];
const GREGORIAN_FA = ['ژانویه', 'فوریه', 'مارس', 'آوریل', 'مه', 'ژوئن', 'ژوئیه', 'اوت', 'سپتامبر', 'اکتبر', 'نوامبر', 'دسامبر'];
const GREGORIAN_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS_FA = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه'];
const WEEKDAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const cut = (names: string[], n: number) => names.map((name) => name.slice(0, n));

// Persian has no 3-letter abbreviations (cutting "فروردین" is not a word), so
// the "short" lists stay whole there.
export const SHAMSI_MONTHS = pick(SHAMSI_EN, SHAMSI_FA);
export const SHAMSI_MONTHS_SHORT = pick(cut(SHAMSI_EN, 3), SHAMSI_FA);
export const GREGORIAN_MONTHS = pick(GREGORIAN_EN, GREGORIAN_FA);
export const GREGORIAN_MONTHS_SHORT = pick(cut(GREGORIAN_EN, 3), GREGORIAN_FA);

// Indexed like Date#getDay(): 0 = Sunday.
export const WEEKDAYS = pick(WEEKDAYS_EN, WEEKDAYS_FA);
export const WEEKDAYS_SHORT = pick(cut(WEEKDAYS_EN, 3), WEEKDAYS_FA);
/** One-column calendar headers. */
export const WEEKDAYS_MIN = pick(cut(WEEKDAYS_EN, 2), ['ی', 'د', 'س', 'چ', 'پ', 'ج', 'ش']);
/** The same headers for a week that starts on Saturday (Shamsi calendars). */
export const WEEKDAYS_MIN_FROM_SATURDAY = [WEEKDAYS_MIN[6], ...WEEKDAYS_MIN.slice(0, 6)];

/** "Dec 24" / "۲۴ دسامبر" */
export const monthDay = (month: string, day: number) => pick(`${month} ${day}`, `${num(day)} ${month}`);
/** "Dec 24, 2026" / "۲۴ دسامبر ۲۰۲۶" */
export const monthDayYear = (month: string, day: number, year: number) =>
  pick(`${month} ${day}, ${year}`, `${num(day)} ${month} ${num(year)}`);
/** "24 Dec 2026"; both languages already share this order. */
export const dayMonth = (day: number, month: string, year?: number) =>
  year === undefined ? `${num(day)} ${month}` : `${num(day)} ${month} ${num(year)}`;
/** "Thursday, Dec 24" / "پنجشنبه ۲۴ دسامبر" */
export const withWeekday = (weekday: string, date: string) => pick(`${weekday}, ${date}`, `${weekday} ${date}`);

/** Gregorian "Dec 24" with optional long month / year. */
export function gregorianDate(d: Date, opts: { month?: 'short' | 'long'; year?: boolean } = {}): string {
  const month = (opts.month === 'long' ? GREGORIAN_MONTHS : GREGORIAN_MONTHS_SHORT)[d.getMonth()];
  return opts.year ? monthDayYear(month, d.getDate(), d.getFullYear()) : monthDay(month, d.getDate());
}

/** English keeps each screen's own locale options; Persian is always 24-hour "۱۵:۴۷". */
export function clockTime(d: Date, locale: string | undefined, opts: Intl.DateTimeFormatOptions): string {
  if (!IS_FA) return d.toLocaleTimeString(locale ?? [], opts);
  return num(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
}

/** Day and month of a YYYY-MM-DD in the user's calendar. */
export function dayParts(day: string, calendar: 'gregorian' | 'shamsi'): { day: number; month: string } {
  const [y, m, d] = day.split('-').map(Number);
  if (calendar === 'gregorian') return { day: d, month: GREGORIAN_MONTHS_SHORT[m - 1] };
  const [, jm, jd] = g2j(y, m, d);
  return { day: jd, month: SHAMSI_MONTHS_SHORT[jm - 1] };
}

/** "Dec 24", or with its weekday "Thursday, Dec 24". */
export function dayLabel(day: string, calendar: 'gregorian' | 'shamsi', { weekday = false } = {}): string {
  const parts = dayParts(day, calendar);
  const date = monthDay(parts.month, parts.day);
  return weekday ? withWeekday(WEEKDAYS_SHORT[dayToDate(day).getDay()], date) : date;
}

/** "24 Dec 2026", in the user's calendar. */
export function fullDay(day: string, calendar: 'gregorian' | 'shamsi'): string {
  const [y, m, d] = day.split('-').map(Number);
  const parts = dayParts(day, calendar);
  return dayMonth(parts.day, parts.month, calendar === 'shamsi' ? g2j(y, m, d)[0] : y);
}
