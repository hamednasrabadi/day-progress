/**
 * A challenge's history. A change taken back within a minute was a slip of the
 * finger, so neither half of it is kept. Pure, so scripts/verify-challenges.mjs can
 * load it from plain Node.
 */
import type { Challenge, LedgerEntry } from '../store/useAppStore';
import { getFormatDateStr } from './days';

export const SLIP_MS = 60000;

/** Where in the history `entry` is taken back: the latest opposite change within a minute, or -1. */
function slipIndex(ledger: LedgerEntry[], entry: LedgerEntry): number {
  let i = ledger.length - 1;
  while (i >= 0 && !(ledger[i].delta === -entry.delta && Math.abs(entry.ts - ledger[i].ts) <= SLIP_MS)) i--;
  return i;
}

/** Adds a change to the history, or removes the one it takes back. */
export function addToLedger(ledger: LedgerEntry[] | undefined, entry: LedgerEntry): LedgerEntry[] {
  const list = ledger ?? [];
  const slip = slipIndex(list, entry);
  return slip < 0 ? [...list, entry] : list.filter((_, i) => i !== slip);
}

/** The same rule for a history written before it existed. Oldest first. */
export function tidyLedger(ledger: LedgerEntry[] | undefined): LedgerEntry[] {
  const kept: LedgerEntry[] = [];
  for (const entry of [...(ledger ?? [])].sort((a, b) => a.ts - b.ts)) {
    const slip = slipIndex(kept, entry);
    if (slip < 0) kept.push(entry); else kept.splice(slip, 1);
  }
  return kept;
}

/**
 * Moves a challenge's count by `entry.delta`, already limited to what fits, and writes
 * it down. Progress marks the day as worked on; a slip taken back unmarks it, unless
 * something else was logged that day.
 */
export function logProgress(c: Challenge, entry: LedgerEntry): Challenge {
  if (entry.delta === 0) return c;
  const ledger = addToLedger(c.ledger, entry);
  const day = getFormatDateStr(new Date(entry.ts));
  const slipped = ledger.length < (c.ledger?.length ?? 0);
  const others = (c.logDates ?? []).filter(d => d !== day);
  const worked = slipped
    ? ledger.some(e => e.delta > 0 && getFormatDateStr(new Date(e.ts)) === day)
    : entry.delta > 0 || others.length !== (c.logDates ?? []).length;
  return {
    ...c, current: c.current + entry.delta, ledger, logDates: worked ? [...others, day] : others,
    lastLoggedAt: slipped ? ledger.at(-1)?.ts : entry.ts,
  };
}
