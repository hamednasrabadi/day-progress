/** Opens the keyboard after the last word, once, as soon as `when` holds: the window has to be on screen first. */
import { useEffect, useRef } from 'react';
import { KeyboardController } from 'react-native-keyboard-controller';
import type { NotePage } from './useNoteDoc';

export function useWriteOnOpen(page: NotePage, when: boolean): void {
  const latest = useRef(page);
  useEffect(() => { latest.current = page; });
  const done = useRef(false);
  useEffect(() => {
    if (!when || done.current) return;
    done.current = true;
    latest.current.focusEnd();
    // Android drops the request while a new window is still getting the focus.
    const again = setTimeout(() => { if (!KeyboardController.isVisible()) latest.current.focusEnd(); }, 600);
    return () => clearTimeout(again);
  }, [when]);
}
