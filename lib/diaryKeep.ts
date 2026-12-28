/** What the diary keeps right from its pages, without the writing page. */
import type { Note } from '../store/useAppStore';
import { entryDateOf } from './diaryDate';
import { emptyFields, fieldsOf } from './noteFields';
import { deleteNotesForever } from './noteFiles';
import { saveNote } from './noteSave';
import { DEFAULT_COLOR } from './palette';

/** A mood given on a day's page is an entry of its own until words are added to it. */
export function keepMood(day: number, mood: string | null, entry: Note | null) {
  if (entry && !mood && !entry.stickers?.length) { deleteNotesForever([entry.id]); return; }
  const target = { id: entry?.id ?? Date.now().toString(), diary: true, locked: false };
  saveNote(target, { ...(entry ? fieldsOf(entry) : emptyFields(DEFAULT_COLOR)), mood, entryDate: entry ? entryDateOf(entry) : day });
}

/** A line written on Today is an entry of its own, about that day. */
export function keepLine(day: number, text: string) {
  saveNote({ id: Date.now().toString(), diary: true, locked: false }, { ...emptyFields(DEFAULT_COLOR), content: text, entryDate: day });
}
