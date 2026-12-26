/**
 * PROTOTYPE, not for master: the note card as it is, calmer. Same places for everything, same
 * swipes, long press and search marks (NoteCard still owns those); only the face is drawn here.
 * Chosen with `globalThis.__card = 'refined'` before the app loads; nothing set is today's card.
 */
import React from 'react';
import { View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { CalendarSystem, Note } from '../../../store/useAppStore';
import { Text } from '../../../lib/typography';
import { tintOver } from '../../../lib/color';
import { num, tr } from '../../../lib/i18n';
import { lineDirectionText, stripAllMarkdown, stripInlineMarkdown } from '../../../lib/notesRichText';
import { isRtl, textAlignFor } from '../../../lib/rtl';
import { groupLabel, hexToRgba, shortDate, type Theme } from '../shared';
import { pageLabel } from '../PageTabs';
import { PinIcon } from '../PinIcon';

export const refined = (): boolean => (globalThis as any).__card === 'refined';

/** Without an outline the fill alone makes the card. On dark grounds it sits a step closer to the page than today. */
const fillOf = (theme: Theme) => (theme.surface === '#FFFFFF' ? theme.surface : tintOver(theme.bg, theme.surface, 0.8));

/** About as many letters as fit on one line of the preview at 390 px. */
const LINE = 50;

const sideOf = (rtl: boolean) => ({ textAlign: textAlignFor(rtl), writingDirection: rtl ? 'rtl' as const : 'ltr' as const });

type Props = {
  note: Note; hit?: Note; pageCount: number; theme: Theme; calSystem: CalendarSystem;
  /** Draws the title with the searched words marked; absent when nothing is searched. */
  mark?: (text: string, style: object) => React.ReactNode;
};

export function RefinedCard({ note, hit, pageCount, theme, calSystem, mark }: Props) {
  const fill = fillOf(theme);
  // Solid, not see-through: the pin's fill and stroke overlap.
  const quiet = tintOver(fill, theme.textMain, 0.6);
  const icon = { size: 13, color: tintOver(fill, theme.textMain, 0.42) };
  const title = stripInlineMarkdown(note.title || '');
  const titleStyle = { color: theme.textMain, fontSize: 18, lineHeight: 28, fontWeight: '700' as const, ...sideOf(isRtl(title)) };

  // Two lines in all. A paragraph longer than a line has both to itself; two short ones get a line each.
  const lines = stripAllMarkdown(note.content || '').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 2).filter((_, i, all) => i === 0 || all[0].length <= LINE);
  const sides = lines.map((l) => isRtl(lineDirectionText(l)));
  const preview = lines.length === 2 && sides[0] === sides[1] ? [lines.join('\n')] : lines;
  const bodyStyle = title
    ? { color: quiet, fontSize: 14, lineHeight: 23, fontWeight: '400' as const }
    : { color: hexToRgba(theme.textMain, 0.86), fontSize: 15, lineHeight: 25, fontWeight: '400' as const };

  return (
    <View style={{ backgroundColor: fill, borderRadius: 16, paddingVertical: 18, paddingLeft: 24, paddingRight: 20 }}>
      <View style={{ position: 'absolute', left: 9, top: 20, bottom: 20, width: 3, borderRadius: 2, backgroundColor: note.color }} />

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 20, marginBottom: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', flex: 1, paddingRight: 8 }}>
          <Text style={{ fontSize: 11, fontWeight: '500', color: quiet }}>
            {shortDate(note.createdAt, calSystem)}{note.updatedAt ? ` ${tr('• Edited')}` : ''}
          </Text>
          {note.group ? (
            <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 7, backgroundColor: hexToRgba(theme.textMain, 0.045) }}>
              <Text style={{ fontSize: 11, fontWeight: '500', color: quiet, textTransform: 'capitalize' }}>{groupLabel(note.group)}</Text>
            </View>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {pageCount > 0 && (
            <View accessible accessibilityLabel={tr('{count} pages', { count: pageCount })} style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
              <Feather name="layers" {...icon} />
              <Text style={{ color: quiet, fontSize: 11, fontWeight: '500' }}>{num(pageCount)}</Text>
            </View>
          )}
          {note.videos?.length ? <Feather name="video" {...icon} /> : null}
          {note.imageUris?.length ? <Feather name="image" {...icon} /> : null}
          {note.audio?.length ? <Feather name="mic" {...icon} /> : null}
          {note.isPinned ? <PinIcon size={13} color={quiet} filled /> : null}
        </View>
      </View>

      {title ? (mark ? mark(title, titleStyle) : <Text numberOfLines={1} style={titleStyle}>{title}</Text>) : null}
      {preview.map((text, i) => (
        <Text key={i} numberOfLines={preview.length === 1 ? 2 : 1} style={[bodyStyle, sideOf(sides[i]), i === 0 && title ? { marginTop: 3 } : null]}>{text}</Text>
      ))}

      {hit ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
          <Feather name="layers" size={12} color={theme.textMain} />
          <Text numberOfLines={1} style={{ flex: 1, color: theme.textMain, fontSize: 13, fontWeight: '700' }}>{pageLabel(hit)}</Text>
        </View>
      ) : null}
    </View>
  );
}
