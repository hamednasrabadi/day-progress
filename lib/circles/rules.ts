/**
 * What a circle is and what its screens say about it. Pure: scripts/verify-circles.mjs loads it
 * from plain Node. Days are YYYY-MM-DD in each person's own time zone.
 */
import { diffInDays, getFormatDateStr } from '../days';

/** A member writes; a viewer reads and comments. The owner of a circle is always a member. */
export type Role = 'member' | 'viewer';
export type Member = { id: string; name: string; joinedOn: string; joinedAt: number; /** Missing in a list saved before there were roles. */ role?: Role; /** Day, and when it was ticked. */ checks: Record<string, number> };
export type Message = { id: string; userId: string; body: string; at: number; /** Not sent yet. */ waiting?: boolean };
/** How the challenge shows its progress: one bar that everyone fills, or a bar for each person. */
export type Mode = 'team' | 'each';
/** No status is "to do"; done is the tick, not a status. */
export type TaskStatus = 'doing' | 'blocked';
export type Step = { id: string; text: string; done: boolean };
/** A word on a task. `waiting`: not sent yet. */
export type Comment = { id: string; userId: string; body: string; at: number; waiting?: boolean };
/** What happened in a project. `userId` is empty once that person has left. */
export type ActivityKind = 'added' | 'done' | 'reopened' | 'assigned' | 'blocked' | 'commented' | 'archived' | 'restored';
export type Activity = { id: string; kind: ActivityKind; userId: string | null; otherId: string | null; taskId: string | null; body: string; at: number };
/**
 * `assigneeId`: whose it is, or nobody's in particular. `turnedAt`: when it was last ticked or taken back.
 * What comes after is optional: a list saved on a phone before these existed, or a task written by an older app, lacks it.
 */
export type GroupTask = {
  id: string; body: string; assigneeId: string | null; at: number; doneAt: number | null; doneBy: string | null; turnedAt: number;
  status?: TaskStatus | null; /** What it waits on, while it is blocked. */ blockedNote?: string | null; /** YYYY-MM-DD */ dueOn?: string | null;
  priority?: 'high' | null; notes?: string | null; steps?: Step[]; /** The separator it stands under; none when empty. */ sectionId?: string | null;
  /** Where it stands among the others of its part; when it was written if empty. */ pos?: number | null; comments?: Comment[];
};
/** A separator that splits a project into parts. */
export type GroupSection = { id: string; name: string; at: number; pos?: number | null };
/** How a project looks: a folder like the ones of one's own. Without an icon or a colour it is the plain one. */
export type ProjectLook = { name: string; icon?: string | null; color?: string | null };
/** Tasks the people of a circle share. `madeBy` is empty once they have left. */
/** In use when empty. An archived project is out of the way; a template is kept to start others from. */
export type ProjectState = 'archived' | 'template';
export type GroupProject = ProjectLook & { id: string; madeBy: string | null; at: number; tasks: GroupTask[]; sections?: GroupSection[]; state?: ProjectState | null; activity?: Activity[] };
/** What it was made for: a daily challenge (Habits), or projects with shared tasks (Tasks). */
export type Kind = 'habit' | 'tasks';
export type Circle = { id: string; /** Missing in a list saved before there were two. */ kind?: Kind; title: string; days: number; startsOn: string; code: string; ownerId: string; mode: Mode; members: Member[]; messages: Message[]; projects: GroupProject[] };

/** Something done here that the server does not know yet. */
export type Pending =
  | { kind: 'check'; circleId: string; day: string; on: boolean; at: number }
  | { kind: 'message'; circleId: string; id: string; body: string; at: number }
  | Work;
/** The part of it that is about projects and their tasks. */
export type Work =
  | ({ kind: 'project'; circleId: string; id: string; at: number } & ProjectLook)
  | { kind: 'projectEdit'; circleId: string; id: string; patch: Partial<ProjectLook> & { state?: ProjectState | null } }
  | { kind: 'projectGone'; circleId: string; id: string }
  | { kind: 'task'; circleId: string; projectId: string; id: string; body: string; assigneeId: string | null; at: number; sectionId?: string | null }
  | { kind: 'section'; circleId: string; projectId: string; id: string; name: string; at: number }
  | { kind: 'sectionEdit'; circleId: string; projectId: string; id: string; name?: string; pos?: number }
  | { kind: 'sectionGone'; circleId: string; projectId: string; id: string }
  | { kind: 'edit'; circleId: string; projectId: string; id: string; patch: TaskPatch }
  | { kind: 'turn'; circleId: string; projectId: string; id: string; done: boolean; at: number }
  | { kind: 'comment'; circleId: string; projectId: string; taskId: string; id: string; body: string; at: number }
  | { kind: 'commentGone'; circleId: string; projectId: string; taskId: string; id: string }
  | { kind: 'taskGone'; circleId: string; projectId: string; id: string };
/** `projectId`: the project of the same circle it moves to. */
export type TaskPatch = Partial<Pick<GroupTask, 'body' | 'assigneeId' | 'status' | 'blockedNote' | 'dueOn' | 'priority' | 'notes' | 'steps' | 'sectionId' | 'pos'>> & { projectId?: string };

// The lengths and limits are also in supabase/migrations.
export const TITLE_LENGTH = 60;
export const MESSAGE_LENGTH = 280;
export const PROJECT_NAME_LENGTH = 60;
export const SECTION_NAME_LENGTH = 40;
export const SECTIONS_PER_PROJECT = 20;
export const BLOCKED_NOTE_LENGTH = 120;
export const NOTES_LENGTH = 1000;
export const STEPS_PER_TASK = 30;
export const STEP_LENGTH = 100;
export const TASK_LENGTH = 200;
export const PROJECTS_PER_CIRCLE = 20;
export const TASKS_PER_PROJECT = 200;
export const COMMENT_LENGTH = 500;
export const COMMENTS_PER_TASK = 100;
export const ACTIVITY_SHOWN = 12;
export const CIRCLE_DAYS = [7, 14, 30, 60, 100];
/** A circle for tasks has no end; the server's column still wants a length. */
export const TASK_CIRCLE_DAYS = 365;

/** Whether a circle belongs in the tab for `kind`. One from before there were two stays in Tasks too while it has projects, so nothing in it goes out of reach. */
export const belongsIn = (kind: Kind, circle: Circle) => (circle.kind ?? 'habit') === kind || (kind === 'tasks' && circle.projects.length > 0);

/** Whether `op` makes an earlier one pointless: of one tick only the last matters, and nothing about what is deleted. */
function replaces(op: Pending, before: Pending): boolean {
  if (op.circleId !== before.circleId) return false;
  switch (op.kind) {
    case 'check': return before.kind === 'check' && before.day === op.day;
    case 'turn': return before.kind === 'turn' && before.id === op.id;
    case 'taskGone': return 'projectId' in before && (before.id === op.id || ('taskId' in before && before.taskId === op.id));
    case 'commentGone': return before.kind === 'comment' && before.id === op.id;
    case 'sectionGone': return (before.kind === 'section' || before.kind === 'sectionEdit') && before.id === op.id;
    case 'projectGone': return 'projectId' in before ? before.projectId === op.id : (before.kind === 'project' || before.kind === 'projectEdit') && before.id === op.id;
  }
  return false;
}
/** Adds to the queue. A task that was moved out of a project which is deleted now has to get out first, so then all of it is still sent. */
export function enqueue(queue: Pending[], op: Pending): Pending[] {
  // A separator that is deleted before it was sent: what waits to stand under it goes without one, or the server would refuse it.
  if (op.kind === 'sectionGone') {
    queue = queue.map((o) => (o.kind === 'task' && o.sectionId === op.id ? { ...o, sectionId: null }
      : o.kind === 'edit' && o.patch.sectionId === op.id ? { ...o, patch: { ...o.patch, sectionId: null } } : o));
  }
  // A name and a place for one separator are one request, where the first one stood.
  if (op.kind === 'sectionEdit') {
    const at = queue.findIndex((o) => o.kind === 'sectionEdit' && o.id === op.id && o.circleId === op.circleId);
    if (at >= 0) return queue.map((o, i) => (i === at ? { ...(o as typeof op), ...(op.name !== undefined ? { name: op.name } : {}), ...(op.pos !== undefined ? { pos: op.pos } : {}) } : o));
  }
  // Several changes to one task in a row (a step ticked, then another) are one request.
  const last = queue[queue.length - 1];
  if (op.kind === 'edit' && last?.kind === 'edit' && last.id === op.id && last.circleId === op.circleId) return [...queue.slice(0, -1), { ...last, patch: { ...last.patch, ...op.patch } }];
  const saved = op.kind === 'projectGone' && queue.some((o) => o.kind === 'edit' && o.projectId === op.id && o.patch.projectId !== undefined);
  return [...(saved ? queue : queue.filter((o) => !replaces(op, o))), op];
}

function withWork(projects: GroupProject[], op: Work, me: string): GroupProject[] {
  if (op.kind === 'project') return projects.some((p) => p.id === op.id) ? projects : [{ id: op.id, name: op.name, icon: op.icon, color: op.color, madeBy: me, at: op.at, tasks: [], state: null }, ...projects];
  if (op.kind === 'projectEdit') return projects.map((p) => (p.id === op.id ? { ...p, ...op.patch } : p));
  if (op.kind === 'projectGone') return projects.filter((p) => p.id !== op.id);
  if (op.kind === 'section') return projects.map((p) => (p.id !== op.projectId || (p.sections ?? []).some((s) => s.id === op.id) ? p : { ...p, sections: [...(p.sections ?? []), { id: op.id, name: op.name, at: op.at }] }));
  if (op.kind === 'sectionEdit') return projects.map((p) => (p.id === op.projectId ? { ...p, sections: (p.sections ?? []).map((s) => (s.id === op.id ? { ...s, ...(op.name !== undefined ? { name: op.name } : {}), ...(op.pos !== undefined ? { pos: op.pos } : {}) } : s)) } : p));
  if (op.kind === 'sectionGone') return projects.map((p) => (p.id !== op.projectId ? p : { ...p, sections: (p.sections ?? []).filter((s) => s.id !== op.id), tasks: p.tasks.map((t) => (t.sectionId === op.id ? { ...t, sectionId: null } : t)) }));
  // By its own id, like the server: somebody may have moved the task to another project meanwhile.
  const task = projects.flatMap((p) => p.tasks).find((t) => t.id === (op.kind === 'comment' || op.kind === 'commentGone' ? op.taskId : op.id));
  const change = (tasks: (tasks: GroupTask[], project: GroupProject) => GroupTask[]) => projects.map((p) => ({ ...p, tasks: tasks(p.tasks, p) }));
  if (op.kind === 'task') return task ? projects : change((tasks, p) => (p.id === op.projectId ? [...tasks, { id: op.id, body: op.body, assigneeId: op.assigneeId, at: op.at, doneAt: null, doneBy: null, turnedAt: 0, ...(op.sectionId ? { sectionId: op.sectionId } : {}) }] : tasks));
  if (!task) return projects;
  if (op.kind === 'comment') return change((tasks) => tasks.map((t) => (t !== task || (t.comments ?? []).some((c) => c.id === op.id) ? t : { ...t, comments: [...(t.comments ?? []), { id: op.id, userId: me, body: op.body, at: op.at, waiting: true }] })));
  if (op.kind === 'commentGone') return change((tasks) => tasks.map((t) => (t === task ? { ...t, comments: (t.comments ?? []).filter((c) => c.id !== op.id) } : t)));
  if (op.kind === 'taskGone') return change((tasks) => tasks.filter((t) => t !== task));
  let now = task;
  if (op.kind === 'edit') {
    const { projectId: to, ...patch } = op.patch;
    now = { ...task, ...patch };
    // As on the server: into another project, it leaves its separator behind.
    if (to !== undefined && projects.some((p) => p.id === to) && !projects.find((p) => p.id === to)!.tasks.includes(task) && patch.sectionId === undefined) now = { ...now, sectionId: null };
    if (to !== undefined && projects.some((p) => p.id === to)) return change((tasks, p) => (p.id !== to ? tasks.filter((t) => t !== task) : tasks.includes(task) ? tasks : [...tasks, now]));
  // The newest wins, and a task ticked by two stays with the first: as on the server.
  } else if (task.turnedAt <= op.at) now = { ...task, turnedAt: op.at, ...(!op.done ? { doneAt: null, doneBy: null } : task.doneAt === null ? { doneAt: op.at, doneBy: me } : {}) };
  return change((tasks) => (tasks.includes(task) ? tasks.map((t) => (t === task ? now : t)) : tasks));
}

/** The circles with what is still in the queue already done. */
export function withPending(circles: Circle[], queue: Pending[], me: string | null): Circle[] {
  if (!queue.length) return circles;
  return circles.map((circle) => {
    const mine = queue.filter((op) => op.circleId === circle.id);
    if (!mine.length) return circle;
    let { messages, projects } = circle;
    const checks = { ...circle.members.find((m) => m.id === me)?.checks };
    for (const op of mine) {
      if (op.kind === 'check') { if (op.on) checks[op.day] ??= op.at; else delete checks[op.day]; }
      else if (op.kind !== 'message') projects = withWork(projects, op, me!);
      else if (!messages.some((m) => m.id === op.id)) messages = [...messages, { id: op.id, userId: me!, body: op.body, at: op.at, waiting: true }];
    }
    return { ...circle, messages, projects, members: circle.members.map((m) => (m.id === me ? { ...m, checks } : m)) };
  });
}

/** The same for one the server has taken: it is part of the circles from now on, also if the next answer never comes. */
export const settle = (circles: Circle[], op: Pending, me: string): Circle[] =>
  withPending(circles, [op], me).map((c) => {
    if (op.kind === 'message' && c.id === op.circleId) return { ...c, messages: c.messages.map(({ waiting, ...m }) => m) };
    if (op.kind !== 'comment' || c.id !== op.circleId) return c;
    const sent = ({ waiting, ...rest }: Comment) => rest;
    return { ...c, projects: c.projects.map((p) => ({ ...p, tasks: p.tasks.map((t) => (t.id === op.taskId && t.comments?.some((k) => k.id === op.id) ? { ...t, comments: t.comments.map((k) => (k.id === op.id ? sent(k) : k)) } : t)) })) };
  });

/** The answer of the server with every circle that is as it was still the same object, or the old list when all of them are: nothing is drawn or saved again for it. */
export function keepSame(before: Circle[], now: Circle[]): Circle[] {
  const next = now.map((circle) => {
    const old = before.find((c) => c.id === circle.id);
    return old && JSON.stringify(old) === JSON.stringify(circle) ? old : circle;
  });
  return next.length === before.length && next.every((c, i) => c === before[i]) ? before : next;
}

/** Which day of the circle it is. Before the first one for someone whose date is behind the creator's. */
export function dayOf(circle: Circle, today: string): { n: number; state: 'soon' | 'running' | 'over' } {
  const n = diffInDays(circle.startsOn, today) + 1;
  return { n, state: n < 1 ? 'soon' : n > circle.days ? 'over' : 'running' };
}

/** Days done by everyone, of all there are. Whoever joined later owes only the days from then on. */
export const progressOf = (circle: Circle) => ({
  done: circle.members.reduce((sum, m) => sum + Object.keys(m.checks).length, 0),
  total: circle.members.reduce((sum, m) => sum + Math.max(0, circle.days - diffInDays(circle.startsOn, m.joinedOn)), 0),
});

/** Everyone's own days, furthest first. All on one scale, the whole length of the circle: who joined later is behind, not ahead. */
export const standingsOf = (circle: Circle): { member: Member; done: number }[] =>
  circle.members.map((member) => ({ member, done: Object.keys(member.checks).length })).sort((a, b) => b.done - a.done);

/** The first few of them, and always the person who looks. */
export function shortStandings(circle: Circle, me: string, limit: number) {
  const all = standingsOf(circle);
  const first = all.slice(0, limit);
  const mine = all.find((s) => s.member.id === me);
  return all.length <= limit || !mine || first.includes(mine) ? first : [...first.slice(0, -1), mine];
}

/** Where something stands among the others of its part: the place it was dragged to, else when it was written. */
export const keyOf = (x: { pos?: number | null; at: number }) => x.pos ?? x.at;
export const byPlace = (a: { id: string; pos?: number | null; at: number }, b: { id: string; pos?: number | null; at: number }) => keyOf(a) - keyOf(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** A project's tasks: to do in the order they were written or dragged to, done with the latest on top. With `settled`, only those of the done ones are there already; the others still stand where they were. */
export function tasksOf({ tasks }: GroupProject, settled?: ReadonlySet<string>) {
  const isDone = (t: GroupTask) => t.doneAt !== null && (!settled || settled.has(t.id));
  return {
    open: tasks.filter((t) => !isDone(t)).sort(byPlace),
    done: tasks.filter(isDone).sort((a, b) => b.doneAt! - a.doneAt!),
  };
}

/** An open task given to me, with where it comes from: what the Personal side of Tasks shows of the circles. */
export type SharedMine = { id: string; circleId: string; circleTitle: string; projectId: string; projectName: string; color: string | null; task: GroupTask };
/** The open tasks given to `me` in the circles for tasks, the nearest due date first and the rest in the order they were written. */
export function sharedMine(circles: Circle[], me: string | null): SharedMine[] {
  if (!me) return [];
  const mine: SharedMine[] = [];
  for (const circle of circles) {
    if (!belongsIn('tasks', circle)) continue;
    // Someone who only looks has nothing to do in it, whatever was given to them before.
    if (!canWrite(circle, me)) continue;
    for (const project of circle.projects) {
      // Out of the way: nothing in an archived project or a template is asked of anyone.
      if (project.state) continue;
      for (const task of project.tasks) {
        if (task.doneAt === null && task.assigneeId === me) mine.push({ id: task.id, circleId: circle.id, circleTitle: circle.title, projectId: project.id, projectName: project.name, color: project.color ?? null, task });
      }
    }
  }
  return mine.sort((a, b) => (a.task.dueOn ?? '9') < (b.task.dueOn ?? '9') ? -1 : (a.task.dueOn ?? '9') > (b.task.dueOn ?? '9') ? 1 : a.task.at - b.task.at || (a.id < b.id ? -1 : 1));
}
/** Of the tasks given to me now, those I did not know of before. Nothing is new before there is a list to compare with. */
export const newlyGiven = (mine: SharedMine[], known: ReadonlySet<string> | null): SharedMine[] => (known ? mine.filter((m) => !known.has(m.id)) : []);

/** Which of a circle's tasks to show. */
/** Whether `me` may change things in the circle. A circle from before there were roles lets everyone. */
export const canWrite = (circle: Circle, me: string | null): boolean => circle.members.find((m) => m.id === me)?.role !== 'viewer';
/** The projects in use, and those kept out of the way. */
export const inUse = (circle: Circle) => circle.projects.filter((p) => !p.state);
export const keptOf = (circle: Circle) => circle.projects.filter((p) => !!p.state).sort((a, b) => (a.state === b.state ? b.at - a.at : a.state === 'template' ? -1 : 1));
/** The comments of a task, oldest first. */
export const commentsOf = (t: GroupTask): Comment[] => [...(t.comments ?? [])].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));

/** A separator in the list that is dragged: the id of the row. */
export const SEPARATOR = 'separator:';
/**
 * What a drop on the dragged list changes. `ids` is the list as it is now: tasks, with a separator row before the tasks that stand
 * under it. A task lands between its neighbours in its part, under the separator above it; a separator between the ones around it.
 */
export function placement(project: GroupProject, ids: string[], moved: string): { task: { id: string; patch: { pos: number; sectionId?: string | null } } } | { section: { id: string; pos: number } } | null {
  const at = ids.indexOf(moved);
  if (at < 0) return null;
  const between = (before: number | undefined, after: number | undefined, own: number) => (before !== undefined && after !== undefined ? (before >= after ? before + 1e-6 : (before + after) / 2) : before !== undefined ? before + 1 : after !== undefined ? after - 1 : own);
  if (moved.startsWith(SEPARATOR)) {
    const sections = new Map((project.sections ?? []).map((s) => [SEPARATOR + s.id, s]));
    const own = sections.get(moved);
    if (!own) return null;
    const around = (step: number) => { for (let i = at + step; i >= 0 && i < ids.length; i += step) { const s = sections.get(ids[i]); if (s) return keyOf(s); } return undefined; };
    return { section: { id: own.id, pos: between(around(-1), around(1), keyOf(own)) } };
  }
  const task = project.tasks.find((t) => t.id === moved);
  if (!task) return null;
  const tasks = new Map(project.tasks.map((t) => [t.id, t]));
  // The neighbour in its own part, which ends at a separator.
  const near = (step: number) => { const id = ids[at + step]; const t = id === undefined || id.startsWith(SEPARATOR) ? undefined : tasks.get(id); return t ? keyOf(t) : undefined; };
  let section: string | null = null;
  for (let i = at - 1; i >= 0; i--) if (ids[i].startsWith(SEPARATOR)) { section = ids[i].slice(SEPARATOR.length); break; }
  const was = (project.sections ?? []).some((s) => s.id === task.sectionId) ? task.sectionId! : null;
  return { task: { id: task.id, patch: { pos: between(near(-1), near(1), keyOf(task)), ...(section !== was ? { sectionId: section } : {}) } } };
}

/** What starting a project from another one takes with it: the separators and the tasks with their steps and notes, none of it done, given or dated. */
export function templateOf(project: GroupProject): { sections: { id: string; name: string }[]; tasks: { body: string; sectionId: string | null; steps: string[]; notes: string | null }[] } {
  const sections = [...(project.sections ?? [])].sort(byPlace);
  const known = new Set(sections.map((s) => s.id));
  return {
    sections: sections.map(({ id, name }) => ({ id, name })),
    tasks: [...project.tasks].sort(byPlace).map((t) => ({ body: t.body, sectionId: t.sectionId && known.has(t.sectionId) ? t.sectionId : null, steps: stepsOf(t).map((x) => x.text), notes: t.notes ?? null })),
  };
}

/** What happened in a project, newest first. */
export const activityOf = (project: GroupProject, limit = ACTIVITY_SHOWN): Activity[] => [...(project.activity ?? [])].sort((a, b) => b.at - a.at || (a.id < b.id ? -1 : 1)).slice(0, limit);

export type TaskFilter = 'all' | 'mine' | 'overdue' | 'blocked';
export const isOverdue = (t: GroupTask, today: string) => t.doneAt === null && !!t.dueOn && t.dueOn < today;
export const stepsOf = (t: GroupTask): Step[] => t.steps ?? [];
export function matches(t: GroupTask, filter: TaskFilter, me: string, today: string): boolean {
  if (filter === 'mine') return t.assigneeId === me;
  if (filter === 'overdue') return isOverdue(t, today);
  if (filter === 'blocked') return t.status === 'blocked';
  return true;
}
/** How many open tasks each filter would show, in all the projects given. */
export function countsOf(projects: GroupProject[], me: string, today: string): Record<TaskFilter, number> {
  const open = projects.flatMap((p) => p.tasks).filter((t) => t.doneAt === null);
  return { all: open.length, mine: open.filter((t) => matches(t, 'mine', me, today)).length, overdue: open.filter((t) => matches(t, 'overdue', me, today)).length, blocked: open.filter((t) => matches(t, 'blocked', me, today)).length };
}
/**
 * The open tasks of a project in the parts it is split into: those under no separator first, then each separator in the order
 * it was made. A task whose separator is gone stands with the first. An empty separator is there only when `keepEmpty`.
 */
export function partsOf(project: GroupProject, open: GroupTask[], keepEmpty = true): { section: GroupSection | null; tasks: GroupTask[] }[] {
  const sections = [...(project.sections ?? [])].sort(byPlace);
  const known = new Set(sections.map((s) => s.id));
  const loose = open.filter((t) => !t.sectionId || !known.has(t.sectionId));
  const parts = sections.map((section) => ({ section: section as GroupSection | null, tasks: open.filter((t) => t.sectionId === section.id) }));
  return [{ section: null, tasks: loose }, ...(keepEmpty ? parts : parts.filter((p) => p.tasks.length))];
}

export type LogEntry = { key: string; kind: 'check' | 'message' | 'joined' | 'started'; member: Member; /** With `check`: others who ticked right before, so ten ticks in a row are one line. */ also: Member[]; at: number; /** The day it stands under. */ day: string; body?: string; waiting?: boolean };

/** Who did what, newest first. */
export function logOf(circle: Circle, limit = 80): LogEntry[] {
  const entries: Omit<LogEntry, 'day' | 'also'>[] = [];
  for (const member of circle.members) {
    entries.push({ key: `join ${member.id}`, kind: member.id === circle.ownerId ? 'started' : 'joined', member, at: member.joinedAt });
    for (const [day, at] of Object.entries(member.checks)) entries.push({ key: `check ${member.id} ${day}`, kind: 'check', member, at });
  }
  for (const { id, userId, body, at, waiting } of circle.messages) {
    const member = circle.members.find((m) => m.id === userId);
    if (member) entries.push({ key: id, kind: 'message', member, at, body, waiting });
  }
  const log: LogEntry[] = [];
  for (const entry of entries.sort((a, b) => b.at - a.at || (a.key < b.key ? -1 : 1))) {
    const day = getFormatDateStr(new Date(entry.at));
    const last = log[log.length - 1];
    if (entry.kind === 'check' && last?.kind === 'check' && last.day === day) {
      if (![last.member, ...last.also].includes(entry.member)) last.also.push(entry.member);
    } else if (log.length === limit) break;
    else log.push({ ...entry, also: [], day });
  }
  return log;
}

const CODE_LENGTH = 8;
const LINK = 'dayprogress://join?code=';
export const linkFor = (code: string, kind: Kind = 'habit') => `${LINK}${code}${kind === 'tasks' ? '&in=tasks' : ''}`;
/** "ABCD-EFGH": easier to read out and to type. */
export const spellCode = (code: string) => (code.length > 4 ? `${code.slice(0, 4)}-${code.slice(4)}` : code);
/** The code in what was typed or pasted: with a dash, in small letters, or as the whole link. */
export function readCode(text: string): string {
  const fromLink = text.match(/[?&]code=([^&\s]+)/i)?.[1];
  return (fromLink ?? text).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
}
export const isWholeCode = (code: string) => code.length === CODE_LENGTH;
