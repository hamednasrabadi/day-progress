/**
 * How much of a day is done: its habits and its tasks as one count, for the home screen
 * widget. Pure, so scripts/verify-widget.mjs can load it from plain Node.
 */
import type { AppState, Habit, Task } from '../store/useAppStore';
import { getFormatDateStr } from './days';
import { isHabitScheduledOn } from './habitScore';
import { isInToday, isLive, isScheduled } from './taskRules';

export type DayProgress = { done: number; total: number };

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

/**
 * Habits due that day, what stands in Today, and every task finished that day, wherever it
 * was ticked. For a day ahead: what it will hold if nothing changes until then.
 */
export function dayProgress(s: Pick<AppState, 'habits' | 'tasks' | 'projects'>, day: string): DayProgress {
  const habits = s.habits.filter(h => isDue(h, day));
  const archived = new Set(s.projects.filter(p => p.status === 'archived').map(p => p.id));
  const open = s.tasks.filter(t => isAround(t, day) && !(t.projectId && archived.has(t.projectId)) && !isScheduled(t, day) && isInToday(t, day));
  // A repeating task is open again right away, for its next date. Back in Today, it counts as open.
  const finished = s.tasks.filter((t) => {
    const at = t.completed ? t.completedAt : t.lastDoneAt;
    return !!at && dayOf(at) === day && t.status !== 'trash' && !open.includes(t);
  });
  const done = habits.filter(h => isClosed(h, day)).length + finished.length;
  return { done, total: habits.length + open.length + finished.length };
}
