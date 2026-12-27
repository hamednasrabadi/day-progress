/**
 * Moving challenges on by themselves. Progress comes from many places (a habit, an
 * intent, Deep Work) and a deadline passes without anyone touching anything, so this
 * runs over the whole list instead of living in one button. Pure.
 */
import type { Challenge } from '../store/useAppStore';

const isOpen = (c: Challenge) => c.deadState === 'active' || c.deadState === 'resurrected';

/** Past its deadline and not finished. */
export const deadlineMissed = (c: Challenge, now: number) => isOpen(c) && !!c.deadlineTs && c.current < c.target && now > c.deadlineTs;

/** How long a removed challenge waits in the trash. The sheet says so in words too. */
export const TRASH_DAYS = 30;

/** Days until it goes for good. One without a date counts from the moment it gets one (settleChallenge). */
export const trashDaysLeft = (c: Challenge, now: number) =>
  c.deletedAt ? Math.min(TRASH_DAYS, Math.max(0, TRASH_DAYS - Math.floor((now - c.deletedAt) / 86400000))) : TRASH_DAYS;

export function settleChallenge(c: Challenge, now: number): Challenge {
  if (c.deadState === 'trash') return c.deletedAt ? c : { ...c, deletedAt: now };
  if (deadlineMissed(c, now)) return { ...c, deadState: 'dead' };
  if (c.deadState === 'active' && c.current >= c.target) return { ...c, deadState: 'achieved', achievedAt: c.achievedAt ?? now };
  return c;
}

/** Without what has been in the trash for 30 days. The same list when nothing moved, so it can run after every change. */
export function settleChallenges(challenges: Challenge[], now: number): Challenge[] {
  const next = challenges.map(c => settleChallenge(c, now)).filter(c => c.deadState !== 'trash' || trashDaysLeft(c, now) > 0);
  return next.length !== challenges.length || next.some((c, i) => c !== challenges[i]) ? next : challenges;
}
