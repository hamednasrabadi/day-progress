/** "Close the week", on the Habits tab while the week can be closed; afterwards it says that it is. */
import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { tr } from '../../lib/i18n';
import { hexToRgba, type Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import type { countRatings } from '../../lib/weeklyReview';
import type { WeeklyReflection } from '../../store/useAppStore';
import { StickerRow } from './Stickers';

export const WeekCard = React.memo(function WeekCard({ closed, counts, theme, onPress }: {
  /** The review of this week, once it is written. */
  closed?: WeeklyReflection; counts: ReturnType<typeof countRatings>; theme: Theme; onPress: () => void;
}) {
  return (
    <TouchableOpacity
        onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onPress(); }}
        activeOpacity={0.85}
        accessibilityRole="button"
        style={{ marginBottom: 16, borderRadius: 16, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: theme.surface, borderWidth: 1, borderColor: closed ? theme.border : hexToRgba(theme.freeze, 0.35) }}
      >
        <View style={{ flex: 1 }}>
          <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: '900', letterSpacing: -0.2 }}>{closed ? tr('This week is closed') : tr('Close the week')}</Text>
          <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', lineHeight: 18, marginTop: 3 }}>
            {closed ? tr('It is in Notes, under Weekly review. Tap to change it.')
              : counts.strong + counts.ok + counts.rough ? tr('{strong} Strong · {ok} Steady · {rough} Off', counts) : tr('How was this week?')}
          </Text>
        </View>
        {closed?.stickers?.length ? <StickerRow ids={closed.stickers.slice(0, 3)} size={38} /> : <Feather name={closed ? 'check' : 'feather'} size={16} color={closed ? theme.textSub : theme.freeze} />}
      </TouchableOpacity>
  );
});
