/**
 * Today at the top of the diary. The day is a sky: the card shows today's mood as one, and the
 * sun under it is how you say it. Under it the day's plan (the same plan as on the Habits tab), a
 * question with a line to write on, and the last five weeks, each day a tiny sky.
 *
 * The page follows the time of day. In the morning the plan comes first, then yesterday; at
 * midday the sky comes first; in the evening the plan asks whether it was done.
 */
import React, { useRef, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import type { CalendarSystem, Note } from '../../store/useAppStore';
import { Text, TextInput } from '../../lib/typography';
import { tr } from '../../lib/i18n';
import { firstWeeksDay, periodOf } from '../../lib/diaryYear';
import { dirIcon, inputAlignFor, inputIsRtl, persianSafeInputStyle } from '../../lib/rtl';
import { useFromClock } from '../../lib/useMinute';
import type { DayLook } from './DaySky';
import { DiaryIntent } from './DiaryIntent';
import { FirstWeeks } from './FirstWeeks';
import { PROMPTS, type CreateOpts } from './MoodDiaryComposer';
import { MoodCard } from './MoodCard';
import type { Paper } from './shared';
import { WeekGrid } from './WeekGrid';
import { YesterdayCard } from './YesterdayCard';

const readPeriod = () => periodOf(new Date().getHours());

/** One line to write on, with the camera, the microphone and the whole page beside it. A line left in it is kept as an entry when the keyboard goes. */
function WritingLine({ paper: C, onLine, onOpen }: { paper: Paper; onLine: (text: string) => void; onOpen: (opts?: CreateOpts) => void }) {
  const [text, setText] = useState('');
  // The latest words, readable at once: leaving the box and tapping a button can come in one frame.
  const typed = useRef('');
  const type = (next: string) => { typed.current = next; setText(next); };
  const keep = () => {
    const words = typed.current.trim();
    if (!words) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    type('');
    onLine(words);
  };
  const open = (opts?: CreateOpts) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const words = typed.current.trim();
    type('');
    onOpen(words ? { ...opts, text: words } : opts);
  };
  const icon = (name: 'camera' | 'mic' | 'maximize-2', label: string, opts?: CreateOpts) => (
    <TouchableOpacity onPress={() => open(opts)} hitSlop={6} accessibilityRole="button" accessibilityLabel={label} style={{ width: 34, height: 34, alignItems: 'center', justifyContent: 'center' }}>
      <Feather name={name} size={18} color={C.sub} />
    </TouchableOpacity>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingTop: 8, borderTopWidth: 1, borderTopColor: C.line }}>
      <Feather name="edit-3" size={16} color={C.accent} style={{ marginEnd: 6 }} />
      <TextInput
        value={text} onChangeText={type} onBlur={keep} onSubmitEditing={keep} multiline submitBehavior="blurAndSubmit" returnKeyType="done"
        placeholder={tr('What’s on your mind?')} placeholderTextColor={C.faint}
        style={[{ flex: 1, minHeight: 36, maxHeight: 110, color: C.ink, fontSize: 16, lineHeight: 24, paddingVertical: 4, textAlign: inputAlignFor(inputIsRtl(text)) }, persianSafeInputStyle]}
      />
      {icon('camera', tr('Take a photo'), { start: 'camera' })}
      {icon('mic', tr('Record a voice memo'), { start: 'voice' })}
      {icon('maximize-2', tr('Write on the whole page'))}
    </View>
  );
}

export function DiaryToday({ day, today, first, mood, yesterday, calSystem, paper: C, dark, look, onMood, onCreate, onLine, onYesterday, onOpenDay, onYear }: {
  day: string; today: string;
  /** The first day with something in it, or null. */
  first: string | null;
  /** The mood kept for today, or null. */
  mood: string | null;
  /** Yesterday's entries, for the morning. */
  yesterday: Note[];
  calSystem: CalendarSystem;
  paper: Paper;
  dark: boolean;
  /** How a day shows in the weeks: its mood and whether it has words. */
  look: (ymd: string) => DayLook;
  onMood: (mood: string | null) => void;
  /** Write about today, beginning as `opts` says. */
  onCreate: (opts?: CreateOpts) => void;
  /** Keep one line of words as an entry of today. */
  onLine: (text: string) => void;
  /** Go to yesterday's page. */
  onYesterday: () => void;
  /** Go to a day's page. */
  onOpenDay: (ymd: string) => void;
  /** Open the year. */
  onYear: () => void;
}) {
  const question = (PROMPTS[mood ?? '_none'] ?? PROMPTS._none)[0];
  const period = useFromClock(readPeriod);
  const morning = period === 'morning';
  const plan = <DiaryIntent today={today} paper={C} evening={period === 'evening'} />;
  const weeks = firstWeeksDay(first, today) !== null
    ? <FirstWeeks first={first} today={today} calSystem={calSystem} paper={C} dark={dark} look={look} onOpen={onOpenDay} onYear={onYear} />
    : <WeekGrid today={today} calSystem={calSystem} paper={C} dark={dark} look={look} onOpen={onOpenDay} onYear={onYear} />;
  // The morning has a card for yesterday, so the pill on the sky would say it twice.
  const pill = morning ? null : (
    <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onYesterday(); }} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr('Yesterday')}
      style={{ position: 'absolute', top: 12, start: 12, height: 30, paddingStart: 8, paddingEnd: 12, borderRadius: 15, flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(11,26,43,0.32)' }}>
      <Feather name={dirIcon('chevron-left')} size={15} color="#FFFFFF" />
      <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' }}>{tr('Yesterday')}</Text>
    </TouchableOpacity>
  );
  return (
    <View style={{ paddingHorizontal: 22, paddingTop: 12, gap: 12 }}>
      {morning ? plan : null}
      {morning ? <YesterdayCard entries={yesterday} paper={C} dark={dark} onOpen={onYesterday} /> : null}
      <MoodCard day={day} today={today} mood={mood} calSystem={calSystem} paper={C} dark={dark} onMood={onMood} corner={pill} />
      {morning ? null : plan}
      <View style={{ borderRadius: 22, paddingHorizontal: 18, paddingVertical: 14, gap: 8, backgroundColor: C.raised, borderWidth: 1, borderColor: C.line }}>
        <Text style={{ color: C.ink, fontSize: 17, lineHeight: 28 }}>{question}</Text>
        <WritingLine paper={C} onLine={onLine} onOpen={onCreate} />
      </View>
      {weeks}
    </View>
  );
}
