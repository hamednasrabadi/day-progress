import type { Challenge } from '../store/useAppStore';

const DAY = 86_400_000;

/**
 * How far a running challenge is behind its own schedule, in units (0 when it is not).
 * The schedule is a straight line from the day it was made to its deadline. Nothing is said
 * about a challenge younger than a day, or one without a deadline.
 */
export function paceBehind(c: Challenge, now: number = Date.now()): number {
  if (c.deadState !== 'active' || !c.deadlineTs || c.deadlineTs <= c.createdAt || !(c.target > 0)) return 0;
  if (now - c.createdAt < DAY) return 0;
  const along = Math.min(1, (now - c.createdAt) / (c.deadlineTs - c.createdAt));
  const gap = c.target * along - c.current;
  return gap > Math.max(0.5, c.target * 0.01) ? gap : 0;
}

/** Where it should be by now, 0..1 of the bar; null while it is not behind. */
export function paceMark(c: Challenge, now: number = Date.now()): number | null {
  const gap = paceBehind(c, now);
  return gap > 0 ? Math.min(1, (c.current + gap) / c.target) : null;
}
