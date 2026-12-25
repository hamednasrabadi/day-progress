/**
 * Rules for the day's intents. Pure, so scripts/verify-habits.mjs can load it from
 * plain Node.
 */
import type { Intent } from '../store/useAppStore';

/**
 * Where a past intent was carried to, while that copy still exists. Until then the
 * original is a closed record: ticking both would count one piece of work twice.
 */
export const carriedCopy = (intent: Intent, intents: Intent[]): Intent | undefined =>
  intent.carriedToId ? intents.find(i => i.id === intent.carriedToId) : undefined;

/** An intent is ticked on its day or later, never before it. */
export const canTickIntent = (intent: Intent, intents: Intent[], today: string) =>
  intent.completed || (intent.date <= today && !carriedCopy(intent, intents));

export const canCarryIntent = (intent: Intent, intents: Intent[], today: string) =>
  !intent.completed && intent.date < today && !carriedCopy(intent, intents);

/**
 * A past intent goes to today as a copy; the original stays on its day. When the same
 * task, habit or goal is already in today's list, that one is the copy.
 */
export function carryIntent(intents: Intent[], id: string, today: string, copyId: string, now: number): Intent[] {
  const original = intents.find(i => i.id === id);
  if (!original || !canCarryIntent(original, intents, today)) return intents;
  const already = original.sourceId
    ? intents.find(i => i.date === today && i.sourceType === original.sourceType && i.sourceId === original.sourceId)
    : undefined;
  const { label, sourceType, sourceId } = original;
  const pushes = { pushCount: (original.pushCount ?? 0) + 1, pushedFromDate: original.pushedFromDate ?? original.date };
  const next = intents.map((i) => {
    if (i.id === id) return { ...i, carriedToId: already?.id ?? copyId };
    return i.id === already?.id && (i.pushCount ?? 0) < pushes.pushCount ? { ...i, ...pushes } : i;
  });
  return already ? next : [...next, { id: copyId, date: today, label, completed: false, sourceType, sourceId, createdAt: now, ...pushes }];
}
