/**
 * The face of a note's card: date, folder and icons, title, two lines of text. Swipes, taps and
 * search belong to the Notes tab. The note's colour is a short straight pill beside the first
 * line, never on the card's edge, where it would bend around the corners.
 */
import React from 'react';
import { View, useWindowDimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { CalendarSystem, Note } from '../../store/useAppStore';
import { Text } from '../../lib/typography';
import { tintOver } from '../../lib/color';
import { IS_RTL, num, tr } from '../../lib/i18n';
import { lineDirectionText, stripAllMarkdown, stripInlineMarkdown } from '../../lib/notesRichText';
import { isRtl, textAlignFor } from '../../lib/rtl';
import { groupLabel, hexToRgba, shortDate, type Theme } from './shared';
import { pageLabel } from './PageTabs';
import { PinIcon } from './PinIcon';

/** The card has no outline, so its fill alone sets it apart. On dark grounds that is a step closer to the page than other surfaces. */
export const cardFill = (theme: Theme) => (theme.surface === '#FFFFFF' ? theme.surface : tintOver(theme.bg, theme.surface, 0.8));

/** Text that runs `rtl`, on its own side. */
const sideOf = (rtl: boolean) => ({ textAlign: textAlignFor(rtl), writingDirection: rtl ? 'rtl' as const : 'ltr' as const });

const PILL = 18;

/** The note's colour, in the margin beside a line of `lineHeight`, on the side that line starts from. Grows with the phone's font size, as the line does. */
export function ColorPill({ color, lineHeight, rtl }: { color: string; lineHeight: number; rtl: boolean }) {
  const { fontScale } = useWindowDimensions();
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: Math.round(((lineHeight - PILL) / 2) * fontScale), [rtl === IS_RTL ? 'left' : 'right']: -13, width: 4, height: Math.round(PILL * fontScale), borderRadius: 2, backgroundColor: color }} />
  );
}

/** About as many letters as fit on one line of the preview at 390 px. */
const LINE = 50;

type Props = {
  note: Note;
  /** The page of this note where the search found its words. */
  hit?: Note;
  pageCount: number; theme: Theme; calSystem: CalendarSystem;
  /** Draws the title with the searched words marked; absent when nothing is searched. */
  mark?: (text: string, style: object) => React.ReactNode;
};

export function NoteCardFace({ note, hit, pageCount, theme, calSystem, mark }: Props) {
  const fill = cardFill(theme);
  // Solid, not see-through: the pin's fill and stroke overlap.
  const quiet = tintOver(fill, theme.textMain, 0.6);
  const icon = { size: 13, color: tintOver(fill, theme.textMain, 0.42) };

  // Directions are read from the text without its markdown: the `h` in `==hello== چیزی` must not make the line LTR.
  const title = stripInlineMarkdown(note.title || '');
  const titleStyle = { color: theme.textMain, fontSize: 18, lineHeight: 28, fontWeight: '700' as const, ...sideOf(isRtl(title)) };

  // Two lines in all. A paragraph longer than a line has both to itself; two short ones get a line each, in their own direction.
  const lines = stripAllMarkdown(note.content || '').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 2).filter((_, i, all) => i === 0 || all[0].length <= LINE);
  const sides = lines.map((l) => isRtl(lineDirectionText(l)));
  const preview = lines.length === 2 && sides[0] === sides[1] ? [lines.join('\n')] : lines;
  const bodyStyle = title
    ? { color: quiet, fontSize: 14, lineHeight: 23, fontWeight: '400' as const }
    : { color: hexToRgba(theme.textMain, 0.86), fontSize: 15, lineHeight: 26, fontWeight: '400' as const };

  return (
    <View style={{ backgroundColor: fill, borderRadius: 16, paddingVertical: 18, paddingHorizontal: 24 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 20, marginBottom: 6 }}>
        {/* A note with neither title nor words (only a photo, say) has its colour beside the date. */}
        {!title && !preview.length ? <ColorPill color={note.color} lineHeight={20} rtl={IS_RTL} /> : null}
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

      {title ? (
        <View>
          <ColorPill color={note.color} lineHeight={28} rtl={isRtl(title)} />
          {mark ? mark(title, titleStyle) : <Text numberOfLines={1} style={titleStyle}>{title}</Text>}
        </View>
      ) : null}
      {preview.map((text, i) => (
        <View key={i} style={i === 0 && title ? { marginTop: 3 } : null}>
          {!title && i === 0 ? <ColorPill color={note.color} lineHeight={26} rtl={sides[0]} /> : null}
          <Text numberOfLines={preview.length === 1 ? 2 : 1} style={[bodyStyle, sideOf(sides[i])]}>{text}</Text>
        </View>
      ))}

      {/* The search found its words in a page of this note; a tap opens that page. */}
      {hit ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
          <Feather name="layers" size={12} color={theme.textMain} />
          <Text numberOfLines={1} style={{ flex: 1, color: theme.textMain, fontSize: 13, fontWeight: '700' }}>{pageLabel(hit)}</Text>
        </View>
      ) : null}
    </View>
  );
}
