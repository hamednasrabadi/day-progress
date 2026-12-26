/**
 * What a day holds and how much of it is done: its habits and its tasks, for the home screen
 * widgets. Pure, so scripts/verify-widget.mjs can load it from plain Node.
 */
import type { AppState, Habit, Task } from '../store/useAppStore';
import { getFormatDateStr } from './days';
import { isHabitScheduledOn } from './habitScore';
import { isInToday, isLive, isScheduled } from './taskRules';

export type DayProgress = { done: number; total: number };
type Items = Pick<AppState, 'habits' | 'tasks' | 'projects'>;

const dayOf = (ms: number) => getFormatDateStr(new Date(ms));

const isDue = (h: Habit, day: string) => h.status === 'active' && dayOf(h.createdAt) <= day && isHabitScheduledOn(h, day);

/** The same as the headers above the habits: a rest or skipped day is closed too. */
const isClosed = (h: Habit, day: string) =>
  h.skippedDays.includes(day) || h.restDays.includes(day) || h.history.filter(d => d === day).length >= h.targetCount;

/** On the Tasks tab that day, or resting until then. */
const isAround = (t: Task, day: string) => {
  const wakes = t.nextWakeDate || t.deadlineDate;
  return isLive(t) || (t.status === 'resting' && !!wakes && wakes <= day);
};

const doneAt = (t: Task) => (t.completed ? t.completedAt : t.lastDoneAt);

/**
 * Habits due that day, what stands in Today, and every task finished that day, wherever it
 * was ticked. For a day ahead: what it will hold if nothing changes until then.
 */
export function dayItems(s: Items, day: string): { habits: Habit[]; open: Task[]; finished: Task[] } {
  const archived = new Set(s.projects.filter(p => p.status === 'archived').map(p => p.id));
  const open = s.tasks.filter(t => isAround(t, day) && !(t.projectId && archived.has(t.projectId)) && !isScheduled(t, day) && isInToday(t, day));
  return {
    habits: s.habits.filter(h => isDue(h, day)),
    open,
    // A repeating task is open again right away, for its next date. Back in Today, it counts as open.
    finished: s.tasks.filter((t) => { const at = doneAt(t); return !!at && dayOf(at) === day && t.status !== 'trash' && !open.includes(t); })
      .sort((a, b) => doneAt(b)! - doneAt(a)!),
  };
}

export function dayProgress(s: Items, day: string): DayProgress {
  const { habits, open, finished } = dayItems(s, day);
  const done = habits.filter(h => isClosed(h, day)).length + finished.length;
  return { done, total: habits.length + open.length + finished.length };
}
