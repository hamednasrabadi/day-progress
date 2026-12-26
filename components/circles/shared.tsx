/** What the card and the sheet of a circle have in common. */
import React, { useEffect } from 'react';
import { TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { circles } from '../../lib/circles';
import { dayOf, progressOf, type Circle, type Member } from '../../lib/circles/rules';
import { tr } from '../../lib/i18n';
import { MEMBER_COLORS } from '../../lib/palette';
import { playSfx } from '../../lib/sounds';
import type { Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import { DrawnTick } from '../DrawnTick';

export const colorOf = (circle: Circle, { id }: Member) => MEMBER_COLORS[Math.max(0, circle.members.findIndex((m) => m.id === id)) % MEMBER_COLORS.length];

export function dayText(circle: Circle, today: string): string {
  const { n, state } = dayOf(circle, today);
  if (state === 'soon') return tr('Starts tomorrow');
  return state === 'over' ? tr('{days} days, finished', { days: circle.days }) : tr('Day {n} of {days}', { n, days: circle.days });
}

/** What all of them did together, out of all there is to do. */
export function Together({ circle, theme }: { circle: Circle; theme: Theme }) {
  const { done, total } = progressOf(circle);
  const share = useSharedValue(done / total);
  useEffect(() => { share.value = withTiming(done / total, { duration: 260 }); }, [done, total, share]);
  const bar = useAnimatedStyle(() => ({ width: `${share.value * 100}%` }));
  return (
    <View>
      <View style={{ height: 3, borderRadius: 2, backgroundColor: theme.border, overflow: 'hidden' }}>
        <Animated.View style={[{ height: 3, borderRadius: 2, backgroundColor: theme.textMain }, bar]} />
      </View>
      <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', marginTop: 8 }}>{tr('{done} of {total} check-ins', { done, total })}</Text>
    </View>
  );
}

/** One tap for today, another takes it back. */
export function TodayButton({ circle, me, today, theme }: { circle: Circle; me: string; today: string; theme: Theme }) {
  const done = !!circle.members.find((m) => m.id === me)?.checks[today];
  const drawn = useSharedValue(done ? 1 : 0);
  useEffect(() => { drawn.value = withTiming(done ? 1 : 0, { duration: done ? 260 : 120 }); }, [done, drawn]);
  if (dayOf(circle, today).state !== 'running') return null;
  const press = () => {
    const on = circles.toggle(circle.id, today);
    if (on) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    playSfx(on ? 'complete' : 'undo');
  };
  return (
    <TouchableOpacity
      onPress={press} activeOpacity={0.8} accessibilityRole="checkbox" accessibilityState={{ checked: done }} accessibilityLabel={tr('I did my part today')}
      style={{ height: 46, borderRadius: 13, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: done ? theme.border : theme.textMain, backgroundColor: done ? 'transparent' : theme.textMain }}
    >
      {done ? <DrawnTick shape="check" size={17} color={theme.success} progress={drawn} /> : null}
      <Text style={{ color: done ? theme.textSub : theme.bg, fontSize: 14, fontWeight: '800' }}>{done ? tr('Done for today') : tr('I did my part today')}</Text>
    </TouchableOpacity>
  );
}
