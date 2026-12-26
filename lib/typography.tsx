/**
 * Typography: the one place that decides which font the UI is drawn in.
 *
 *   Persian  Dawn Sans: Rubik letters with Estedad digits, in a tall line box.
 *   English  Dawn Latin: the same Rubik letters in Rubik's own, shorter line box.
 *            It has no Persian letters, so Persian words come in Dawn Sans.
 *
 * One family for everything, the diary and the narrator too. The heavy weights are
 * drawn lighter than Rubik's own (assets/fonts/README.txt), so ask for the weight a
 * text's rank deserves: 900 is a title, not a poster.
 *
 * Import Text and TextInput from here, never from 'react-native' (eslint checks).
 * Text drawn by another library's component (Reanimated's Animated.Text,
 * BottomSheetTextInput) takes `uiFont`, or `fontFor(text)` for the user's own words,
 * as the first item of its style.
 * createAnimatedComponent needs NativeTextInput: it cannot wrap a function component.
 *
 * The files are embedded natively by the expo-font plugin in app.json, one family
 * with real weights, so plain `fontWeight` picks the right file and nothing loads
 * at runtime. Changing them needs a new native build, not just a JS reload.
 */
import React from 'react';
import { Text as RNText, TextInput as RNTextInput, type TextInputProps, type TextProps } from 'react-native';
import { IS_FA } from './i18n';

// Both line boxes have the room they need. Android's extra font padding on top of
// it would push labels out of their fixed-height rows.
const SANS = { fontFamily: 'Dawn Sans', includeFontPadding: false as const };
const LATIN = { fontFamily: 'Dawn Latin', includeFontPadding: false as const };

export const uiFont = IS_FA ? SANS : LATIN;

const hasPersian = (text: unknown): boolean =>
  typeof text === 'string' ? /[\u0600-\u06FF]/.test(text) : Array.isArray(text) && text.some(hasPersian);

/** The font for these words: `uiFont`, unless they are Persian. */
export const fontFor = (text: unknown) => (IS_FA || hasPersian(text) ? SANS : LATIN);

function DawnText({ style, ...props }: TextProps) {
  return <RNText {...props} style={[fontFor(props.children), style]} />;
}

function DawnTextInput({ style, ...props }: TextInputProps) {
  return <RNTextInput {...props} style={[fontFor(props.value), style]} />;
}

export { TextInput as NativeTextInput } from 'react-native';

// `ref` is an ordinary prop in React 19, so it passes through with the rest.
export const Text = DawnText as unknown as typeof RNText;
export const TextInput = DawnTextInput as unknown as typeof RNTextInput;
