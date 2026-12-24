/**
 * Typography: the one place that decides which font the UI is drawn in.
 *
 *   English  the system font, exactly as before (Text and TextInput below ARE
 *            the React Native ones).
 *   Persian  Dawn Sans everywhere: Rubik letters with Estedad digits, seven
 *            weights (300 to 900). The serif diary and monospace narrator use it
 *            too, because those system fonts have no Persian letters.
 *
 * Import Text and TextInput from here, never from 'react-native' (eslint checks).
 * Text drawn by another library's component (Reanimated's Animated.Text,
 * BottomSheetTextInput) takes `uiFont` as the first item of its style.
 * createAnimatedComponent needs NativeTextInput: it cannot wrap a function component.
 *
 * The files are embedded natively by the expo-font plugin in app.json, one family
 * with real weights, so plain `fontWeight` picks the right file and nothing loads
 * at runtime. Changing them needs a new native build, not just a JS reload.
 */
import React from 'react';
import { Platform, Text as RNText, TextInput as RNTextInput, type TextInputProps, type TextProps } from 'react-native';
import { IS_FA } from './i18n';

const FAMILY = 'Dawn Sans';

// Dawn Sans already has a tall line box. Android's extra font padding on top of
// it would push labels out of their fixed-height rows.
export const uiFont = IS_FA ? { fontFamily: FAMILY, includeFontPadding: false as const } : null;

export const SERIF: string = IS_FA ? FAMILY : Platform.OS === 'ios' ? 'Georgia' : 'serif';
export const MONO: string = IS_FA ? FAMILY : Platform.OS === 'ios' ? 'Courier New' : 'monospace';

function DawnText({ style, ...props }: TextProps) {
  return <RNText {...props} style={[uiFont, style]} />;
}

function DawnTextInput({ style, ...props }: TextInputProps) {
  return <RNTextInput {...props} style={[uiFont, style]} />;
}

export { TextInput as NativeTextInput } from 'react-native';

// `ref` is an ordinary prop in React 19, so it passes through with the rest.
export const Text = (IS_FA ? DawnText : RNText) as typeof RNText;
export const TextInput = (IS_FA ? DawnTextInput : RNTextInput) as typeof RNTextInput;
