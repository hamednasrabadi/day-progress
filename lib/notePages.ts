/**
 * Pages inside a note. A page is a note with a `parentId`, one level deep. It never
 * shows up on its own: the lists show the note, and its lock, folder and place in the
 * archive or trash count for its pages too. A page whose note is gone (a backup that
 * left it out) is an ordinary note again. Pure, so scripts/verify-notes.mjs can load
 * it from plain Node.
 */
import type { Note } from '../store/useAppStore';

type Page = Pick<Note, 'id' | 'parentId' | 'status' | 'createdAt'>;

/** The note a page belongs to, or the note itself. */
export function rootOf<T extends Page>(notes: T[], note: T): T {
  return (note.parentId && notes.find((n) => n.id === note.parentId)) || note;
}

/** Notes that stand on their own. */
export function withoutPages<T extends Page>(notes: T[]): T[] {
  const ids = new Set(notes.map((n) => n.id));
  return notes.filter((n) => !n.parentId || !ids.has(n.parentId));
}

/** The pages of every note, oldest first, without the ones in the trash. */
export function pagesByNote<T extends Page>(notes: T[]): Map<string, T[]> {
  const pages = new Map<string, T[]>();
  for (const n of [...notes].sort((a, b) => a.createdAt - b.createdAt)) {
    if (!n.parentId || n.status === 'trash') continue;
    pages.set(n.parentId, [...(pages.get(n.parentId) ?? []), n]);
  }
  return pages;
}

/** `ids` and every page of theirs, trashed ones included: what goes when they are deleted for good. */
export function withPages(notes: Page[], ids: string[]): string[] {
  return [...ids, ...notes.filter((n) => n.parentId && ids.includes(n.parentId) && !ids.includes(n.id)).map((n) => n.id)];
}
