/**
 * New order for part of a list. The items in `ids` trade places among the positions
 * they already hold, so everything else (other blocks, archived habits, other days)
 * stays exactly where it was. Pure, so scripts/verify-habits.mjs can load it.
 */
export function reorderWithin<T extends { id: string }>(list: T[], ids: string[]): T[] {
  const byId = new Map(list.map(item => [item.id, item]));
  const moved = [...new Set(ids)].flatMap(id => byId.get(id) ?? []);
  const taking = new Set(moved.map(item => item.id));
  let next = 0;
  return list.map(item => (taking.has(item.id) ? moved[next++] : item));
}
