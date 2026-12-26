/** The person as a circle: the first letter of their name on their color. */
import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { tr } from '../lib/i18n';
import { AVATAR_PALETTE } from '../lib/palette';
import { openProfile } from '../lib/profileSheet';
import { useSyncStatus } from '../lib/sync';
import type { Theme } from '../lib/timelineTheme';
import { Text } from '../lib/typography';
import { useAppStore } from '../store/useAppStore';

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

/** In the header: opens the profile. */
export function AvatarButton({ theme, size = 28 }: { theme: Theme; size?: number }) {
  const profile = useAppStore((s) => s.profile);
  const email = useSyncStatus((s) => s.user?.email);
  return (
    <TouchableOpacity
      onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); openProfile('profile'); }}
      hitSlop={8} accessibilityRole="button" accessibilityLabel={tr('Profile')}
    >
      <Avatar name={profile?.name ?? email} color={profile?.color} size={size} theme={theme} />
    </TouchableOpacity>
  );
}
