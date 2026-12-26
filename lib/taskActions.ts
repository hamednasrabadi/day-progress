/**
 * Changing tasks and projects. Every screen goes through here or through
 * completeTask / reopenTask in the store. Reads the store at call time, so nothing
 * works from an old copy; reminders follow by themselves (lib/taskNotifications.ts).
 */
import { useAppStore, type Priority, type ProjectSection, type Task } from '../store/useAppStore';
import { NEUTRAL_COLOR, DEFAULT_COLOR } from './palette';
import { getFormatDateStr } from './days';
import { byItself } from './sync/byItself';
import { addedToToday, afterDateChange, canSweep, finishTask, isInToday, progressOf, readFolderOrder, takenOutOfToday } from './taskRules';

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
  if (!fields.promised && before?.promiseKeptAt) store().takeBackKeptPromise(before.promiseKeptAt);
  changeTask(id, {
    ...fields, ...(before ? afterDateChange(before, fields, getFormatDateStr()) : {}),
    // Its old place means nothing in another folder.
    ...(before && before.projectId !== fields.projectId ? { rank: undefined, sectionId: undefined } : {}), ...(fields.promised ? {} : { promiseBrokenAt: null, promiseKeptAt: undefined }),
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
  if (store().tasks.some(isDue)) byItself(() => changeTasks(isDue, { status: undefined, nextWakeDate: undefined }));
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
  changeTasks(t => t.projectId === id, withTasks ? { status: 'trash', projectId: undefined, sectionId: undefined, rank: undefined, lastTouchedAt: Date.now() } : { projectId: undefined, sectionId: undefined, rank: undefined });
  store().deleteProject(id);
}

/** Puts a task in Today, or takes it out if it is there. Its own dates are not touched. */
export const toggleToday = (id: string) => changeTask(id, (t) => {
  const today = getFormatDateStr();
  return { ...(isInToday(t, today) ? takenOutOfToday(today) : addedToToday()), lastTouchedAt: Date.now() };
});

/** Archives finished Inbox tasks and returns them as they were, for undoSweep. Repeating ones go to their next date. */
export function sweepDone(before?: string): Task[] {
  const swept = store().tasks.filter(t => canSweep(t, before));
  if (!swept.length) return swept;
  const now = Date.now();
  changeTasks(t => swept.includes(t), t => t.recurType && t.recurType !== 'none' ? finishTask(t, now).task : { status: 'archived' });
  return swept;
}
export function undoSweep(swept: Task[]) {
  const before = new Map(swept.map(t => [t.id, t]));
  store().setTasks(store().tasks.map(t => before.get(t.id) ?? t));
}

/** The first time the app is open on a new day: yesterday's finished tasks leave the list. */
export function autoSweep() {
  const today = getFormatDateStr();
  if (!store().autoSweep || store().lastSweepDay === today) return;
  store().setLastSweepDay(today);
  byItself(() => { sweepDone(today); });
}

/** Empties the archive of finished tasks; what was put away unfinished stays. */
export const deleteArchivedDone = () => store().setTasks(store().tasks.filter(t => !(t.status === 'archived' && t.completed)));

// ─── Separators ───
const changeSections = (projectId: string, change: (sections: ProjectSection[]) => ProjectSection[]) => {
  const project = store().projects.find(p => p.id === projectId);
  if (project) store().addOrUpdateProject({ ...project, sections: change(project.sections ?? []), lastTouchedAt: Date.now() });
};
export const addSection = (projectId: string, name: string) => changeSections(projectId, sections => [...sections, { id: `s_${Date.now()}`, name }]);
export const renameSection = (projectId: string, id: string, name: string) => changeSections(projectId, sections => sections.map(s => s.id === id ? { ...s, name } : s));
/** Its tasks stay in the folder, above the first separator. */
export function deleteSection(projectId: string, id: string) {
  changeSections(projectId, sections => sections.filter(s => s.id !== id));
  changeTasks(t => t.sectionId === id, { sectionId: undefined });
}
/** Saves a folder as it was dragged, separators included. */
export function placeFolder(projectId: string, ids: string[]) {
  const { sectionIds, places } = readFolderOrder(ids);
  changeSections(projectId, sections => [...sections].sort((a, b) => sectionIds.indexOf(a.id) - sectionIds.indexOf(b.id)));
  changeTasks(t => places.has(t.id), t => places.get(t.id)!);
}
