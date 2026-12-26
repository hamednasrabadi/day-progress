/**
 * Rules for tasks: progress, urgency, how late, order, finishing, reminders. Pure,
 * so scripts/verify-tasks.mjs can load it from plain Node.
 */
import type { Priority, SubTask, Task, UrgencyLevel } from '../store/useAppStore';
import { momentOf } from './clockTime';
import { addDays, dayToDate, diffInDays, getFormatDateStr } from './days';
import { calculateNextOccurrence } from './recurrence';

const HOUR = 3600000;

export const progressOf = (subTasks?: SubTask[]) =>
  subTasks?.length ? Math.round((subTasks.filter(s => s.completed).length / subTasks.length) * 100) : 0;

/** On the list: not archived, in the trash or resting. */
export const isLive = (t: Task) => (t.status ?? 'active') === 'active';

const at = (day: string, time?: string): number => {
  const [y, m, d] = day.split('-').map(Number);
  const [h, min] = (time || '').split(':').map(Number);
  return time ? new Date(y, m - 1, d, h, min || 0).getTime() : new Date(y, m - 1, d, 23, 59, 59, 999).getTime();
};

/** The moment a deadline passes. A deadline without a time lasts until the end of its day. */
export const deadlineMs = (t: Task): number | null => {
  const ms = t.deadlineDate ? at(t.deadlineDate, t.deadlineTime) : NaN;
  return Number.isNaN(ms) ? null : ms;
};

export function getUrgency(t: Task, now: number = Date.now()): UrgencyLevel {
  const due = t.completed ? null : deadlineMs(t);
  if (due === null) return 'none';
  if (due < now) return 'overdue';
  const hours = (due - now) / HOUR;
  return hours <= 3 ? 'critical' : hours <= 24 ? 'high' : hours <= 72 ? 'medium' : hours <= 168 ? 'low' : 'none';
}

/** How late an overdue task is, in its largest whole unit. Without a time, lateness counts in days. */
export function lateBy(t: Task, now: number = Date.now()): { n: number; unit: 'm' | 'h' | 'd' } | null {
  const due = t.completed ? null : deadlineMs(t);
  if (due === null || due >= now) return null;
  if (!t.deadlineTime) return { n: diffInDays(t.deadlineDate, getFormatDateStr(new Date(now))), unit: 'd' };
  const minutes = Math.floor((now - due) / 60000);
  if (minutes < 60) return { n: Math.max(1, minutes), unit: 'm' };
  return minutes < 1440 ? { n: Math.floor(minutes / 60), unit: 'h' } : { n: Math.floor(minutes / 1440), unit: 'd' };
}

const URGENCY_SCORE: Record<UrgencyLevel, number> = { overdue: 1000, critical: 800, high: 600, medium: 400, low: 200, none: 0 };
const PRIORITY_SCORE: Record<Priority, number> = { High: 30, Medium: 20, Low: 10 };

const byChain = (a: Task, b: Task) => (a.chainPos ?? 0) - (b.chainPos ?? 0);

/**
 * Keeps the tasks of a chain side by side and in their order, where the first of them
 * stands, or where `moved` stands if it is one of them. Open and finished ones apart.
 */
export function keepChains(tasks: Task[], { moved, bySection }: { moved?: string; bySection?: boolean } = {}): Task[] {
  const keyOf = (t: Task) => t.chainId ? `${t.chainId}|${t.completed}|${(bySection && t.sectionId) || ''}` : t.id;
  const groups = new Map<string, Task[]>();
  for (const t of tasks) groups.set(keyOf(t), [...(groups.get(keyOf(t)) ?? []), t]);
  return tasks.flatMap((t) => {
    const group = groups.get(keyOf(t))!;
    return t === (group.find(x => x.id === moved) ?? group[0]) ? [...group].sort(byChain) : [];
  });
}

/** Open tasks first, the most pressing on top, newer before older. A chain goes where its most pressing task does. */
export function sortTasks(tasks: Task[], now: number = Date.now()): Task[] {
  const score = new Map(tasks.map(t => [t.id, URGENCY_SCORE[getUrgency(t, now)] + (PRIORITY_SCORE[t.priority] ?? 0)]));
  return keepChains([...tasks].sort((a, b) =>
    Number(a.completed) - Number(b.completed) || score.get(b.id)! - score.get(a.id)! || b.createdAt - a.createdAt));
}

/**
 * A list in the order it was dragged into; what came later goes to the end. Until the
 * first drag it is sorted by urgency. Either way a chain stays together, in its own order.
 */
export function orderTasks(tasks: Task[], place: 'rank' | 'todayRank', now: number): Task[] {
  const placed = tasks.filter(t => t[place] !== undefined).sort((a, b) => a[place]! - b[place]!);
  const rest = sortTasks(tasks.filter(t => t[place] === undefined), now);
  // Under two separators of a folder, each part of a chain keeps its own place.
  return keepChains([...placed, ...rest], { bySection: place === 'rank' });
}
export const isDragged = (tasks: Task[], place: 'rank' | 'todayRank') => tasks.some(t => t[place] !== undefined);

/** In the drag list of a folder, a separator's id carries this in front. */
export const SEPARATOR = 'separator:';

/** A folder's list as it was dragged: what stands under a separator belongs to it. */
export function readFolderOrder(ids: string[]) {
  const sectionIds: string[] = [];
  const places = new Map<string, { rank: number; sectionId?: string }>();
  for (const id of ids) {
    if (id.startsWith(SEPARATOR)) sectionIds.push(id.slice(SEPARATOR.length));
    else places.set(id, { rank: places.size, sectionId: sectionIds.at(-1) });
  }
  return { sectionIds, places };
}

/** A list right after `moved` was dropped, separators included: its chains are put together again around it. */
export function settleOrder(ids: string[], tasks: Task[], moved: string): string[] {
  const byId = new Map(tasks.map(t => [t.id, t]));
  const settled: string[] = [];
  let run: Task[] = [];
  const endRun = () => { settled.push(...keepChains(run, { moved }).map(t => t.id)); run = []; };
  for (const id of ids) {
    const task = byId.get(id);
    if (task) run.push(task); else { endRun(); settled.push(id); }
  }
  endRun();
  return settled;
}

/** Finished Inbox tasks. A project keeps its own as its record. With a day, only what was finished before it. */
export const canSweep = (t: Task, before?: string) =>
  t.completed && isLive(t) && !t.projectId && (!before || getFormatDateStr(new Date(t.completedAt ?? t.lastTouchedAt ?? t.createdAt)) < before);

export type ChainPlace = { pos: number; total: number; waitsFor?: string };

/** The tasks of a chain, in order. A deleted one leaves it; an archived one counts only if it was done. */
export const chainMembers = (tasks: Task[], chainId: string) =>
  tasks.filter(t => t.chainId === chainId && t.status !== 'trash' && (t.status !== 'archived' || t.completed)).sort(byChain);

/** Each chained task's place, and the one it waits for: the first before it that is still open. */
export function chainPlaces(tasks: Task[]): Map<string, ChainPlace> {
  const places = new Map<string, ChainPlace>();
  for (const id of new Set(tasks.map(t => t.chainId))) {
    const members = id ? chainMembers(tasks, id) : [];
    if (members.length < 2) continue;
    members.forEach((t, i) => places.set(t.id, { pos: i + 1, total: members.length, waitsFor: t.completed ? undefined : members.slice(0, i).find(m => !m.completed)?.text }));
  }
  return places;
}

/** A promise whose deadline passed with no answer yet: kept, broken or done. */
export function promiseDeadlinePassed(t: Task, now: number): boolean {
  if (!t.promised || t.completed || t.promiseBrokenAt || t.promiseKeptAt) return false;
  if (t.status === 'trash' || t.status === 'archived') return false;
  const due = deadlineMs(t);
  return due !== null && due < now;
}

/**
 * Today holds what was put there by hand, and what has reached its start or due day.
 * Both stay, day after day, until the task is done or taken out. A task taken out
 * comes back only when another of its dates arrives.
 */
export function isInToday(t: Task, today: string): boolean {
  if (t.completed) return false;
  return !!t.inToday || [t.startDate, t.deadlineDate].some(day => !!day && day <= today && (!t.todayOut || day > t.todayOut));
}
export const addedToToday = (): Partial<Task> => ({ inToday: true, todayOut: undefined });
export const takenOutOfToday = (today: string): Partial<Task> => ({ inToday: undefined, todayOut: today, todayRank: undefined });

/** Waiting for a start date still ahead, unless it was put in Today anyway. */
export const isScheduled = (t: Task, today: string) => !t.completed && !!t.startDate && t.startDate > today && !t.inToday;

/** New dates put a task where they say: an old "take it out" no longer counts, a later start leaves Today. */
export const afterDateChange = (before: Task, after: Partial<Task>, today: string): Partial<Task> => {
  const moved = (after.startDate ?? '') !== (before.startDate ?? '');
  if (!moved && (after.deadlineDate ?? '') === before.deadlineDate) return {};
  return { todayOut: undefined, ...(moved && (after.startDate ?? '') > today ? { inToday: undefined } : {}) };
};

export type FinishedTask = { task: Task; keptPromise: boolean };

/**
 * Ticking a task, wherever the tick comes from. A repeating task moves to its next
 * date with its steps cleared; any other task is done, and a live promise is kept.
 */
export function finishTask(t: Task, now: number): FinishedTask {
  if (t.recurType && t.recurType !== 'none') {
    const next = calculateNextOccurrence(t, new Date(now));
    return {
      keptPromise: false,
      task: {
        ...t, completed: false, completedAt: undefined, status: undefined, startDate: next, deadlineDate: next, lastTouchedAt: now,
        inToday: undefined, todayOut: undefined, todayRank: undefined,
        subTasks: (t.subTasks || []).map(s => ({ ...s, completed: false })), progress: 0,
      },
    };
  }
  const keptPromise = !!t.promised && !t.promiseBrokenAt && !t.promiseKeptAt;
  return { keptPromise, task: { ...t, completed: true, completedAt: now, progress: 100, lastTouchedAt: now, ...(keptPromise ? { promiseKeptAt: now } : {}) } };
}

/** Un-ticking. A promise it kept is open again: done or not, it is answered the next time. */
export const reopenTask = (t: Task): Task => ({ ...t, completed: false, completedAt: undefined, promiseKeptAt: undefined, progress: progressOf(t.subTasks) });

/** The day held at least this many tasks: a shorter one is not a slate to clear. */
const FULL_DAY = 4;

/**
 * Whether ticking `id` finished the day: nothing is left in Today, or for someone who
 * doesn't use Today, nothing is left open at all. `before` and `after` are all tasks around
 * the tick; `putAway` says which of them are in an archived project. A repeating task goes
 * to its next date when ticked, so one that was touched today and now starts later counts
 * as done.
 */
export function clearsTheDay(id: string, before: Task[], after: Task[], today: string, putAway: (t: Task) => boolean = () => false): boolean {
  const ticked = before.find(t => t.id === id);
  if (!ticked || ticked.completed) return false;
  const open = after.filter(t => isLive(t) && !t.completed && !putAway(t));
  if (open.some(t => isInToday(t, today))) return false;
  if (!isInToday(ticked, today) && open.some(t => !isScheduled(t, today))) return false;
  const onToday = (at?: number) => !!at && getFormatDateStr(new Date(at)) === today;
  const done = after.filter(t => t.status !== 'trash' && (t.completed ? onToday(t.completedAt)
    : !!t.recurType && t.recurType !== 'none' && isScheduled(t, today) && onToday(t.lastTouchedAt)));
  return done.length >= FULL_DAY;
}

/** When a task's reminder rings for one of its due days: the day itself unless told otherwise. */
const ringsFor = (t: Task, dueDay: string) => momentOf(addDays(dueDay, -(t.reminderOffsetDays || 0)), t.reminderTime);

/** When a task's reminder should ring, or null when it has none. */
export const reminderAt = (t: Task): number | null =>
  (t.hasReminder && t.deadlineDate && !t.completed && isLive(t) ? ringsFor(t, t.deadlineDate) : null);

/**
 * Every time a task still rings between now and `until`. A repeating task rings on each
 * of its dates, ticked or not. A resting one is quiet until the day it comes back.
 */
export function upcomingReminders(t: Task, now: number, until: number): number[] {
  const resting = t.status === 'resting';
  if (!t.hasReminder || !t.deadlineDate || t.completed || !(isLive(t) || resting)) return [];
  const from = resting ? Math.max(now, momentOf(t.nextWakeDate || t.deadlineDate, '00:00') ?? now) : now;
  const repeats = !!t.recurType && t.recurType !== 'none';
  const times: number[] = [];
  // Every step is at least a day ahead; the count only guards against a broken date.
  for (let day = t.deadlineDate, i = 0; i < 4000; day = calculateNextOccurrence(t, dayToDate(day)), i++) {
    const at = ringsFor(t, day);
    if (at === null || at > until) break;
    if (at > from) times.push(at);
    if (!repeats) break;
  }
  return times;
}
