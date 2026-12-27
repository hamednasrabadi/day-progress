/** Linking habits that go one after another: tap them in order. Mount it only while it is open. */
import React, { useMemo, useRef, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { chainMembers } from '../../lib/habitChains';
import { num, tr } from '../../lib/i18n';
import { rtlTextStyle } from '../../lib/rtl';
import type { Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import { useAppStore, type Habit } from '../../store/useAppStore';
import { SheetPull, SheetScroll, type SheetHandle } from '../motion/Sheet';
import { SheetModal } from '../tasks/shared';

/** `habit` starts a new chain, or opens the one it is in. */
export function HabitChainSheet({ habit, theme, onClose }: { habit?: Habit; theme: Theme; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const sheet = useRef<SheetHandle>(null);
  const habits = useAppStore(s => s.habits);
  const linkHabits = useAppStore(s => s.linkHabits);
  const chainId = habit?.chainId;
  const members = useMemo(() => (chainId ? chainMembers(habits, chainId).map(h => h.id) : []), [habits, chainId]);
  const [picked, setPicked] = useState(() => (members.length ? members : habit ? [habit.id] : []));

  // The picked ones first, then the list as it is. Sorted once: rows must not jump while they are tapped.
  const [choices] = useState(() => {
    const free = habits.filter(h => h.status === 'active' && (!h.chainId || h.chainId === habit?.chainId || chainMembers(habits, h.chainId).length < 2));
    return [...picked.flatMap(id => free.find(h => h.id === id) ?? []), ...free.filter(h => !picked.includes(h.id))];
  });

  const toggle = (id: string) => {
    Haptics.selectionAsync();
    setPicked(ids => (ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]));
  };
  const canSave = picked.length > 1 || members.length > 0;
  const save = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    linkHabits(picked, habit?.chainId);
    sheet.current?.close();
  };

  return (
    <SheetModal ref={sheet} visible onClose={onClose} theme={theme} maxHeight="85%" bottom={insets.bottom}>
      <SheetPull>
        <View style={{ paddingHorizontal: 24, marginBottom: 14 }}>
          <Text style={{ color: theme.textMain, fontSize: 22, fontWeight: '900', letterSpacing: -0.5 }}>{tr('Chain')}</Text>
          <Text style={{ color: theme.textSub, fontSize: 12.5, fontWeight: '600', lineHeight: 19, marginTop: 4 }}>{tr('Tap habits in the order you do them. When one is done, the next one lights up.')}</Text>
        </View>
      </SheetPull>
      <SheetScroll style={{ flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 8 }} showsVerticalScrollIndicator={false}>
        {choices.map((h) => {
          const at = picked.indexOf(h.id);
          return (
            <TouchableOpacity key={h.id} onPress={() => toggle(h.id)} activeOpacity={0.8} accessibilityRole="checkbox" accessibilityState={{ checked: at >= 0 }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 10, paddingHorizontal: 14, marginBottom: 8, borderRadius: 12, backgroundColor: theme.bg, borderWidth: 1, borderColor: at >= 0 ? h.color : theme.border }}>
              <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: at >= 0 ? h.color : 'transparent', borderWidth: at >= 0 ? 0 : 1.5, borderColor: theme.border }}>
                {at >= 0 ? <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '900' }}>{num(at + 1)}</Text> : <Feather name={h.icon} size={12} color={theme.textSub} />}
              </View>
              <Text numberOfLines={2} style={[{ flex: 1, color: theme.textMain, fontSize: 14, fontWeight: '700' }, rtlTextStyle(h.title)]}>{h.title}</Text>
              <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '600' }}>{tr(h.timeBlock)}</Text>
            </TouchableOpacity>
          );
        })}
      </SheetScroll>
      <TouchableOpacity onPress={save} disabled={!canSave} activeOpacity={0.85} accessibilityRole="button" style={{ marginHorizontal: 20, marginTop: 10, paddingVertical: 16, borderRadius: 14, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.textMain, opacity: canSave ? 1 : 0.35 }}>
        <Feather name="link" size={14} color={theme.bg} />
        <Text style={{ color: theme.bg, fontSize: 14, fontWeight: '900' }}>{picked.length > 1 ? tr('Link {count} habits', { count: picked.length }) : members.length ? tr('Unlink') : tr('Link habits')}</Text>
      </TouchableOpacity>
    </SheetModal>
  );
}

/** The chain on a habit's own page: its steps in order, or the way to start one. */
export function ChainSection({ habit, theme }: { habit: Habit; theme: Theme }) {
  const habits = useAppStore(s => s.habits);
  const [open, setOpen] = useState(false);
  const members = habit.chainId ? chainMembers(habits, habit.chainId) : [];
  const linked = members.length > 1;
  return (
    <View style={{ backgroundColor: theme.surface, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, borderWidth: 1, borderColor: theme.border, marginBottom: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ fontSize: 11, lineHeight: 16, fontWeight: '600', color: theme.textSub }}>{tr('Chain')}</Text>
        <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setOpen(true); }} hitSlop={12} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Feather name="link" size={12} color={theme.textMain} />
          <Text style={{ color: theme.textMain, fontSize: 12.5, fontWeight: '600' }}>{linked ? tr('Edit') : tr('Link habits')}</Text>
        </TouchableOpacity>
      </View>
      {linked ? members.map((h, i) => (
        <View key={h.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: i ? 0 : 12 }}>
          <View style={{ alignItems: 'center', width: 22 }}>
            {i ? <View style={{ width: 2, height: 10, backgroundColor: theme.border }} /> : null}
            <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: h.id === habit.id ? h.color : 'transparent', borderWidth: h.id === habit.id ? 0 : 1.5, borderColor: theme.border }}>
              <Feather name={h.icon} size={11} color={h.id === habit.id ? '#FFF' : h.color} />
            </View>
          </View>
          <Text numberOfLines={1} style={[{ flex: 1, marginTop: i ? 10 : 0, color: h.id === habit.id ? theme.textMain : theme.textSub, fontSize: 13.5, fontWeight: '700' }, rtlTextStyle(h.title)]}>{h.title}</Text>
        </View>
      )) : <Text style={{ color: theme.textSub, fontSize: 12.5, fontWeight: '400', lineHeight: 19, marginTop: 4 }}>{tr('Put it before or after another habit. Finishing one points to the next.')}</Text>}
      {open ? <HabitChainSheet habit={habit} theme={theme} onClose={() => setOpen(false)} /> : null}
    </View>
  );
}
