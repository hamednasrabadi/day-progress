/**
 * What a day holds and how much of it is done: its habits and its tasks, for the home screen
 * widgets. Pure, so scripts/verify-widget.mjs can load it from plain Node.
 */
import type { AppState, Habit, Task } from '../store/useAppStore';
import { isHabitScheduledOn } from './habitScore';
import { isInToday, isLive, isScheduled } from './taskRules';

export type DayProgress = { done: number; total: number };
type Items = Pick<AppState, 'habits' | 'tasks' | 'projects'>;

/** The moments a day starts and ends. Compared with these, a time needs no date of its own: this runs over every task for two weeks of days. */
const boundsOf = (day: string): [start: number, end: number] => {
  const [y, m, d] = day.split('-').map(Number);
  return [new Date(y, m - 1, d).getTime(), new Date(y, m - 1, d + 1).getTime()];
};

/** The same as the headers above the habits: a rest or skipped day is closed too. */
const isClosed = (h: Habit, day: string) =>
  h.skippedDays.includes(day) || h.restDays.includes(day) || h.history.filter(d => d === day).length >= h.targetCount;

/** On the Tasks tab that day, or resting until then. */
const isAround = (t: Task, day: string) => {
  const wakes = t.nextWakeDate || t.deadlineDate;
  return isLive(t) || (t.status === 'resting' && !!wakes && wakes <= day);
};

const doneAt = (t: Task) => (t.completed ? t.completedAt : t.lastDoneAt);

/** Whether the habit is due that day. */
export const isDue = (h: Habit, day: string) => h.status === 'active' && h.createdAt < boundsOf(day)[1] && isHabitScheduledOn(h, day);

/**
 * What stands in Today that day, and every task finished that day, wherever it was ticked.
 * For a day ahead: what it will hold if nothing changes until then.
 */
export function dayTasks(s: Pick<Items, 'tasks' | 'projects'>, day: string): { open: Task[]; finished: Task[] } {
  const [start, end] = boundsOf(day);
  const archived = new Set(s.projects.filter(p => p.status === 'archived').map(p => p.id));
  const open = s.tasks.filter(t => isAround(t, day) && !(t.projectId && archived.has(t.projectId)) && !isScheduled(t, day) && isInToday(t, day));
  return {
    open,
    // A repeating task is open again right away, for its next date. Back in Today, it counts as open.
    finished: s.tasks.filter((t) => { const at = doneAt(t); return !!at && at >= start && at < end && t.status !== 'trash' && !open.includes(t); })
      .sort((a, b) => doneAt(b)! - doneAt(a)!),
  };
}

export function dayProgress(s: Items, day: string): DayProgress {
  const habits = s.habits.filter(h => isDue(h, day));
  const { open, finished } = dayTasks(s, day);
  const done = habits.filter(h => isClosed(h, day)).length + finished.length;
  return { done, total: habits.length + open.length + finished.length };
}
