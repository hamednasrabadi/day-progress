/** A task given to me in a shared project, among my own: where it comes from, what it says, and a tick that ticks it for everyone. */
import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { circles } from '../../lib/circles';
import type { SharedMine } from '../../lib/circles/rules';
import { DOT, tr } from '../../lib/i18n';
import { DEFAULT_COLOR } from '../../lib/palette';
import { playSfx } from '../../lib/sounds';
import { Text } from '../../lib/typography';
import { Meta } from '../circles/SharedTask';
import { isolate } from '../circles/shared';
import { hexToRgba, rtlTextStyle, type Theme } from './shared';

export function SharedMineCard({ mine, onOpen, theme }: { mine: SharedMine; onOpen: (mine: SharedMine) => void; theme: Theme }) {
  const { task } = mine;
  const color = mine.color ?? DEFAULT_COLOR;
  const tick = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    playSfx('complete');
    circles.turnTask(mine.circleId, mine.projectId, task);
  };
  return (
    <View style={{ marginBottom: 8, backgroundColor: theme.surface, borderRadius: 16, borderWidth: 1, borderLeftWidth: 4, borderColor: theme.border, borderLeftColor: color, overflow: 'hidden' }}>
      <TouchableOpacity onPress={() => { Haptics.selectionAsync(); onOpen(mine); }} activeOpacity={0.85} accessibilityRole="button" accessibilityHint={tr('Opens the project')} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 13, paddingStart: 14, paddingEnd: 14 }}>
        <TouchableOpacity onPress={tick} hitSlop={{ top: 20, bottom: 20, left: 20, right: 20 }} accessibilityRole="checkbox" accessibilityState={{ checked: false }} accessibilityLabel={task.body} style={{ width: 26, alignItems: 'center', marginRight: 12 }}>
          <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: color }} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={[{ color: theme.textMain, fontSize: 17, fontWeight: '800', marginBottom: 4 }, rtlTextStyle(task.body)]} numberOfLines={2}>{task.body}</Text>
          <Meta task={task} theme={theme} />
          <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, marginTop: 6, maxWidth: '100%', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7, backgroundColor: hexToRgba(color, 0.13) }}>
            <Feather name="users" size={11} color={theme.textSub} />
            <Text numberOfLines={1} style={{ flexShrink: 1, color: theme.textSub, fontSize: 11, fontWeight: '700', textAlign: 'left' }}>{isolate(mine.circleTitle) + DOT + isolate(mine.projectName)}</Text>
          </View>
        </View>
      </TouchableOpacity>
    </View>
  );
}
