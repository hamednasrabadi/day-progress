/**
 * What the home screen widgets list on a day: the plan, the tasks and the habits. Pure, so
 * scripts/verify-widget.mjs can load it from plain Node. The rows are arrays, not objects:
 * two weeks of them are handed over after every change. Kotlin reads them in Day.kt.
 */
import type { AppState, Habit, Task } from '../store/useAppStore';
import { dayItems } from './dayProgress';
import { dayToDate, diffInDays } from './days';
import { keepChains } from './habitChains';
import { calculateStreak } from './habitScore';
import { num, tr } from './i18n';
import { WEEKDAYS_SHORT } from './i18n/dates';
import { carriedCopy, rollIntents } from './intentRules';
import { completionsOn } from './pactRules';
import { orderTasks } from './taskRules';

type Listed = Pick<AppState, 'habits' | 'tasks' | 'projects' | 'intents' | 'intentsRolledOn' | 'challenges'>;
type Bit = 0 | 1;
export type PlanRow = [id: string, done: Bit];
/** `level`: how far its steps are, 0 to 1. `stays`: a repeating task, its tick can't be taken back. */
export type TaskRow = [id: string, done: Bit, note: string, isUrgent: Bit, level: number, stays: Bit];
/** `pause`: 1 on a rest day, 2 on a skipped one. */
export type HabitRow = [id: string, count: number, pause: 0 | 1 | 2, streak: number];
export type DayLists = { plan: PlanRow[]; tasks: TaskRow[]; habits: HabitRow[] };

const BLOCKS = ['morning', 'afternoon', 'evening', 'anytime'] as const;

/** One short word at the end of a row: how late, which hour, which day, or how many steps. */
function noteOf(t: Task, day: string): { note: string; isUrgent: boolean } {
  const ahead = t.deadlineDate ? diffInDays(day, t.deadlineDate) : null;
  if (ahead !== null && ahead < 0) return { note: tr('{n}d late', { n: -ahead }), isUrgent: true };
  if (ahead === 0 && t.deadlineTime) return { note: num(t.deadlineTime), isUrgent: true };
  if (ahead && ahead < 7) return { note: WEEKDAYS_SHORT[dayToDate(t.deadlineDate).getDay()], isUrgent: false };
  const steps = t.subTasks ?? [];
  return { note: steps.length ? tr('widget|{done}/{total} steps', { done: steps.filter(s => s.completed).length, total: steps.length }) : '', isUrgent: false };
}

/** The intents of a day. One ahead already has what the app will bring to it (lib/intentRollover.ts), under the same ids. */
export function planOn(s: Listed, day: string) {
  const intents = s.intentsRolledOn && s.intentsRolledOn >= day ? s.intents : rollIntents(s, day, 0);
  const mine = intents.filter(i => i.date === day && !carriedCopy(i, intents));
  return [...mine.filter(i => !i.completed), ...mine.filter(i => i.completed)];
}

const pauseOf = (h: Habit, day: string) => (h.skippedDays.includes(day) ? 2 : h.restDays.includes(day) ? 1 : 0);

/** Each list in the order of its own tab; finished tasks last, the latest first. */
export function widgetLists(s: Listed, day: string): DayLists {
  const { habits, open, finished } = dayItems(s, day);
  return {
    plan: planOn(s, day).map((i): PlanRow => [i.id, i.completed ? 1 : 0]),
    tasks: [
      ...orderTasks(open, 'todayRank', dayToDate(day).getTime()).map((t): TaskRow => {
        const { note, isUrgent } = noteOf(t, day);
        return [t.id, 0, note, isUrgent ? 1 : 0, (t.subTasks?.length ? t.progress : 0) / 100, t.recurType && t.recurType !== 'none' ? 1 : 0];
      }),
      ...finished.map((t): TaskRow => [t.id, 1, '', 0, 0, t.completed ? 0 : 1]),
    ],
    habits: BLOCKS.flatMap(block => keepChains(habits.filter(h => h.timeBlock === block)))
      .map((h): HabitRow => [h.id, completionsOn(h, day), pauseOf(h, day), calculateStreak(h, day)]),
  };
}
