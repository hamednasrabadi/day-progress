/**
 * Whispers: one quiet sentence at the bottom of the screen, now and then. Said from
 * anywhere, drawn by components/WhisperToast on the tab that is open. Never two close
 * together: a second one within ten seconds is dropped, since none of them is urgent.
 */
import { create } from 'zustand';
import { useAppStore } from '../store/useAppStore';

/** A small drawing over the words: the sun of the day's ring, the moon of a late night. */
export type WhisperMark = 'sun' | 'moon';

export const useWhisper = create<{ text: string | null; mark?: WhisperMark }>(() => ({ text: null }));

const GAP_MS = 10000;
let lastSaid = 0;
let hiding: ReturnType<typeof setTimeout> | undefined;

/** Time to notice it, then to read it at an easy pace. */
export const readingTime = (text: string) => Math.min(9000, 2200 + text.length * 55);

export function hushWhisper() {
  clearTimeout(hiding);
  useWhisper.setState({ text: null });
}

/** `now` is for an answer to a tap: it is never dropped. */
export function whisper(text: string, { now = false, mark }: { now?: boolean; mark?: WhisperMark } = {}) {
  if (!now && Date.now() - lastSaid < GAP_MS) return;
  lastSaid = Date.now();
  clearTimeout(hiding);
  useWhisper.setState({ text, mark });
  hiding = setTimeout(hushWhisper, readingTime(text));
}

/** Says `text` once in the life of the app, `delay` ms from now. False if it was said before. */
export function whisperOnce(key: string, text: string, delay: number): boolean {
  const store = useAppStore.getState();
  if (store.whispersSeen?.[key]) return false;
  store.markWhisperSeen(key);
  setTimeout(() => whisper(text), delay);
  return true;
}
