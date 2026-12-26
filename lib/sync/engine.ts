/**
 * Offline-first sync. The store is the truth on this phone and never waits for the network.
 *
 *   base     per record: fingerprint and time of the version this phone and the cloud agreed on
 *   pending  the queue: what changed here since then, and when. Saved, so it survives a restart
 *   cursor   per table: the last server number (seq) this phone has read
 *
 * A round reads what is new, merges it, then sends the queue. For a record changed on both sides
 * the newest change wins. Two things are never simply dropped: a note's losing text joins its old
 * versions, and habit days are records of their own, so ticks from two phones add up.
 * What the app does by itself (`automatic`) counts as older than anything a person did since: a phone
 * that was off for a week must not bring its own idea of today over what happened on the other one.
 * No React Native here, so scripts/verify-sync.mjs runs it against a stand-in cloud.
 */
import type { AppState } from '../../store/useAppStore';
import { TABLES, combined, fingerprint, fromRow, ownTime, toRow, withOldVersion, type Row, type SyncedRow, type Table } from './tables';

export type SyncStorage = { getString(key: string): string | undefined; set(key: string, value: string): void; remove(key: string): unknown };
export type Remote = {
  /** The highest seq of every table, so a round without news is one request. Null when the server can't tell. */
  news(): Promise<Record<string, number | null> | null>;
  /** Rows after `seq`, lowest first. */
  pull(table: string, seq: number, limit: number): Promise<SyncedRow[]>;
  /** The rows the cloud took. One it leaves out was older than what it has. */
  push(table: string, owner: string, rows: Row[]): Promise<{ id: string; changed_at: number }[]>;
};
/** The cloud answered that it cannot store this row. Anything else thrown ends the round. */
export class RefusedRow extends Error {}

type Base = Record<string, [print: string, changedAt: number]>;
type Pending = Record<string, number>;
type Meta = { owner: string; cursor: Record<string, number>; syncedAt?: number };

const PAGE = 500;
const PUSH_ROWS = 200;
const PUSH_CHARS = 400_000;

export function createSync({ storage, getState, setState, saveStore, remote, now = Date.now }: {
  storage: SyncStorage;
  getState: () => AppState;
  setState: (part: Partial<AppState>) => void;
  /** Write the store to disk now. */
  saveStore: () => void;
  remote: Remote;
  now?: () => number;
}) {
  const read = <T>(key: string, empty: T): T => { try { return JSON.parse(storage.getString(key) ?? '') ?? empty; } catch { return empty; } };
  let meta = read<Meta | null>('meta', null);
  const base: Record<string, Base> = {};
  let pending: Record<string, Pending> = read('pending', {});
  for (const t of TABLES) { base[t.name] = read(`base:${t.name}`, {}); pending[t.name] ??= {}; }
  let seen: AppState | null = null; // the store as it was last looked at
  const refused = new Set<string>();
  const byApp = new Set<string>(); // changed by the app itself, not looked at yet

  const saveMeta = () => storage.set('meta', JSON.stringify(meta));
  const savePending = () => storage.set('pending', JSON.stringify(pending));
  const saveBase = (t: Table) => storage.set(`base:${t.name}`, JSON.stringify(base[t.name]));
  const printOf = (t: Table, id: string, record: any) => fingerprint(t, toRow(t, id, record, 0));
  // After the version it was made on, even when this phone's clock is behind. The app's own change comes
  // right after that version, and a record only the app made gives way to any other.
  const stamp = (t: Table, id: string) => {
    const made = base[t.name][id]?.[1];
    return byApp.has(`${t.name}/${id}`) ? (made === undefined ? 0 : made + 1) : Math.max(now(), (made ?? 0) + 1);
  };

  /** Queue what changed in the store since the last look. */
  function capture(): void {
    if (!meta || !seen) return;
    const state = getState();
    if (state === seen) return;
    const before = seen;
    seen = state;
    let changed = false;
    for (const t of TABLES) {
      const was = t.records(before);
      const is = t.records(state);
      if (was === is) continue;
      const queue = pending[t.name];
      for (const [id, record] of is) {
        const old = was.get(id);
        if (old === record) continue;
        const print = printOf(t, id, record);
        if (base[t.name][id]?.[0] === print) { if (id in queue) { delete queue[id]; changed = true; } continue; }
        // Queued already, and this change was to something else: it keeps its time.
        if (id in queue && old !== undefined && printOf(t, id, old) === print) continue;
        // The app added to what a person changed: that keeps its time as well.
        if (id in queue && byApp.has(`${t.name}/${id}`)) continue;
        queue[id] = stamp(t, id);
        refused.delete(`${t.name}/${id}`);
        changed = true;
      }
      if (t.keep) continue;
      for (const id of was.keys()) {
        if (is.has(id)) continue;
        if (base[t.name][id]) { queue[id] = stamp(t, id); changed = true; }
        else if (id in queue) { delete queue[id]; changed = true; }
      }
    }
    if (changed) savePending();
  }

  /** Run a change the app makes by itself: a new day, a deadline that passed. */
  function automatic(change: () => void): void {
    capture();
    const before = getState();
    change();
    const after = getState();
    if (!meta || before === after) return;
    for (const t of TABLES) {
      const was = t.records(before);
      const is = t.records(after);
      if (was === is) continue;
      for (const [id, record] of is) if (was.get(id) !== record) byApp.add(`${t.name}/${id}`);
      for (const id of was.keys()) if (!is.has(id)) byApp.add(`${t.name}/${id}`);
    }
    // Before start() nothing is looked at yet; it reads the marks then.
    if (seen) { capture(); byApp.clear(); }
  }

  /** Compare everything once: changes a crash kept out of the queue, and records this phone lost. */
  function start(): void {
    if (!meta) return;
    seen = getState();
    for (const t of TABLES) {
      const is = t.records(seen);
      for (const [id, record] of is) if (!(id in pending[t.name]) && base[t.name][id]?.[0] !== printOf(t, id, record)) pending[t.name][id] = stamp(t, id);
      if (t.keep) continue;
      // Gone without a deletion in the queue, so nobody deleted it: read it from the cloud again.
      const lost = Object.keys(base[t.name]).filter((id) => !is.has(id) && !(id in pending[t.name]));
      for (const id of lost) delete base[t.name][id];
      if (lost.length) { meta.cursor[t.name] = 0; saveBase(t); saveMeta(); }
    }
    byApp.clear();
    savePending();
  }

  /**
   * Tie what is on this phone to an account. Nothing here is known to the cloud yet, so each
   * record goes in with the time it carries itself, and one without any gives way to the cloud's.
   */
  function link(owner: string): void {
    seen = getState();
    meta = { owner, cursor: {} };
    pending = {};
    refused.clear();
    for (const t of TABLES) {
      base[t.name] = {};
      pending[t.name] = Object.fromEntries([...t.records(seen)].map(([id, record]) => [id, t.keep ? 0 : ownTime(record, now())]));
      saveBase(t);
    }
    savePending();
    saveMeta();
  }

  async function pull(): Promise<Map<Table, SyncedRow[]>> {
    const rows = new Map<Table, SyncedRow[]>();
    const news = await remote.news();
    const cursor = meta!.cursor;
    const hasNews = (name: string) => !news || !(name in news) || (news[name] ?? 0) > (cursor[name] ?? 0);
    const readAll = async (t: Table) => {
      const all: SyncedRow[] = [];
      for (;;) {
        const page = await remote.pull(t.name, all[all.length - 1]?.seq ?? cursor[t.name] ?? 0, PAGE);
        all.push(...page);
        if (page.length < PAGE) break;
      }
      rows.set(t, all);
    };
    // The habits last: a day is sent after its habit, so every day read here has its habit there. For
    // the same reason they are read whenever days are, also when there was no news of them a moment ago.
    await Promise.all(TABLES.filter((t) => t.name !== 'habits' && hasNews(t.name)).map(readAll));
    if (hasNews('habits') || hasNews('habit_logs')) await readAll(TABLES.find((t) => t.name === 'habits')!);
    return rows;
  }

  function merge(pulled: Map<Table, SyncedRow[]>): void {
    capture();
    if (![...pulled.values()].some((rows) => rows.length)) return;
    const start = getState();
    let state = start;
    for (const t of TABLES) {
      const rows = new Map((pulled.get(t) ?? []).map((row) => [row.id, row]));
      if (!rows.size) continue;
      const mine = t.records(state);
      const queue = pending[t.name];
      const agreed = base[t.name];
      const changes = new Map<string, any>();
      const revived: string[] = [];
      for (const [id, row] of rows) {
        const print = fingerprint(t, row);
        const local = mine.get(id);
        const theirs = fromRow(t, row);

        const agree = () => { if (row.deleted) delete agreed[id]; else agreed[id] = [print, row.changed_at]; };

        // A day of a habit that is gone: it goes too. Were the habit to come back, its days are sent again.
        if (t.takes && !t.takes(state, row)) {
          agree();
          if (row.deleted) delete queue[id]; else queue[id] = stamp(t, id);
          continue;
        }

        const both = t.keep ? combined(id, local, theirs) : undefined;
        if (both !== undefined) {
          agree();
          const result = printOf(t, id, both);
          if (result !== printOf(t, id, local)) changes.set(id, both);
          if (result === print) delete queue[id]; else queue[id] = stamp(t, id);
          continue;
        }
        if (!(id in queue)) {
          if (row.deleted ? local !== undefined : local === undefined || agreed[id]?.[0] !== print) changes.set(id, theirs);
          agree();
          continue;
        }
        if (local === undefined ? row.deleted : printOf(t, id, local) === print) { agree(); delete queue[id]; continue; }
        const lostWords = (kept: any, lost: any) => (t.name === 'notes' && kept && lost ? withOldVersion(kept, lost, now()) : kept);
        if (row.changed_at >= queue[id]) {
          // Theirs is newer. The old versions of a note stay on the phone, so they are added to its own copy.
          agree();
          delete queue[id];
          changes.set(id, theirs);
          const note = lostWords(theirs && local ? { ...local, ...theirs } : null, local);
          if (note && note.history !== local.history) state = { ...state, notes: state.notes.map((n) => (n.id === id ? { ...n, history: note.history } : n)) };
        } else {
          // Ours is newer and is sent next.
          agree();
          if (local === undefined) continue;
          if (row.deleted) revived.push(id);
          const note = lostWords(local, theirs);
          if (note !== local) state = { ...state, notes: state.notes.map((n) => (n.id === id ? note : n)) };
        }
      }
      // A habit that outlives its deletion keeps its days, which were deleted along with it.
      if (t.name === 'habits' && revived.length) {
        const logs = TABLES.find((x) => x.name === 'habit_logs')!;
        for (const [id, log] of logs.records(state)) if (revived.includes(log.habitId)) pending.habit_logs[id] = now();
      }
      if (changes.size) state = { ...state, ...t.apply(state, changes) };
    }
    if (state !== start) {
      const part = Object.fromEntries(Object.entries(state).filter(([key, value]) => value !== start[key as keyof AppState]));
      setState(part as Partial<AppState>);
    }
    capture();
    // The store first: a base ahead of it would make old words look like a new change.
    saveStore();
    for (const [t, rows] of pulled) {
      if (!rows.length) continue;
      meta!.cursor[t.name] = rows[rows.length - 1].seq;
      saveBase(t);
    }
    savePending();
    saveMeta();
  }

  /** Send one table's queue. False when the cloud has something newer. */
  async function push(t: Table): Promise<boolean> {
    const queue = pending[t.name];
    if (!Object.keys(queue).length) return true;
    const records = t.records(getState());
    const rows: Row[] = [];
    for (const [id, at] of Object.entries(queue)) {
      if (refused.has(`${t.name}/${id}`)) continue;
      const row = toRow(t, id, records.get(id) ?? null, at);
      if (row.deleted ? t.keep : base[t.name][id]?.[0] === fingerprint(t, row)) delete queue[id];
      else rows.push(row);
    }
    if (!rows.length) savePending();
    let current = true;
    const send = async (part: Row[]): Promise<void> => {
      let taken: { id: string; changed_at: number }[];
      try { taken = await remote.push(t.name, meta!.owner, part); }
      catch (error) {
        if (!(error instanceof RefusedRow)) throw error;
        // Find the one it cannot store; the others must not wait for it.
        if (part.length === 1) { refused.add(`${t.name}/${part[0].id}`); console.warn('[sync] refused', t.name, part[0].id, error.message); return; }
        const half = part.length >> 1;
        await send(part.slice(0, half));
        await send(part.slice(half));
        return;
      }
      const sent = new Map(part.map((row) => [row.id, row]));
      const is = t.records(getState()); // the app went on while this was on its way
      for (const { id, changed_at } of taken) {
        const row = sent.get(id)!;
        const print = fingerprint(t, row);
        if (row.deleted) delete base[t.name][id]; else base[t.name][id] = [print, changed_at];
        const local = is.get(id);
        if (local === undefined ? row.deleted : printOf(t, id, local) === print) delete queue[id];
        else if (!(id in queue) || queue[id] === row.changed_at) queue[id] = stamp(t, id);
      }
      if (taken.length < part.length) current = false;
      saveBase(t);
      savePending();
    };
    let part: Row[] = [];
    let size = 0;
    for (const row of rows) {
      const length = JSON.stringify(row).length;
      if (part.length && (part.length === PUSH_ROWS || size + length > PUSH_CHARS)) { await send(part); part = []; size = 0; }
      part.push(row);
      size += length;
    }
    if (part.length) await send(part);
    return current;
  }

  let running: Promise<void> | null = null;
  async function round(): Promise<void> {
    const owner = meta?.owner;
    // Again when the cloud turned out to be ahead. Three times is plenty: the next round goes on.
    for (let i = 0; i < 3; i++) {
      const rows = await pull();
      if (meta?.owner !== owner) return;
      merge(rows);
      let current = true;
      for (const t of TABLES) current = (await push(t)) && current;
      if (current) break;
    }
    if (meta) { meta.syncedAt = now(); saveMeta(); }
  }

  return {
    start, capture, link, automatic,
    /** One round. A second call waits for the one that is running. */
    sync: (): Promise<void> => (running ??= (meta ? round() : Promise.resolve()).finally(() => { running = null; })),
    owner: () => meta?.owner,
    syncedAt: () => meta?.syncedAt,
    waiting: () => Object.values(pending).reduce((sum, queue) => sum + Object.keys(queue).length, 0),
    refused: () => refused.size,
  };
}
export type Sync = ReturnType<typeof createSync>;
