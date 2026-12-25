/**
 * Media files of notes on disk: names for new ones, and the only place that deletes them.
 */
import { copyAsync, deleteAsync, documentDirectory, getInfoAsync } from 'expo-file-system/legacy';
import { storage, useAppStore, type VideoClip } from '../store/useAppStore';
import { tr } from './i18n';
import { dropDraft, readDrafts } from './noteDraft';
import { mediaUris, unusedMedia } from './noteMedia';
import { withPages } from './notePages';
import { videosThatFit, type VideoFile } from './videoBudget';

let counter = 0;

/** Copy a picked file or a finished recording into permanent storage. The name is unique within the app. */
export async function keepMediaFile(from: string, prefix: 'img' | 'audio' | 'video', extension: string): Promise<string> {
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

/** Remove notes for good, together with their pages and files. */
export function deleteNotesForever(chosen: string[]): void {
  const { notes, deleteNote } = useAppStore.getState();
  const ids = withPages(notes, chosen);
  const files = notes.filter((n) => ids.includes(n.id)).flatMap(mediaUris);
  ids.forEach((id) => { deleteNote(id); dropDraft(storage, id); });
  deleteUnusedMedia(files);
}

/** What to say when some did not fit. */
export const videosLeftOutText = (count: number): string =>
  tr(count === 1 ? '{count} video was too big and is not in the file. It is still on this phone.' : '{count} videos were too big and are not in the file. They are still on this phone.', { count });

/** The videos to put into a zip and how many are too big for it (lib/videoBudget). Lost files count as neither. */
export async function videosForZip(clips: VideoClip[]): Promise<{ uris: string[]; leftOut: number }> {
  const files = new Map<string, VideoFile>();
  for (const { uri, round } of clips) {
    if (files.has(uri)) continue;
    const info = await getInfoAsync(uri).catch(() => null);
    if (info?.exists) files.set(uri, { uri, size: info.size ?? 0, round: !!round });
  }
  const fit = videosThatFit([...files.values()]);
  return { uris: [...fit], leftOut: files.size - fit.size };
}
