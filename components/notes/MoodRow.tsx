/**
 * The five moods in a row, each one a tiny sky. One tap says how a day was; a tap on the chosen
 * one takes it back. `small` is the row on the writing page, where only the chosen one has its name.
 */
import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Text } from '../../lib/typography';
import { MOOD_OPTIONS, hexToRgba, type Paper } from './shared';
import { SkyTile } from './SkyTile';

export function MoodRow({ mood, onPick, paper: C, small }: { mood: string | null; onPick: (mood: string | null) => void; paper: Paper; small?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: small ? 'flex-start' : 'space-between', gap: small ? 8 : 0 }}>
      {MOOD_OPTIONS.map(({ id, label, color }) => {
        const chosen = id === mood;
        const pick = () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); onPick(chosen ? null : id); };
        // The others step back once one is chosen.
        const inks = { opacity: mood && !chosen ? 0.55 : 1 };
        return small ? (
          <TouchableOpacity key={id} onPress={pick} hitSlop={{ top: 6, bottom: 6 }} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: chosen }}
            style={{ height: 38, minWidth: 38, paddingHorizontal: chosen ? 5 : 3, paddingEnd: chosen ? 13 : 3, borderRadius: 19, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, backgroundColor: chosen ? hexToRgba(color, 0.18) : 'transparent' }}>
            <SkyTile mood={id} size={30} radius={10} style={inks} />
            {chosen ? <Text style={{ color: C.ink, fontSize: 13, fontWeight: '700' }}>{label}</Text> : null}
          </TouchableOpacity>
        ) : (
          <TouchableOpacity key={id} onPress={pick} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: chosen }} style={{ flex: 1, alignItems: 'center', gap: 7 }}>
            <View style={{ padding: 3, borderRadius: 20, borderWidth: 2, borderColor: chosen ? C.ink : 'transparent' }}>
              <SkyTile mood={id} size={46} radius={15} style={inks} />
            </View>
            <Text numberOfLines={1} style={{ color: chosen ? C.ink : C.sub, fontSize: 12, fontWeight: chosen ? '800' : '600' }}>{label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
