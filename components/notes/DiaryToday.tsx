/**
 * Today at the top of the diary. The day is a sky: the card shows today's mood as one, and the
 * sun under it is how you say it. Under it the day's plan (the same plan as on the Habits tab),
 * a question to write about, and the last five weeks, each day a tiny sky.
 */
import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import type { CalendarSystem } from '../../store/useAppStore';
import { Text } from '../../lib/typography';
import { tr } from '../../lib/i18n';
import { firstWeeksDay, periodOf } from '../../lib/diaryYear';
import { useMinute } from '../../lib/useMinute';
import { dirIcon } from '../../lib/rtl';
import { DiaryIntent } from './DiaryIntent';
import { PROMPTS } from './MoodDiaryComposer';
import { MoodCard } from './MoodCard';
import type { Paper } from './shared';
import { FirstWeeks } from './FirstWeeks';
import { WeekGrid, type DayLook } from './WeekGrid';

export function DiaryToday({ day, today, first, mood, calSystem, paper: C, dark, look, onMood, onCreate, onYesterday, onOpenDay, onYear }: {
  day: string; today: string;
  /** The first day with something in it, or null. */
  first: string | null;
  /** The mood kept for today, or null. */
  mood: string | null;
  calSystem: CalendarSystem;
  paper: Paper;
  dark: boolean;
  /** How a day shows in the weeks: its mood and whether it has words. */
  look: (ymd: string) => DayLook;
  onMood: (mood: string | null) => void;
  /** Write about today. */
  onCreate: () => void;
  /** Go to yesterday's page. */
  onYesterday: () => void;
  /** Go to a day's page. */
  onOpenDay: (ymd: string) => void;
  /** Open the year. */
  onYear: () => void;
}) {
  const question = (PROMPTS[mood ?? '_none'] ?? PROMPTS._none)[0];
  // In the morning the plan comes before the sky: it is what the day starts with.
  const morning = periodOf(new Date(useMinute()).getHours()) === 'morning';
  const plan = <DiaryIntent today={today} paper={C} />;
  const weeks = firstWeeksDay(first, today) !== null
    ? <FirstWeeks first={first} today={today} calSystem={calSystem} paper={C} dark={dark} look={look} onOpen={onOpenDay} onYear={onYear} />
    : <WeekGrid today={today} calSystem={calSystem} paper={C} dark={dark} look={look} onOpen={onOpenDay} onYear={onYear} />;
  const pill = (
    <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onYesterday(); }} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr('Yesterday')}
      style={{ position: 'absolute', top: 12, start: 12, height: 30, paddingStart: 8, paddingEnd: 12, borderRadius: 15, flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(11,26,43,0.32)' }}>
      <Feather name={dirIcon('chevron-left')} size={15} color="#FFFFFF" />
      <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' }}>{tr('Yesterday')}</Text>
    </TouchableOpacity>
  );
  return (
    <View style={{ paddingHorizontal: 22, paddingTop: 12, gap: 12 }}>
      {morning ? plan : null}
      <MoodCard day={day} today={today} mood={mood} calSystem={calSystem} paper={C} dark={dark} onMood={onMood} corner={pill} />
      {morning ? null : plan}
      <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onCreate(); }} activeOpacity={0.8} accessibilityRole="button"
        style={{ borderRadius: 22, paddingHorizontal: 18, paddingVertical: 14, gap: 10, backgroundColor: C.raised, borderWidth: 1, borderColor: C.line }}>
        <Text style={{ color: C.ink, fontSize: 17, lineHeight: 28 }}>{question}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: C.line }}>
          <Feather name="edit-3" size={16} color={C.accent} />
          <Text numberOfLines={1} style={{ flex: 1, color: C.sub, fontSize: 16 }}>{tr('What’s on your mind?')}</Text>
        </View>
      </TouchableOpacity>
      {weeks}
    </View>
  );
}
