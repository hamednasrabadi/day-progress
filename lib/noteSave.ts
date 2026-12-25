/**
 * Saving a written page into the store, with everything that belongs to it:
 * unlock counters, and files nobody needs any more. A capsule's notification follows by
 * itself (lib/reminders.ts).
 */
import { storage, useAppStore } from '../store/useAppStore';
import { dropDraft, readDrafts, type NoteDraft } from './noteDraft';
import { buildNote, fieldsOf, isWordless, type NoteFields, type NoteTarget } from './noteFields';

/** Store the page. An empty or unchanged one writes nothing. */
export function saveNote(target: NoteTarget, fields: NoteFields, sealUntil: number | null = null): void {
  const store = useAppStore.getState();
  const existing = store.notes.find((n) => n.id === target.id);
  const note = buildNote(existing, target, fields, sealUntil, Date.now());
  if (!note) return;
  store.addOrUpdateNote(note);
  // Counters only grow with NEW notes. A diary entry is a note too, so it counts in both;
  // a page is part of the note it is in, and a mood counts once it gets its first words.
  const isNew = !existing || isWordless(fieldsOf(existing));
  if (isNew && !isWordless(fields) && !note.parentId) {
    store.incrementTotalNotesCreated();
    if (target.diary) store.incrementDiaryEntriesCreated();
  }
}

/**
 * Drafts the app was closed on. They are saved like a normal exit; notes drafts wait
 * for an answer instead when auto-save is off. Returns the ones that wait.
 */
export function recoverDrafts(): NoteDraft[] {
  const waiting: NoteDraft[] = [];
  for (const draft of readDrafts(storage)) {
    if (!draft.target.diary && !useAppStore.getState().noteAutoSave) { waiting.push(draft); continue; }
    saveNote(draft.target, draft.fields);
    dropDraft(storage, draft.target.id);
  }
  return waiting;
}
