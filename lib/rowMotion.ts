/**
 * How rows of the Tasks list leave, arrive and make room. The data changes at once, always;
 * only the list waits: it keeps showing its old rows (`held`) while the card that changed
 * plays its part, then takes the new ones while the rest glide to their places (`gliding`).
 * Closing the app halfway loses nothing.
 */
import { useState } from 'react';
import { create } from 'zustand';

export type Leaving = 'done' | 'reopened' | 'removed';

type RowMotion = {
  /** Reduced motion: every change shows at once. */
  still: boolean;
  held: boolean;
  gliding: boolean;
  leaving: Record<string, Leaving>;
  arriving: Record<string, true>;
};

export const useRowMotion = create<RowMotion>(() => ({ still: false, held: false, gliding: false, leaving: {}, arriving: {} }));

/** From the tap until the list closes the gap, in ms. The tick is drawn, seen, then the card goes. */
export const LEAVE_MS: Record<Leaving, number> = { done: 520, reopened: 260, removed: 200 };
export const GLIDE_MS = 240;
/** Two frames: the rows must know that they may glide before their places change. */
const NEXT_MS = 34;
/** A row that arrives waits until the others have made some room. */
export const ARRIVE_AFTER = 90;
export const ARRIVE_MS = 220;

let settling: ReturnType<typeof setTimeout> | undefined;
let releases = 0;
let landing: string[] = [];

/** After `delay` the list takes its new rows, or together with the last card that is still on its way out. */
function release(delay: number, arriving: string[]) {
  releases++;
  landing.push(...arriving);
  setTimeout(() => {
    if (--releases > 0) return;
    useRowMotion.setState({ held: false, leaving: {}, arriving: Object.fromEntries(landing.map(id => [id, true as const])) });
    landing = [];
    clearTimeout(settling);
    settling = setTimeout(() => useRowMotion.setState({ gliding: false, arriving: {} }), Math.max(GLIDE_MS, ARRIVE_AFTER + ARRIVE_MS) + 60);
  }, delay);
}

/** Changes a task that is on the list; its card shows `how` first, then goes to its new place or away. */
export function leaveRow<T>(id: string, how: Leaving, change: () => T): T {
  if (useRowMotion.getState().still) return change();
  clearTimeout(settling);
  // At the tap only this card is drawn again. The others hear of it when it is almost gone.
  useRowMotion.setState(s => ({ held: true, leaving: { ...s.leaving, [id]: how } }));
  setTimeout(() => useRowMotion.setState({ gliding: true }), LEAVE_MS[how] - 2 * NEXT_MS);
  release(LEAVE_MS[how], how === 'removed' ? [] : [id]);
  return change();
}

/** Puts tasks on the list, or elsewhere on it: the others make room and they rise into place. `add` returns their ids. */
export function arriveRows(add: () => string[], delay = NEXT_MS) {
  if (useRowMotion.getState().still) { add(); return; }
  clearTimeout(settling);
  useRowMotion.setState({ held: true, gliding: true });
  release(delay, add());
}

/** The rows to draw now: the ones from before the change while a card is still leaving. */
export function useHeldRows<T>(rows: T[]): T[] {
  const held = useRowMotion(s => s.held);
  const [shown, setShown] = useState(rows);
  if (!held && shown !== rows) setShown(rows);
  return held ? shown : rows;
}
