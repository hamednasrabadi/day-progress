/**
 * A challenge's days, newest first: what was logged and what was written, together.
 * Quiet stretches fold into one row, so the days with words stand out. Pure, so
 * scripts/verify-challenges.mjs can load it from plain Node.
 */
import type { LedgerEntry, NoteEntry } from '../store/useAppStore';
import { tidyLedger } from './challengeLog';
import { getFormatDateStr } from './days';

export type TimelineDay = { kind: 'day'; day: string; delta: number; entries: LedgerEntry[]; notes: NoteEntry[] };
/** Days in a row of the list with nothing written on them. */
export type TimelineRun = { kind: 'run'; from: string; to: string; delta: number; days: TimelineDay[] };
export type TimelineRow = TimelineDay | TimelineRun;

/** The latest days always show one by one. */
const OPEN_DAYS = 3;
/** Fewer quiet days than this are not worth folding. */
const FOLD_FROM = 3;

export function challengeTimeline(ledger: LedgerEntry[] | undefined, notes: NoteEntry[] | undefined): TimelineRow[] {
  const byDay = new Map<string, TimelineDay>();
  const dayOf = (ts: number) => {
    const day = getFormatDateStr(new Date(ts));
    if (!byDay.has(day)) byDay.set(day, { kind: 'day', day, delta: 0, entries: [], notes: [] });
    return byDay.get(day)!;
  };
  for (const entry of tidyLedger(ledger)) { const d = dayOf(entry.ts); d.entries.unshift(entry); d.delta += entry.delta; }
  for (const note of [...(notes ?? [])].sort((a, b) => b.createdAt - a.createdAt)) dayOf(note.createdAt).notes.push(note);

  const days = [...byDay.values()].sort((a, b) => (a.day < b.day ? 1 : -1));
  const rows: TimelineRow[] = days.slice(0, OPEN_DAYS);
  let quiet: TimelineDay[] = [];
  const fold = () => {
    if (quiet.length < FOLD_FROM) rows.push(...quiet);
    else rows.push({ kind: 'run', from: quiet[quiet.length - 1].day, to: quiet[0].day, delta: quiet.reduce((sum, d) => sum + d.delta, 0), days: quiet });
    quiet = [];
  };
  for (const day of days.slice(OPEN_DAYS)) {
    if (day.notes.length) { fold(); rows.push(day); } else quiet.push(day);
  }
  fold();
  return rows;
}
