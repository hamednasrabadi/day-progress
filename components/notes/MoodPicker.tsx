/**
 * Mood sheet of the full editor: five vibes in coloured bubbles, each with its
 * label so the meaning is concrete.
 */
import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../../lib/typography';
import { tr } from '../../lib/i18n';
import { Sheet, SheetPull } from '../motion/Sheet';
import { MOOD_OPTIONS, hexToRgba, type Theme } from './shared';

export function MoodPicker({ visible, mood, onPick, onClose, theme }: {
  visible: boolean; mood: string | null; onPick: (mood: string | null) => void; onClose: () => void; theme: Theme;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Sheet visible={visible} onClose={onClose} theme={theme} dim={0.65} gripGap={18} style={{ paddingHorizontal: 24, paddingBottom: Math.max(insets.bottom, 16) + 16 }}>
      <SheetPull>
        <Text style={{ color: theme.textMain, fontSize: 20, fontWeight: '900', letterSpacing: -0.4, marginBottom: 4 }}>{tr('How was today?')}</Text>
        <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', marginBottom: 24 }}>
          {tr('Optional. A vibe to skim past entries by later.')}
        </Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
          {MOOD_OPTIONS.map(opt => {
            const selected = mood === opt.id;
            return (
              <TouchableOpacity
                key={opt.id}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                  onPick(opt.id);
                }}
                style={{ alignItems: 'center', flex: 1 }}
              >
                <View
                  style={{
                    width: 52,
                    height: 52,
                    borderRadius: 26,
                    backgroundColor: hexToRgba(opt.color, selected ? 0.25 : 0.12),
                    borderWidth: 2,
                    borderColor: selected ? opt.color : 'transparent',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: 6,
                  }}
                >
                  <Feather name={opt.icon} size={22} color={opt.color} />
                </View>
                <Text style={{ color: selected ? theme.textMain : theme.textSub, fontSize: 11, fontWeight: '700', letterSpacing: 0.2 }}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        {mood && (
          <TouchableOpacity
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onPick(null); }}
            style={{ alignItems: 'center', paddingVertical: 12 }}
          >
            <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '700' }}>{tr('Clear mood')}</Text>
          </TouchableOpacity>
        )}
      </SheetPull>
    </Sheet>
  );
}
