/**
 * Where tapping a notification goes, told from its id. Pure, so
 * scripts/verify-challenges.mjs can load it from plain Node.
 */
export type NotificationTarget = '/habits' | '/todo' | '/challenges' | '/notes' | 'deep-work';

const PREFIXES: [string, NotificationTarget][] = [
  ['habit_', '/habits'], // reminders, the evening nudge, the Pact
  ['task_', '/todo'],
  ['shared_', '/todo'], // a task given to me in a circle that is due
  ['given_', '/todo'], // a task that was just given to me
  ['ch-', '/challenges'],
  ['capsule-unlock-', '/notes'],
  ['diary_', '/notes'], // the diary asks how the day was
  ['dw_', 'deep-work'],
];

/** What the notification is about, when its tab can show that: a habit, a task, a challenge, or "pact". */
const ITEMS: RegExp[] = [
  /^(diary)_(?:day|chapter)_/,
  /^habit_day_(.+)_\d{4}-\d\d-\d\d_[^_]+$/,
  /^habit_(pact)_deadline_/,
  /^task_(.+)_\d+_[^_]+$/,
  /^shared_([0-9a-f-]{36})_/,
  /^given_([0-9a-f-]{36})_\d+$/,
  /^ch-(?:3d|1d|expiry)-(.+)_\d+_[^_]+$/,
];

export const notificationItem = (id: string): string | null =>
  ITEMS.reduce<string | null>((found, pattern) => found ?? pattern.exec(id)?.[1] ?? null, null);

/** Null for one from an older version with no known id: it just opens the app. */
export const notificationTarget = (id: string | undefined): NotificationTarget | null =>
  PREFIXES.find(([prefix]) => id?.startsWith(prefix))?.[1] ?? null;
