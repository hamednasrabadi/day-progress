/**
 * What syncs, and how a record of the app becomes a row of supabase/migrations and back.
 * A field without a column, or with a value its column cannot hold, travels in `extra`, so
 * every record survives the trip unchanged. Pure, so scripts/verify-sync.mjs can load it.
 */
import type { AppState, Habit, Intent, Note } from '../../store/useAppStore';
import { withoutStrayCopies } from '../intentRules';
import { reorderWithin } from '../reorder';
import { sanitizeHabit, sanitizeNote, sanitizeProfile, sanitizeProject, sanitizeReflection, sanitizeTask } from '../sanitize';

type Json = Record<string, any>;
export type Row = Json & { id: string; changed_at: number; deleted: boolean; extra: Json };
export type SyncedRow = Row & { seq: number };
type Kind = 'text' | 'int' | 'big' | 'num' | 'bool' | 'json';
type Columns = Record<string, [field: string, kind: Kind]>;
type Changes = Map<string, any>; // null: the record goes

export type Table = {
  name: string;
  columns: Columns;
  /** Fields that stay on this phone. */
  local?: string[];
  /** The records in the store. The same object again for a record that did not change. */
  records: (state: AppState) => Map<string, any>;
  /** The part of the store that changes. */
  apply: (state: AppState, changes: Changes) => Partial<AppState>;
  /** Settings: a name missing here is not a deletion. */
  keep?: boolean;
  /** Whether the store has a place for this row. */
  takes?: (state: AppState, row: Row) => boolean;
};

// ─── VALUES ───
const FITS: Record<Kind, (v: any) => boolean> = {
  text: (v) => typeof v === 'string',
  int: (v) => Number.isInteger(v) && Math.abs(v) < 2 ** 31,
  big: (v) => Number.isSafeInteger(v),
  num: (v) => Number.isFinite(v),
  bool: (v) => typeof v === 'boolean',
  json: () => true,
};

// Postgres refuses these two inside JSON: a zero character and half an emoji.
const BAD_TEXT = /\u0000|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
const clean = (v: any): any =>
  typeof v === 'string' ? v.replace(BAD_TEXT, '\uFFFD')
  : Array.isArray(v) ? v.map((x) => clean(x ?? null))
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, clean(x)]))
  : typeof v === 'number' && !Number.isFinite(v) ? null : v;

export function toRow(table: Table, id: string, record: any | null, changedAt: number): Row {
  const row: Row = { id, changed_at: changedAt, deleted: record === null, extra: {} };
  const fields = record === null ? {} : clean(table.keep ? { value: record } : record);
  for (const [column, [field, kind]] of Object.entries(table.columns)) {
    const fits = fields[field] !== undefined && fields[field] !== null && FITS[kind](fields[field]);
    row[column] = fits ? fields[field] : null;
    if (fits) delete fields[field];
  }
  delete fields.id;
  for (const field of table.local ?? []) delete fields[field];
  row.extra = fields;
  return row;
}

export function fromRow(table: Table, row: Row): any | null {
  if (row.deleted) return null;
  if (table.keep) return row.value;
  const record: Json = { ...row.extra, id: row.id };
  for (const [column, [field]] of Object.entries(table.columns)) if (row[column] !== null && row[column] !== undefined) record[field] = row[column];
  return record;
}

// Keys in order: the database hands JSON back with its own order.
const stable = (v: any): string =>
  Array.isArray(v) ? `[${v.map(stable).join()}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join()}}`
  : JSON.stringify(v) ?? 'null';

/** A short fingerprint (cyrb53) of what a row says, its times left out. */
export function fingerprint(table: Table, row: Row): string {
  const text = stable([row.deleted, row.extra, ...Object.keys(table.columns).map((c) => row[c] ?? null)]);
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    a = Math.imul(a ^ ch, 2654435761);
    b = Math.imul(b ^ ch, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** `make(source)`, made once for as long as the source is the same object. */
function once<S extends object, T>(make: (source: S) => T): (source: S) => T {
  const made = new WeakMap<S, T>();
  return (source) => {
    let value = made.get(source);
    if (value === undefined) made.set(source, value = make(source));
    return value;
  };
}

// ─── LISTS ───
type ListKey = 'projects' | 'tasks' | 'habits' | 'notes' | 'challenges' | 'intents' | 'deepWorkSessions' | 'achievements' | 'stakes';
const NONE: never[] = [];
const byId = once((list: { id: string }[]) => new Map(list.map((item) => [item.id, item])));

type ListRules = { key?: ListKey; local?: string[]; tidy?: (item: any) => any; first?: boolean; after?: (items: any[]) => any[] };
function list(name: string, columns: Columns, { key = name as ListKey, local = [], tidy = (x) => x, first = false, after = (x) => x }: ListRules = {}): Table {
  return {
    name, columns, local,
    records: (state) => byId(state[key] ?? NONE),
    apply: (state, changes) => {
      const current = byId(state[key] ?? NONE);
      // What stays on this phone stays with the record.
      const arrived = (id: string, record: any) => {
        const mine: Json = current.get(id) ?? {};
        return tidy({ ...record, ...Object.fromEntries(local.filter((f) => mine[f] !== undefined).map((f) => [f, mine[f]])) });
      };
      const kept = ((state[key] ?? NONE) as { id: string }[]).flatMap((item) => {
        const change = changes.get(item.id);
        return change === undefined ? item : change === null ? [] : arrived(item.id, change);
      });
      const added = [...changes].filter(([id, record]) => record !== null && !current.has(id)).map(([id, record]) => arrived(id, record));
      return { [key]: after(first ? [...added, ...kept] : [...kept, ...added]) };
    },
  };
}

// ─── HABIT DAYS ───
// The store keeps them as lists inside the habit; here each day is a record of its own.
const IN_LOGS = ['history', 'restDays', 'skippedDays', 'completionNotes'];
type Log = { habitId: string; day: string; done?: number; rested?: true; skipped?: true; note?: string };
export const logId = (habitId: string, day: string) => `${habitId}|${day}`;

const logsOf = once((habit: Habit) => {
  const logs = new Map<string, Log>();
  const on = (day: string) => {
    const id = logId(habit.id, day);
    if (!logs.has(id)) logs.set(id, { habitId: habit.id, day });
    return logs.get(id)!;
  };
  for (const day of habit.history ?? []) { const log = on(day); log.done = (log.done ?? 0) + 1; }
  for (const day of habit.restDays ?? []) on(day).rested = true;
  for (const day of habit.skippedDays ?? []) on(day).skipped = true;
  for (const [day, note] of Object.entries(habit.completionNotes ?? {})) if (note) on(day).note = note;
  return logs;
});

const daysOf = once((habits: Habit[]) => new Map(habits.flatMap((habit) => [...logsOf(habit)])));

const habitLogs: Table = {
  name: 'habit_logs',
  columns: { habit_id: ['habitId', 'text'], day: ['day', 'text'], done: ['done', 'int'], rested: ['rested', 'bool'], skipped: ['skipped', 'bool'], note: ['note', 'text'] },
  records: (state) => daysOf(state.habits),
  takes: (state, row) => byId(state.habits).has(row.id.slice(0, row.id.lastIndexOf('|'))),
  apply: (state, changes) => ({
    habits: state.habits.map((habit) => {
      const mine = [...changes].filter(([id]) => id.startsWith(`${habit.id}|`));
      if (!mine.length) return habit;
      const logs = new Map(logsOf(habit));
      for (const [id, log] of mine) { if (log) logs.set(id, log); else logs.delete(id); }
      const days = [...logs.values()].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
      return {
        ...habit,
        history: days.flatMap((log) => Array<string>(log.done ?? 0).fill(log.day)),
        restDays: days.filter((log) => log.rested).map((log) => log.day),
        skippedDays: days.filter((log) => log.skipped).map((log) => log.day),
        completionNotes: Object.fromEntries(days.filter((log) => log.note).map((log) => [log.day, log.note!])),
      };
    }),
  }),
};

// ─── KEPT BY DAY OR WEEK ───
// An object in the store, a record per key here.
function keyed(name: string, key: 'dayLog' | 'weeklyReflections', columns: Columns, record: (value: any) => any, value: (record: any) => any): Table {
  const records = once((all: Json) => new Map(Object.entries(all).map(([id, v]) => [id, record(v)])));
  const none = {};
  return {
    name, columns,
    records: (state) => records(state[key] ?? none),
    apply: (state, changes) => {
      const next: Json = { ...state[key] };
      for (const [id, change] of changes) { if (change) next[id] = value(change); else delete next[id]; }
      return { [key]: next };
    },
  };
}

// ─── THE PACT ───
// The running one is a record, and so is each one that ended: what two phones add to the past stays.
const RUNNING = 'now';
type PactState = Pick<AppState, 'pact' | 'pactHistory'>;
const pactRecords = ({ pact, pactHistory }: PactState): Map<string, any> => {
  const records = new Map<string, any>();
  for (const past of pact?.history ?? pactHistory ?? []) {
    const id = `${past.startedAt}|${past.endedAt}`;
    let n = 1;
    while (records.has(`${id}|${n}`)) n++;
    records.set(`${id}|${n}`, past);
  }
  if (pact) { const { history, ...running } = pact; records.set(RUNNING, running); }
  return records;
};
let lastPact: { of: PactState; records: Map<string, any> } | undefined;
const pacts: Table = {
  name: 'pacts',
  columns: { level: ['level', 'int'], started_at: ['startedAt', 'text'], deadline: ['deadline', 'text'], ended_at: ['endedAt', 'text'], outcome: ['outcome', 'text'] },
  records: (state) => {
    if (lastPact?.of.pact !== state.pact || lastPact?.of.pactHistory !== state.pactHistory) lastPact = undefined;
    return (lastPact ??= { of: { pact: state.pact, pactHistory: state.pactHistory }, records: pactRecords(state) }).records;
  },
  apply: (state, changes) => {
    const records = new Map(pactRecords(state));
    for (const [id, record] of changes) { if (record) records.set(id, record); else records.delete(id); }
    const running = records.get(RUNNING);
    records.delete(RUNNING);
    const history = [...records.values()].map(({ id, ...past }) => past).sort((a, b) => (a.endedAt < b.endedAt ? -1 : a.endedAt > b.endedAt ? 1 : 0));
    if (!running) return { pact: undefined, pactHistory: history.length ? history : undefined };
    const { id, ...pact } = running;
    return { pact: { ...pact, habits: Array.isArray(pact.habits) ? pact.habits : [], history }, pactHistory: undefined };
  },
};

// ─── THE PROFILE ───
// One record per account.
const ME = 'me';
const NOBODY = new Map<string, any>();
const profileRecord = once((profile: object) => new Map<string, any>([[ME, profile]]));
const profiles: Table = {
  name: 'profiles',
  columns: { display_name: ['name', 'text'], avatar_color: ['color', 'text'], updated_at: ['updatedAt', 'big'] },
  records: (state) => (state.profile ? profileRecord(state.profile) : NOBODY),
  apply: (_, changes) => {
    const { id, ...profile } = changes.get(ME) ?? {};
    return { profile: id ? sanitizeProfile(profile) : undefined };
  },
};

// ─── SETTINGS ───
// `last`: the newest choice wins. The others only ever grow, so both sides are combined:
// a phone that just joined cannot take back what was unlocked.
const RULES = {
  last: (_: any, theirs: any) => theirs,
  or: (mine: any, theirs: any) => mine || theirs,
  max: (mine: any, theirs: any) => (mine > theirs ? mine : theirs),
  min: (mine: any, theirs: any) => (mine < theirs ? mine : theirs),
  union: (mine: any, theirs: any) => ({ ...theirs, ...mine }),
};
const SETTINGS: Partial<Record<keyof AppState, keyof typeof RULES>> = {
  themeMode: 'last', calendarType: 'last', endOfWeekDay: 'last', customColors: 'last', diaryLocked: 'last', diaryReminder: 'last', diaryReminderTime: 'last', diaryReminderPlan: 'last',
  soundEnabled: 'last', challengePace: 'last', noteAutoSave: 'last', autoSweep: 'last',
  globalNotifsEnabled: 'last', streakRemindersEnabled: 'last', eveningReminderTime: 'last', ongoingBlockEnabled: 'last', preNotifOffset: 'last',
  promiseStats: 'last', sovereignOverreachGate: 'last',
  unlockedFeatures: 'union', dotsSeen: 'union', whispersSeen: 'union',
  allFeaturesUnlocked: 'or', introSeen: 'or', dayConqueredEver: 'or', challengesUnlocked: 'or',
  challengesSeeded: 'or', ledgerUnlocked: 'or', sovereignAwakened: 'or',
  installDate: 'min', challengesTeaserSeenAt: 'min',
  lastKnownDate: 'max', lastActiveDayCounted: 'max', lastDayConqueredCelebrated: 'max', peakHabitStrength: 'max', maxSingleHabitCompletions: 'max',
  totalTasksCreated: 'max', tasksCompletedCount: 'max', totalNotesCreated: 'max', diaryEntriesCreated: 'max',
  totalHabitsCreated: 'max', totalChallengesCreated: 'max', totalBlocksCreated: 'max',
  dayRatingsCount: 'max', activeDaysWithBlock: 'max',
};
const ORDERS = { habitOrder: 'habits', projectOrder: 'projects', challengeOrder: 'challenges' } as const;
const idsOf = once((items: { id: string }[]) => items.map((item) => item.id));

// The plan's own order, for its latest days: the whole list would travel with every new line.
const INTENTS_IN_ORDER = 100;
const intentOrder = once((intents: Intent[]) => {
  const latest = [...intents].sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.id < b.id ? 1 : -1)).slice(0, INTENTS_IN_ORDER);
  const ids = new Set(latest.map((intent) => intent.id));
  return idsOf(intents).filter((id) => ids.has(id));
});

/** Ids the order does not know keep their place after the ones it does. */
function inOrder<T extends { id: string }>(items: T[], ids: string[]): T[] {
  const place = new Map(ids.map((id, i) => [id, i]));
  return [...items].sort((a, b) => (place.get(a.id) ?? Infinity) - (place.get(b.id) ?? Infinity) || 0);
}

/** Both sides of a setting as one value, or undefined when the newest wins. */
export function combined(id: string, mine: any, theirs: any): any {
  const rule = SETTINGS[id as keyof AppState];
  return !rule || rule === 'last' || mine === undefined || theirs === null || theirs === undefined ? undefined : RULES[rule](mine, theirs);
}

const settings: Table = {
  name: 'settings', keep: true, columns: { value: ['value', 'json'] },
  records: once((state: AppState) => new Map<string, any>([
    ...Object.keys(SETTINGS).map((key): [string, any] => [key, state[key as keyof AppState]]),
    ...Object.entries(ORDERS).filter(([, key]) => state[key].length).map(([id, key]): [string, any] => [id, idsOf(state[key])]),
    ...(state.intents?.length ? [['intentOrder', intentOrder(state.intents)] as [string, any]] : []),
  ].filter(([, value]) => value !== undefined && value !== null))),
  apply: (state, changes) => {
    const next: Json = {};
    for (const [id, value] of changes) {
      if (value === null || value === undefined) continue;
      const order = ORDERS[id as keyof typeof ORDERS];
      if (order) next[order] = inOrder(state[order] as { id: string }[], Array.isArray(value) ? value : []);
      else if (id === 'intentOrder') next.intents = reorderWithin(state.intents ?? [], Array.isArray(value) ? value : []);
      else if (id in SETTINGS) next[id] = value; // a newer app may know more settings
      if (id === 'themeMode') next.isDarkMode = value !== 'light';
    }
    return next;
  },
};

// ─── ALL OF THEM, IN THE ORDER THEY ARE SENT ───
// A habit goes before its days, and the settings (with the list orders) go last.
export const TABLES: Table[] = [
  list('projects', { name: ['name', 'text'], color: ['color', 'text'], icon: ['icon', 'text'], status: ['status', 'text'], created_at: ['createdAt', 'big'] }, { tidy: sanitizeProject }),
  list('tasks', {
    text: ['text', 'text'], notes: ['notes', 'text'], completed: ['completed', 'bool'], status: ['status', 'text'], priority: ['priority', 'text'],
    project_id: ['projectId', 'text'], start_date: ['startDate', 'text'], deadline_date: ['deadlineDate', 'text'], deadline_time: ['deadlineTime', 'text'],
    recur_type: ['recurType', 'text'], completed_at: ['completedAt', 'big'], created_at: ['createdAt', 'big'],
  }, { local: ['notificationId'], tidy: sanitizeTask }),
  list('habits', {
    title: ['title', 'text'], description: ['description', 'text'], color: ['color', 'text'], icon: ['icon', 'text'], status: ['status', 'text'],
    time_block: ['timeBlock', 'text'], target_count: ['targetCount', 'int'], unit: ['unit', 'text'], schedule_type: ['scheduleType', 'text'], created_at: ['createdAt', 'big'],
  }, { local: IN_LOGS, tidy: sanitizeHabit }),
  habitLogs,
  list('notes', {
    title: ['title', 'text'], content: ['content', 'text'], group_name: ['group', 'text'], color: ['color', 'text'], status: ['status', 'text'],
    kind: ['kind', 'text'], mood: ['mood', 'text'], is_pinned: ['isPinned', 'bool'], is_locked: ['isLocked', 'bool'], is_sealed: ['isSealed', 'bool'],
    parent_id: ['parentId', 'text'], entry_date: ['entryDate', 'big'], created_at: ['createdAt', 'big'], updated_at: ['updatedAt', 'big'],
  }, { local: ['imageUris', 'audio', 'videos', 'history'], tidy: sanitizeNote, first: true }),
  list('challenges', {
    title: ['title', 'text'], description: ['description', 'text'], color: ['color', 'text'], unit: ['unit', 'text'], cadence: ['cadence', 'text'],
    dead_state: ['deadState', 'text'], current_value: ['current', 'num'], target_value: ['target', 'num'],
    deadline_ts: ['deadlineTs', 'big'], created_at: ['createdAt', 'big'], achieved_at: ['achievedAt', 'big'],
  }),
  pacts,
  list('intents', {
    day: ['date', 'text'], label: ['label', 'text'], completed: ['completed', 'bool'], source_type: ['sourceType', 'text'], source_id: ['sourceId', 'text'], created_at: ['createdAt', 'big'],
  }, { after: withoutStrayCopies }),
  keyed('day_ratings', 'dayLog', { rating: ['rating', 'text'] }, (rating) => ({ rating }), (record) => record.rating),
  keyed('weekly_reviews', 'weeklyReflections', { content: ['text', 'text'], mood: ['mood', 'text'], ended_on: ['endedOn', 'text'], created_at: ['createdAt', 'big'] }, (review) => review, sanitizeReflection),
  list('deep_work_sessions', {
    started_at: ['startedAt', 'big'], ended_at: ['endedAt', 'big'], duration_ms: ['durationMs', 'big'], intent: ['intent', 'text'], target_id: ['intentTargetId', 'text'], reflection: ['reflection', 'text'], rating: ['rating', 'text'],
  }, { key: 'deepWorkSessions' }),
  list('achievements', { unlocked_at: ['unlockedAt', 'big'] }),
  list('stakes', { kind: ['kind', 'text'], content: ['text', 'text'], done: ['done', 'bool'], source_id: ['sourceId', 'text'], created_at: ['createdAt', 'big'], done_at: ['doneAt', 'big'] }, { first: true }),
  profiles,
  settings,
];

/** When a record was last touched, as far as it says so itself. 0 when it does not. */
export const ownTime = (record: any, now: number): number =>
  Math.max(0, ...[record?.updatedAt, record?.lastTouchedAt, record?.createdAt].filter((t) => Number.isSafeInteger(t) && t <= now));

/** The note with the words that lost added to its old versions, where the app shows them. */
export function withOldVersion(note: Note, lost: { content?: string; title?: string }, savedAt: number): Note {
  const same = (v: { content?: string; title?: string }) => v.content === lost.content && (v.title ?? '') === (lost.title ?? '');
  if ((!lost.content && !lost.title) || same(note) || note.history?.some(same)) return note;
  return { ...note, history: [{ content: lost.content ?? '', title: lost.title, savedAt, imageUris: note.imageUris, audio: note.audio, videos: note.videos }, ...(note.history ?? [])].slice(0, 3) };
}
