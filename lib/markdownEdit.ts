/**
 * Text edits behind the note toolbar. Every function takes the text and the
 * selection and returns both, so the cursor never jumps and selected words are
 * never lost. Pure, so scripts/verify-notes.mjs can load it from plain Node.
 */
export type Selection = { start: number; end: number };
export type TextEdit = { text: string; selection: Selection };
export type BlockKind = 'heading' | 'bullet' | 'check' | 'quote';

const PREFIX: Record<BlockKind, string> = { heading: '# ', bullet: '- ', check: '[ ] ', quote: '> ' };
const BLOCK = /^(?:# |- |> |\[[ xX]\] )/;

const prefixOf = (line: string): string => BLOCK.exec(line)?.[0] ?? '';
const kindOf = (prefix: string): BlockKind | null =>
  prefix === '# ' ? 'heading' : prefix === '- ' ? 'bullet' : prefix === '> ' ? 'quote' : prefix ? 'check' : null;

// lastIndexOf reads a negative position as 0, so the first line needs its own answer.
const lineStart = (text: string, pos: number): number => (pos <= 0 ? 0 : text.lastIndexOf('\n', pos - 1) + 1);

/** Lines touched by the selection: [first line start, last line end). */
function lineSpan(text: string, { start, end }: Selection): [number, number] {
  const from = lineStart(text, start);
  // A selection that ends right after a line break does not include the next line.
  const last = end > start && text[end - 1] === '\n' ? end - 1 : end;
  const to = text.indexOf('\n', last);
  return [from, to === -1 ? text.length : to];
}

/** Mark the selected lines as heading / bullet / checkbox, or unmark them when they all already are. */
export function toggleBlock(text: string, selection: Selection, kind: BlockKind): TextEdit {
  const [from, to] = lineSpan(text, selection);
  const lines = text.slice(from, to).split('\n');
  const filled = lines.filter((line) => line.trim());
  const targets = filled.length ? filled : lines;
  const remove = targets.every((line) => kindOf(prefixOf(line)) === kind);

  let { start, end } = selection;
  let at = from;
  const next = lines.map((line) => {
    if (filled.length && !line.trim()) { at += line.length + 1; return line; }
    const old = prefixOf(line);
    const fresh = remove ? '' : kindOf(old) === kind ? old : PREFIX[kind];
    const contentAt = at + old.length;
    const shift = (pos: number, original: number) =>
      original >= contentAt ? pos + fresh.length - old.length
        : original >= at ? pos - (original - at) + fresh.length : pos;
    start = shift(start, selection.start);
    end = shift(end, selection.end);
    at += line.length + 1;
    return fresh + line.slice(old.length);
  });
  return { text: text.slice(0, from) + next.join('\n') + text.slice(to), selection: { start, end } };
}

const WORD = /[^\s.,;:!?()[\]{}«»"'،؛؟*=]/;

/** Without a selection, the word under the cursor. */
function wordAt(text: string, pos: number): Selection {
  let start = pos;
  let end = pos;
  while (start > 0 && WORD.test(text[start - 1])) start--;
  while (end < text.length && WORD.test(text[end])) end++;
  return { start, end };
}

/**
 * Wrap the selection in markers such as ** or ==, or unwrap it when it already has
 * them. Each line is wrapped on its own, after its list marker, because formatting
 * does not run across lines. With nothing to wrap, the cursor lands between the markers.
 */
export function toggleInline(text: string, selection: Selection, open: string, close: string): TextEdit {
  const picked = selection.start === selection.end ? wordAt(text, selection.start) : selection;
  if (picked.start === picked.end) {
    const at = picked.start + open.length;
    return { text: text.slice(0, picked.start) + open + close + text.slice(picked.start), selection: { start: at, end: at } };
  }

  if (text.slice(0, picked.start).endsWith(open) && text.startsWith(close, picked.end)) {
    const start = picked.start - open.length;
    return {
      text: text.slice(0, start) + text.slice(picked.start, picked.end) + text.slice(picked.end + close.length),
      selection: { start, end: picked.end - open.length },
    };
  }

  let out = '';
  let start = -1;
  let end = picked.end;
  let at = picked.start;
  text.slice(picked.start, picked.end).split('\n').forEach((part, i) => {
    if (i > 0) out += '\n';
    const atLineStart = at === 0 || text[at - 1] === '\n';
    const skip = (atLineStart ? prefixOf(part) : '').length;
    const body = part.slice(skip);
    const core = body.trim();
    if (core) {
      const lead = skip + body.indexOf(core);
      const wrapped = core.length >= open.length + close.length && core.startsWith(open) && core.endsWith(close);
      const inner = wrapped ? core.slice(open.length, core.length - close.length) : core;
      out += part.slice(0, lead) + (wrapped ? '' : open);
      if (start < 0) start = picked.start + out.length;
      out += inner;
      end = picked.start + out.length;
      out += (wrapped ? '' : close) + part.slice(lead + core.length);
    } else {
      out += part;
    }
    at += part.length + 1;
  });
  return {
    text: text.slice(0, picked.start) + out + text.slice(picked.end),
    selection: { start: start < 0 ? picked.start : start, end: start < 0 ? picked.end : end },
  };
}

/**
 * Enter inside a list, checklist or quote starts the next item; Enter on an empty
 * item ends the list. `before` is the text when Enter was pressed at `at`, `after`
 * what the input made of it. Null when there is nothing to continue.
 */
export function continueList(before: string, after: string, at: number): TextEdit | null {
  if (after.length !== before.length + 1 || after !== `${before.slice(0, at)}\n${before.slice(at)}`) return null;
  const from = lineStart(before, at);
  const prefix = prefixOf(before.slice(from));
  const kind = kindOf(prefix);
  if (!kind || kind === 'heading' || at < from + prefix.length) return null;
  const lineEnd = before.indexOf('\n', at);
  const line = before.slice(from, lineEnd === -1 ? undefined : lineEnd);
  if (!line.slice(prefix.length).trim()) {
    return { text: before.slice(0, from) + before.slice(from + line.length), selection: { start: from, end: from } };
  }
  const cursor = at + 1 + PREFIX[kind].length;
  return { text: `${before.slice(0, at)}\n${PREFIX[kind]}${before.slice(at)}`, selection: { start: cursor, end: cursor } };
}

/**
 * What a space turns the start of a line into: "[]", "[ ]" or "- [ ]" a checkbox,
 * "*" a bullet. `cursor` is right after the space. Null when it stays as typed.
 */
export function startBlock(text: string, cursor: number): TextEdit | null {
  const from = lineStart(text, cursor);
  const typed = text.slice(from, cursor);
  const box = /^(?:[-*] )?\[([ xX]?)\] $/.exec(typed);
  const fresh = box ? (box[1].trim() ? '[x] ' : PREFIX.check) : typed === '* ' ? PREFIX.bullet : null;
  if (fresh === null || fresh === typed) return null;
  const at = from + fresh.length;
  return { text: text.slice(0, from) + fresh + text.slice(cursor), selection: { start: at, end: at } };
}

/**
 * Backspace with the cursor at `at`, before the first letter of a checklist item or
 * of the line under one: the item becomes plain text, the line joins the one above.
 */
export function joinBack(text: string, at: number): TextEdit | null {
  const from = lineStart(text, at);
  if (at === from && at === 0) return null;
  const to = at > from ? from : from - 1;
  return { text: text.slice(0, to) + text.slice(at), selection: { start: to, end: to } };
}

/** Tick or untick the checklist item whose words start at `start`. */
export function toggleCheck(text: string, start: number): string {
  const from = lineStart(text, start);
  return `${text.slice(0, from)}${/^\[ \] /.test(text.slice(from)) ? '[x] ' : PREFIX.check}${text.slice(from + PREFIX.check.length)}`;
}
