/**
 * What the Tasks tab shows, top to bottom, as a flat list of rows. Pure: the same
 * tasks and the same minute always give the same rows.
 */
import type { Project, ProjectSection, PromiseStats, Task, UrgencyLevel } from '../store/useAppStore';
import type { SharedMine } from './circles/rules';
import { getFormatDateStr } from './days';
import { allChains, chainPlaces, getUrgency, isInToday, isLive, isScheduled, orderTasks, sortTasks, type ChainPlace } from './taskRules';

const DAY = 86400000;
/** Untouched this long, a task becomes a "seed": do it or let it go. */
const SEED_TASK_DAYS = 30;
const SEED_PROJECT_DAYS = 14;

export type SeedInfo = { isSeed: boolean; daysDormant: number };

export type TaskRow = {
  type: 'task'; id: string; task: Task; urgency: UrgencyLevel; chain?: ChainPlace;
  /** Set on finished Inbox tasks: the order they leave in when swept. */
  sweepIndex?: number;
  inToday: boolean; isExp: boolean; isSeed: boolean;
  /** Waiting for its turn in a chain, and not opened: only its title and circle show. */
  isFaint: boolean;
};
/** Set on the rows of the open folder, which share one panel under its header. */
type InFolder = { folder?: { color: string; isFirst: boolean; isLast: boolean } };
export type FeedRow = InFolder & (
  | TaskRow
  | { type: 'promise_tally'; id: string; kept: number; broken: number; pending: number }
  | { type: 'today_empty'; id: string; canPick: boolean }
  | { type: 'empty_art'; id: string }
  | { type: 'shared_task'; id: string; item: SharedMine; overdue: boolean }
  | { type: 'today_header'; id: string; count: number; /** Of those, one's own, which are the ones that can be put in order. */ ownCount: number; canPick: boolean }
  | { type: 'projects_header' | 'inbox_comp_header'; id: string; count: number }
  | { type: 'inbox_header'; id: string; count: number; canReorder: boolean }
  | { type: 'scheduled_header'; id: string; count: number; firstDate?: string; isOpen: boolean }
  | { type: 'project_header'; id: string; project: Project; done: number; total: number; isExp: boolean; canOrder: boolean; isSeed: boolean; daysDormant: number }
  | { type: 'project_urgent_preview'; id: string; task: Task; urgency: UrgencyLevel; projectId: string; projectColor: string }
  | { type: 'project_arc_btn'; id: string; projectId: string }
  | { type: 'project_empty'; id: string }
  | { type: 'project_comp_header'; id: string; projectId: string; count: number; isOpen: boolean }
  | { type: 'project_section'; id: string; projectId: string; section: ProjectSection; count: number }
  | { type: 'project_seed_ctas'; id: string; project: Project });

const PRESSING: Partial<Record<UrgencyLevel, number>> = { overdue: 3, critical: 2, high: 1 };

/** The most pressing open task due within a day, if there is one. */
export function mostPressing(tasks: Task[], now: number): { task: Task; urgency: UrgencyLevel } | null {
  let best: { task: Task; urgency: UrgencyLevel } | null = null;
  for (const task of tasks) {
    const urgency = getUrgency(task, now);
    if ((PRESSING[urgency] ?? 0) > (best ? PRESSING[best.urgency] ?? 0 : 0)) best = { task, urgency };
  }
  return best;
}

const sameFields = (a: any, b: any, same: (key: string) => boolean): boolean => {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(same);
};
const isSameRow = (a: any, b: any): boolean => sameFields(a, b, key => a[key] === b[key]
  || ((key === 'chain' || key === 'folder') && !!a[key] && !!b[key] && sameFields(a[key], b[key], field => a[key][field] === b[key][field])));

/**
 * Remembers the rows it gave out and hands the old object back for every row that says the same:
 * the list draws a row again only when its object is another one. When all of them are the same,
 * so is the list. Tasks and projects are never changed in place, so for them the same object is enough.
 */
export function rowKeeper<R extends FeedRow>(): (rows: R[]) => R[] {
  let kept: R[] = [];
  return (rows) => {
    const old = new Map(kept.map(row => [row.id, row]));
    const next = rows.map((row) => { const was = old.get(row.id); return was && isSameRow(was, row) ? was : row; });
    if (next.length !== kept.length || next.some((row, i) => row !== kept[i])) kept = next;
    return kept;
  };
}

/** The tasks of every folder, in one pass. */
function byFolder(tasks: Task[]): Map<string, Task[]> {
  const folders = new Map<string, Task[]>();
  for (const t of tasks) {
    if (!t.projectId) continue;
    const own = folders.get(t.projectId);
    if (own) own.push(t); else folders.set(t.projectId, [t]);
  }
  return folders;
}

export function buildFeed({ tasks, projects, promiseStats, now, expandedId, expandedProjectId, openDoneId, scheduledOpen, shared = [] }: {
  tasks: Task[]; projects: Project[]; promiseStats: PromiseStats; now: number;
  /** Tasks given to me in the shared projects of a circle: in Today when they are due, else in the Inbox. */
  shared?: SharedMine[];
  expandedId: string | null; expandedProjectId: string | null; scheduledOpen: boolean;
  /** The folder whose finished tasks are shown. */
  openDoneId: string | null;
}) {
  const today = getFormatDateStr(new Date(now));
  // Tasks of an archived project stay with it and come back with it.
  const archived = new Set(projects.filter(p => p.status === 'archived').map(p => p.id));
  const live = sortTasks(tasks.filter(t => isLive(t) && !(t.projectId && archived.has(t.projectId))), now);
  const open = live.filter(t => !t.completed);
  const scheduled = open.filter(t => isScheduled(t, today));
  const isLater = new Set(scheduled);
  const visible = live.filter(t => !isLater.has(t));
  const todayTasks = orderTasks(visible.filter(t => isInToday(t, today)), 'todayRank', now);
  const inToday = new Set(todayTasks.map(t => t.id));
  // A chain is touched as one: waiting its turn is not neglect, and the next one doesn't come up as a seed.
  const members = allChains(tasks);
  const touchedAt = (t: Task) => Math.max(...[t, ...(members.get(t.chainId!) ?? [])].map(x => Math.max(x.lastTouchedAt || x.createdAt, x.completedAt ?? 0)));
  const isSeedTask = (t: Task) => !t.projectId && !inToday.has(t.id) && now - touchedAt(t) >= SEED_TASK_DAYS * DAY;
  const inbox = visible.filter(t => !t.projectId && !t.completed && !inToday.has(t.id));
  const inboxOrder = orderTasks(inbox.filter(t => !isSeedTask(t)), 'rank', now);
  const activeInbox = [...inbox.filter(isSeedTask), ...inboxOrder];
  // What could still go into Today: the Inbox first, then the folders, then what is scheduled.
  const candidates = [...activeInbox, ...visible.filter(t => t.projectId && !t.completed && !inToday.has(t.id)), ...scheduled];
  const doneInbox = visible.filter(t => !t.projectId && t.completed);

  const inFolders = byFolder(tasks);
  const seedInfoOf = new Map(projects.filter(p => p.status !== 'archived').map((p): [string, SeedInfo] => {
    const own = (inFolders.get(p.id) ?? []).filter(t => t.status !== 'trash' && t.status !== 'archived');
    const touched = Math.max(p.lastTouchedAt || 0, p.createdAt, ...own.map(t => t.lastTouchedAt || t.createdAt));
    const started = own.some(t => t.completed || t.progress > 0);
    return [p.id, { isSeed: !started && now - touched >= SEED_PROJECT_DAYS * DAY, daysDormant: Math.floor((now - touched) / DAY) }];
  }));
  const isSeedProject = (p: Project) => !!seedInfoOf.get(p.id)?.isSeed;
  const active = projects.filter(p => p.status !== 'archived');
  const activeProjects = [...active.filter(isSeedProject), ...active.filter(p => !isSeedProject(p))];

  const chains = chainPlaces(tasks, members);
  const visibleInFolders = byFolder(visible);
  const projectOrder = new Map<string, Task[]>();
  const rows: FeedRow[] = [];
  const addTask = (task: Task, extra: Partial<TaskRow> = {}) => {
    const chain = chains.get(task.id);
    const isExp = !task.completed && expandedId === task.id;
    rows.push({
      type: 'task', id: task.id, task, urgency: getUrgency(task, now), chain, inToday: inToday.has(task.id), isExp,
      isFaint: !!chain?.waitsFor && !isExp, isSeed: false, ...extra,
    });
  };

  // The month's promises, once there is something to tell.
  const thisMonth = promiseStats.monthKey === today.slice(0, 7);
  if (thisMonth ? promiseStats.monthlyMade + promiseStats.monthlyKept + promiseStats.monthlyBroken > 0 : promiseStats.madeTotal > 0) {
    const pending = tasks.filter(t => t.promised && !t.completed && !t.promiseBrokenAt && t.status !== 'trash' && t.status !== 'archived').length;
    rows.push({ type: 'promise_tally', id: 'sys_promise_tally', kept: promiseStats.monthlyKept, broken: promiseStats.monthlyBroken, pending });
  }

  const isDueNow = (m: SharedMine) => !!m.task.dueOn && m.task.dueOn <= today;
  const sharedToday = shared.filter(isDueNow);
  const sharedLater = shared.filter(m => !isDueNow(m));
  const sharedRow = (m: SharedMine): FeedRow => ({ type: 'shared_task', id: `sh_${m.id}`, item: m, overdue: !!m.task.dueOn && m.task.dueOn < today });
  if (live.length > 0 || shared.length > 0) {
    const todayCount = todayTasks.length + sharedToday.length;
    rows.push({ type: 'today_header', id: 'sys_today_hdr', count: todayCount, ownCount: todayTasks.length, canPick: candidates.length > 0 });
    if (todayCount === 0) rows.push({ type: 'today_empty', id: 'sys_today_empty', canPick: candidates.length > 0 });
    todayTasks.forEach(t => addTask(t));
    sharedToday.forEach(m => rows.push(sharedRow(m)));
  } else if (activeProjects.length === 0) rows.push({ type: 'empty_art', id: 'sys_empty' });

  if (activeProjects.length > 0) rows.push({ type: 'projects_header', id: 'sys_proj_hdr', count: activeProjects.length });
  for (const project of activeProjects) {
    const { id } = project;
    const own = visibleInFolders.get(id) ?? [];
    const todo = orderTasks(own.filter(t => !t.completed), 'rank', now);
    projectOrder.set(id, todo);
    const done = own.filter(t => t.completed);
    const isExp = expandedProjectId === id;
    const { isSeed, daysDormant } = seedInfoOf.get(id)!;
    const sections = project.sections ?? [];
    rows.push({ type: 'project_header', id: `p_${id}`, project, done: done.length, total: own.length, isExp, canOrder: todo.length + sections.length > 0, isSeed, daysDormant });
    if (!isExp) {
      // A closed folder stays quiet unless something in it is due within a day.
      const top = mostPressing(todo, now);
      if (top) rows.push({ type: 'project_urgent_preview', id: `p_urg_${id}`, ...top, projectId: id, projectColor: project.color });
      continue;
    }
    const start = rows.length;
    if (own.length > 0 && todo.length === 0) rows.push({ type: 'project_arc_btn', id: `p_arc_${id}`, projectId: id });
    if (own.length === 0) rows.push({ type: 'project_empty', id: `p_mt_${id}` });
    if (isSeed) rows.push({ type: 'project_seed_ctas', id: `p_sctas_${id}`, project });
    // A task can be here and in Today at once, so its row id names the folder.
    const under = (section?: ProjectSection) => todo.filter(t => section ? t.sectionId === section.id : !sections.some(s => s.id === t.sectionId));
    const addAll = (list: Task[]) => list.forEach(t => addTask(t, { id: `p_${id}_${t.id}` }));
    addAll(under());
    for (const section of sections) {
      const list = under(section);
      rows.push({ type: 'project_section', id: `p_${id}_${section.id}`, projectId: id, section, count: list.length });
      addAll(list);
    }
    // Finished ones wait behind one line at the bottom.
    const doneOpen = openDoneId === id;
    if (done.length > 0) rows.push({ type: 'project_comp_header', id: `p_ch_${id}`, projectId: id, count: done.length, isOpen: doneOpen });
    if (doneOpen) addAll(done);
    for (let i = start; i < rows.length; i++) rows[i].folder = { color: project.color, isFirst: i === start, isLast: i === rows.length - 1 };
  }

  if (activeInbox.length > 0 || sharedLater.length > 0) {
    if (activeProjects.length > 0 || todayTasks.length > 0 || sharedToday.length > 0) rows.push({ type: 'inbox_header', id: 'sys_inb_hdr', count: activeInbox.length + sharedLater.length, canReorder: inboxOrder.length > 1 });
    activeInbox.forEach(t => addTask(t, { isSeed: isSeedTask(t) }));
    sharedLater.forEach(m => rows.push(sharedRow(m)));
  }
  if (scheduled.length > 0) {
    rows.push({ type: 'scheduled_header', id: 'sys_sched_hdr', count: scheduled.length, firstDate: scheduled[0].startDate, isOpen: scheduledOpen });
    if (scheduledOpen) scheduled.forEach(t => addTask(t));
  }
  if (doneInbox.length > 0) {
    rows.push({ type: 'inbox_comp_header', id: 'sys_inb_comp_hdr', count: doneInbox.length });
    doneInbox.forEach((t, i) => addTask(t, { sweepIndex: i }));
  }
  return { rows, today, open, chains, todayTasks, inboxOrder, projectOrder, candidates, activeProjects, seedInfoOf };
}
