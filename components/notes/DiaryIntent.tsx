/**
 * The plan of the day, in the diary: the first item of today's plan that is still open. Ticking
 * it is the same as ticking it on the Habits tab (it is the same plan), and several items show
 * as "1 of 3". Nothing here when there is no plan for today.
 *
 * In the evening an open item is asked about: done, or not today. Not today moves it to tomorrow
 * (the plan's own push), and a line under says so, with a way back.
 */
import React, { useMemo, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { Text } from '../../lib/typography';
import { tr } from '../../lib/i18n';
import { useAppStore } from '../../store/useAppStore';
import type { Paper } from './shared';

export function DiaryIntent({ today, paper: C, evening }: { today: string; paper: Paper; evening?: boolean }) {
  const intents = useAppStore((s) => s.intents);
  const toggle = useAppStore((s) => s.toggleIntent);
  const push = useAppStore((s) => s.pushIntentToTomorrow);
  const pull = useAppStore((s) => s.pullIntentBack);
  // The item just moved to tomorrow, kept for the way back.
  const [moved, setMoved] = useState<{ id: string; label: string } | null>(null);
  const plan = useMemo(() => intents.filter((i) => i.date === today), [intents, today]);
  if (plan.length === 0 && !moved) return null;
  const done = plan.filter((i) => i.completed).length;
  const item = plan.find((i) => !i.completed) ?? plan[plan.length - 1];
  const all = !!item && done === plan.length;
  const label = all ? tr('Plan for the day, done') : plan.length > 1 ? tr('Plan for the day, {done} of {total}', { done, total: plan.length }) : tr('Plan for the day');
  const answering = !!evening && !!item && !item.completed;
  const tap = (act: () => void) => () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); act(); };
  const undo = moved ? (
    <TouchableOpacity onPress={tap(() => { pull(moved.id); setMoved(null); })} accessibilityRole="button" activeOpacity={0.7}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 16, borderRadius: 16, backgroundColor: C.soft }}>
      <Text numberOfLines={1} style={{ flex: 1, color: C.sub, fontSize: 14, fontWeight: '600' }}>{tr('{label} moved to tomorrow', { label: moved.label })}</Text>
      <Text style={{ color: C.accent, fontSize: 13.5, fontWeight: '700' }}>{tr('Undo')}</Text>
    </TouchableOpacity>
  ) : null;
  if (!item) return undo;
  return (
    <View style={{ gap: 8 }}>
      <TouchableOpacity
        onPress={tap(() => toggle(item.id))} disabled={answering}
        accessibilityRole="checkbox" accessibilityState={{ checked: item.completed }} accessibilityLabel={`${label}: ${item.label}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingVertical: 10, paddingHorizontal: 16, borderRadius: 18, backgroundColor: C.soft }}>
        {answering ? null : (
          <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: item.completed ? 0 : 2, borderColor: C.faint, backgroundColor: item.completed ? C.accent : 'transparent' }}>
            {item.completed ? <Feather name="check" size={15} color={C.onAccent} /> : null}
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.sub, fontSize: 12.5, fontWeight: '700' }}>{label}</Text>
          <Text numberOfLines={2} style={{ color: item.completed ? C.sub : C.ink, fontSize: 17, fontWeight: '600', lineHeight: 25 }}>{item.label}</Text>
        </View>
        {answering ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity onPress={tap(() => toggle(item.id))} accessibilityRole="button" style={{ height: 38, paddingHorizontal: 16, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: C.accent }}>
              <Text style={{ color: C.onAccent, fontSize: 14, fontWeight: '700' }}>{tr('plan|Done')}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={tap(() => { setMoved({ id: item.id, label: item.label }); push(item.id); })} accessibilityRole="button" accessibilityLabel={tr('Not today, move to tomorrow')} style={{ height: 38, paddingHorizontal: 16, borderRadius: 19, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line }}>
              <Text style={{ color: C.sub, fontSize: 14, fontWeight: '700' }}>{tr('plan|Not done')}</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </TouchableOpacity>
      {undo}
    </View>
  );
}
