/**
 * Changing tasks and projects. Every screen goes through here or through
 * completeTask / reopenTask in the store. Reads the store at call time, so nothing
 * works from an old copy; reminders follow by themselves (lib/taskNotifications.ts).
 */
import { useAppStore, type Priority, type Task } from '../store/useAppStore';
import { NEUTRAL_COLOR, DEFAULT_COLOR } from './palette';
import { getFormatDateStr } from './days';
import { calculateNextOccurrence } from './recurrence';
import { addedToToday, afterDateChange, isInToday, isLive, progressOf, takenOutOfToday } from './taskRules';

const store = () => useAppStore.getState();

type Change = Partial<Task> | ((t: Task) => Partial<Task>);

/** Applies one change to every task that matches. */
function changeTasks(matches: (t: Task) => boolean, change: Change) {
  store().setTasks(store().tasks.map(t => matches(t) ? { ...t, ...(typeof change === 'function' ? change(t) : change) } : t));
}
export const changeTask = (id: string, change: Change) => changeTasks(t => t.id === id, change);

/** Adds a task and returns its id. A single space makes "the void": an empty task. */
export function addTask(fields: Partial<Task> & { text: string }): string {
  const now = Date.now();
  const id = String(now);
  const isVoid = fields.text === ' ';
  const task: Task = {
    id, notes: '', completed: false, createdAt: now, deadlineDate: '', deadlineTime: '', hasReminder: false,
    priority: isVoid ? 'Low' : 'Medium', color: isVoid ? NEUTRAL_COLOR : DEFAULT_COLOR, subTasks: [], recurType: 'none', lastTouchedAt: now, ...fields,
    hasProgress: !!fields.subTasks?.length, progress: progressOf(fields.subTasks),
  };
  store().setTasks([...store().tasks, task]);
  store().incrementTotalTasksCreated();
  if (task.promised) store().recordPromiseMade();
  return id;
}

export function saveTask(id: string, fields: Partial<Task>) {
  const before = store().tasks.find(t => t.id === id);
  // Counted when the promise is made, not on every save. Taking it back clears its marks.
  if (fields.promised && !before?.promised) store().recordPromiseMade();
  changeTask(id, {
    ...fields, ...(before ? afterDateChange(before, fields, getFormatDateStr()) : {}),
    // Its old place means nothing in another folder.
    ...(before && before.projectId !== fields.projectId ? { rank: undefined } : {}), ...(fields.promised ? {} : { promiseBrokenAt: null, promiseKeptAt: undefined }),
    hasProgress: !!fields.subTasks?.length, progress: progressOf(fields.subTasks), lastTouchedAt: Date.now(),
  });
}

export const toggleSubTask = (id: string, subId: string) => changeTask(id, (t) => {
  const subTasks = (t.subTasks || []).map(s => s.id === subId ? { ...s, completed: !s.completed } : s);
  return { subTasks, progress: progressOf(subTasks), lastTouchedAt: Date.now() };
});

export const addStep = (id: string, text: string) => changeTask(id, (t) => {
  const subTasks = [...(t.subTasks || []), { id: String(Date.now()), text, completed: false }];
  return { subTasks, hasProgress: true, progress: progressOf(subTasks), lastTouchedAt: Date.now() };
});

export const trashTask = (id: string) => changeTask(id, { status: 'trash' });
export const archiveTask = (id: string) => changeTask(id, { status: 'archived' });
export const restoreTask = (id: string) => changeTask(id, { status: undefined });
export const deleteTask = (id: string) => store().setTasks(store().tasks.filter(t => t.id !== id));
export const emptyTrash = () => store().setTasks(store().tasks.filter(t => t.status !== 'trash'));

export const restTask = (id: string, wakeDate: string) => changeTask(id, { status: 'resting', nextWakeDate: wakeDate, inToday: undefined, lastTouchedAt: Date.now() });

/** Brings back resting tasks whose day has come. */
export function wakeRestingTasks(today: string) {
  const isDue = (t: Task) => { const day = t.nextWakeDate || t.deadlineDate; return t.status === 'resting' && !!day && day <= today; };
  if (store().tasks.some(isDue)) changeTasks(isDue, { status: undefined, nextWakeDate: undefined });
}

/** Saves a dragged order. `ids` is the whole list, top to bottom. */
export const placeTasks = (ids: string[], place: 'rank' | 'todayRank') => changeTasks(t => ids.includes(t.id), t => ({ [place]: ids.indexOf(t.id) }));
/** Back to sorting by urgency. */
export const unplaceTasks = (ids: string[], place: 'rank' | 'todayRank') => changeTasks(t => ids.includes(t.id), { [place]: undefined });

/** Links tasks in this order, in place of `chainId`'s old links. Fewer than two is no chain. */
export function saveChain(ids: string[], chainId = `c_${Date.now()}`) {
  const linked = ids.length > 1 ? ids : [];
  changeTasks(t => t.chainId === chainId || linked.includes(t.id), t => linked.includes(t.id)
    ? { chainId, chainPos: linked.indexOf(t.id), lastTouchedAt: Date.now() } : { chainId: undefined, chainPos: undefined });
}

/** "I didn't do it": the mark stays on the task for good. */
export function breakPromise(id: string) {
  changeTask(id, { promiseBrokenAt: Date.now() });
  store().recordPromiseBroken();
}

const RAISED: Record<Priority, Priority> = { Low: 'Medium', Medium: 'High', High: 'High' };
/** Picking a neglected task up again raises it one step. */
export const reclaimTask = (id: string) => changeTask(id, t => ({ priority: RAISED[t.priority], lastTouchedAt: Date.now() }));

export function reclaimProject(id: string) {
  const project = store().projects.find(p => p.id === id);
  if (project) store().addOrUpdateProject({ ...project, lastTouchedAt: Date.now() });
  changeTasks(t => t.projectId === id && t.status !== 'trash' && t.status !== 'archived', { lastTouchedAt: Date.now() });
}

export function archiveProject(id: string) {
  const project = store().projects.find(p => p.id === id);
  if (project) store().addOrUpdateProject({ ...project, status: 'archived' });
}

/** Deletes a project. Its tasks go to the Inbox, or to the trash with it. */
export function removeProject(id: string, withTasks: boolean) {
  changeTasks(t => t.projectId === id, withTasks ? { status: 'trash', projectId: undefined, rank: undefined, lastTouchedAt: Date.now() } : { projectId: undefined, rank: undefined });
  store().deleteProject(id);
}

/** Puts a task in Today, or takes it out if it is there. Its own dates are not touched. */
export const toggleToday = (id: string) => changeTask(id, (t) => {
  const today = getFormatDateStr();
  return { ...(isInToday(t, today) ? takenOutOfToday(today) : addedToToday()), lastTouchedAt: Date.now() };
});

/** Clears finished tasks. Those in a project stay as its record; repeating ones rest until their next date. */
export function sweepDone() {
  const now = Date.now();
  store().setTasks(store().tasks.flatMap((t): Task[] => {
    if (!t.completed || !isLive(t)) return [t];
    if (t.recurType !== 'none') return [{ ...t, completed: false, status: 'resting', deadlineDate: calculateNextOccurrence(t), lastTouchedAt: now }];
    return t.projectId ? [t] : [];
  }));
}
