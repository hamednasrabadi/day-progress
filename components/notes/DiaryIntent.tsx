/**
 * The plan of the day, in the diary: the first item of today's plan that is still open. Ticking
 * it is the same as ticking it on the Habits tab (it is the same plan), and several items show
 * as "1 of 3". Nothing here when there is no plan for today.
 */
import React, { useMemo } from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { Text } from '../../lib/typography';
import { tr } from '../../lib/i18n';
import { useAppStore } from '../../store/useAppStore';
import type { Paper } from './shared';

export function DiaryIntent({ today, paper: C }: { today: string; paper: Paper }) {
  const intents = useAppStore((s) => s.intents);
  const toggle = useAppStore((s) => s.toggleIntent);
  const plan = useMemo(() => intents.filter((i) => i.date === today), [intents, today]);
  if (plan.length === 0) return null;
  const done = plan.filter((i) => i.completed).length;
  const item = plan.find((i) => !i.completed) ?? plan[plan.length - 1];
  const all = done === plan.length;
  const label = all ? tr('Plan for the day, done') : plan.length > 1 ? tr('Plan for the day, {done} of {total}', { done, total: plan.length }) : tr('Plan for the day');
  return (
    <TouchableOpacity
      onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); toggle(item.id); }}
      accessibilityRole="checkbox" accessibilityState={{ checked: item.completed }} accessibilityLabel={`${label}: ${item.label}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingVertical: 10, paddingHorizontal: 16, borderRadius: 18, backgroundColor: C.soft }}>
      <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: item.completed ? 0 : 2, borderColor: C.faint, backgroundColor: item.completed ? C.accent : 'transparent' }}>
        {item.completed ? <Feather name="check" size={15} color={C.onAccent} /> : null}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: C.sub, fontSize: 12.5, fontWeight: '700' }}>{label}</Text>
        <Text numberOfLines={2} style={{ color: item.completed ? C.sub : C.ink, fontSize: 17, fontWeight: '600', lineHeight: 25 }}>{item.label}</Text>
      </View>
    </TouchableOpacity>
  );
}
