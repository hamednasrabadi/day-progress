/** The rows of the Habits list that are no habit: the head of a time block, and a day without any. */
import React from 'react';
import { View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import type { HabitRow } from '../../lib/habitFeed';
import { percentText, ratio, tr } from '../../lib/i18n';
import type { Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import type { TimeBlock } from '../../store/useAppStore';
import { EmptyState } from '../EmptyState';
import { ReorderButton } from '../ReorderSheet';
import { TIME_BLOCKS } from './HabitEditor';

export const BlockHead = React.memo(function BlockHead({ row, theme, onReorder }: { row: Extract<HabitRow, { type: 'header' }>; theme: Theme; onReorder: (block: TimeBlock) => void }) {
  const { icon, label } = TIME_BLOCKS.find(b => b.id === row.block)!;
  const accentColor = row.completed === row.total ? theme.success : theme.textSub;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14, marginTop: 20, paddingHorizontal: 4, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Feather name={icon} size={13} color={accentColor} style={{ opacity: 0.7 }} />
        <Text style={{ color: accentColor, fontSize: 11, fontWeight: '800', letterSpacing: 1.5, textTransform: 'uppercase', opacity: 0.7 }}>{label}</Text>
      </View>
      <View style={{ flex: 1, height: 1, backgroundColor: theme.border }} />
      <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '800', opacity: 0.5 }}>{percentText(row.strength)}</Text>
      <View style={{ width: 1, height: 10, backgroundColor: theme.border, marginHorizontal: 4 }} />
      <Text style={{ color: accentColor, fontSize: 11, fontWeight: '900', opacity: 0.6 }}>{ratio(row.completed, row.total)}</Text>
      {row.canReorder && <View style={{ marginLeft: 4 }}><ReorderButton theme={theme} onPress={() => onReorder(row.block)} /></View>}
    </View>
  );
});

const EMPTY_LINES = [
  tr('Nothing scheduled. The day is an open field.'),
  tr('No habits today. Rest is part of the system.'),
  tr('Blank slate. What you do next is up to you.'),
  tr('The schedule is clear. Use it wisely.'),
  tr("No demands today. That's rare."),
  tr('Empty day. Not every day needs a mission.'),
  tr("Nothing here. Sometimes that's the point."),
];

export function EmptyDay({ noHabits, theme, onPickOne }: { noHabits: boolean; theme: Theme; onPickOne: () => void }) {
  if (noHabits) return <EmptyState scene="sprout" title={tr('No habits yet.')} body={tr('Start with one small enough to do on a bad day.')} theme={theme} action={{ label: tr('Pick a ready-made one'), onPress: onPickOne }} />;
  return <EmptyState scene="field" title={EMPTY_LINES[new Date().getDay() % EMPTY_LINES.length]} theme={theme} />;
}
