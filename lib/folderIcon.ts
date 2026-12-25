/** A folder's icon: a Feather icon by its name, or one emoji. Pure, so scripts/verify-tasks.mjs can load it. */

/** Shown first, in one tap; any other emoji comes from the keyboard. */
export const FOLDER_EMOJIS = ['🎓', '💼', '🏠', '💪', '🎯', '💡'];
export const FOLDER_ICONS = [
  'book-open', 'edit-3', 'code', 'monitor', 'briefcase', 'dollar-sign', 'shopping-bag', 'tool',
  'heart', 'activity', 'coffee', 'music', 'camera', 'map-pin', 'users', 'star',
] as const;
export type FolderIconName = typeof FOLDER_ICONS[number];

export const isFolderIcon = (icon: unknown): icon is FolderIconName => (FOLDER_ICONS as readonly unknown[]).includes(icon);

const JOINER = 0x200d;
const isFlagLetter = (c: number) => c >= 0x1f1e6 && c <= 0x1f1ff;
// Skin tones, the "draw it as an emoji" mark, the keycap ring and the letters of regional flags.
const isMark = (c: number) => (c >= 0x1f3fb && c <= 0x1f3ff) || c === 0xfe0f || c === 0x20e3 || (c >= 0xe0020 && c <= 0xe007f);
const isPicture = (c: number) => c >= 0x1f000 || (c >= 0x2190 && c <= 0x2bff) || c === 0x3030 || c === 0x303d || c === 0x3297 || c === 0x3299;

/**
 * The last whole emoji in what was typed, or undefined when there is none. Walks the
 * characters by hand: one emoji can be several of them, and Hermes has no Intl.Segmenter.
 */
export function lastEmoji(text: string): string | undefined {
  const found: string[] = [];
  let open = false; // the last one found can still grow
  let joined = false; // the character before was a joiner
  let halfFlag = false;
  for (const char of text) {
    const c = char.codePointAt(0)!;
    if (open && (c === JOINER || isMark(c) || joined || (halfFlag && isFlagLetter(c)))) {
      found[found.length - 1] += char;
      halfFlag = false;
    } else {
      open = isPicture(c) && !isMark(c);
      if (open) found.push(char);
      halfFlag = isFlagLetter(c);
    }
    joined = c === JOINER;
  }
  return found.at(-1);
}
