/**
 * Moving challenges on by themselves. Progress comes from many places (a habit, an
 * intent, Deep Work) and a deadline passes without anyone touching anything, so this
 * runs over the whole list instead of living in one button. Pure.
 */
import type { Challenge } from '../store/useAppStore';

const isOpen = (c: Challenge) => c.deadState === 'active' || c.deadState === 'resurrected';

/** Past its deadline and not finished. */
export const deadlineMissed = (c: Challenge, now: number) => isOpen(c) && !!c.deadlineTs && c.current < c.target && now > c.deadlineTs;

export function settleChallenge(c: Challenge, now: number): Challenge {
  if (deadlineMissed(c, now)) return { ...c, deadState: 'dead' };
  if (c.deadState === 'active' && c.current >= c.target) return { ...c, deadState: 'achieved', achievedAt: c.achievedAt ?? now };
  return c;
}

/** The same list when nothing moved, so it can run after every change. */
export function settleChallenges(challenges: Challenge[], now: number): Challenge[] {
  const next = challenges.map(c => settleChallenge(c, now));
  return next.some((c, i) => c !== challenges[i]) ? next : challenges;
}
