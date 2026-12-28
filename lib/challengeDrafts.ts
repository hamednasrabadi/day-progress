/**
 * Challenges drafted from what the person has already done: the last seven days of deep work,
 * of finished tasks, and the longest habit streak running now. Computed, never asked of a model.
 * A draft starts with that work already on the bar.
 */
import type { Challenge, DeepWorkSession, Habit, Task } from '../store/useAppStore';
import { calculateStreak } from './habitScore';

export type DraftKind = 'focus' | 'tasks' | 'chain';
export type Draft = {
  kind: DraftKind;
  target: number; current: number; days: number;
  /** The habit a chain draft follows. */
  habit?: string;
};

const DAY = 86_400_000;
const WEEK = 7 * DAY;
const STREAK_STEPS = [7, 14, 21, 30, 50, 100, 200, 365];

/** A round number at or above n: whole under ten, fives to fifty, then tens. */
export function roundUp(n: number): number {
  if (n <= 10) return Math.ceil(n);
  if (n <= 50) return Math.ceil(n / 5) * 5;
  return Math.ceil(n / 10) * 10;
}

/** The id a started draft carries in `presetId`, so one that is running is not offered twice. */
export const draftPresetId = (kind: DraftKind) => `draft:${kind}`;
/** A challenge started from a draft rather than the catalogue: it does not count toward the preset limit. */
export const isDraftPreset = (presetId: string) => presetId.startsWith('draft:');

export function makeDrafts({ sessions, tasks, habits, challenges, today, now = Date.now() }: {
  sessions: DeepWorkSession[]; tasks: Task[]; habits: Habit[]; challenges: Challenge[]; today: string; now?: number;
}): Draft[] {
  const taken = new Set(challenges.filter(c => c.deadState === 'active' || c.deadState === 'resurrected').map(c => c.presetId));
  const out: Draft[] = [];

  const hours = sessions.filter(s => now - s.startedAt <= WEEK && s.startedAt <= now).reduce((a, s) => a + (s.durationMs || 0), 0) / 3_600_000;
  if (hours >= 1 && !taken.has(draftPresetId('focus'))) {
    const target = Math.max(5, roundUp(hours * 3));
    out.push({ kind: 'focus', target, current: Math.min(target - 1, Math.round(hours * 2) / 2), days: 14 });
  }

  const done = tasks.filter(t => !!t.completedAt && now - t.completedAt <= WEEK && t.completedAt <= now).length;
  if (done >= 3 && !taken.has(draftPresetId('tasks'))) {
    const target = Math.max(10, roundUp(done * 3));
    out.push({ kind: 'tasks', target, current: Math.min(target - 1, done), days: 14 });
  }

  let best: { title: string; streak: number } | null = null;
  for (const h of habits) {
    const streak = calculateStreak(h, today);
    if (streak >= 3 && (!best || streak > best.streak)) best = { title: h.title, streak };
  }
  if (best && !taken.has(draftPresetId('chain'))) {
    const target = STREAK_STEPS.find(m => m > best!.streak) ?? best.streak + 100;
    out.push({ kind: 'chain', target, current: best.streak, days: Math.max(1, target - best.streak), habit: best.title });
  }
  return out;
}
