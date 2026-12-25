/**
 * The Pact: what a habit owes, when it is due, how far along it is. Pure, so
 * scripts/verify-habits.mjs can load it from plain Node.
 */
import type { AppState, Habit } from '../store/useAppStore';
import { EDITABLE_DAYS_BACK, addDays, diffInDays } from './days';
import { isHabitScheduledOn, isPausedOn } from './habitScore';

export type Pact = NonNullable<AppState['pact']>;
export type PactSnapshot = NonNullable<Pact['history']>[number];
type PactHabit = Pact['habits'][number];
/** tier: 1 = about half of the weekly schedule, 2 = three quarters, 3 = all of it. */
export const MAX_TIER = 3;
const TIER_SHARE = [0, 0.5, 0.75, 1];
/** Spare time on top of the shortest possible run; the harder the tier, the less of it. */
const TIER_BUFFER = [0, 1.4, 1.2, 1.1];

const daysPerWeek = (habit: Habit) =>
  habit.scheduleType === 'interval' ? Math.min(7, 7 / (habit.intervalDays || 1)) : habit.frequency.length || 7;

const find = (habits: Habit[], id: string) => habits.find(h => h.id === id);

/** Completed days a habit needs for its tier. */
export function pactRequirement(habit: Habit | undefined, tier: number): number {
  if (!habit) return 3;
  return Math.max(2, Math.ceil(daysPerWeek(habit) * (TIER_SHARE[tier] ?? 1)));
}

export function pactDeadline(pactHabits: PactHabit[], habits: Habit[], today: string): string {
  const cycles = pactHabits.map(({ id, tier }) => {
    const habit = find(habits, id);
    return habit ? Math.ceil(pactRequirement(habit, tier) / (daysPerWeek(habit) / 7)) : 0;
  });
  const buffer = TIER_BUFFER[Math.max(...pactHabits.map(ph => ph.tier))] ?? 1.1;
  return addDays(today, Math.max(Math.ceil(Math.max(0, ...cycles) * buffer), 3));
}

export const completionsOn = (habit: Habit, day: string) => habit.history.reduce((n, d) => n + (d === day ? 1 : 0), 0);

/** The last day that counts: a completion after the deadline doesn't keep the Pact. */
export const pactLastDay = (pact: Pact, today: string) => (today < pact.deadline ? today : pact.deadline);

export function pactProgress(pact: Pact, habits: Habit[], today: string) {
  const lastDay = pactLastDay(pact, today);
  return pact.habits.map(({ id, tier }) => {
    const habit = find(habits, id);
    const days = new Set(habit?.history.filter(d => d >= pact.startedAt && d <= lastDay));
    const completed = habit ? [...days].filter(d => completionsOn(habit, d) >= habit.targetCount).length : 0;
    return { id, tier, title: habit?.title ?? '?', color: habit?.color ?? '#666666', icon: habit?.icon ?? ('circle' as const), completed, required: pactRequirement(habit, tier) };
  });
}

export function getPactStatus(pact: Pact, habits: Habit[], today: string) {
  const daysLeft = diffInDays(today, pact.deadline);
  const habitProgress = pactProgress(pact, habits, today);
  return { daysLeft, isExpired: daysLeft < 0, habitProgress, allDone: habitProgress.every(hp => hp.completed >= hp.required), level: pact.level };
}

export type PactGap = { habit: Habit; days: string[] };

/**
 * After the deadline: could the Pact have been kept, with only the ticks forgotten? Yes when
 * every unfinished habit has as many blank due days in the last three up to the deadline as it
 * is short (as many as a habit can be filled in for). A day marked rest or skip is an answer already. Returns those habits with the days
 * a "yes" fills in, or null when there is nothing to ask.
 */
export function getPactQuestion(pact: Pact, habits: Habit[], today: string): PactGap[] | null {
  const { isExpired, allDone, habitProgress } = getPactStatus(pact, habits, today);
  if (!isExpired || allDone || pact.answeredDeadline === pact.deadline) return null;
  const lastDays = Array.from({ length: EDITABLE_DAYS_BACK }, (_, i) => addDays(pact.deadline, -i)).filter(day => day >= pact.startedAt);
  const gaps: PactGap[] = [];
  for (const { id, completed, required } of habitProgress) {
    if (completed >= required) continue;
    const habit = find(habits, id);
    if (!habit || habit.status !== 'active') return null;
    const blank = lastDays.filter(day => isHabitScheduledOn(habit, day) && completionsOn(habit, day) < habit.targetCount
      && !habit.restDays.includes(day) && !habit.skippedDays.includes(day) && !isPausedOn(habit, day));
    // The latest ones first: those are the likeliest to have been forgotten.
    const days = blank.slice(0, required - completed).reverse();
    if (days.length < required - completed) return null;
    gaps.push({ habit, days });
  }
  return gaps;
}

// ─── Moving on ───
// Every one of these gives back a new Pact and never touches the old one.

const begin = (habits: PactHabit[], level: number, all: Habit[], today: string, history: PactSnapshot[]): Pact =>
  ({ habits, level, startedAt: today, deadline: pactDeadline(habits, all, today), history });

/** The Pact's past with the one that is ending now written at the end. */
export function closePact(pact: Pact, habits: Habit[], today: string): PactSnapshot[] {
  const { allDone, habitProgress } = getPactStatus(pact, habits, today);
  return [...(pact.history ?? []), {
    level: pact.level,
    habits: habitProgress.map(({ id, title, tier, completed, required }) => ({ id, title, tier, completed, required })),
    outcome: allDone ? 'completed' as const : 'failed' as const,
    startedAt: pact.startedAt, endedAt: pactLastDay(pact, today),
  }];
}

/** Share of the time that was used, 0 to 1: how close it was. */
export function timeUsed(pact: Pact, today: string): number {
  const window = diffInDays(pact.startedAt, pact.deadline);
  return window <= 0 ? 1 : Math.max(0, Math.min(1, diffInDays(pact.startedAt, today) / window));
}

/** A first Pact, or a kept one with one habit more. With time to spare the others stay as they are, else they ease a step. */
export function withHabit(pact: Pact | undefined, habitId: string, habits: Habit[], today: string, past: PactSnapshot[] = []): Pact {
  const added = { id: habitId, tier: 1 };
  if (!pact) return begin([added], 1, habits, today, past);
  const held = timeUsed(pact, today) < 0.6;
  return begin([...pact.habits.map(ph => (held ? ph : { ...ph, tier: Math.max(1, ph.tier - 1) })), added], pact.level + 1, habits, today, closePact(pact, habits, today));
}

export type PactChoice = 'deeper' | 'again' | 'lighter';

/** What can follow a Pact that is over. Adding a habit is a step of its own (withHabit). */
export function pactChoices(pact: Pact, kept: boolean): PactChoice[] {
  if (kept) return pact.habits.some(ph => ph.tier < MAX_TIER) ? ['deeper', 'again'] : ['again'];
  return pact.habits.length > 1 || pact.habits[0].tier > 1 ? ['again', 'lighter'] : ['again'];
}

export function nextPact(pact: Pact, choice: PactChoice, habits: Habit[], today: string): Pact {
  const drop = choice === 'lighter' && pact.habits.length > 1;
  const step = choice === 'deeper' ? 1 : choice === 'lighter' && !drop ? -1 : 0;
  const next = (drop ? pact.habits.slice(0, -1) : pact.habits).map(ph => ({ ...ph, tier: Math.min(MAX_TIER, Math.max(1, ph.tier + step)) }));
  return begin(next, drop ? Math.max(1, pact.level - 1) : pact.level, habits, today, closePact(pact, habits, today));
}

/** One habit a step easier while the Pact runs. What was done since the start still counts. */
export function easeHabit(pact: Pact, habitId: string, habits: Habit[], today: string): Pact {
  const next = pact.habits.map(ph => (ph.id === habitId ? { ...ph, tier: Math.max(1, ph.tier - 1) } : ph));
  return { ...pact, habits: next, deadline: pactDeadline(next, habits, today) };
}

export type PactDay = { day: string; state: 'done' | 'missed' | 'open' };

/** A habit's due days from the start of the Pact to its deadline. Today and later are open until done. */
export function pactDays(pact: Pact, habit: Habit, today: string): PactDay[] {
  const days: PactDay[] = [];
  for (let day = pact.startedAt; day <= pact.deadline; day = addDays(day, 1)) {
    const done = completionsOn(habit, day) >= habit.targetCount;
    if (!done && !isHabitScheduledOn(habit, day)) continue;
    const off = habit.restDays.includes(day) || habit.skippedDays.includes(day);
    days.push({ day, state: done && day <= today ? 'done' : day >= today && !off ? 'open' : 'missed' });
  }
  return days;
}
