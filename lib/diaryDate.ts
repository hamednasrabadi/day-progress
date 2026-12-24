/**
 * The day a diary entry is ABOUT (`entryDate`) against the moment it was written
 * (`createdAt`). Pure, so scripts/verify-notes.mjs can load it from plain Node.
 *
 * A picked day is stored as local NOON: it stays the same calendar day after a
 * trip a few time zones away, and it exists on days whose midnight is skipped by
 * daylight saving. Older entries hold local midnight, which reads the same here.
 */
type Entry = { createdAt: number; entryDate?: number | null };

const pad = (n: number) => String(n).padStart(2, '0');

export function startOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

const sameDay = (a: number, b: number) => startOfDay(a) === startOfDay(b);

/** Local calendar day as YYYY-MM-DD. */
export function toYmd(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The entry's day. Falls back to createdAt when entryDate is missing or was saved broken (NaN becomes null in storage). */
export function entryDateOf(note: Entry): number {
  return typeof note.entryDate === 'number' && Number.isFinite(note.entryDate) ? note.entryDate : note.createdAt;
}

/** The clock time to show, or null for a backdated entry: nobody recorded an hour for that day. */
export function entryTime(note: Entry): number | null {
  return sameDay(entryDateOf(note), note.createdAt) ? note.createdAt : null;
}

/** Newest day first; within a day, the last written first. */
export function compareEntries(a: Entry, b: Entry): number {
  return startOfDay(entryDateOf(b)) - startOfDay(entryDateOf(a)) || b.createdAt - a.createdAt;
}

/** entryDate for a day picked as YYYY-MM-DD, never later than today. Null when `ymd` is not a date. */
export function pickEntryDate(ymd: string, now: number = Date.now()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return null;
  const noon = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12).getTime();
  if (!Number.isFinite(noon)) return null;
  return startOfDay(noon) >= startOfDay(now) ? now : noon;
}

/** The day `n` days before `now`, as an entryDate. */
export function daysAgo(n: number, now: number = Date.now()): number {
  const d = new Date(now);
  if (n === 0) return now;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - n, 12).getTime();
}

/** Whole calendar days between an entry's day and today: 0 today, 1 yesterday. */
export function daysSince(ms: number, now: number = Date.now()): number {
  return Math.round((startOfDay(now) - startOfDay(ms)) / 86400000);
}
