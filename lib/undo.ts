/**
 * Taking back what was just put away. One offer at a time, for a few seconds, drawn by
 * components/UndoToast on the tab it belongs to. What comes back is the thing as it was,
 * pin and pauses included, not a fresh "restore".
 */
import { create } from 'zustand';
import { useAppStore, type NoteStatus } from '../store/useAppStore';
import { tr } from './i18n';

export type UndoTab = 'tasks' | 'habits' | 'notes' | 'challenges';
export type UndoOffer = { id: number; tab: UndoTab; message: string; undo: () => void };

export const useUndo = create<{ offer: UndoOffer | null }>(() => ({ offer: null }));

let made = 0;
/** A new offer takes the place of the last one, which then stands. */
export function offerUndo(tab: UndoTab, message: string, undo: () => void) {
  useUndo.setState({ offer: { id: ++made, tab, message, undo } });
}
export const dropUndo = (id?: number) => { if (id === undefined || useUndo.getState().offer?.id === id) useUndo.setState({ offer: null }); };

export const TO_ARCHIVE = tr('Moved to the archive');
export const TO_TRASH = tr('Moved to the trash');
export const TO_GRAVEYARD = tr('Moved to the graveyard');

/** Archives a habit. Taken back, today's pause leaves no trace in its score or streak. */
export function putHabitAway(id: string) {
  const before = useAppStore.getState().habits.find(h => h.id === id);
  if (!before || before.status !== 'active') return;
  useAppStore.getState().updateHabitStatus(id, 'archived');
  offerUndo('habits', TO_ARCHIVE, () => useAppStore.setState(s => ({
    habits: s.habits.map(h => (h.id === id ? { ...h, status: before.status, pausedRanges: before.pausedRanges } : h)),
  })));
}

/** Changes where a note is kept; from the list to the archive or the trash can be taken back. */
export function putNoteAway(id: string, status: NoteStatus) {
  const before = useAppStore.getState().notes.find(n => n.id === id);
  useAppStore.getState().updateNoteStatus(id, status);
  if (!before || before.status !== 'active' || status === 'active') return;
  offerUndo('notes', status === 'trash' ? TO_TRASH : TO_ARCHIVE, () => useAppStore.setState(s => ({
    notes: s.notes.map(n => (n.id === id ? { ...n, status: before.status, isPinned: before.isPinned, deletedAt: before.deletedAt } : n)),
  })));
}
