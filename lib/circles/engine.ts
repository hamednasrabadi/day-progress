/**
 * Circles on this phone. The server has the main copy; here is the last one seen (`feed`) and a queue of
 * ticks, messages and work on projects it has not heard of. The screen shows both together, so a tap counts at once and
 * works offline. Starting, joining and leaving a circle need the server and wait for it.
 */
import { create } from 'zustand';
import { enqueue, keepSame, settle, withPending, type Circle, type GroupProject, type GroupTask, type Kind, type Mode, type Pending, type ProjectLook, type ProjectState, type Role, type TaskPatch, type Work, templateOf } from './rules';

/** The server will never take this one: sending it again is no use. */
export class Refused extends Error {}

export type Remote = {
  feed(): Promise<Circle[]>;
  check(me: string, circleId: string, day: string, on: boolean, at: number): Promise<void>;
  say(me: string, message: { id: string; circleId: string; body: string; at: number }): Promise<void>;
  /** Something about a project or one of its tasks. */
  work(op: Work): Promise<void>;
  /** Whether a person only looks or also writes. Only the owner may, and only with a connection. */
  setRole(circleId: string, userId: string, role: Role): Promise<void>;
  /** The copy of a person's name in all their circles. */
  rename(me: string, name: string): Promise<void>;
  create(title: string, days: number, today: string, name: string, mode: Mode, kind: Kind): Promise<string>;
  join(code: string, today: string, name: string): Promise<string>;
  leave(me: string, circleId: string): Promise<void>;
  remove(circleId: string): Promise<void>;
};
type Kept = { feed: Circle[]; queue: Pending[]; /** The server has answered at least once. */ seen: boolean };
export type CirclesState = Kept & {
  me: string | null;
  /** How the last round went. It stays until the next one ends, so what the screen says about it doesn't blink. */
  state: 'idle' | 'offline' | 'failed';
  /** What was last turned down from the queue and is gone. */
  refused: Pending['kind'] | null;
};
const NOTHING: Kept = { feed: [], queue: [], seen: false };

export function createCircles({ storage, remote, name, isOffline, newId, now = Date.now }: {
  storage: { getString(key: string): string | undefined; set(key: string, value: string): void };
  remote: Remote;
  /** What the person is called now, if they have said. */
  name: () => string | undefined;
  isOffline: (error: any) => boolean;
  newId: () => string;
  now?: () => number;
}) {
  // One entry per account: a queue waits for its owner to sign in again.
  const read = (me: string | null): Kept => {
    try { return { ...NOTHING, ...JSON.parse((me && storage.getString(me)) || '{}') }; } catch { return NOTHING; }
  };
  const store = create<CirclesState>(() => ({ me: null, ...NOTHING, state: 'idle', refused: null }));
  const get = store.getState;
  const keep = (part: Partial<Kept>) => {
    store.setState(part);
    const { me, feed, queue, seen } = get();
    if (me) storage.set(me, JSON.stringify({ feed, queue, seen }));
  };

  function signedInAs(me: string) {
    if (me === get().me) return;
    storage.set('me', me);
    store.setState({ me, ...read(me), state: 'idle', refused: null });
  }

  async function round(): Promise<void> {
    const { me } = get();
    if (!me) return;
    try {
      for (let op; (op = get().queue[0]);) {
        let taken = true;
        try {
          if (op.kind === 'check') await remote.check(me, op.circleId, op.day, op.on, op.at);
          else if (op.kind === 'message') await remote.say(me, op);
          else await remote.work(op);
        } catch (error) {
          if (!(error instanceof Refused)) throw error;
          taken = false;
          store.setState({ refused: op.kind });
        }
        if (get().me !== me) return;
        // Not by its place: a second tap may have replaced it while it was on its way.
        const sent = op;
        keep({ queue: get().queue.filter((o) => o !== sent), ...(taken ? { feed: settle(get().feed, sent, me) } : {}) });
      }
      let feed = await remote.feed();
      const called = name();
      const mine = feed.flatMap((c) => c.members.filter((m) => m.id === me));
      if (called && mine.some((m) => m.name !== called)) {
        await remote.rename(me, called);
        feed = await remote.feed();
      }
      if (get().me !== me) return;
      const news = keepSame(get().feed, feed);
      if (news !== get().feed || !get().seen) keep({ feed: news, seen: true });
      if (get().state !== 'idle') store.setState({ state: 'idle' });
    } catch (error: any) {
      if (get().me !== me) return;
      const offline = isOffline(error);
      if (!offline) console.warn('[circles]', error?.code, error?.message);
      store.setState({ state: offline ? 'offline' : 'failed' });
    }
  }
  let running: Promise<void> | null = null;
  let again = false;
  /** Sends the queue and reads the news. Asked for during a round, there is one more after it. */
  function refresh(): Promise<void> {
    if (running) { again = true; return running; }
    return (running = (async () => { do { again = false; await round(); } while (again); })().finally(() => { running = null; }));
  }

  const add = (op: Pending) => { store.setState({ refused: null }); keep({ queue: enqueue(get().queue, op) }); void refresh(); };
  const shown = () => { const { feed, queue, me } = get(); return withPending(feed, queue, me); };
  const forget = (id: string) => { keep({ feed: get().feed.filter((c) => c.id !== id), queue: get().queue.filter((o) => o.circleId !== id) }); void refresh(); };

  return {
    use: store, signedInAs, refresh,
    /** What was here last time, before it is known who is signed in. */
    start() { const me = storage.getString('me'); if (me) signedInAs(me); },
    /** Ticks a day or takes the tick back. Returns whether it is ticked now. */
    toggle(circleId: string, day: string): boolean {
      const { me } = get();
      const mine = shown().find((c) => c.id === circleId)?.members.find((m) => m.id === me);
      const on = !mine?.checks[day];
      add({ kind: 'check', circleId, day, on, at: now() });
      return on;
    },
    say(circleId: string, text: string) {
      const body = text.trim();
      if (body) add({ kind: 'message', circleId, id: newId(), body, at: now() });
    },
    addProject(circleId: string, look: ProjectLook): string { const id = newId(); add({ kind: 'project', circleId, id, ...look, name: look.name.trim(), at: now() }); return id; },
    editProject(circleId: string, id: string, look: ProjectLook) { add({ kind: 'projectEdit', circleId, id, patch: { ...look, name: look.name.trim() } }); },
    removeProject(circleId: string, id: string) { add({ kind: 'projectGone', circleId, id }); },
    /** Out of the way, kept as a template to start others from, or back in use when `state` is empty. */
    setProjectState(circleId: string, id: string, state: ProjectState | null) { add({ kind: 'projectEdit', circleId, id, patch: { state } }); },
    /**
     * A new project with the separators and tasks of another one of the circle, nothing of it done. They keep the order they had here.
     */
    copyProject(circleId: string, from: GroupProject, look: ProjectLook): string {
      const id = newId();
      const { sections, tasks } = templateOf(from);
      const t = now();
      const total = sections.length + tasks.length;
      add({ kind: 'project', circleId, id, ...look, name: look.name.trim(), at: t - total - 1 });
      const made = new Map<string, string>();
      sections.forEach((s, i) => { const sid = newId(); made.set(s.id, sid); add({ kind: 'section', circleId, projectId: id, id: sid, name: s.name, at: t - total + i }); add({ kind: 'sectionEdit', circleId, projectId: id, id: sid, pos: i }); });
      tasks.forEach((task, i) => {
        const tid = newId();
        add({ kind: 'task', circleId, projectId: id, id: tid, body: task.body, assigneeId: null, at: t - tasks.length + i, ...(task.sectionId ? { sectionId: made.get(task.sectionId) ?? null } : {}) });
        // `pos` too: the server holds `at` back to its own clock, which a phone ahead of it would turn into a tie.
        add({ kind: 'edit', circleId, projectId: id, id: tid, patch: { pos: i, ...(task.notes ? { notes: task.notes } : {}), ...(task.steps.length ? { steps: task.steps.map((text) => ({ id: newId(), text, done: false })) } : {}) } });
      });
      return id;
    },
    addTask(circleId: string, projectId: string, text: string, assigneeId: string | null, sectionId: string | null = null) {
      const body = text.trim();
      if (body) add({ kind: 'task', circleId, projectId, id: newId(), body, assigneeId, at: now(), ...(sectionId ? { sectionId } : {}) });
    },
    addSection(circleId: string, projectId: string, name: string) { const id = newId(); add({ kind: 'section', circleId, projectId, id, name: name.trim(), at: now() }); return id; },
    renameSection(circleId: string, projectId: string, id: string, name: string) { add({ kind: 'sectionEdit', circleId, projectId, id, name: name.trim() }); },
    removeSection(circleId: string, projectId: string, id: string) { add({ kind: 'sectionGone', circleId, projectId, id }); },
    /** New words, another person, or another project of the circle. */
    editTask(circleId: string, projectId: string, id: string, patch: TaskPatch) { add({ kind: 'edit', circleId, projectId, id, patch }); },
    /** Ticks a task or takes the tick back, whoever made it. Later than what is seen here, also on a phone whose clock is behind. */
    turnTask(circleId: string, projectId: string, { id, doneAt, turnedAt }: GroupTask) {
      add({ kind: 'turn', circleId, projectId, id, done: doneAt === null, at: Math.max(now(), turnedAt + 1) });
    },
    removeTask(circleId: string, projectId: string, id: string) { add({ kind: 'taskGone', circleId, projectId, id }); },
    /** Where a separator stands among the others. */
    placeSection(circleId: string, projectId: string, id: string, pos: number) { add({ kind: 'sectionEdit', circleId, projectId, id, pos }); },
    addComment(circleId: string, projectId: string, taskId: string, text: string) {
      const body = text.trim();
      if (body) add({ kind: 'comment', circleId, projectId, taskId, id: newId(), body, at: now() });
    },
    removeComment(circleId: string, projectId: string, taskId: string, id: string) { add({ kind: 'commentGone', circleId, projectId, taskId, id }); },
    /** Throws when there is no connection or the server says no. */
    async setRole(circleId: string, userId: string, role: Role) { await remote.setRole(circleId, userId, role); await refresh(); },
    async create(title: string, days: number, today: string, as: string, mode: Mode, kind: Kind = 'habit') { const id = await remote.create(title.trim(), days, today, as, mode, kind); await refresh(); return id; },
    async join(code: string, today: string, as: string) { const id = await remote.join(code, today, as); await refresh(); return id; },
    async leave(circle: Circle) {
      const { me } = get();
      if (circle.ownerId === me) await remote.remove(circle.id); else await remote.leave(me!, circle.id);
      forget(circle.id);
    },
  };
}
