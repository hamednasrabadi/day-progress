/**
 * A page being written, kept outside the store until it is saved. The store
 * rewrites all of the app's data on every change; a draft is one small key per
 * note, so it can be written while typing and survives the app being killed.
 * Pure, so scripts/verify-notes.mjs can load it from plain Node.
 */
import type { NoteFields, NoteTarget } from './noteFields';

export type NoteDraft = { target: NoteTarget; fields: NoteFields; savedAt: number };

/** The part of MMKV used here. */
export type DraftStorage = {
  getAllKeys(): string[];
  getString(key: string): string | undefined;
  set(key: string, value: string): void;
  remove(key: string): unknown;
};

const PREFIX = 'dawn-note-draft:';

export function keepDraft(storage: DraftStorage, draft: NoteDraft): void {
  storage.set(PREFIX + draft.target.id, JSON.stringify(draft));
}

export function dropDraft(storage: DraftStorage, noteId: string): void {
  storage.remove(PREFIX + noteId);
}

/** All drafts, newest first. One that cannot be read is removed: it would never become readable. */
export function readDrafts(storage: DraftStorage): NoteDraft[] {
  const drafts: NoteDraft[] = [];
  for (const key of storage.getAllKeys().filter((k) => k.startsWith(PREFIX))) {
    try {
      const draft = JSON.parse(storage.getString(key) ?? '');
      const { target, fields } = draft;
      if (PREFIX + target.id !== key || typeof fields.content !== 'string' || typeof fields.title !== 'string' || !Array.isArray(fields.imageUris) || !Array.isArray(fields.audio)) throw new Error('not a draft');
      // Drafts from before videos and stickers existed have no lists for them.
      fields.videos ??= [];
      fields.stickers ??= [];
      drafts.push(draft);
    } catch {
      storage.remove(key);
    }
  }
  return drafts.sort((a, b) => b.savedAt - a.savedAt);
}

export function dropAllDrafts(storage: DraftStorage): void {
  storage.getAllKeys().filter((k) => k.startsWith(PREFIX)).forEach((k) => storage.remove(k));
}
