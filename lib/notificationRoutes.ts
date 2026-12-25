/**
 * Where tapping a notification goes, told from its id. Pure, so
 * scripts/verify-challenges.mjs can load it from plain Node.
 */
export type NotificationTarget = '/habits' | '/todo' | '/challenges' | '/notes' | 'deep-work';

const PREFIXES: [string, NotificationTarget][] = [
  ['habit_', '/habits'], // reminders, the evening nudge, the Pact
  ['task_', '/todo'],
  ['ch-', '/challenges'],
  ['capsule-unlock-', '/notes'],
  ['dw_', 'deep-work'],
];

/** Null for one from an older version with no known id: it just opens the app. */
export const notificationTarget = (id: string | undefined): NotificationTarget | null =>
  PREFIXES.find(([prefix]) => id?.startsWith(prefix))?.[1] ?? null;
