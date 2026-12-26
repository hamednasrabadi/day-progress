/** The person as a circle: the first letter of their name on their color. */
import React from 'react';
import { View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { AVATAR_PALETTE } from '../lib/palette';
import type { Theme } from '../lib/timelineTheme';
import { Text } from '../lib/typography';

/** `name` may be an email when there is no name. Without either it is a plain figure. */
export function Avatar({ name, color, size, theme }: { name?: string; color?: string; size: number; theme: Theme }) {
  const letter = [...(name ?? '').trim()][0]?.toLocaleUpperCase();
  const plain = !letter && !color;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: plain ? theme.surface : color ?? AVATAR_PALETTE[0], borderWidth: plain ? 1 : 0, borderColor: theme.border }}>
      {letter
        ? <Text allowFontScaling={false} style={{ color: '#FFFFFF', fontSize: size * 0.46, lineHeight: size, fontWeight: '800', textAlign: 'center' }}>{letter}</Text>
        : <Feather name="user" size={size * 0.5} color={plain ? theme.textMain : '#FFFFFF'} />}
    </View>
  );
}
