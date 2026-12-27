/**
 * Today at the top of the diary. The day is a sky: the card shows today's mood as one, and the
 * sun under it is how you say it. A mood is kept the moment you let go; the slider then folds
 * away to one line. Under it the day's plan (the same plan as on the Habits tab) and a
 * question to write about.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Dimensions, TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import Animated, { FadeIn, FadeOut, LinearTransition, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import type { CalendarSystem } from '../../store/useAppStore';
import { Text } from '../../lib/typography';
import { num, tr } from '../../lib/i18n';
import { WEEKDAYS } from '../../lib/i18n/dates';
import { dayToDate } from '../../lib/days';
import { dirIcon } from '../../lib/rtl';
import { partsOf } from '../../lib/diaryDays';
import { monthLabel } from './DiaryCalendar';
import { DiaryIntent } from './DiaryIntent';
import { PROMPTS } from './MoodDiaryComposer';
import { MoodSlider } from './MoodSlider';
import { MOOD_OPTIONS, moodById, type Paper } from './shared';
import { SkyCard } from './SkyCard';

const SKY_HEIGHT = 140;
const SEA_HEIGHT = 58;

function Layer({ i, value, unset, width, mood }: { i: number; value: ReturnType<typeof useSharedValue<number>>; unset: ReturnType<typeof useSharedValue<number>>; width: number; mood: string }) {
  // The sky of a stop is seen as the sun comes to it, and not at all while nothing is kept.
  const style = useAnimatedStyle(() => ({ opacity: (1 - unset.value) * Math.max(0, 1 - Math.abs(value.value - i)) }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, start: 0 }, style]}><SkyCard mood={mood} width={width} height={SKY_HEIGHT} /></Animated.View>;
}

export function DiaryToday({ day, today, mood, calSystem, paper: C, dark, onMood, onCreate, onYesterday }: {
  day: string; today: string;
  /** The mood kept for today, or null. */
  mood: string | null;
  calSystem: CalendarSystem;
  paper: Paper;
  dark: boolean;
  onMood: (mood: string | null) => void;
  /** Write about today. */
  onCreate: () => void;
  /** Go to yesterday's page. */
  onYesterday: () => void;
}) {
  // The card is the window less the page's sides until it has been measured.
  const [width, setWidth] = useState(() => Math.max(0, Dimensions.get('window').width - 44));
  const index = mood ? MOOD_OPTIONS.findIndex((m) => m.id === mood) : -1;
  const value = useSharedValue(index < 0 ? 2 : index);
  const unset = useSharedValue(index < 0 ? 1 : 0);
  const [open, setOpen] = useState(index < 0);
  const closer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The mood changed from elsewhere (another phone, the page below): the sun follows.
  useEffect(() => {
    if (index >= 0) { value.value = withTiming(index, { duration: 220 }); unset.value = 0; } else unset.value = 1;
  }, [index, value, unset]);
  useEffect(() => () => { if (closer.current) clearTimeout(closer.current); }, []);

  const touch = () => { if (closer.current) clearTimeout(closer.current); unset.value = 0; setOpen(true); };
  const keep = (i: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    unset.value = 0;
    onMood(MOOD_OPTIONS[i].id);
    if (closer.current) clearTimeout(closer.current);
    closer.current = setTimeout(() => setOpen(false), 850);
  };
  const emptyStyle = useAnimatedStyle(() => ({ opacity: unset.value }));

  const { date } = partsOf(day, calSystem);
  const option = moodById(mood);
  const question = (PROMPTS[mood ?? '_none'] ?? PROMPTS._none)[0];
  return (
    <View style={{ paddingHorizontal: 22, paddingTop: 12, gap: 12 }}>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ borderRadius: 24, overflow: 'hidden', backgroundColor: C.raised }}>
        {width > 0 ? (
          <View style={{ height: SKY_HEIGHT }}>
            <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, start: 0 }, emptyStyle]}><SkyCard mood={null} width={width} height={SKY_HEIGHT} dark={dark} /></Animated.View>
            {MOOD_OPTIONS.map((m, i) => <Layer key={m.id} i={i} value={value} unset={unset} width={width} mood={m.id} />)}
            <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onYesterday(); }} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr('Yesterday')}
              style={{ position: 'absolute', top: 12, start: 12, height: 30, paddingStart: 8, paddingEnd: 12, borderRadius: 15, flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(11,26,43,0.32)' }}>
              <Feather name={dirIcon('chevron-left')} size={15} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' }}>{tr('Yesterday')}</Text>
            </TouchableOpacity>
          </View>
        ) : <View style={{ height: SKY_HEIGHT }} />}
        <LinearGradient colors={['#17375A', '#0B1A2B']} style={{ height: SEA_HEIGHT, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={{ color: '#FFFFFF', fontSize: 30, fontWeight: '300', lineHeight: 40 }}>{num(date)}</Text>
          <View>
            <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '700' }}>{monthLabel(day, today, calSystem)}</Text>
            <Text style={{ color: '#9FB6CE', fontSize: 13, fontWeight: '600' }}>{WEEKDAYS[dayToDate(day).getDay()]}</Text>
          </View>
        </LinearGradient>
      </View>

      <Animated.View layout={LinearTransition.duration(220)}>
        {open ? (
          <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(140)} style={{ gap: 4 }}>
            <Text style={{ color: C.sub, fontSize: 13, fontWeight: '700' }}>{index < 0 ? tr('How are you right now?') : option?.label}</Text>
            <MoodSlider value={value} chosen={index < 0 ? null : index} paper={C} onTouch={touch} onKeep={keep} />
            {index < 0 ? <Text style={{ color: C.faint, fontSize: 13, fontWeight: '600' }}>{tr('Move the sun')}</Text> : null}
          </Animated.View>
        ) : (
          <Animated.View entering={FadeIn.duration(180)} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 36 }}>
            <Text style={{ color: C.ink, fontSize: 22, fontWeight: '300', flex: 1 }}>{option?.label}</Text>
            <TouchableOpacity onPress={() => { setOpen(true); }} hitSlop={8} accessibilityRole="button" style={{ paddingHorizontal: 14, paddingVertical: 6, borderRadius: 99, borderWidth: 1, borderColor: C.line }}>
              <Text style={{ color: C.sub, fontSize: 13, fontWeight: '700' }}>{tr('Change')}</Text>
            </TouchableOpacity>
          </Animated.View>
        )}
      </Animated.View>

      <DiaryIntent today={today} paper={C} />

      <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onCreate(); }} activeOpacity={0.8} accessibilityRole="button"
        style={{ borderRadius: 22, paddingHorizontal: 18, paddingVertical: 14, gap: 10, backgroundColor: C.raised, borderWidth: 1, borderColor: C.line }}>
        <Text style={{ color: C.ink, fontSize: 17, lineHeight: 28 }}>{question}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: C.line }}>
          <Feather name="edit-3" size={16} color={C.accent} />
          <Text numberOfLines={1} style={{ flex: 1, color: C.sub, fontSize: 16 }}>{tr('What’s on your mind?')}</Text>
        </View>
      </TouchableOpacity>
    </View>
  );
}
