/** What was put aside: habits kept as trophies, and the active and paused ones to change or bring back. Mounted while its sheet is open. */
import React, { useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { getFormatDateStr } from '../../lib/days';
import { num, tr } from '../../lib/i18n';
import { hexToRgba, type Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import { useAppStore, type Habit } from '../../store/useAppStore';
import { EmptyState } from '../EmptyState';
import { GlidePills } from '../motion/GlidePills';

export type StorageTab = 'trophies' | 'active' | 'paused';

// Longest consecutive-day run in a habit's completion history — the "best streak"
// stat shown on storage trophy medallions.
function longestRun(dates: string[] = []): number {
  if (!dates.length) return 0;
  const set = [...new Set(dates)].sort();
  let best = 1, run = 1;
  for (let i = 1; i < set.length; i++) {
    const diff = Math.round((new Date(set[i]).getTime() - new Date(set[i - 1]).getTime()) / 86400000);
    run = diff === 1 ? run + 1 : 1;
    if (run > best) best = run;
  }
  return best;
}

export function HabitStorage({ tab, onTab, theme, onClose, onEdit, onRemove }: {
  tab: StorageTab; onTab: (tab: StorageTab) => void; theme: Theme; onClose: () => void; onEdit: (habit: Habit) => void; onRemove: (habit: Habit) => void;
}) {
  const habits = useAppStore(s => s.habits);
  const updateHabitStatus = useAppStore(s => s.updateHabitStatus);
  const unretireHabit = useAppStore(s => s.unretireHabit);
  // Which trophy shows its "bring back" button, after a long press: not to be found by accident.
  const [bringBackId, setBringBackId] = useState<string | null>(null);
  const active = habits.filter(h => h.status === 'active');
  const paused = habits.filter(h => h.status === 'archived');
  // Vanished ones still count in the grade, but the user chose not to keep them here.
  const retired = habits.filter(h => h.status === 'retired' && !h.vanished);
  return (
    <>
      <View style={{ paddingHorizontal: 24, paddingTop: 10, paddingBottom: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ fontSize: 28, fontWeight: '900', color: theme.textMain, letterSpacing: -1 }}>{tr('Storage.')}</Text>
        <TouchableOpacity onPress={onClose} hitSlop={15}><Feather name="x" size={24} color={theme.textMain} /></TouchableOpacity>
      </View>
      {/* Segmented tabs — Trophies (retired, merged in here) / Active / Paused. */}
      <View style={{ paddingHorizontal: 24, marginBottom: 18 }}>
        <GlidePills
          ids={['trophies', 'active', 'paused'] as const} value={tab} onPress={key => { onTab(key); setBringBackId(null); }}
          style={{ gap: 6 }} chip={{ flex: 1, paddingVertical: 9, borderRadius: 12, alignItems: 'center', borderWidth: 1 }}
          off={{ backgroundColor: theme.surface, borderColor: theme.border }} on={theme.textMain}
        >
          {(key, on) => {
            const [label, count] = { trophies: [tr('Trophies'), retired.length], active: [tr('Active'), active.length], paused: [tr('Paused'), paused.length] }[key] as [string, number];
            return (
              <>
                <Text style={{ color: on ? theme.bg : theme.textSub, fontWeight: '800', fontSize: 13 }}>{label}</Text>
                <Text style={{ color: on ? theme.bg : theme.textSub, fontSize: 10, fontWeight: '700', opacity: 0.7, marginTop: 1 }}>{num(count)}</Text>
              </>
            );
          }}
        </GlidePills>
      </View>
      <BottomSheetScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        {/* TROPHIES — retired habits as medallions; long-press one to Bring back. */}
        {tab === 'trophies' && (
          retired.length === 0
            ? <EmptyState scene="shelf" title={tr('The shelf is empty.')} body={tr('A habit you retire is kept here with the strength it earned.')} theme={theme} />
            : <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                {retired.map((h: Habit) => {
                  const totalDays = new Set(h.history).size;
                  const best = longestRun(h.history);
                  return (
                    <TouchableOpacity key={h.id} onLongPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); setBringBackId(bringBackId === h.id ? null : h.id); }} delayLongPress={400} activeOpacity={0.85} style={{ width: '47%', padding: 14, borderRadius: 16, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, alignItems: 'center' }}>
                      <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: hexToRgba(h.color, 0.15), alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}><Feather name="award" size={25} color={h.color} /></View>
                      <Text numberOfLines={1} style={{ color: theme.textMain, fontSize: 13.5, fontWeight: '800', marginBottom: 8 }}>{h.title}</Text>
                      {bringBackId === h.id ? (
                        <TouchableOpacity onPress={() => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); unretireHabit(h.id, getFormatDateStr()); setBringBackId(null); }} style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 8, backgroundColor: theme.textMain }}>
                          <Text style={{ color: theme.bg, fontSize: 11, fontWeight: '900' }}>{tr('Bring back')}</Text>
                        </TouchableOpacity>
                      ) : (
                        <View style={{ flexDirection: 'row', gap: 12 }}>
                          <View style={{ alignItems: 'center' }}><Text style={{ color: h.color, fontSize: 15, fontWeight: '900' }}>{num(best)}</Text><Text style={{ color: theme.textSub, fontSize: 9, fontWeight: '700' }}>{tr('BEST')}</Text></View>
                          <View style={{ width: 1, backgroundColor: theme.border }} />
                          <View style={{ alignItems: 'center' }}><Text style={{ color: theme.textMain, fontSize: 15, fontWeight: '900' }}>{num(totalDays)}</Text><Text style={{ color: theme.textSub, fontSize: 9, fontWeight: '700' }}>{tr('DAYS')}</Text></View>
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
        )}
        {/* ACTIVE — tap to edit, archive, or delete (only if never completed). */}
        {tab === 'active' && (
          active.length === 0
            ? <EmptyState scene="sprout" title={tr('No active habits.')} body={tr('Start with one small enough to do on a bad day.')} theme={theme} />
            : active.map((h: Habit) => (
                <View key={h.id} style={{ backgroundColor: theme.surface, borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: theme.border, flexDirection: 'row', alignItems: 'center' }}>
                  <TouchableOpacity style={{ flex: 1 }} onPress={() => { onClose(); onEdit(h); }}>
                    <Text style={{ color: theme.textMain, fontSize: 16, fontWeight: '800' }}>{h.title}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                      <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', textTransform: 'capitalize' }}>{tr(h.timeBlock)}</Text>
                      <Feather name="edit-2" size={10} color={theme.textSub} />
                    </View>
                  </TouchableOpacity>
                  <View style={{ flexDirection: 'row', gap: 12 }}>
                    <TouchableOpacity onPress={() => updateHabitStatus(h.id, 'archived')} hitSlop={15} style={{ padding: 8, backgroundColor: theme.bg, borderRadius: 8 }}><Feather name="archive" size={18} color={theme.textSub} /></TouchableOpacity>
                    {h.history.length === 0 && <TouchableOpacity onPress={() => onRemove(h)} hitSlop={15} style={{ padding: 8, backgroundColor: theme.bg, borderRadius: 8 }}><Feather name="trash-2" size={18} color={theme.danger} /></TouchableOpacity>}
                  </View>
                </View>
              ))
        )}
        {/* PAUSED — archived; restore or delete (only if never completed). */}
        {tab === 'paused' && (
          paused.length === 0
            ? <EmptyState scene="bench" title={tr('Nothing is paused.')} body={tr('A paused habit waits here, and its strength waits with it.')} theme={theme} />
            : paused.map((h: Habit) => (
                <View key={h.id} style={{ backgroundColor: theme.surface, borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: theme.border, flexDirection: 'row', alignItems: 'center' }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: theme.textMain, fontSize: 16, fontWeight: '800' }}>{h.title}</Text>
                    <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', textTransform: 'capitalize', marginTop: 4 }}>{tr(h.timeBlock)}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 12 }}>
                    <TouchableOpacity onPress={() => updateHabitStatus(h.id, 'active')} hitSlop={15} style={{ padding: 8, backgroundColor: theme.bg, borderRadius: 8 }}><Feather name="refresh-ccw" size={18} color={theme.success} /></TouchableOpacity>
                    {h.history.length === 0 && <TouchableOpacity onPress={() => onRemove(h)} hitSlop={15} style={{ padding: 8, backgroundColor: theme.bg, borderRadius: 8 }}><Feather name="trash-2" size={18} color={theme.danger} /></TouchableOpacity>}
                  </View>
                </View>
              ))
        )}
      </BottomSheetScrollView>
    </>
  );
}
