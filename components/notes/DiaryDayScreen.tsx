/**
 * One day's page, opened from the weeks, the calendar or the yesterday pill. The week is pinned
 * under the header; the arrows, a swipe and the tiles of the week move between days without
 * adding a page to go back through, so the close button always returns to where you came from.
 */
import React from 'react';
import { ScrollView, TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeIn } from 'react-native-reanimated';
import type { CalendarSystem, Note } from '../../store/useAppStore';
import { Text } from '../../lib/typography';
import { IS_RTL, num, tr } from '../../lib/i18n';
import { WEEKDAYS } from '../../lib/i18n/dates';
import { addDays, dayToDate, diffInDays } from '../../lib/days';
import { partsOf } from '../../lib/diaryDays';
import { dirIcon } from '../../lib/rtl';
import { monthLabel } from './DiaryCalendar';
import { Entry } from './DiaryDay';
import type { PlayerState } from './MediaBlock';
import { MoodCard } from './MoodCard';
import type { Paper } from './shared';
import { WeekStrip } from './WeekStrip';
import type { DayLook } from './WeekGrid';

export function DiaryDayScreen({ day, today, entries, calSystem, paper: C, dark, player, look, onClose, onGo, onOpen, onLongPress, onCreate, onMood }: {
  day: string; today: string; entries: Note[]; calSystem: CalendarSystem; paper: Paper; dark: boolean; player: PlayerState;
  look: (ymd: string) => DayLook;
  onClose: () => void;
  /** Another day; the page is replaced, not added. */
  onGo: (ymd: string) => void;
  onOpen: (note: Note) => void;
  onLongPress: (note: Note) => void;
  onCreate: () => void;
  onMood: (mood: string | null, entry: Note | null) => void;
}) {
  const ago = diffInDays(day, today);
  const held = entries.find((n) => n.mood) ?? null;
  const go = (to: string) => { if (to > today) return; if (to !== day) onGo(to); };
  const step = (by: -1 | 1) => { Haptics.selectionAsync(); go(addDays(day, by)); };
  const week = (by: -1 | 1) => go(addDays(day, 7 * by) > today ? today : addDays(day, 7 * by));
  // Earlier days are on the side the week starts from: the finger pulls them in from there.
  const swipe = Gesture.Pan().runOnJS(true).activeOffsetX([-30, 30]).failOffsetY([-22, 22]).onEnd((e) => {
    if (Math.abs(e.translationX) < 60) return;
    const earlier = IS_RTL ? e.translationX < 0 : e.translationX > 0;
    step(earlier ? -1 : 1);
  });
  const nav = (by: -1 | 1, icon: 'chevron-left' | 'chevron-right', label: string, enabled: boolean) => (
    <TouchableOpacity onPress={() => step(by)} disabled={!enabled} hitSlop={8} accessibilityRole="button" accessibilityLabel={label} style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center', opacity: enabled ? 1 : 0.25 }}>
      <Feather name={dirIcon(icon)} size={20} color={C.sub} />
    </TouchableOpacity>
  );
  const rel = ago === 0 ? tr('Today') : ago === 1 ? tr('Yesterday') : tr('{count} days ago', { count: ago });
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingTop: 6, paddingBottom: 2 }}>
        <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onClose(); }} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr('Close')} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
          <Feather name="x" size={22} color={C.sub} />
        </TouchableOpacity>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
          {nav(-1, 'chevron-left', tr('days|Earlier'), true)}
          <View style={{ minWidth: 130, alignItems: 'center' }}>
            <Text style={{ color: C.ink, fontSize: 16, fontWeight: '700' }}>{`${WEEKDAYS[dayToDate(day).getDay()]} ${num(partsOf(day, calSystem).date)} ${monthLabel(day, today, calSystem)}`}</Text>
            <Text style={{ color: C.sub, fontSize: 12, fontWeight: '600' }}>{rel}</Text>
          </View>
          {nav(1, 'chevron-right', tr('days|Later'), day < today)}
        </View>
        {ago > 0 ? (
          <TouchableOpacity onPress={() => go(today)} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr('Back to today')} style={{ height: 32, paddingHorizontal: 14, borderRadius: 16, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: C.accent, fontSize: 13, fontWeight: '700' }}>{tr('Today')}</Text>
          </TouchableOpacity>
        ) : <View style={{ width: 40 }} />}
      </View>
      <WeekStrip day={day} today={today} calSystem={calSystem} paper={C} dark={dark} look={look} onPick={go} onWeek={week} />
      <GestureDetector gesture={swipe}>
        <Animated.View key={day} entering={FadeIn.duration(160)} style={{ flex: 1 }}>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 8, paddingBottom: 120, gap: 12 }}>
            <MoodCard key={day} day={day} today={today} mood={held?.mood ?? null} calSystem={calSystem} paper={C} dark={dark} past={ago > 0} onMood={(mood) => onMood(mood, held)} />
            {entries.length === 0 || entries.every((n) => !n.content && !n.title && !n.stickers?.length) ? null : (
              <View style={{ gap: 26, paddingTop: 14 }}>
                {entries.filter((n) => n.content || n.title || n.stickers?.length).map((note) => <Entry key={note.id} note={note} paper={C} player={player} search="" onOpen={() => onOpen(note)} onLongPress={() => onLongPress(note)} />)}
              </View>
            )}
            <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onCreate(); }} activeOpacity={0.8} accessibilityRole="button"
              style={{ minHeight: 52, borderRadius: 16, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.raised, borderWidth: 1, borderColor: C.line, marginTop: 6 }}>
              <Feather name="edit-3" size={16} color={C.accent} />
              <Text numberOfLines={1} style={{ flex: 1, color: C.sub, fontSize: 16 }}>{ago === 0 ? tr('What’s on your mind?') : entries.length ? tr('Add another moment') : tr('Write about this day')}</Text>
            </TouchableOpacity>
          </ScrollView>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}
