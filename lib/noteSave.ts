/**
 * Saving a written page into the store, with everything that belongs to it:
 * unlock counters, the capsule's notification, and files nobody needs any more.
 */
import * as Notifications from 'expo-notifications';
import { storage, useAppStore } from '../store/useAppStore';
import { tr } from './i18n';
import { CAPSULE_CHANNEL_ID } from './notifChannels';
import { dropDraft, readDrafts, type NoteDraft } from './noteDraft';
import { buildNote, type NoteFields, type NoteTarget } from './noteFields';

const capsuleNotification = (noteId: string) => `capsule-unlock-${noteId}`;

/** Announce a capsule at `unlockMs`, replacing any earlier schedule. A past moment only clears it. */
export async function scheduleCapsule(noteId: string, unlockMs: number): Promise<void> {
  const identifier = capsuleNotification(noteId);
  try { await Notifications.cancelScheduledNotificationAsync(identifier); } catch {}
  if (unlockMs <= Date.now()) return;
  try {
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: { title: tr('A message from your past self is ready.'), body: tr('A Time Capsule you sealed has been unlocked.'), sound: true },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(unlockMs), channelId: CAPSULE_CHANNEL_ID },
    });
  } catch (e) {
    console.warn('[notes] failed to schedule capsule unlock', noteId, e);
  }
}

/** Store the page. An empty or unchanged one writes nothing. */
export function saveNote(target: NoteTarget, fields: NoteFields, sealUntil: number | null = null): void {
  const store = useAppStore.getState();
  const existing = store.notes.find((n) => n.id === target.id);
  const note = buildNote(existing, target, fields, sealUntil, Date.now());
  if (!note) return;
  store.addOrUpdateNote(note);
  // Counters only grow with NEW notes. A diary entry is a note too, so it counts in both.
  if (!existing) {
    store.incrementTotalNotesCreated();
    if (target.diary) store.incrementDiaryEntriesCreated();
  }
  if (sealUntil !== null) scheduleCapsule(note.id, sealUntil);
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
