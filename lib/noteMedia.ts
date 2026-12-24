/**
 * Photos and voice memos of a note. The files live in documentDirectory; a note
 * lists them in `imageUris` and `audio`. Pure, so scripts/verify-notes.mjs can
 * load it from plain Node. Deleting files is lib/noteFiles.ts.
 */
import type { AudioMemo } from '../store/useAppStore';

export type MediaHolder = { imageUris?: string[]; audio?: AudioMemo[] };

export const mediaName = (uri: string): string => uri.split('/').pop() || uri;

/** Every file a note refers to. */
export function mediaUris(note: MediaHolder): string[] {
  return [...(note.imageUris ?? []), ...(note.audio ?? []).map((memo) => memo.uri)];
}

/** The candidates that none of `holders` refers to any more, so their files can go. */
export function unusedMedia(candidates: Iterable<string>, holders: MediaHolder[]): string[] {
  const inUse = new Set(holders.flatMap(mediaUris).map(mediaName));
  return [...new Set(candidates)].filter((uri) => !inUse.has(mediaName(uri)));
}
