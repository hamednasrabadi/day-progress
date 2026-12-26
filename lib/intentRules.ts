/**
 * Rules for the day's intents. Pure, so scripts/verify-habits.mjs can load it from
 * plain Node.
 */
import type { AppState, Intent } from '../store/useAppStore';
import { addDays } from './days';

/**
 * Where a past intent was carried to, while that copy still exists. Until then the
 * original is a closed record: ticking both would count one piece of work twice.
 */
export const carriedCopy = (intent: Intent, intents: Intent[]): Intent | undefined =>
  intent.carriedToId ? intents.find(i => i.id === intent.carriedToId) : undefined;

/** The copy that only exists because this intent was left open, and nothing was done with yet. */
const untouchedCopy = (intent: Intent, intents: Intent[]): Intent | undefined => {
  const copy = carriedCopy(intent, intents);
  return copy?.carriedFromId === intent.id && !copy.completed && !carriedCopy(copy, intents) ? copy : undefined;
};

/**
 * An intent is ticked on its day or later, never before it. Yesterday's can still be ticked
 * after it was carried to today: it was done and only the tick was forgotten.
 */
export const canTickIntent = (intent: Intent, intents: Intent[], today: string) =>
  intent.completed || (intent.date <= today
    && (!carriedCopy(intent, intents) || (intent.date === addDays(today, -1) && !!untouchedCopy(intent, intents))));

/** Marks one done on its own day. Its copy on a later day has nothing left to ask and goes. */
export function finishIntent(intents: Intent[], id: string): Intent[] {
  const intent = intents.find(i => i.id === id);
  if (!intent || intent.completed) return intents;
  const copy = untouchedCopy(intent, intents);
  return intents.filter(i => i !== copy)
    .map(i => (i.id === id ? { ...i, completed: true, ...(copy ? { carriedToId: undefined } : {}) } : i));
}

export const canCarryIntent = (intent: Intent, intents: Intent[], today: string) =>
  !intent.completed && intent.date < today && !carriedCopy(intent, intents);

/**
 * A past intent goes to today as a copy; the original stays on its day. When the same
 * task, habit or goal is already in today's list, that one is the copy.
 */
export function carryIntent(intents: Intent[], id: string, today: string, copyId: string, now: number): Intent[] {
  const original = intents.find(i => i.id === id);
  if (!original || !canCarryIntent(original, intents, today)) return intents;
  const already = intents.find(i => i.id === copyId) ?? (original.sourceId
    ? intents.find(i => i.date === today && i.sourceType === original.sourceType && i.sourceId === original.sourceId)
    : undefined);
  const { label, sourceType, sourceId } = original;
  const pushes = { pushCount: (original.pushCount ?? 0) + 1, pushedFromDate: original.pushedFromDate ?? original.date };
  const next = intents.map((i) => {
    if (i.id === id) return { ...i, carriedToId: already?.id ?? copyId };
    return i.id === already?.id && (i.pushCount ?? 0) < pushes.pushCount ? { ...i, ...pushes } : i;
  });
  return already ? next : [...next, { id: copyId, date: today, label, completed: false, sourceType, sourceId, createdAt: now, carriedFromId: id, ...pushes }];
}

/** Whether there is still something to do: a deleted, finished or paused source is not carried on. */
function isStillOpen({ sourceType, sourceId }: Intent, s: Pick<AppState, 'tasks' | 'habits' | 'challenges'>): boolean {
  if (sourceType === 'task') return s.tasks.some(t => t.id === sourceId && !t.completed && (t.status ?? 'active') === 'active');
  if (sourceType === 'habit') return s.habits.some(h => h.id === sourceId && h.status === 'active');
  if (sourceType === 'challenge') return s.challenges.some(c => c.id === sourceId && (c.deadState === 'active' || c.deadState === 'resurrected'));
  return true;
}

// Named after the intent it comes from, so two phones that start the same day make one copy, not two.
const copyIdFor = (id: string, today: string) => `${id.replace(/_r\d{4}-\d\d-\d\d$/, '')}_r${today}`;

const carryAll = (s: Pick<AppState, 'intents' | 'tasks' | 'habits' | 'challenges'>, open: Intent[], today: string, now: number) =>
  open.filter(i => canCarryIntent(i, s.intents, today) && isStillOpen(i, s))
    .reduce((list, i) => carryIntent(list, i.id, today, copyIdFor(i.id, today), now), s.intents);

/**
 * A new day: what was left open comes to today, each as a copy of its record. It takes the days
 * since the last time (`rolledOn`), and yesterday the first time, so an old list never floods
 * today and an intent dropped today doesn't come back tomorrow.
 */
export function rollIntents(
  s: Pick<AppState, 'intents' | 'intentsRolledOn' | 'tasks' | 'habits' | 'challenges'>, today: string, now: number,
): Intent[] {
  const from = s.intentsRolledOn ?? addDays(today, -1);
  return carryAll(s, s.intents.filter(i => i.date >= from), today, now);
}

/** Yesterday's intents that came from another phone after the day had started here. One carried before stays as it is. */
export const rollArrived = (s: Pick<AppState, 'intents' | 'tasks' | 'habits' | 'challenges'>, today: string, now: number): Intent[] =>
  carryAll(s, s.intents.filter(i => i.date === addDays(today, -1) && !i.carriedToId), today, now);

/** One phone carried it to a new day while it was ticked on another: that copy has nothing left to ask. */
export function withoutStrayCopies(intents: Intent[]): Intent[] {
  const byId = new Map(intents.map(i => [i.id, i]));
  const next = intents.filter(({ id, completed, carriedFromId }) => {
    const from = !completed && carriedFromId ? byId.get(carriedFromId) : undefined;
    return !(from?.completed && from.carriedToId !== id);
  });
  return next.length === intents.length ? intents : next;
}
