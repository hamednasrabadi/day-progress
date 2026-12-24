/**
 * RTL helpers — used across Timeline + Habits (and future Notes).
 *
 * Detection follows the FIRST-STRONG-CHARACTER rule: walk the string skipping
 * direction-neutral chars (whitespace, punctuation, digits, emojis); the first
 * letter we hit decides the direction. So "Hello سلام" reads LTR (H is Latin),
 * "سلام Hello" reads RTL (س is Arabic). Returning true on ANY RTL character
 * was annoying — a single Persian character mid-sentence flipped the whole
 * input.
 *
 * Coverage: Hebrew (U+0590..U+05FF), Arabic (U+0600..U+06FF), Arabic Supplement
 * (U+0750..U+077F). Persian shares the Arabic block.
 */

import { IS_RTL } from './i18n';

const RTL_RE = /[֐-׿؀-ۿݐ-ݿ]/;
const LTR_RE = /[A-Za-zÀ-ÿ]/;

export const isRtl = (text?: string): boolean => {
  if (!text) return false;
  for (const ch of text) {
    if (LTR_RE.test(ch)) return false;
    if (RTL_RE.test(ch)) return true;
    // Anything else (digits, whitespace, punctuation, emoji) is direction-
    // neutral — keep walking until we find a strong character.
  }
  return false;
};

/**
 * ── Two directions, kept apart ──
 *
 *   content direction  what the user typed (isRtl above), per line
 *   layout direction   the UI language (IS_RTL), the whole screen
 *
 * With an RTL layout React Native mirrors by itself: `row`, left/right offsets,
 * margins, paddings, borders and corner radii, and for <Text> also textAlign,
 * where 'left' means "start". So plain styles need nothing. Code that computes a
 * side from the CONTENT direction must go through these helpers, or the native
 * mirroring flips it a second time.
 */

/** textAlign for a <Text> whose content runs `rtl`. */
export const textAlignFor = (rtl: boolean): 'left' | 'right' => (rtl === IS_RTL ? 'left' : 'right');

/** textAlign for a <TextInput>. Unlike <Text>, native inputs take the side literally. */
export const inputAlignFor = (rtl: boolean): 'left' | 'right' => (rtl ? 'right' : 'left');

/** Direction of a <TextInput>: its text, or the UI language while it only shows a placeholder. */
export const inputIsRtl = (text?: string): boolean => (text ? isRtl(text) : IS_RTL);

/** flexDirection for a row (bullet + text, checkbox + text) whose content runs `rtl`. */
export const rowFor = (rtl: boolean): 'row' | 'row-reverse' => (rtl === IS_RTL ? 'row' : 'row-reverse');

const MIRRORED_ICON = {
  'chevron-left': 'chevron-right',
  'chevron-right': 'chevron-left',
  'arrow-left': 'arrow-right',
  'arrow-right': 'arrow-left',
} as const;

/** Back / forward icons. Name the left-to-right icon; it points the right way in both. */
export const dirIcon = (name: keyof typeof MIRRORED_ICON) => (IS_RTL ? MIRRORED_ICON[name] : name);

/**
 * Swipe-action panels sit under the card on a PHYSICAL side (swiping right
 * reveals the left one), so their icon must not be mirrored away from it.
 */
export const PHYSICAL_LEFT = IS_RTL ? ('flex-end' as const) : ('flex-start' as const);
export const PHYSICAL_RIGHT = IS_RTL ? ('flex-start' as const) : ('flex-end' as const);

export const rtlTextStyle = (text?: string) =>
  isRtl(text) ? { writingDirection: 'rtl' as const, textAlign: textAlignFor(true) } : null;

export const rtlInputStyle = (text?: string) =>
  isRtl(text) ? { textAlign: inputAlignFor(true), writingDirection: 'rtl' as const } : null;

export const persianSafeInputStyle = { includeFontPadding: false as const };
