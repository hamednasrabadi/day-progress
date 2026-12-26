/**
 * PROTOTYPE, not for master: three ways to list the notes without cards. Hamed picks one.
 * Chosen with `globalThis.__list = 'A' | 'B' | 'C'` before the app loads; nothing set is the
 * list as it is. Swipes, search marks and capsules are not wired here.
 */
import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { CalendarSystem, Note } from '../../../store/useAppStore';
import { Text } from '../../../lib/typography';
import { IS_RTL, num } from '../../../lib/i18n';
import { SHAMSI_MONTHS, GREGORIAN_MONTHS_SHORT } from '../../../lib/i18n/dates';
import { lineDirectionText, stripAllMarkdown, stripInlineMarkdown } from '../../../lib/notesRichText';
import { isRtl, textAlignFor } from '../../../lib/rtl';
import { g2j } from '../../../lib/shamsi';
import { groupLabel, hexToRgba, shortDate, type Theme } from '../shared';
import { PinIcon } from '../PinIcon';

export type ListStyle = 'A' | 'B' | 'C';
export const listStyle = (): ListStyle | undefined => (globalThis as any).__list;

type RowProps = {
  note: Note; before?: Note; after?: Note; theme: Theme; calSystem: CalendarSystem; pageCount: number; onOpen: (note: Note) => void;
};

const linesOf = (note: Note) => stripAllMarkdown(note.content || '').split('\n').map((l) => l.trim()).filter(Boolean);
/** The note's name, or its first words when it has none. */
const nameOf = (note: Note) => stripInlineMarkdown(note.title || '') || linesOf(note)[0] || '';
/** What follows the name. */
const restOf = (note: Note) => (note.title ? linesOf(note) : linesOf(note).slice(1));
const dirOf = (text: string) => (isRtl(lineDirectionText(text)) ? 'rtl' as const : 'ltr' as const);
const partsOf = (ms: number, cal: CalendarSystem) => {
  const d = new Date(ms);
  const [y, m, day] = cal === 'shamsi' ? g2j(d.getFullYear(), d.getMonth() + 1, d.getDate()) : [d.getFullYear(), d.getMonth() + 1, d.getDate()];
  return { y, m, day, month: (cal === 'shamsi' ? SHAMSI_MONTHS : GREGORIAN_MONTHS_SHORT)[m - 1] };
};

/** A: a table of contents. A name and its day, one line each. */
function IndexRow({ note, after, theme, calSystem, onOpen }: RowProps) {
  const name = nameOf(note);
  return (
    <TouchableOpacity activeOpacity={0.5} onPress={() => onOpen(note)} style={{ minHeight: 56, paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', gap: 18, marginBottom: note.isPinned && after && !after.isPinned ? 26 : 0 }}>
      <Text numberOfLines={1} style={{ flex: 1, color: theme.textMain, fontSize: 18, lineHeight: 28, fontWeight: note.title ? '600' : '400', textAlign: 'left', writingDirection: dirOf(name) }}>{name}</Text>
      {note.isPinned ? <PinIcon size={12} color={theme.textSub} filled /> : null}
      <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '400' }}>{shortDate(note.createdAt, calSystem)}</Text>
    </TouchableOpacity>
  );
}

/** B: made for reading down. A large name, and under it one quiet line of what it says. */
function StreamRow({ note, theme, calSystem, onOpen }: RowProps) {
  const name = nameOf(note);
  const line = restOf(note)[0] ?? '';
  return (
    <TouchableOpacity activeOpacity={0.5} onPress={() => onOpen(note)} style={{ paddingHorizontal: 24, paddingBottom: 36 }}>
      <View style={{ flexDirection: 'row', alignItems: note.title ? 'center' : 'flex-start', gap: 12 }}>
        <Text numberOfLines={note.title ? 1 : 2} style={{ flex: 1, color: theme.textMain, fontSize: note.title ? 22 : 18, lineHeight: note.title ? 34 : 30, fontWeight: note.title ? '700' : '400', textAlign: 'left', writingDirection: dirOf(name) }}>{name}</Text>
        {note.isPinned ? <PinIcon size={12} color={theme.textSub} filled /> : null}
        <Text style={{ color: theme.textSub, fontSize: 13, lineHeight: 30, fontWeight: '400' }}>{shortDate(note.createdAt, calSystem)}</Text>
      </View>
      {line ? <Text numberOfLines={1} style={{ color: theme.textSub, fontSize: 15, lineHeight: 26, fontWeight: '400', marginTop: 4, textAlign: 'left', writingDirection: dirOf(line) }}>{line}</Text> : null}
    </TouchableOpacity>
  );
}

/** C's ground: the app's own, a touch warmer. Far lighter than the diary's paper. */
export const sheetOf = (dark: boolean) => (dark ? '#151412' : '#FCFAF6');
const MARGIN = 54;

/** C: one long sheet. The day stands in the margin once, and the notes of that day run beside it. */
function JournalRow({ note, before, theme, calSystem, pageCount, onOpen }: RowProps) {
  const at = partsOf(note.createdAt, calSystem);
  const prev = before && before.isPinned === note.isPinned ? partsOf(before.createdAt, calSystem) : null;
  const newMonth = !prev || prev.m !== at.m || prev.y !== at.y;
  const newDay = newMonth || prev?.day !== at.day;
  const name = nameOf(note);
  const words = restOf(note).slice(0, 3);
  const extras = [note.videos?.length ? 'video' : null, note.imageUris?.length ? 'image' : null, note.audio?.length ? 'mic' : null].filter(Boolean) as ('video' | 'image' | 'mic')[];
  const ltr = dirOf(name) === 'ltr';
  return (
    <TouchableOpacity activeOpacity={0.6} onPress={() => onOpen(note)} style={{ flexDirection: 'row', paddingHorizontal: 24, paddingBottom: 38 }}>
      <View style={{ width: MARGIN }}>
        {note.isPinned ? <View style={{ height: 32, justifyContent: 'center', alignItems: 'flex-start' }}><PinIcon size={15} color={theme.textSub} filled /></View> : null}
        {!note.isPinned && newDay ? <Text style={{ color: theme.textMain, fontSize: 25, lineHeight: 32, fontWeight: '300', textAlign: 'left' }}>{num(at.day)}</Text> : null}
        {!note.isPinned && newMonth ? <Text style={{ color: theme.textSub, fontSize: 13, lineHeight: 20, fontWeight: '400', textAlign: 'left' }}>{at.month}</Text> : null}
      </View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={3} style={{ color: theme.textMain, fontSize: note.title ? 19 : 16, lineHeight: note.title ? 32 : 29, fontWeight: note.title ? '700' : '400', textAlign: textAlignFor(!ltr), writingDirection: dirOf(name) }}>{name}</Text>
        {words.length ? (
          <Text numberOfLines={3} style={{ color: hexToRgba(theme.textMain, 0.72), fontSize: 16, lineHeight: 29, fontWeight: '400', marginTop: 2, textAlign: textAlignFor(dirOf(words[0]) === 'rtl'), writingDirection: dirOf(words[0]) }}>{words.join('\n')}</Text>
        ) : null}
        {note.group || extras.length || pageCount ? (
          <View style={{ flexDirection: 'row', justifyContent: ltr === IS_RTL ? 'flex-end' : 'flex-start', alignItems: 'center', gap: 8, marginTop: 8 }}>
            {note.group ? <><View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: note.color }} /><Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '400' }}>{groupLabel(note.group)}</Text></> : null}
            {extras.map((icon) => <Feather key={icon} name={icon} size={12} color={theme.textSub} />)}
            {pageCount ? <><Feather name="layers" size={12} color={theme.textSub} /><Text style={{ color: theme.textSub, fontSize: 12 }}>{num(pageCount)}</Text></> : null}
          </View>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

export function StyledRow(props: RowProps & { look: ListStyle }) {
  const Row = props.look === 'A' ? IndexRow : props.look === 'B' ? StreamRow : JournalRow;
  return <Row {...props} />;
}
