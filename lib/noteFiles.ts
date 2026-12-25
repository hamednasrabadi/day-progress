/**
 * Media files of notes on disk: names for new ones, and the only place that deletes them.
 */
import { copyAsync, deleteAsync, documentDirectory } from 'expo-file-system/legacy';
import { storage, useAppStore } from '../store/useAppStore';
import { dropDraft, readDrafts } from './noteDraft';
import { mediaUris, unusedMedia } from './noteMedia';

let counter = 0;

/** Copy a picked photo or a finished recording into permanent storage. The name is unique within the app. */
export async function keepMediaFile(from: string, prefix: 'img' | 'audio', extension: string): Promise<string> {
  const to = `${documentDirectory}${prefix}_${Date.now()}_${counter++}.${extension}`;
  await copyAsync({ from, to });
  return to;
}

/** Delete the files no saved note or draft refers to any more. Call it after the store has the final notes. */
export function deleteUnusedMedia(candidates: Iterable<string>): void {
  for (const uri of unusedMedia(candidates, [...useAppStore.getState().notes, ...readDrafts(storage).map((d) => d.fields)])) {
    deleteAsync(uri, { idempotent: true }).catch((e) => console.warn('[notes] failed to delete media', uri, e));
  }
}

/** Remove notes for good, together with their files. */
export function deleteNotesForever(ids: string[]): void {
  const { notes, deleteNote } = useAppStore.getState();
  const files = notes.filter((n) => ids.includes(n.id)).flatMap(mediaUris);
  ids.forEach((id) => { deleteNote(id); dropDraft(storage, id); });
  deleteUnusedMedia(files);
}
