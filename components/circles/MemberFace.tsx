/** A member with a ring: it closes in green, with a check, once their part of today is done. */
import React from 'react';
import { View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import type { Member } from '../../lib/circles/rules';
import type { Theme } from '../../lib/timelineTheme';
import { Avatar } from '../Avatar';

export function MemberFace({ member, color, done, open = true, size, theme, ground }: { member: Member; color: string; done: boolean; /** There is something to do today: who has not done it is dimmed. */ open?: boolean; size: number; theme: Theme; /** What it stands on. */ ground: string }) {
  const badge = Math.round(size * 0.42);
  return (
    <View style={{ width: size + 8, height: size + 8, borderRadius: size, borderWidth: 2, borderColor: done ? theme.success : theme.border, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ opacity: open && !done ? 0.55 : 1 }}><Avatar name={member.name} color={color} size={size} theme={theme} /></View>
      {done ? (
        <View style={{ position: 'absolute', right: -4, bottom: -4, width: badge + 4, height: badge + 4, borderRadius: badge, borderWidth: 2, borderColor: ground, backgroundColor: theme.success, alignItems: 'center', justifyContent: 'center' }}>
          <Feather name="check" size={badge - 5} color={ground} />
        </View>
      ) : null}
    </View>
  );
}
