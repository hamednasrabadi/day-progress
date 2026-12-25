/**
 * Shared inline-markdown helpers for the Notes tab.
 *
 * Extracted out of notes.tsx so DiaryView (and any future view that needs to
 * render note bodies) can apply the same formatting rules — bold, highlights
 * (with optional named or hex colors), and URLs.
 *
 * The reader (components/notes/MarkdownContent) draws whole lines from this; the
 * editor (components/notes/LiveInput) styles the same words while they are typed.
 */

/**
 * Inline formats, in the order they win: URL, **bold**, =={color}text==, ==text==.
 * What is inside is parsed again, so they combine. Use it with matchAll.
 */
export const INLINE = /(https?:\/\/[^\s]+)|\*\*([\s\S]+?)\*\*|==\{([^}]+)\}([\s\S]+?)==|==([\s\S]+?)==/g;

export const HIGHLIGHT_COLORS: Record<string, string> = {
  yellow: '#FACC15',
  green:  '#4ADE80',
  blue:   '#60A5FA',
  pink:   '#F472B6',
  orange: '#FB923C',
  purple: '#A78BFA',
};
export const HIGHLIGHT_ALPHA = 0.32;
export const DEFAULT_HIGHLIGHT_COLOR = 'yellow';
export const HIGHLIGHT_NAMES = Object.keys(HIGHLIGHT_COLORS);

export function resolveHighlightColor(name?: string): string {
  if (!name) return HIGHLIGHT_COLORS[DEFAULT_HIGHLIGHT_COLOR];
  const trimmed = name.trim().toLowerCase();
  if (HIGHLIGHT_COLORS[trimmed]) return HIGHLIGHT_COLORS[trimmed];
  if (/^#?[0-9a-f]{6}$/i.test(trimmed)) return trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  return HIGHLIGHT_COLORS[DEFAULT_HIGHLIGHT_COLOR];
}

/**
 * Strip inline-markdown markers, leaving the visible text only. Used for
 * preview surfaces (note cards, search hits, storage rows) where rendering
 * styled spans inside truncated text doesn't pay off — `**bold**` reading as
 * literal asterisks in the preview is worse than just showing "bold" plain.
 *
 * Block-level markers (`# `, `- `, `[ ] `) are kept — those are line prefixes
 * the user reads as part of their note's structure (a heading still LOOKS
 * like a heading even in plain preview text), and stripping them would
 * change line meaning.
 */
export function stripInlineMarkdown(text: string): string {
  if (!text) return text;
  return text
    // Colored highlight: `=={color}content==` → content
    .replace(/==\{[^}]+\}([\s\S]+?)==/g, '$1')
    // Default highlight: `==content==` → content
    .replace(/==([\s\S]+?)==/g, '$1')
    // Bold: `**content**` → content
    .replace(/\*\*([\s\S]+?)\*\*/g, '$1');
}

/**
 * Strip ALL markdown — inline AND block-level line prefixes. Used for the
 * tightest preview surfaces (note cards, diary entry preview lines) where
 * the user wanted a clean reading view, not a raw-syntax dump. The
 * checkbox prefix becomes "✓ " for checked and "○ " for unchecked so the
 * preview still hints at what the line is structurally.
 */
export function stripAllMarkdown(text: string): string {
  if (!text) return text;
  return stripInlineMarkdown(text)
    .split('\n')
    // Lines that place a photo or memo (lib/noteMedia) have no words.
    .filter(line => !/^!\[(?:photo|voice|video)\]\([^()\s]+\)$/.test(line))
    .map(line => {
      if (line.startsWith('# ')) return line.slice(2);
      if (line.startsWith('- ') || line.startsWith('> ')) return line.slice(2);
      if (line.startsWith('[x] ') || line.startsWith('[X] ')) return `✓ ${line.slice(4)}`;
      if (line.startsWith('[ ] ')) return `○ ${line.slice(4)}`;
      return line;
    })
    .join('\n');
}

/**
 * Direction detection helper — reduces a line to the text whose first strong
 * character should decide its direction, so callers can run isRtl on the
 * content rather than on markup.
 *
 * 1) Strips a leading list/checkbox/heading marker ("[ ] ", "[x] ", "[X] ",
 *    "- ", "# ", "> "). CRITICAL for checked items: the "x" in "[x]" is a strong LTR
 *    character, so without this a checked Persian line ("[x] سلام") resolves
 *    LTR while its unchecked form ("[ ] سلام") resolves RTL — the item flips
 *    alignment the instant you tick it. The renderers slice these same markers
 *    off for display, so direction must be judged on the content, not the box.
 * 2) Strips the `{color}` spec inside highlights so a line whose highlight uses
 *    an English color name ("=={pink}سلام!==" → "==سلام!==") isn't pulled LTR
 *    by that color word; the highlighted content itself stays visible to isRtl.
 *
 * Bare "==" highlight markers and bold/italic markers are direction-neutral and
 * kept.
 */
export function lineDirectionText(line: string): string {
  return line
    .replace(/^(\[[ xX]\] |- |# |> )/, '')
    .replace(/==\{[^}]+\}/g, '==');
}

/** A run of the raw text and how the editor draws it. `mark`: the format's own signs, kept but faint. */
export type LiveSpan = { text: string; mark?: true; line?: 'heading' | 'quote'; lead?: true; bold?: true; link?: true; highlight?: string };

function liveInline(text: string, style: Omit<LiveSpan, 'text'>, out: LiveSpan[]): void {
  let at = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > at) out.push({ ...style, text: text.slice(at, m.index) });
    at = m.index + m[0].length;
    if (m[1]) { out.push({ ...style, link: true, text: m[1] }); continue; }
    const words = m[2] ?? m[4] ?? m[5];
    const inner = m[2] !== undefined ? { ...style, bold: true as const } : { ...style, highlight: resolveHighlightColor(m[3]) };
    const open = m[2] !== undefined ? '**' : m[3] !== undefined ? `=={${m[3]}}` : '==';
    out.push({ ...style, mark: true, text: open });
    liveInline(words, inner, out);
    out.push({ ...style, mark: true, text: open === '**' ? '**' : '==' });
  }
  if (at < text.length) out.push({ ...style, text: text.slice(at) });
}

/**
 * The styling of text being written. The spans joined together are exactly `text`:
 * an input can only style what is there, so signs are made faint, never dropped.
 */
export function liveSpans(text: string): LiveSpan[] {
  const out: LiveSpan[] = [];
  text.split('\n').forEach((line, i) => {
    if (i > 0) out.push({ text: '\n' });
    if (line.startsWith('# ')) {
      out.push({ line: 'heading', mark: true, text: '# ' });
      liveInline(line.slice(2), { line: 'heading' }, out);
    } else if (line.startsWith('- ') || line.startsWith('> ')) {
      const quote = line.startsWith('> ');
      out.push({ lead: true, text: line.slice(0, 2) });
      liveInline(line.slice(2), quote ? { line: 'quote' } : {}, out);
    } else {
      liveInline(line, {}, out);
    }
  });
  // Plain neighbours become one run, so a long plain note stays a handful of spans.
  return out.reduce<LiveSpan[]>((runs, span) => {
    const last = runs[runs.length - 1];
    if (last && Object.keys(last).length === 1 && Object.keys(span).length === 1) last.text += span.text;
    else runs.push({ ...span });
    return runs;
  }, []);
}

// ─── A tap on the read page ───
// Writing starts at the word that was tapped. The page tells which line it was and how it
// was drawn; letters are not measured one by one, so the place is a close guess, moved to
// the nearest edge of a word.

/** One row of a drawn line: a long line wraps into several. From onTextLayout. */
export type DrawnRow = { text: string; x: number; y: number; width: number; height: number };

const CHECK = /^\[[ xX]\] /;

// How wide letters are against a middling one, read from Dawn Sans; the system fonts are close
// enough. A Persian letter that goes on into the next is often much narrower than the last
// one of a word: [letters, going on or always, last].
const WIDTHS: [string, number, number?][] = [
  ['\u200c\u200d', 0], [' .,:;!\'|،؛', 0.45], ['iIjl', 0.47], ['rft1۱', 0.7], ['mwMW', 1.47],
  ['اآأإ', 0.52], ['رزژ', 0.65], ['و', 0.9], ['بپتث', 0.52, 1.62], ['ن', 0.52, 1.22], ['یيئ', 0.54, 1.25], ['ل', 0.54, 1.28],
  ['فقکكگ', 0.9, 1.6], ['جچحخ', 1.25], ['طظ', 1.3], ['سش', 1.47, 2.2], ['صض', 1.53, 2.24],
];
const WIDTH = new Map(WIDTHS.flatMap(([letters, on, last = on]) => [...letters].map((letter) => [letter, { on, last }] as const)));

/** The width before each letter of `text`, and the whole of it at the end. */
function widthsBefore(text: string): number[] {
  const sums = [0];
  for (let i = 0; i < text.length; i++) {
    const { on, last } = WIDTH.get(text[i]) ?? { on: 1, last: 1 };
    sums.push(sums[i] + (/[\u0621-\u06d3]/.test(text[i + 1] ?? '') ? on : last));
  }
  return sums;
}

/** How many drawn letters come before the point (x, y) inside the text. */
function lettersBefore(rows: DrawnRow[], x: number, y: number, rtl: boolean): number {
  let before = 0;
  let row = rows[0];
  for (const next of rows.slice(1)) {
    if (y < next.y) break;
    before += row.text.length;
    row = next;
  }
  const words = row.text.trimEnd();
  const along = row.width > 0 ? Math.min(1, Math.max(0, (x - row.x) / row.width)) : 1;
  const widths = widthsBefore(words);
  const guess = (rtl ? 1 - along : along) * widths[words.length];
  const edges = [0, words.length, ...[...words.matchAll(/\s+/g)].flatMap((gap) => [gap.index, gap.index + gap[0].length])];
  return before + edges.reduce((best, edge) => (Math.abs(widths[edge] - guess) < Math.abs(widths[best] - guess) ? edge : best));
}

/** The same place in the raw line, whose signs the read page does not show. */
function rawPlace(line: string, letters: number): number {
  let at = CHECK.exec(line)?.[0].length ?? 0;
  let left = letters;
  for (const span of liveSpans(line.slice(at))) {
    if (!span.mark && !span.lead) {
      if (left <= span.text.length) return at + left;
      left -= span.text.length;
    }
    at += span.text.length;
  }
  return line.length;
}

/** The offset in `content` of a tap on its line `index`. Without rows (not drawn yet) it is the end of that line. */
export function tapOffset(content: string, index: number, tap: { x: number; y: number; rtl: boolean; rows?: DrawnRow[] }): number {
  const lines = content.split('\n');
  const start = lines.slice(0, index).reduce((sum, line) => sum + line.length + 1, 0);
  const line = lines[index] ?? '';
  return start + (tap.rows?.length ? rawPlace(line, lettersBefore(tap.rows, tap.x, tap.y, tap.rtl)) : line.length);
}
