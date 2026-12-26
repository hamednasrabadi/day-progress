/** Times of day, and lengths of time, as "HH:MM". Pure. */
import { toLatinDigits } from './i18n';

/**
 * What someone typed, as a real time: "9", "930", "09:30" and a half-formatted "93:0"
 * all make sense. Empty when there is nothing to read.
 */
export function readTime(typed: string | undefined): string {
  const digits = toLatinDigits(typed ?? '').replace(/[^0-9]/g, '').slice(0, 4);
  if (!digits) return '';
  const split = digits.length > 2 ? digits.length - 2 : digits.length;
  const hour = Math.min(23, Number(digits.slice(0, split)));
  const minute = Math.min(59, Number(digits.slice(split) || 0));
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/** At most two digits, as 0-9, of what was typed into an hour or minute box. */
export const digitsOnly = (typed: string): string => toLatinDigits(typed).replace(/[^0-9]/g, '').slice(0, 2);

/** The two boxes of a time: ["09", "30"], or two empty ones. */
export function splitTime(time: string | undefined): [hours: string, minutes: string] {
  const clock = readTime(time);
  return clock ? [clock.slice(0, 2), clock.slice(3)] : ['', ''];
}

/** Back to "HH:MM". No minutes means on the hour; no hours means no time. */
export const joinTime = (hours: string, minutes: string): string =>
  (hours ? readTime(`${hours.padStart(2, '0')}${minutes.padStart(2, '0')}`) : '');

/** "01:30" as minutes: 90. Nothing is 0. */
export const minutesOf = (length: string): number => {
  const [hours, minutes] = splitTime(length);
  return Number(hours) * 60 + Number(minutes);
};

/**
 * The two boxes as a length of time, at most `max` minutes. Either box is enough, and 90
 * typed as minutes is an hour and a half. Empty when it comes to nothing.
 */
export function joinLength(hours: string, minutes: string, max: number): string {
  const total = Math.min(max, Number(hours) * 60 + Number(minutes));
  return total ? joinTime(String(Math.floor(total / 60)), String(total % 60)) : '';
}

/** A time on a day, in ms on the user's own clock. Null when either is missing or broken. */
export function momentOf(day: string | undefined, time: string | undefined): number | null {
  const clock = readTime(time);
  if (!day || !clock) return null;
  const [y, m, d] = day.split('-').map(Number);
  const [h, min] = clock.split(':').map(Number);
  const ms = new Date(y, m - 1, d, h, min).getTime();
  return Number.isNaN(ms) ? null : ms;
}
