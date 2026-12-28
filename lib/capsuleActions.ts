/** Sealed letters, looked after each time the Notes tab opens. */
import { useAppStore } from '../store/useAppStore';
import { unlockDay } from './capsule';
import { getFormatDateStr } from './days';

/**
 * Capsules when the tab opens. Their notifications follow by themselves (lib/reminders.ts), at the
 * CURRENT local midnight of unlockDateStr. Legacy ones (unlockDate but no unlockDateStr) get the
 * day of their timestamp in the current timezone: best effort, it may be off by one day for
 * someone who travelled before that build landed.
 */
export function reconcileCapsules() {
  const { notes, addOrUpdateNote } = useAppStore.getState();
  const today = getFormatDateStr();
  for (const note of notes.filter(n => n.isSealed && (n.unlockDateStr || n.unlockDate))) {
    const day = unlockDay(note);
    // One that has opened but is buried in the trash or the archive comes back, so the message
    // waiting in it is seen.
    const surfaces = day <= today && note.status !== 'active';
    if (surfaces || !note.unlockDateStr) addOrUpdateNote({ ...note, unlockDateStr: day, ...(surfaces ? { status: 'active' as const } : {}) });
  }
}
