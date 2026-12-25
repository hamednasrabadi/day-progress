/**
 * Habit chains: habits done one after another. Pure, so scripts/verify-habits.mjs can load it
 * from plain Node.
 *
 * A chain is a guide, not a lock: any habit can still be ticked out of turn. On a day only the
 * habits due that day take part, so when B isn't due, C follows A.
 */
import type { Habit } from '../store/useAppStore';

const byPlace = (a: Habit, b: Habit) => (a.chainPos ?? 0) - (b.chainPos ?? 0);

/** The active habits of a chain, in order. A paused or retired one keeps its place for when it comes back. */
export const chainMembers = (habits: Habit[], chainId: string) =>
  habits.filter(h => h.chainId === chainId && h.status === 'active').sort(byPlace);

/** Finished for the day: done, resting or skipped. The next one's turn either way. */
export const isPassed = (habit: Habit, day: string) =>
  habit.skippedDays.includes(day) || habit.restDays.includes(day)
  || habit.history.reduce((n, d) => n + (d === day ? 1 : 0), 0) >= habit.targetCount;

export type HabitChainPlace = {
  pos: number; total: number;
  /** Its turn: something before it is finished, and nothing before it is still open. */
  isNext: boolean;
};

/** The place of every chained habit among the ones due on `day`. */
export function chainPlaces(due: Habit[], day: string): Map<string, HabitChainPlace> {
  const places = new Map<string, HabitChainPlace>();
  for (const id of new Set(due.map(h => h.chainId))) {
    const members = id ? chainMembers(due, id) : [];
    if (members.length < 2) continue;
    const turn = members.findIndex(h => !isPassed(h, day));
    members.forEach((h, i) => places.set(h.id, { pos: i + 1, total: members.length, isNext: i === turn && i > 0 }));
  }
  return places;
}

/** Puts the habits of a chain side by side and in order, where the first of them stands, or where `moved` does. */
export function keepChains(habits: Habit[], moved?: string): Habit[] {
  return habits.flatMap((h) => {
    if (!h.chainId) return [h];
    const group = habits.filter(x => x.chainId === h.chainId);
    return h === (group.find(x => x.id === moved) ?? group[0]) ? [...group].sort(byPlace) : [];
  });
}

/**
 * The habits after linking `ids` in this order. A habit taken from another chain leaves it;
 * fewer than two ids unlink the chain. Paused members nobody could see stay in it, at the end.
 */
export function linkHabits(habits: Habit[], ids: string[], chainId: string): Habit[] {
  const linked = ids.length > 1 ? ids : [];
  const hidden = linked.length ? habits.filter(h => h.chainId === chainId && h.status !== 'active').sort(byPlace) : [];
  const order = [...linked, ...hidden.map(h => h.id)];
  return habits.map((h) => {
    const at = order.indexOf(h.id);
    if (at >= 0) return { ...h, chainId, chainPos: at };
    return h.chainId === chainId ? { ...h, chainId: undefined, chainPos: undefined } : h;
  });
}
