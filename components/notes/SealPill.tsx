/**
 * The Seal button in the editor header. Before sealing unlocks (day 10) it shows,
 * exactly where the button will be, how many days are left.
 */
import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import Animated, { FadeIn } from 'react-native-reanimated';
import type { CalendarSystem } from '../../store/useAppStore';
import { Text } from '../../lib/typography';
import { tr } from '../../lib/i18n';
import { FEATURE_IDS, useDaysSinceInstall, useIsUnlocked } from '../../lib/unlocks';
import { artAccent, formatDisplayDate, hexToRgba } from './shared';

// The unlock itself is decided in lib/unlockTriggers.ts (daysSinceInstall >= 10).
// This copy only drives the countdown: change both together.
const SEALING_UNLOCK_DAY = 10;

export function SealPill({ sealAt, onPress, calSystem }: { sealAt: number | null; onPress: () => void; calSystem: CalendarSystem }) {
  const unlocked = useIsUnlocked(FEATURE_IDS.SEALING);
  const daysLeft = Math.max(0, SEALING_UNLOCK_DAY - useDaysSinceInstall());

  if (!unlocked) {
    return (
      <View style={{ alignItems: 'center', gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Feather name="clock" size={9} color={hexToRgba(artAccent, 0.9)} />
          <Text style={{ color: hexToRgba(artAccent, 0.9), fontSize: 10, fontWeight: '900', letterSpacing: 0.3 }}>{tr('{sealingDaysLeft}d', { sealingDaysLeft: daysLeft })}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: hexToRgba(artAccent, 0.12), borderWidth: 1, borderColor: hexToRgba(artAccent, 0.35), paddingHorizontal: 12, paddingVertical: 5, borderRadius: 100 }}>
          <Feather name="lock" size={10} color={hexToRgba(artAccent, 0.85)} />
          <Text style={{ color: hexToRgba(artAccent, 0.85), fontWeight: '900', fontSize: 12, letterSpacing: 0.2 }}>{tr('Seal')}</Text>
        </View>
      </View>
    );
  }
  return (
    <Animated.View entering={FadeIn.duration(300)}>
      {sealAt !== null ? (
        <TouchableOpacity onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: artAccent, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 100 }}>
          <Feather name="lock" size={11} color="#FFF" />
          <Text style={{ color: '#FFF', fontWeight: '900', fontSize: 13 }}>{tr('Sealing · {date}', { date: formatDisplayDate(sealAt, calSystem, false) })}</Text>
        </TouchableOpacity>
      ) : (
        <TouchableOpacity onPress={onPress} style={{ backgroundColor: hexToRgba(artAccent, 0.1), paddingHorizontal: 14, paddingVertical: 6, borderRadius: 100 }}>
          <Text style={{ color: artAccent, fontWeight: '900', fontSize: 13 }}>{tr('Seal')}</Text>
        </TouchableOpacity>
      )}
    </Animated.View>
  );
}
