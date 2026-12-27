/**
 * A day as a sky: the card with its date, and under it the sun that says how the day was. The
 * mood is kept the moment you let go, and the slider folds to one line. Today's page and any
 * other day's page both use it.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Dimensions, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import Animated, { FadeIn, FadeOut, LinearTransition, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import type { CalendarSystem } from '../../store/useAppStore';
import { Text } from '../../lib/typography';
import { num, tr } from '../../lib/i18n';
import { WEEKDAYS } from '../../lib/i18n/dates';
import { dayToDate } from '../../lib/days';
import { partsOf } from '../../lib/diaryDays';
import { monthLabel } from './DiaryCalendar';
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

export function MoodCard({ day, today, mood, calSystem, paper: C, dark, past, onMood, corner }: {
  day: string; today: string;
  /** The mood kept for the day, or null. */
  mood: string | null;
  calSystem: CalendarSystem;
  paper: Paper;
  dark: boolean;
  /** A day that is over: it is asked about as remembered. */
  past?: boolean;
  onMood: (mood: string) => void;
  /** Something on the sky, at its start edge. */
  corner?: React.ReactNode;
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
  return (
    <View style={{ gap: 12 }}>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ borderRadius: 24, overflow: 'hidden', backgroundColor: C.raised }}>
        <View style={{ height: SKY_HEIGHT }}>
          {width > 0 ? (
            <>
              <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, start: 0 }, emptyStyle]}><SkyCard mood={null} width={width} height={SKY_HEIGHT} dark={dark} /></Animated.View>
              {MOOD_OPTIONS.map((m, i) => <Layer key={m.id} i={i} value={value} unset={unset} width={width} mood={m.id} />)}
            </>
          ) : null}
          {corner}
        </View>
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
            <Text style={{ color: C.sub, fontSize: 13, fontWeight: '700' }}>{index < 0 ? (past ? tr('How was that day?') : tr('How are you right now?')) : option?.label}</Text>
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
    </View>
  );
}
