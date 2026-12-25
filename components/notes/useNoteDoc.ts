/**
 * The words and attachments of the page being written, with undo / redo and the
 * cursor. Toolbar edits, list continuation and undo place the cursor themselves.
 * Selections are offsets in the whole content; NoteBody maps them to its inputs.
 */
import { useEffect, useRef, useState } from 'react';
import { changeEnd, record, redo, startHistory, typingGroup, undo, type History } from '../../lib/editorHistory';
import { continueList, joinBack, startBlock, toggleCheck, type Selection, type TextEdit } from '../../lib/markdownEdit';
import type { NoteFields } from '../../lib/noteFields';
import { moveMedia, openBody, placeMedia, removeMedia, splitBody, unplacedMedia, type BodyBlock, type Media, type WordsBlock } from '../../lib/noteMedia';
import type { AudioMemo, VideoClip } from '../../store/useAppStore';

export type NoteDoc = Pick<NoteFields, 'title' | 'content' | 'imageUris' | 'audio' | 'videos'>;
type NewMedia = { imageUris?: string[]; audio?: AudioMemo[]; videos?: VideoClip[] };

const isWords = (block: BodyBlock): block is WordsBlock => block.kind !== 'media';
const shapeOf = (page: NoteDoc): string => splitBody(page.content, page).map((b) => b.kind).join();
const fileOf = (media: Media): string => (media.kind === 'photo' ? media.uri : media.kind === 'voice' ? media.memo.uri : media.clip.uri);

/** The selection inside one stretch of text. One that would touch a photo's line moves to the text after it. */
function cursorInText({ start, end }: Selection, page: NoteDoc): Selection {
  const texts = splitBody(page.content, page).filter(isWords);
  if (texts.some((b) => start >= b.start && end <= b.start + b.text.length)) return { start, end };
  const at = (texts.find((b) => b.start + b.text.length >= end) ?? texts[texts.length - 1]).start;
  return { start: at, end: at };
}

export function useNoteDoc(initial: () => NoteDoc) {
  const opened = (page: NoteDoc) => startHistory<NoteDoc>({ ...page, content: openBody(page.content, page) });
  const [history, setHistory] = useState(() => opened(initial()));
  const doc = history.present;
  const blocks = splitBody(doc.content, doc);
  const [selection, setSelection] = useState<Selection>({ start: doc.content.length, end: doc.content.length });

  // The input owns its cursor. This is set for the one render that moves it.
  // `focus` opens the keyboard there: after adding media, or a tap on the empty page.
  const [placed, setPlaced] = useState<(Selection & { focus: boolean }) | undefined>();
  useEffect(() => { if (placed) setPlaced(undefined); }, [placed]);
  const placeCursor = (next: Selection, page: NoteDoc, focus = false) => {
    const inText = cursorInText(next, page);
    setSelection(inText);
    setPlaced({ ...inText, focus });
  };

  /** `group` joins quick changes of one kind into one undo step; see lib/editorHistory. */
  const change = (patch: Partial<NoteDoc> | ((doc: NoteDoc) => Partial<NoteDoc>), group: string | null = null) => {
    const now = Date.now();
    setHistory((h) => record(h, { ...h.present, ...(typeof patch === 'function' ? patch(h.present) : patch) }, group, now));
  };

  const travel = (to: History<NoteDoc>) => {
    if (to === history) return;
    setHistory(to);
    if (to.present.content !== doc.content) {
      const at = changeEnd(doc.content, to.present.content);
      placeCursor({ start: at, end: at }, to.present);
    }
  };

  const applyEdit = ({ text, selection: next }: TextEdit) => {
    if (text !== doc.content) change({ content: text });
    placeCursor(next, { ...doc, content: text });
  };

  // Key presses arrive before the text changes, so this is where Enter was pressed.
  const enterAt = useRef<number | null>(null);
  /** `text` is the whole content after typing, `cursor` where the typing ended. */
  const typeContent = (text: string, cursor: number) => {
    const at = enterAt.current;
    enterAt.current = null;
    if (text === doc.content) return;
    const spaced = text.length === doc.content.length + 1 && text[cursor - 1] === ' ';
    const formatted = at !== null ? continueList(doc.content, text, at) : spaced ? startBlock(text, cursor) : null;
    if (formatted) { applyEdit(formatted); return; }
    change({ content: text }, typingGroup('content', doc.content, text));
    // A new or lost checklist item moves the words to another input; the cursor goes along.
    if (shapeOf(doc) !== shapeOf({ ...doc, content: text })) placeCursor({ start: cursor, end: cursor }, { ...doc, content: text });
    // Some keyboards report the cursor late, and Enter needs it right away.
    else setSelection({ start: cursor, end: cursor });
  };

  /** Enter in a checklist item, which its input does not type itself. A selection is replaced, as Enter does. */
  const breakItem = () => {
    const { start, end } = selection;
    const before = doc.content.slice(0, start) + doc.content.slice(end);
    const next = continueList(before, `${before.slice(0, start)}\n${before.slice(start)}`, start);
    if (next) applyEdit(next);
  };

  /** Backspace, when it has nothing left to take in this block. */
  const backspace = (index: number) => {
    const block = blocks[index];
    if (block.kind === 'media' || selection.start !== block.start || selection.end !== block.start) return;
    if (block.kind === 'text' && blocks[index - 1]?.kind !== 'check') return;
    const joined = joinBack(doc.content, block.start);
    if (joined) applyEdit(joined);
  };

  /** The page with new media at the cursor. Also used to save a memo that is still being recorded. */
  const withMedia = (page: NoteDoc, added: NewMedia) => {
    const next = {
      ...page,
      imageUris: [...page.imageUris, ...(added.imageUris ?? [])],
      audio: [...page.audio, ...(added.audio ?? [])],
      videos: [...page.videos, ...(added.videos ?? [])],
    };
    const known = new Set(unplacedMedia('', page).map(fileOf));
    const media = unplacedMedia('', next).filter((m) => !known.has(fileOf(m)));
    const placed = placeMedia(page.content, media, selection.end, next);
    return { doc: { ...next, content: placed.content }, cursor: placed.cursor };
  };

  // The picker and the recorder answer later: they must see the page as it is then.
  const live = useRef({ doc, withMedia });
  useEffect(() => { live.current = { doc, withMedia }; });
  const addMedia = (added: NewMedia) => {
    const next = live.current.withMedia(live.current.doc, added);
    change(next.doc);
    placeCursor({ start: next.cursor, end: next.cursor }, next.doc, true);
  };

  return {
    doc,
    blocks,
    selection,
    placed,
    setSelection,
    pressKey: (key: string, at: Selection) => { enterAt.current = key === 'Enter' && at.start === at.end ? at.start : null; },
    typeContent,
    breakItem,
    backspace,
    toggleCheck: (block: WordsBlock) => change({ content: toggleCheck(doc.content, block.start) }),
    /** Put other words on the page, with nothing to undo. */
    load: (page: NoteDoc) => setHistory(opened(page)),
    /** Go on writing at a place in the content. */
    focusAt: (offset: number) => placeCursor({ start: offset, end: offset }, doc, true),
    /** Go on writing after the last word. */
    focusEnd: () => placeCursor({ start: doc.content.length, end: doc.content.length }, doc, true),
    change,
    setTitle: (title: string) => { if (title !== doc.title) change({ title }, typingGroup('title', doc.title, title)); },
    edit: (edit: (text: string, selection: Selection) => TextEdit) => applyEdit(edit(doc.content, cursorInText(selection, doc))),
    undo: () => travel(undo(history)),
    redo: () => travel(redo(history)),
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    addMedia,
    /** The current page with a last memo, for saving. */
    docWith: (memo: AudioMemo | null): NoteDoc => (memo ? live.current.withMedia(live.current.doc, { audio: [memo] }).doc : live.current.doc),
    moveMedia: (name: string, direction: 'up' | 'down') => change({ content: moveMedia(doc.content, name, direction, doc) }),
    /** Give an attachment from below the text a place at its end. */
    placeAtEnd: (media: Media) => change({ content: placeMedia(doc.content, [media], doc.content.length, doc).content }),
    removeMedia: (name: string) => change((page) => {
      const next = removeMedia(page, name);
      return { ...next, content: openBody(next.content, next) };
    }),
    renameMemo: (id: string, name: string) => change((page) => ({ audio: page.audio.map((memo) => (memo.id === id ? { ...memo, name } : memo)) }), `name:${id}`),
  };
}

export type NotePage = ReturnType<typeof useNoteDoc>;
