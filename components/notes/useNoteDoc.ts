/**
 * The words and attachments of the page being written, with undo / redo and the
 * cursor. Toolbar edits, list continuation and undo place the cursor themselves.
 */
import { useEffect, useRef, useState } from 'react';
import type { NativeSyntheticEvent, TextInputKeyPressEventData, TextInputSelectionChangeEventData } from 'react-native';
import { changeEnd, record, redo, startHistory, typingGroup, undo, type History } from '../../lib/editorHistory';
import { continueList, type Selection, type TextEdit } from '../../lib/markdownEdit';
import type { NoteFields } from '../../lib/noteFields';

export type NoteDoc = Pick<NoteFields, 'title' | 'content' | 'imageUris' | 'audio'>;

export function useNoteDoc(initial: () => NoteDoc) {
  const [history, setHistory] = useState<History<NoteDoc>>(() => startHistory(initial()));
  const doc = history.present;
  const [selection, setSelection] = useState<Selection>({ start: 0, end: 0 });

  // The input owns its cursor. This is set for the one render that moves it.
  const [placed, setPlaced] = useState<Selection | undefined>();
  useEffect(() => { if (placed) setPlaced(undefined); }, [placed]);
  const placeCursor = (next: Selection) => { setSelection(next); setPlaced(next); };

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
      placeCursor({ start: at, end: at });
    }
  };

  const applyEdit = ({ text, selection: next }: TextEdit) => {
    if (text !== doc.content) change({ content: text });
    placeCursor(next);
  };

  // Key presses arrive before the text changes, so this is where Enter was pressed.
  const enterAt = useRef<number | null>(null);
  const typeContent = (text: string) => {
    const at = enterAt.current;
    enterAt.current = null;
    if (text === doc.content) return;
    const continued = at === null ? null : continueList(doc.content, text, at);
    if (continued) { applyEdit(continued); return; }
    change({ content: text }, typingGroup('content', doc.content, text));
    // Some keyboards report the cursor late, and Enter needs it right away.
    const typedTo = changeEnd(doc.content, text);
    setSelection({ start: typedTo, end: typedTo });
  };

  return {
    doc,
    change,
    setTitle: (title: string) => { if (title !== doc.title) change({ title }, typingGroup('title', doc.title, title)); },
    edit: (edit: (text: string, selection: Selection) => TextEdit) => applyEdit(edit(doc.content, selection)),
    undo: () => travel(undo(history)),
    redo: () => travel(redo(history)),
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    contentInput: {
      value: doc.content,
      onChangeText: typeContent,
      selection: placed,
      onSelectionChange: (e: NativeSyntheticEvent<TextInputSelectionChangeEventData>) => setSelection(e.nativeEvent.selection),
      onKeyPress: (e: NativeSyntheticEvent<TextInputKeyPressEventData>) => { enterAt.current = e.nativeEvent.key === 'Enter' && selection.start === selection.end ? selection.start : null; },
    },
  };
}
