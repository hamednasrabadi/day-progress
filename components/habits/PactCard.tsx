/** The Pact on the Habits tab: what was promised and how far it is. Everything else opens from it (PactSheet). */
import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { ratio, tr } from '../../lib/i18n';
import type { getPactStatus } from '../../lib/pactRules';
import { dirIcon, rtlTextStyle } from '../../lib/rtl';
import { hexToRgba, type Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';

export type PactStatus = ReturnType<typeof getPactStatus>;

/** Time left, in the words the card and the sheet share. */
export const timeLeftText = ({ allDone, isExpired, daysLeft }: PactStatus) =>
  allDone ? tr('pact|Kept') : isExpired ? tr('Time is up') : daysLeft === 0 ? tr('Ends today') : daysLeft === 1 ? tr('Ends tomorrow') : tr('{daysLeft} days left', { daysLeft });

export const PactCard = React.memo(function PactCard({ status, theme, onPress }: {
  /** Without one: an invitation to start. */
  status: PactStatus | null; theme: Theme; onPress: () => void;
}) {
  const box = { marginBottom: 16, borderRadius: 16, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, padding: 16 } as const;
  if (!status) {
    return (
      <TouchableOpacity onPress={onPress} activeOpacity={0.8} accessibilityRole="button" style={[box, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
        <Feather name="shield" size={16} color={theme.textSub} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: '800' }}>{tr('Start The Pact')}</Text>
          <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', marginTop: 2 }}>{tr('One habit, a deadline, and then one more.')}</Text>
        </View>
        <Feather name={dirIcon('chevron-right')} size={16} color={theme.textSub} />
      </TouchableOpacity>
    );
  }
  const { allDone, isExpired, daysLeft, level, habitProgress } = status;
  const over = allDone || isExpired;
  const tone = allDone ? theme.success : isExpired ? theme.danger : daysLeft <= 1 ? theme.freeze : theme.textSub;
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.8} accessibilityRole="button" style={[box, over && { borderColor: hexToRgba(tone, 0.4) }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <Feather name="shield" size={14} color={over ? tone : theme.textSub} />
        <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: '900' }}>{tr('The Pact')}</Text>
        <Text style={{ flex: 1, color: theme.textSub, fontSize: 12, fontWeight: '700' }}>{tr('Level {level}', { level })}</Text>
        <Text style={{ color: tone, fontSize: 12, fontWeight: '800' }}>{timeLeftText(status)}</Text>
      </View>
      {habitProgress.map(({ id, title, icon, color, completed, required }) => (
        <View key={id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 26 }}>
          <Feather name={icon} size={14} color={color} />
          <Text numberOfLines={1} style={[{ flex: 1, color: completed >= required ? theme.textSub : theme.textMain, fontSize: 13, fontWeight: '700' }, rtlTextStyle(title)]}>{title}</Text>
          <Steps done={completed} of={required} color={color} theme={theme} />
          <Text style={{ minWidth: 30, textAlign: 'right', color: completed >= required ? theme.success : theme.textSub, fontSize: 12, fontWeight: '800' }}>{ratio(Math.min(completed, required), required)}</Text>
        </View>
      ))}
      {over && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, paddingTop: 12, borderTopWidth: 1, borderTopColor: theme.border }}>
          <Text style={{ color: theme.textMain, fontSize: 13, fontWeight: '800' }}>{tr('Choose what comes next')}</Text>
          <Feather name={dirIcon('chevron-right')} size={16} color={theme.textMain} />
        </View>
      )}
    </TouchableOpacity>
  );
});

/** One small bar for every completion that was promised. */
function Steps({ done, of, color, theme }: { done: number; of: number; color: string; theme: Theme }) {
  return (
    <View style={{ flexDirection: 'row', gap: 3 }}>
      {Array.from({ length: of }, (_, i) => <View key={i} style={{ width: 9, height: 4, borderRadius: 2, backgroundColor: i < done ? color : theme.border }} />)}
    </View>
  );
}
