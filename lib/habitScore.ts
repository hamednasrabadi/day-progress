/**
 * Strength Score — single source of truth for the per-habit 0-100 score
 * shown on cards and rolled up into the global average.
 *
 * Originally lived in `app/(tabs)/habits.tsx`. Pulled out here so the
 * Challenges-tab unlock gate can reference it without dragging the
 * habits-tab file (with its imports of every UI lib) into another tab.
 *
 * Rules per scheduled day:
 *   completion: scaled by how often the habit is due: min(12, round(35 / days per week)).
 *               Daily +5, 5x a week +7, 3x a week or rarer +12 — so a sparse schedule
 *               isn't stuck climbing for months. ×1.5 "comeback" only once a habit has
 *               reached 50 and then slipped back under it (a first climb gets no bonus).
 *   miss/skip:  -6, but the FIRST one each (Sun-start) week is free — one grace shared by
 *               both, never stacked (an unused week doesn't bank a second). Skipping
 *               honestly therefore never costs more than silently ignoring the day.
 *   rest:       0 / -2 / -4 / -6 by consecutive rest days (caps at -6), and the
 *               streak RESETS each week, so the first rest of every week is free.
 *
 * Forward-freeze: changing a habit's schedule or target would re-judge its whole
 * past under the new rules. The editor stamps `scoreBaseline = { date, value }` at
 * the moment of the edit; the walk resumes from that frozen value forward, so edits
 * never retroactively wreck earned score (see saveHabit in app/(tabs)/habits.tsx).
 *
 * At 100 the score stops, but keeping the habit up still counts: everything that happens
 * on due days goes on at a quarter of its size into an `extra` (0-25). It never shows in the
 * habit's own score. It gives the habit a bigger share of the GLOBAL average, up to double.
 * A quarter both ways, so the extra of an abandoned habit runs out together with its score.
 *
 * Today's pending state never penalizes — user might still complete it.
 * Score capped at [0, 100]. Walks forward from creation (or the baseline) to the
 * reference date.
 */

import type { Habit } from '../store/useAppStore';
import { addDays, getFormatDateStr } from './days';

const WEEKLY_GAIN = 35; // a full week's worth of gain, split across the scheduled days (daily = +5)
const MAX_GAIN = 12;    // per completion, before the comeback bonus
const STRENGTH_LOSS = 6; // a miss or a deliberate skip beyond the weekly free one
/** What a completion at 100, and every loss, is worth for the extra. */
export const EXTRA_RATE = 0.25;
/** The extra stops here: about as many completions as it takes to get to 100. */
export const MAX_EXTRA = 25;
const COMEBACK_THRESHOLD = 50;
const COMEBACK_MULTIPLIER = 1.5;
// A new habit's pull on the GLOBAL average ramps 0→1 until a flawless run could have
// brought it to this score: two weeks for anything due 3+ days a week, three for twice
// a week, six for once a week. Adding a habit doesn't tank your overall strength.
const MATURE_SCORE = 70;
const MATURITY_RAMP_DAYS = 14; // the same ramp in calendar days (daily: 14 × 5 = 70)
const REST_PENALTY_BY_STREAK = [0, 0, -2, -4, -6]; // consecutive rest streak; caps at -6 (≈ a miss), and resets weekly
const JS_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const diffInDays = (startStr: string, endStr: string) => {
  const [sy, sm, sd] = startStr.split('-').map(Number);
  const [ey, em, ed] = endStr.split('-').map(Number);
  const d1 = Date.UTC(sy, sm - 1, sd);
  const d2 = Date.UTC(ey, em - 1, ed);
  return Math.floor((d2 - d1) / 86400000);
};

/**
 * Is `dateStr` (YYYY-MM-DD) a day this habit is actually due on? Weekly habits
 * match by weekday (empty frequency = every day); interval habits match every
 * Nth day from startDate. This is the single definition of "scheduled" — the
 * score walk, the conquered-day check, AND the streak counter all use it, so a
 * habit scheduled e.g. Mon/Wed/Fri isn't judged (or streak-broken) on the days
 * it was never supposed to run.
 */
export function isHabitScheduledOn(habit: Habit, dateStr: string): boolean {
  if (habit.scheduleType === 'interval') {
    if (!habit.startDate) return false;
    const diff = diffInDays(habit.startDate, dateStr);
    return diff >= 0 && diff % (habit.intervalDays || 1) === 0;
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const dayName = JS_DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return (habit.frequency?.length ?? 0) === 0 || !!habit.frequency?.includes(dayName);
}

/** Points for one completed day, scaled by how many days a week the habit is due. */
export function gainPerCompletion(habit: Habit): number {
  const daysPerWeek = habit.scheduleType === 'interval'
    ? 7 / (habit.intervalDays || 1)
    : (habit.frequency?.length ?? 0) === 0 ? 7 : new Set(habit.frequency).size;
  return Math.min(MAX_GAIN, Math.round(WEEKLY_GAIN / daysPerWeek));
}

// Built by hand, not toISOString(): that throws on a corrupt createdAt, which would blank
// the whole tab. This yields a string that simply matches nothing.
const utcToDateStr = (t: number) => {
  const d = new Date(t);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
};

export const isPausedOn = (habit: Habit, dateStr: string) =>
  !!habit.pausedRanges?.some(r => dateStr >= r.from && (!r.to || dateStr < r.to));

/** The day a score is read on. Days ahead haven't been missed yet, so they show today's. */
export const scoreDay = (day: string, today: string) => (day > today ? today : day);

// A habit is never changed in place, every edit makes a new object: a result stays right for as
// long as the object lives. One tick then recalculates one habit, not all of them, several times.
export const remembered = <T>(calculate: (habit: Habit, day: string) => T) => {
  const results = new WeakMap<Habit, Map<string, T>>();
  return (habit: Habit, day: string): T => {
    let days = results.get(habit);
    if (!days) results.set(habit, days = new Map());
    if (!days.has(day)) days.set(day, calculate(habit, day));
    return days.get(day)!;
  };
};

export type Strength = {
  /** 0-100, what every screen shows. */
  score: number;
  /** 0 to MAX_EXTRA, earned by going on at 100. Only the global average uses it. */
  extra: number;
  /** This week's free miss or skip is gone: another one costs points. */
  graceUsed: boolean;
};

export const calculateStrength = remembered(strengthOf);
export const calculateStrengthScore = (habit: Habit, day: string) => calculateStrength(habit, day).score;
function strengthOf(habit: Habit, referenceDate: string): Strength {
  // Retired habits freeze at retirement — no penalties (or anything) accrue
  // after retiredAt, so the trophy keeps the score it earned.
  if (habit.status === 'retired' && habit.retiredAt && habit.retiredAt < referenceDate) {
    referenceDate = habit.retiredAt;
  }
  const [ry, rm, rd] = referenceDate.split('-').map(Number);
  const refUTC = Date.UTC(ry, rm - 1, rd);
  const createdDate = new Date(habit.createdAt);
  const createdUTC = Date.UTC(createdDate.getFullYear(), createdDate.getMonth(), createdDate.getDate());

  if (refUTC < createdUTC) return { score: 0, extra: 0, graceUsed: false };

  // Build a count map for O(1) lookups
  const dateCounts: Record<string, number> = {};
  (habit.history ?? []).forEach(d => { dateCounts[d] = (dateCounts[d] || 0) + 1; });

  // Forward-freeze: editing a habit's schedule or target would re-judge its whole
  // past under the new rules. When that happens the editor stamps a baseline
  // { date, value } = the score the moment before the edit; we resume the walk from
  // the day AFTER that date with the frozen value, so history is never retroactively
  // re-graded. No baseline (or a reference before it) → walk from birth as before.
  let score = 0;
  let extra = 0;
  let walkStartUTC = createdUTC;
  // Latches true once the habit first reaches the threshold. Gates the comeback bonus
  // so it only helps an ESTABLISHED habit that slipped back under 50 — never a habit
  // climbing to 50 for the first time.
  let hasReached50 = false;
  const baseline = habit.scoreBaseline;
  if (baseline && referenceDate >= baseline.date) {
    const [by, bm, bd] = baseline.date.split('-').map(Number);
    walkStartUTC = Date.UTC(by, bm - 1, bd) + 86400000; // day after the edit — that day is already in `value`
    score = baseline.value;
    extra = baseline.extra ?? 0;
    hasReached50 = baseline.value >= COMEBACK_THRESHOLD;
  }

  let restStreak = 0;
  // The grace miss and the rest-streak escalation both reset at the start of each
  // (Sunday-start) week. weekKey = -1 forces a reset on the first day walked.
  let weekKey = -1;
  let graceUsedThisWeek = false;
  const baseGain = gainPerCompletion(habit);
  const lose = (points: number) => {
    score = Math.max(0, score - points);
    extra = Math.max(0, extra - points * EXTRA_RATE);
  };

  for (let t = walkStartUTC; t <= refUTC; t += 86400000) {
    const d = new Date(t);
    const dStr = utcToDateStr(t);

    // Week boundary (Sunday start): reset the weekly grace AND the rest streak, so the
    // first miss and the first rest of every week are free. `dayWeekKey` is the day
    // index of that week's Sunday — unique per week, monotonically increasing.
    const dayWeekKey = Math.floor(t / 86400000) - d.getUTCDay();
    if (dayWeekKey !== weekKey) {
      weekKey = dayWeekKey;
      graceUsedThisWeek = false;
      restStreak = 0;
    }

    // Long-pause (archived) windows are skipped entirely — no penalty, no gain.
    // The score freezes across the pause and resumes where it left off.
    if (isPausedOn(habit, dStr)) {
      restStreak = 0;
      continue;
    }

    if (habit.restDays?.includes(dStr)) {
      restStreak += 1;
      const idx = Math.min(restStreak, REST_PENALTY_BY_STREAK.length - 1);
      lose(-REST_PENALTY_BY_STREAK[idx]);
      continue;
    }
    restStreak = 0;

    if (!isHabitScheduledOn(habit, dStr)) continue;

    const skipped = !!habit.skippedDays?.includes(dStr);
    if (!skipped && (dateCounts[dStr] || 0) >= habit.targetCount) {
      // Already full: from here on a completion goes to the extra.
      if (score >= 100) extra = Math.min(MAX_EXTRA, extra + baseGain * EXTRA_RATE);
      // Bonus only for an established habit clawing back (hasReached50) — a first-time
      // climb to 50 earns the normal gain, no head start.
      score = Math.min(100, score + (score < COMEBACK_THRESHOLD && hasReached50 ? baseGain * COMEBACK_MULTIPLIER : baseGain));
    } else {
      if (!skipped && dStr === referenceDate) continue; // today still pending — never judged
      // The first miss OR skip each week is free (never stacked), the rest cost a full loss.
      if (!graceUsedThisWeek) {
        graceUsedThisWeek = true;
      } else {
        lose(STRENGTH_LOSS);
      }
    }

    if (score >= COMEBACK_THRESHOLD) hasReached50 = true;
  }

  return { score: Math.round(score), extra, graceUsed: graceUsedThisWeek };
}

/**
 * Current streak: days in a row the habit was done, walking back from `today`. A day it
 * isn't due on (a gym habit's off-days) or a rest day neither adds to it nor breaks it.
 * A due day that was missed or skipped ends it. Today counts once it is done.
 */
export const calculateStreak = remembered(streakOn);
function streakOn(habit: Habit, today: string): number {
  const counts = new Map<string, number>();
  for (const day of habit.history ?? []) counts.set(day, (counts.get(day) ?? 0) + 1);
  const isDone = (day: string) => (counts.get(day) ?? 0) >= habit.targetCount;
  const isRest = (day: string) => !!habit.restDays?.includes(day);
  // Stops at the day the habit was made: before its start an interval habit is never due.
  const created = getFormatDateStr(new Date(habit.createdAt));
  let streak = 0;
  for (let day = isDone(today) || isRest(today) ? today : addDays(today, -1); day >= created; day = addDays(day, -1)) {
    if (habit.skippedDays?.includes(day)) break;
    if (isDone(day)) streak++;
    else if (!isRest(day) && isHabitScheduledOn(habit, day)) break;
  }
  return streak;
}

// A "conquered day" needs at least this many habits scheduled — finishing a
// day that only had one or two habits is too trivial to mean much.
export const MIN_HABITS_FOR_CONQUEST = 3;

/**
 * Was `dateStr` a "conquered day": every active habit scheduled that day is
 * satisfied (completed to target, or skipped/rested), AND at least
 * MIN_HABITS_FOR_CONQUEST habits were scheduled. Mirrors the streak logic in
 * the Habits tab so both agree on what "conquering a day" means. Drives the
 * STRENGTH_SCORE unlock (store toggleHabitAction).
 */
export function isDayConquered(habits: Habit[], dateStr: string): boolean {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dateUTC = Date.UTC(y, m - 1, d);
  const scheduled = habits.filter(h => {
    if (h.status !== 'active') return false;
    const created = new Date(h.createdAt);
    const createdUTC = Date.UTC(created.getFullYear(), created.getMonth(), created.getDate());
    if (dateUTC < createdUTC) return false; // habit didn't exist yet
    return isHabitScheduledOn(h, dateStr);
  });
  if (scheduled.length < MIN_HABITS_FOR_CONQUEST) return false;
  return scheduled.every(h => {
    if (h.skippedDays?.includes(dateStr) || h.restDays?.includes(dateStr)) return true;
    const c = (h.history ?? []).reduce((n, x) => n + (x === dateStr ? 1 : 0), 0);
    return c >= h.targetCount;
  });
}

const createdDateStr = (habit: Habit) => {
  const c = new Date(habit.createdAt);
  return utcToDateStr(Date.UTC(c.getFullYear(), c.getMonth(), c.getDate()));
};

/**
 * Maturity weight (0..1) of an active habit's pull on the GLOBAL average. It grows with
 * the days the habit was actually DUE before `referenceDate` — not with calendar age
 * alone (a once-a-week habit has only had two chances after 14 days), and not with
 * completions (or ignoring a habit would hide it from the average). Paused days don't count.
 */
const habitMaturityWeight = remembered(maturityWeight);
function maturityWeight(habit: Habit, referenceDate: string): number {
  const step = gainPerCompletion(habit) / MATURE_SCORE;
  const baseline = habit.scoreBaseline;
  const endUTC = Date.parse(referenceDate); // exclusive: today is still in progress
  let weight = 0;
  for (let t = Date.parse(createdDateStr(habit)); t < endUTC && weight < 1; t += 86400000) {
    const dStr = utcToDateStr(t);
    if (isPausedOn(habit, dStr)) continue;
    // Days up to a schedule edit were lived under the old schedule, which isn't stored —
    // count them by the calendar, so an edit can't turn a mature habit back into a new one.
    if (baseline && dStr <= baseline.date) weight += 1 / MATURITY_RAMP_DAYS;
    else if (isHabitScheduledOn(habit, dStr)) weight += step;
  }
  return Math.min(1, weight);
}

/**
 * Global strength (0-100) as of `referenceDate` — the ONE way habit scores are averaged
 * (Habits header, its 30-day chart, time-block headers, the Challenges unlock gate).
 *
 *  - Active habits: average weighted by maturity (above), so a new habit joins gradually.
 *  - The extra of a habit kept up at 100 counts as up to one more full habit beside it. That
 *    can only raise the result, and never to 100 while another habit is short of it.
 *  - Kept retired habits: frozen trophies at full weight, counted only while they LIFT the
 *    result. Strongest first, stopping at the first that wouldn't, so none can lower it.
 *  - Archived and vanished-retired habits, and habits not created yet: not counted.
 *
 * 0 when nothing counts.
 */
export function calculateGlobalStrength(habits: Habit[], referenceDate: string): number {
  const existing = habits.filter(h => createdDateStr(h) <= referenceDate);
  const active = existing.filter(h => h.status === 'active');
  const trophies = existing
    .filter(h => h.status === 'retired' && !h.vanished)
    .map(h => calculateStrengthScore(h, referenceDate))
    .sort((a, b) => b - a);

  let weightedSum = 0;
  let weightTotal = 0;
  let plainSum = 0;
  for (const h of active) {
    const { score, extra } = calculateStrength(h, referenceDate);
    const weight = habitMaturityWeight(h, referenceDate);
    const extraShare = extra / MAX_EXTRA;
    weightedSum += score * weight + 100 * extraShare;
    weightTotal += weight + extraShare;
    plainSum += score;
  }
  // Every active habit is brand-new (all weight 0) — e.g. a first-day user. Use the plain
  // mean so the score still shows; a trophy can only raise it.
  if (weightTotal === 0) {
    const plainMean = active.length ? plainSum / active.length : 0;
    return Math.round(Math.max(plainMean, trophies[0] ?? 0));
  }
  for (const score of trophies) {
    if (score <= weightedSum / weightTotal) break;
    weightedSum += score;
    weightTotal += 1;
  }
  return Math.round(weightedSum / weightTotal);
}

export type StrengthLine = Strength & {
  habit: Habit;
  /** How many habits it counts for in the total: under 1 while it is new, up to 2 with its extra full. */
  share: number;
  /** Completions still missing to 100, when nothing is missed. */
  toFull: number;
};

/** What the strength sheet explains: each active habit's part in the total. */
export const strengthLines = (habits: Habit[], day: string): StrengthLine[] =>
  habits.filter(h => h.status === 'active' && createdDateStr(h) <= day).map((habit) => {
    const strength = calculateStrength(habit, day);
    return {
      habit, ...strength,
      share: habitMaturityWeight(habit, day) + strength.extra / MAX_EXTRA,
      toFull: Math.ceil((100 - strength.score) / gainPerCompletion(habit)),
    };
  });

export type StrengthTip =
  | { kind: 'graceUsed'; habit: Habit }
  | { kind: 'nearFull'; habit: Habit; completions: number }
  | { kind: 'weakest'; habit: Habit };

/** At most three things worth knowing today, each about another habit, the most urgent first. */
export function strengthTips(lines: StrengthLine[]): StrengthTip[] {
  const tips: StrengthTip[] = [];
  const free = () => lines.filter(l => !tips.some(t => t.habit === l.habit));
  const best = (list: StrengthLine[], by: (l: StrengthLine) => number) => [...list].sort((a, b) => by(b) - by(a))[0];
  // The habit with the most to lose from one more miss.
  const atRisk = best(free().filter(l => l.graceUsed && l.score >= 80), l => l.score + l.extra);
  if (atRisk) tips.push({ kind: 'graceUsed', habit: atRisk.habit });
  const near = best(free().filter(l => l.score >= 60 && l.toFull > 0), l => -l.toFull);
  if (near) tips.push({ kind: 'nearFull', habit: near.habit, completions: near.toFull });
  // Where a better score would move the total most.
  const weakest = best(free().filter(l => l.score < 60 && l.share >= 0.5), l => (100 - l.score) * l.share);
  if (weakest && lines.length > 1) tips.push({ kind: 'weakest', habit: weakest.habit });
  return tips;
}
