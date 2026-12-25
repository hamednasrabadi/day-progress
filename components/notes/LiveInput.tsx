/**
 * A text input that formats while you type: headings, bold, highlights, quotes, bullets
 * and links look like themselves right away. Their signs stay, because an input can only
 * style the text it holds, but faint. The words are handed over as styled children
 * instead of `value`; the web build has no such input and shows them plain.
 */
import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Platform, type TextInputProps, type TextStyle } from 'react-native';
import { Text, TextInput } from '../../lib/typography';
import { HIGHLIGHT_ALPHA, liveSpans, type LiveSpan } from '../../lib/notesRichText';
import { hexToRgba } from './shared';

export type LiveTheme = { textMain: string; textSub: string; accent: string };

function styleOf(span: LiveSpan, theme: LiveTheme): TextStyle {
  if (span.lead) return { color: theme.accent, fontWeight: '900' };
  return {
    ...(span.line === 'heading' && { fontSize: 24, fontWeight: '900' }),
    ...(span.line === 'quote' && { color: theme.textSub }),
    ...(span.bold && { fontWeight: '900' }),
    ...(span.link && { color: theme.accent, textDecorationLine: 'underline' }),
    ...(span.highlight && { backgroundColor: hexToRgba(span.highlight, HIGHLIGHT_ALPHA) }),
    ...(span.mark && { color: hexToRgba(theme.textSub, 0.45), fontWeight: '400' }),
  };
}

export function LiveInput({ text, theme, onChangeText, ref, ...props }: Omit<TextInputProps, 'value' | 'children' | 'defaultValue'> & {
  text: string;
  theme: LiveTheme;
  ref?: React.Ref<React.ComponentRef<typeof TextInput>>;
}) {
  const runs = useMemo(() => liveSpans(text), [text]);

  // React Native updates such an input only when its children change. When the page
  // refuses what was typed, they are the same as before and the typed text would stay:
  // a color one step off makes them count as changed.
  const typed = useRef(text);
  const drawn = useRef(text);
  const [looks, look] = useState(0);
  const [nudged, nudge] = useState(false);
  useLayoutEffect(() => {
    if (typed.current !== text && drawn.current === text) nudge((n) => !n);
    typed.current = text;
    drawn.current = text;
  }, [text, looks]);
  const change = (next: string) => {
    typed.current = next;
    look((n) => n + 1);
    onChangeText?.(next);
  };

  if (Platform.OS === 'web') return <TextInput {...props} ref={ref} value={text} onChangeText={onChangeText} />;
  return (
    <TextInput {...props} ref={ref} onChangeText={change}>
      {text ? <Text style={{ color: nudged ? `${theme.textMain}FE` : theme.textMain }}>{runs.map((span, i) => <Text key={i} style={styleOf(span, theme)}>{span.text}</Text>)}</Text> : null}
    </TextInput>
  );
}
