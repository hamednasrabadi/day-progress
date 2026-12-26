/**
 * Draws the whisper (lib/whisper.ts): a small solid card over the list. Solid on purpose:
 * blur does not blur on every Android phone, and then the list showed through the words.
 * A tap puts it away early.
 */
import React from 'react';
import { Pressable } from 'react-native';
import { Feather } from '@expo/vector-icons';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';
import { hexToRgba, type Theme } from '../lib/timelineTheme';
import { Text } from '../lib/typography';
import { hushWhisper, useWhisper } from '../lib/whisper';

export function WhisperToast({ theme, bottom }: {
  theme: Pick<Theme, 'surface' | 'border' | 'textMain' | 'textSub' | 'accent' | 'freeze' | 'isDark'>;
  /** Room for what stands at the bottom of this tab. */
  bottom: number;
}) {
  const text = useWhisper(s => s.text);
  const mark = useWhisper(s => s.mark);
  if (!text) return null;
  return (
    <Animated.View
      key={text}
      entering={FadeInDown.duration(260)}
      exiting={FadeOut.duration(180)}
      pointerEvents="box-none"
      style={{ position: 'absolute', bottom, left: 20, right: 20, zIndex: 999, alignItems: 'center' }}
    >
      <Pressable
        onPress={hushWhisper}
        accessibilityLiveRegion="polite"
        style={{
          maxWidth: 420, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 16,
          backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.isDark ? hexToRgba(theme.accent, 0.35) : theme.border,
          shadowColor: '#000', shadowOpacity: theme.isDark ? 0.4 : 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 6,
        }}
      >
        {mark ? <Feather name={mark} size={15} color={mark === 'sun' ? theme.freeze : theme.textSub} style={{ alignSelf: 'center', marginBottom: 4 }} /> : null}
        <Text style={{ color: theme.textMain, fontSize: 14, lineHeight: 22, fontWeight: '500', textAlign: 'center' }}>{text}</Text>
      </Pressable>
    </Animated.View>
  );
}
