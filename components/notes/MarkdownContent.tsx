/**
 * MarkdownContent — the one renderer for note bodies: the reader, opened
 * capsules, old versions and diary search. Bold (**text**), highlights (==text==
 * or =={color}text==), and URLs. Block-level elements supported:
 *
 *   "# heading"   → larger weight + size
 *   "- bullet"    → bulleted list item
 *   "> quote"     → set off by a bar on the side its text starts
 *   "[ ] todo"    → checkbox, tappable when onToggleCheckbox is passed
 *   "[x] done"    → checked checkbox, struck through
 */

import React from 'react';
import { Linking, TouchableOpacity, View } from 'react-native';
import { Text } from '../../lib/typography';
import { Feather } from '@expo/vector-icons';
import { HIGHLIGHT_ALPHA, resolveHighlightColor, lineDirectionText } from '../../lib/notesRichText';
import { isRtl, rowFor, textAlignFor } from '../../lib/rtl';
import { isMediaLine } from '../../lib/noteMedia';
import { hexToRgba } from './shared';

type Theme = {
  textMain: string;
  textSub: string;
};

// `page` is the full-screen reader, `list` an entry inside a longer list.
const SIZES = {
  page: { font: 18, line: 30, heading: 24, headingLine: 30, headingTop: 8, headingBottom: 4, box: 18, boxTop: 6, checkTop: 6, bulletTop: 4, gutter: 8 },
  list: { font: 16, line: 25, heading: 20, headingLine: 31, headingTop: 6, headingBottom: 2, box: 16, boxTop: 3, checkTop: 4, bulletTop: 2, gutter: 6 },
};

// Wrap any case-insensitive match of `highlight` inside `content` with a
// search-match style. Returns an array of Text nodes — plain text segments
// alternating with highlighted segments. Used at the leaf level so search
// matches survive markdown rendering without breaking the parser.
function withSearchHighlight(content: string, highlight: string | undefined, theme: Theme, keyBase: string): React.ReactNode[] {
  if (!highlight || !content) return [<Text key={`${keyBase}-0`}>{content}</Text>];
  const q = highlight.trim().toLowerCase();
  if (!q) return [<Text key={`${keyBase}-0`}>{content}</Text>];
  const out: React.ReactNode[] = [];
  let cursor = 0;
  let k = 0;
  const lower = content.toLowerCase();
  while (cursor < content.length) {
    const idx = lower.indexOf(q, cursor);
    if (idx === -1) {
      out.push(<Text key={`${keyBase}-${k++}`}>{content.slice(cursor)}</Text>);
      break;
    }
    if (idx > cursor) out.push(<Text key={`${keyBase}-${k++}`}>{content.slice(cursor, idx)}</Text>);
    out.push(
      <Text key={`${keyBase}-${k++}`} style={{ backgroundColor: '#FACC15', color: '#000' }}>
        {content.slice(idx, idx + q.length)}
      </Text>
    );
    cursor = idx + q.length;
  }
  return out;
}

// Recursive inline parser: matches the FIRST of URL, **bold**, =={color}text==,
// ==text== and parses what is inside again, so formats combine. URLs come first,
// colored highlights before plain ones (so the {color} prefix wins).
function parseInline(content: string, accent: string, theme: Theme, highlight?: string): React.ReactNode[] {
  const pattern = /(https?:\/\/[^\s]+)|\*\*([\s\S]+?)\*\*|==\{([^}]+)\}([\s\S]+?)==|==([\s\S]+?)==/g;
  const out: React.ReactNode[] = [];
  let cursor = 0;
  let key = 0;
  let m: RegExpExecArray | null;
  while ((m = pattern.exec(content)) !== null) {
    if (m.index > cursor) {
      const plain = content.slice(cursor, m.index);
      out.push(<Text key={key++}>{withSearchHighlight(plain, highlight, theme, `mc-${key}`)}</Text>);
    }
    if (m[1]) {
      const url = m[1];
      out.push(
        <Text key={key++} style={{ color: accent, textDecorationLine: 'underline' }} onPress={() => Linking.openURL(url)}>
          {withSearchHighlight(url, highlight, theme, `mc-${key}`)}
        </Text>
      );
    } else if (m[2] !== undefined) {
      // Inner spans inherit direction from the outer line's Text.
      // Setting writingDirection per-span overrides the parent and breaks
      // mixed-content paragraphs.
      out.push(<Text key={key++} style={{ fontWeight: '900' }}>{parseInline(m[2], accent, theme, highlight)}</Text>);
    } else if (m[3] !== undefined) {
      const colorHex = resolveHighlightColor(m[3]);
      out.push(<Text key={key++} style={{ backgroundColor: hexToRgba(colorHex, HIGHLIGHT_ALPHA), color: theme.textMain }}>{parseInline(m[4], accent, theme, highlight)}</Text>);
    } else if (m[5] !== undefined) {
      const colorHex = resolveHighlightColor();
      out.push(<Text key={key++} style={{ backgroundColor: hexToRgba(colorHex, HIGHLIGHT_ALPHA), color: theme.textMain }}>{parseInline(m[5], accent, theme, highlight)}</Text>);
    }
    cursor = pattern.lastIndex;
  }
  if (cursor < content.length) {
    const tail = content.slice(cursor);
    out.push(<Text key={key++}>{withSearchHighlight(tail, highlight, theme, `mc-${key}`)}</Text>);
  }
  return out;
}

export const MarkdownContent = React.memo(function MarkdownContent({
  text, theme, accent, size = 'page', color, highlight, onToggleCheckbox, renderMediaLine,
}: {
  text: string;
  theme: Theme;
  accent: string;
  size?: keyof typeof SIZES;
  /** Body text colour; headings always use theme.textMain. */
  color?: string;
  /** Case-insensitive search text to mark inside the rendered words. */
  highlight?: string;
  /** Gets the line number of the tapped checkbox. */
  onToggleCheckbox?: (lineIndex: number) => void;
  /** Draws a line that places a photo or memo (lib/noteMedia). Without it such lines are left out. */
  renderMediaLine?: (line: string) => React.ReactNode;
}) {
  const S = SIZES[size];
  const baseColor = color || theme.textMain;

  return (
    <View>
      {text.split('\n').map((line, i, lines) => {
        if (isMediaLine(line)) {
          const media = renderMediaLine?.(line);
          return media ? <View key={i} style={{ marginVertical: 10 }}>{media}</View> : null;
        }
        // The editor keeps an empty line next to media for its cursor; here it is only a gap.
        if (!line.trim() && (isMediaLine(lines[i - 1] ?? '') || isMediaLine(lines[i + 1] ?? ''))) return null;
        const isChecked = /^\[[xX]\] /.test(line);
        const isCheckbox = isChecked || line.startsWith('[ ] ');
        const isBullet = line.startsWith('- ');
        const isHeading = line.startsWith('# ');
        const isQuote = line.startsWith('> ');
        // Judged on the words, not on markers or a highlight's colour name.
        const isLineRtl = isRtl(lineDirectionText(line));
        const parsed = parseInline(line.slice(isCheckbox ? 4 : isBullet || isHeading || isQuote ? 2 : 0), accent, theme, highlight);
        // Direction is set ONCE, on the line's outer Text. Inner spans inherit it;
        // setting it per span breaks mixed-language lines.
        const baseStyle = {
          fontSize: S.font,
          fontWeight: '500' as const,
          color: baseColor,
          lineHeight: S.line,
          textAlign: textAlignFor(isLineRtl),
          writingDirection: (isLineRtl ? 'rtl' : 'ltr') as 'ltr' | 'rtl',
        };

        if (isHeading) {
          return <Text key={i} style={[baseStyle, { fontSize: S.heading, fontWeight: '900', lineHeight: S.headingLine, color: theme.textMain, marginTop: size === 'list' && i === 0 ? 0 : S.headingTop, marginBottom: S.headingBottom }]}>{parsed}</Text>;
        }
        if (isCheckbox) {
          const box = <Feather name={isChecked ? 'check-square' : 'square'} size={S.box} color={isChecked ? accent : theme.textSub} style={{ marginTop: S.boxTop, marginHorizontal: S.gutter, opacity: isChecked ? 1 : 0.6 }} />;
          return (
            <View key={i} style={{ flexDirection: rowFor(isLineRtl), alignItems: 'flex-start', marginTop: S.checkTop }}>
              {onToggleCheckbox ? <TouchableOpacity onPress={() => onToggleCheckbox(i)} hitSlop={10}>{box}</TouchableOpacity> : box}
              <Text style={[baseStyle, { flex: 1, color: isChecked ? theme.textSub : baseColor, textDecorationLine: isChecked ? 'line-through' : 'none' }]}>{parsed}</Text>
            </View>
          );
        }
        if (isBullet) {
          return (
            <View key={i} style={{ flexDirection: rowFor(isLineRtl), alignItems: 'flex-start', marginTop: S.bulletTop }}>
              <Text style={[baseStyle, { marginHorizontal: S.gutter, fontWeight: '900' }]}>•</Text>
              <Text style={[baseStyle, { flex: 1 }]}>{parsed}</Text>
            </View>
          );
        }
        if (isQuote) {
          // No margin between lines, so the bars of a longer quote join up.
          return (
            <View key={i} style={{ flexDirection: rowFor(isLineRtl), gap: 14, paddingVertical: 2 }}>
              <View style={{ width: 3, marginVertical: -2, backgroundColor: accent, opacity: 0.6 }} />
              <Text style={[baseStyle, { flex: 1, color: theme.textSub }]}>{parsed}</Text>
            </View>
          );
        }
        return <Text key={i} style={baseStyle}>{parsed}</Text>;
      })}
    </View>
  );
});
