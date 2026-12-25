/** Times of day as "HH:MM". Pure. */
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

/** A time on a day, in ms on the user's own clock. Null when either is missing or broken. */
export function momentOf(day: string | undefined, time: string | undefined): number | null {
  const clock = readTime(time);
  if (!day || !clock) return null;
  const [y, m, d] = day.split('-').map(Number);
  const [h, min] = clock.split(':').map(Number);
  const ms = new Date(y, m - 1, d, h, min).getTime();
  return Number.isNaN(ms) ? null : ms;
}
