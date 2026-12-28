/**
 * Yesterday, in the morning: its sky, how it was and the first words, as one card that opens its page. A
 * yesterday nothing was kept for asks to be remembered instead.
 */
import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import type { Note } from '../../store/useAppStore';
import { Text } from '../../lib/typography';
import { tr } from '../../lib/i18n';
import { fieldsOf, isWordless } from '../../lib/noteFields';
import { firstWords } from './DayRow';
import { moodById, type Paper } from './shared';
import { SkyTile } from './SkyTile';

export function YesterdayCard({ entries, paper: C, dark, onOpen }: { entries: Note[]; paper: Paper; dark: boolean; onOpen: () => void }) {
  const mood = entries.find((n) => n.mood)?.mood ?? null;
  const words = entries.some((n) => !isWordless(fieldsOf(n)));
  const text = firstWords(entries);
  return (
    <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onOpen(); }} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={tr('Yesterday')}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 20, backgroundColor: C.raised, borderWidth: 1, borderColor: C.line }}>
      <View style={{ width: 52, height: 52 }}><SkyTile mood={mood} words={words} dark={dark} radius={13} /></View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: C.sub, fontSize: 12.5, fontWeight: '700' }}>{tr('Yesterday')}</Text>
        <Text numberOfLines={2} style={{ color: C.ink, fontSize: 16, lineHeight: 24, fontWeight: '600' }}>{text || moodById(mood)?.label || tr('Yesterday, not kept yet')}</Text>
      </View>
      {mood || text ? null : <Text style={{ color: C.accent, fontSize: 13.5, fontWeight: '700' }}>{tr('Say how it was')}</Text>}
    </TouchableOpacity>
  );
}
