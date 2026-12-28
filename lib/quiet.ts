/** The moments when nobody touches the screen, for work that can wait and would be felt otherwise. */
import { AppState, Keyboard } from 'react-native';

let touchedAt = 0;
/** Told of every touch by the view around the tabs. */
export const touched = () => { touchedAt = Date.now(); };

/** A finger that has been away this long is not in the middle of something. */
const PAUSE = 900;

/** Runs `work` once the screen has been left alone for a moment, not before `delay` ms from now. Returns how to call it off. */
export function whenQuiet(work: () => void, delay: number): () => void {
  let timer = setTimeout(look, delay);
  function look() {
    if (Date.now() - touchedAt < PAUSE || Keyboard.isVisible() || AppState.currentState !== 'active') { timer = setTimeout(look, 300); return; }
    work();
  }
  return () => clearTimeout(timer);
}
