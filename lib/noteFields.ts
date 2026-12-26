/**
 * What the editor changes on a note, and how that becomes a saved Note. Pure, so
 * scripts/verify-notes.mjs can load it from plain Node. Saving is lib/noteSave.ts.
 */
import type { AudioMemo, Note, VideoClip } from '../store/useAppStore';

export type NoteFields = {
  title: string;
  group: string;
  content: string;
  color: string;
  imageUris: string[];
  audio: AudioMemo[];
  videos: VideoClip[];
  /** Diary only. */
  mood: string | null;
  stickers: string[];
  entryDate: number | null;
};

/** A day has room for a few. With more, none of them says anything. */
export const MAX_DIARY_STICKERS = 3;

/** The note being written. The id is fixed when the page opens, so saving twice can never make two notes. */
export type NoteTarget = { id: string; diary: boolean; locked: boolean; parentId?: string };

export function emptyFields(color: string, group = ''): NoteFields {
  return { title: '', group, content: '', color, imageUris: [], audio: [], videos: [], mood: null, stickers: [], entryDate: null };
}

export function fieldsOf(note: Note): NoteFields {
  return {
    title: note.title ?? '',
    group: note.group ?? '',
    content: note.content,
    color: note.color,
    imageUris: note.imageUris ?? [],
    audio: note.audio ?? [],
    videos: note.videos ?? [],
    mood: note.mood ?? null,
    stickers: note.stickers ?? [],
    entryDate: note.entryDate ?? null,
  };
}

/** The words as they are stored. An empty checklist item at the end keeps the space that makes it one. */
export const cleanContent = (content: string): string => content.trim().replace(/(^|\n)\[[ xX]?\]$/, '$& ');

/** The fields as they are stored: outer blank space gone, group names in lower case. */
function clean(fields: NoteFields): NoteFields {
  return { ...fields, title: fields.title.trim(), group: fields.group.trim().toLowerCase(), content: cleanContent(fields.content) };
}

export function sameFields(a: NoteFields, b: NoteFields): boolean {
  const x = clean(a);
  const y = clean(b);
  // Field by field: the two are built in different places, so their key order differs.
  return (Object.keys(x) as (keyof NoteFields)[]).every((key) => JSON.stringify(x[key]) === JSON.stringify(y[key]));
}

/** Nothing written and nothing attached. */
export function isWordless(fields: NoteFields): boolean {
  return !fields.title.trim() && !fields.content.trim() && !fields.imageUris.length && !fields.audio.length && !fields.videos.length;
}

/** Not worth storing. A diary entry can be a mood or a sticker alone: how a day felt, without a word about it. */
export function isEmpty(fields: NoteFields): boolean {
  return isWordless(fields) && !fields.mood && !fields.stickers.length;
}

/**
 * The note to store, or null when there is nothing to store: an empty page, or an
 * existing note that did not change. `sealUntil` is a local midnight; without it the
 * note is never sealed.
 */
export function buildNote(existing: Note | undefined, target: NoteTarget, fields: NoteFields, sealUntil: number | null, now: number): Note | null {
  if (isEmpty(fields)) return null;
  if (existing && sealUntil === null && sameFields(fieldsOf(existing), fields)) return null;

  const { title, group, content } = clean(fields);
  const diary = target.diary || existing?.kind === 'diary';
  const day = sealUntil === null ? null : new Date(sealUntil);
  return {
    ...existing,
    id: target.id,
    title,
    // A capsule keeps its folder, so it returns there when it opens.
    group: sealUntil === null ? group : group || 'capsules',
    content,
    color: fields.color,
    createdAt: existing?.createdAt ?? now,
    isPinned: existing?.isPinned ?? false,
    isLocked: existing?.isLocked ?? target.locked,
    order: existing?.order ?? -now,
    status: existing?.status ?? 'active',
    imageUris: fields.imageUris,
    audio: fields.audio,
    videos: fields.videos,
    parentId: existing ? existing.parentId : target.parentId,
    // All seal fields are written together: a leftover unlockOnChallengeId without a
    // date would hide the note as a capsule still waiting for its challenge.
    isSealed: day !== null,
    unlockDate: day?.getTime(),
    // The calendar day as well, so the lock can move to local midnight after travel.
    unlockDateStr: day ? `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}` : undefined,
    unlockOnChallengeId: undefined,
    kind: diary ? 'diary' : existing?.kind,
    mood: diary ? fields.mood ?? undefined : existing?.mood,
    stickers: diary && fields.stickers.length ? fields.stickers : undefined,
    entryDate: diary ? fields.entryDate ?? existing?.entryDate ?? now : existing?.entryDate,
  };
}
