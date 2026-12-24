/**
 * Undo / redo for a page being written. Typing is grouped by short pauses, so one
 * undo takes back a few words and not one letter; everything else is its own step.
 * Pure, so scripts/verify-notes.mjs can load it from plain Node.
 */
export type History<T> = {
  past: T[];
  present: T;
  future: T[];
  /** The typing run `present` belongs to. Null when the next change starts a new step. */
  run: { group: string; startedAt: number; lastAt: number } | null;
};

const LIMIT = 100;
const PAUSE = 700;
const LONGEST_RUN = 5000;

export function startHistory<T>(present: T): History<T> {
  return { past: [], present, future: [], run: null };
}

/** `group` joins changes of the same kind that follow each other quickly. Null: a step of its own. */
export function record<T>(history: History<T>, present: T, group: string | null, now: number): History<T> {
  const { run } = history;
  if (group !== null && run?.group === group && now - run.lastAt < PAUSE && now - run.startedAt < LONGEST_RUN) {
    return { ...history, present, future: [], run: { ...run, lastAt: now } };
  }
  return {
    past: [...history.past, history.present].slice(-LIMIT),
    present,
    future: [],
    run: group === null ? null : { group, startedAt: now, lastAt: now },
  };
}

export function undo<T>(history: History<T>): History<T> {
  if (!history.past.length) return history;
  return { past: history.past.slice(0, -1), present: history.past[history.past.length - 1], future: [history.present, ...history.future], run: null };
}

export function redo<T>(history: History<T>): History<T> {
  if (!history.future.length) return history;
  return { past: [...history.past, history.present], present: history.future[0], future: history.future.slice(1), run: null };
}

/** The group for a change of `field` from typing. A new line or a paste is its own step. */
export function typingGroup(field: string, before: string, after: string): string | null {
  const grown = after.length - before.length;
  if (Math.abs(grown) > 30) return null;
  return grown === 1 && after.split('\n').length > before.split('\n').length ? null : field;
}

/** Where the cursor belongs after `before` turned into `after`: the end of the part that differs. */
export function changeEnd(before: string, after: string): number {
  const shortest = Math.min(before.length, after.length);
  let head = 0;
  while (head < shortest && before[head] === after[head]) head++;
  let tail = 0;
  while (tail < shortest - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
  return after.length - tail;
}
