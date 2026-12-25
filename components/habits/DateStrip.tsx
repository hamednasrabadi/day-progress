/**
 * The days above the habits: seven at a time, from a month back to a year ahead. Only the
 * days around the visible week are mounted.
 *
 * Where it stands is kept here (`position`), not in a native scroll view: a tab that is out of
 * sight is frozen, and its scroll view came back somewhere else, or empty.
 */
import React, { useCallback, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { PixelRatio, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, cancelAnimation, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { DAYS_AHEAD, DAYS_BACK, addDays, dayToDate, diffInDays } from '../../lib/days';
import { IS_RTL, num } from '../../lib/i18n';
import { WEEKDAYS_SHORT, dayLabel, dayParts } from '../../lib/i18n/dates';
import { hexToRgba, type Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import type { CalendarSystem } from '../../store/useAppStore';

const DAYS = DAYS_BACK + 1 + DAYS_AHEAD;
const WEEK = 7;
const LAST_START = DAYS - WEEK;
/** Days mounted on either side of the visible week: more than one swipe can uncover. */
const SPARE = 10;
/** A flick goes on for this long at its speed, and three weeks at most. */
const FLICK_SECONDS = 0.2;
const FLICK_DAYS = 21;
/** The space the list leaves beside the strip, until its real width is known. */
const LIST_PADDING = 40;
/** Later days lie to the right, in Persian to the left. */
const LATER = IS_RTL ? -1 : 1;

const clampStart = (index: number) => {
  'worklet';
  return Math.min(LAST_START, Math.max(0, index));
};
/** A whole number of physical pixels, or rounding would add up over a year of days. */
const chipWidth = (width: number) => Math.floor((width / WEEK) * PixelRatio.get()) / PixelRatio.get();

const Chip = React.memo(function Chip({ day, width, selected, today, calendar, theme, onSelect }: {
  day: string; width: number; selected: boolean; today: boolean; calendar: CalendarSystem; theme: Theme; onSelect: (day: string) => void;
}) {
  const { day: number, month } = dayParts(day, calendar);
  const color = selected ? theme.bg : theme.textSub;
  return (
    // No borders. Selected = full inverted fill; today = faint textMain tint; others = transparent.
    <TouchableOpacity
      onPress={() => onSelect(day)}
      accessibilityRole="button"
      accessibilityLabel={dayLabel(day, calendar, { weekday: true })}
      accessibilityState={{ selected }}
      style={{
        alignItems: 'center', paddingVertical: 7, borderRadius: 12, width: width - 5, marginHorizontal: 2.5,
        backgroundColor: selected ? theme.textMain : today ? hexToRgba(theme.textMain, theme.isDark ? 0.14 : 0.08) : 'transparent',
      }}
    >
      {/* The first of a month carries its name in place of the weekday. */}
      <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: number === 1 && !selected ? theme.textMain : color, fontSize: 9, fontWeight: number === 1 ? '900' : '800', textTransform: 'uppercase', letterSpacing: 0.4 }}>
        {number === 1 ? month : WEEKDAYS_SHORT[dayToDate(day).getDay()]}
      </Text>
      <Text style={{ color: selected ? theme.bg : today || number === 1 ? theme.textMain : theme.textSub, fontSize: 14, fontWeight: '900', marginTop: 2 }}>{num(number)}</Text>
    </TouchableOpacity>
  );
});

/** `show` brings a day to the middle. */
export type DateStripHandle = { show: (day: string, animated?: boolean) => void };

export const DateStrip = React.memo(function DateStrip({ ref, selected, today, calendar, theme, onSelect, onTodayVisible }: {
  ref?: React.Ref<DateStripHandle>;
  selected: string; today: string; calendar: CalendarSystem; theme: Theme;
  onSelect: (day: string) => void; onTodayVisible: (visible: boolean) => void;
}) {
  const firstDay = addDays(today, -DAYS_BACK);
  const startFor = (day: string) => clampStart(diffInDays(firstDay, day) - 3);
  // Index of the first visible day. `start` is where it rests or is on its way to.
  const start = useRef(startFor(selected));
  const position = useSharedValue(start.current);
  const [mounted, setMounted] = useState(() => ({ from: start.current, to: start.current }));
  const screenWidth = useWindowDimensions().width;
  const [chip, setChip] = useState(() => chipWidth(Math.max(0, screenWidth - LIST_PADDING)));

  // Everything it passes on the way is mounted before it gets there.
  const setOut = useCallback((from: number, to: number) => {
    start.current = to;
    setMounted({ from: Math.min(from, to), to: Math.max(from, to) });
    onTodayVisible(to <= DAYS_BACK && DAYS_BACK < to + WEEK);
  }, [onTodayVisible]);

  const show = (day: string, animated = true) => {
    const from = start.current;
    const to = startFor(day);
    const near = animated && Math.abs(to - from) <= FLICK_DAYS;
    setOut(near ? from : to, to);
    position.value = near ? withTiming(to, { duration: 300, easing: Easing.out(Easing.cubic) }) : to;
  };
  useImperativeHandle(ref, () => ({ show }));

  // The window moves with the date: past midnight everything is one day further back.
  const shownFor = useRef(today);
  useLayoutEffect(() => {
    if (shownFor.current === today) return;
    shownFor.current = today;
    show(selected, false);
  });

  // Letting go of the strip is not a tap on the day under the finger.
  const dragging = useRef(false);
  const setDragging = useCallback((on: boolean) => {
    if (on) dragging.current = true; else setTimeout(() => { dragging.current = false; }, 60);
  }, []);
  const select = useCallback((day: string) => { if (!dragging.current) onSelect(day); }, [onSelect]);

  const grabbedAt = useSharedValue(0);
  const drag = Gesture.Pan()
    // Sideways only: up and down belongs to the list, and a tap to the day under it.
    .activeOffsetX([-8, 8])
    .failOffsetY([-12, 12])
    .onStart(({ translationX }) => {
      runOnJS(setDragging)(true);
      cancelAnimation(position);
      grabbedAt.value = position.value + (LATER * translationX) / chip;
    })
    .onUpdate(({ translationX }) => { position.value = clampStart(grabbedAt.value - (LATER * translationX) / chip); })
    .onEnd(({ velocityX }) => {
      const speed = (-LATER * velocityX) / chip;
      const flick = Math.min(FLICK_DAYS, Math.max(-FLICK_DAYS, speed * FLICK_SECONDS));
      const to = clampStart(Math.round(position.value + flick));
      const distance = Math.abs(to - position.value);
      // An ease-out starts at three times its average speed, so this goes on at the finger's own.
      const duration = Math.min(700, Math.max(160, (3000 * distance) / Math.max(1, Math.abs(speed))));
      runOnJS(setOut)(Math.floor(position.value), to);
      position.value = withTiming(to, { duration, easing: Easing.out(Easing.cubic) });
    })
    .onFinalize(() => { runOnJS(setDragging)(false); });
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: -LATER * position.value * chip }] }));

  const from = Math.max(0, mounted.from - SPARE);
  const to = Math.min(DAYS, mounted.to + WEEK + SPARE);

  return (
    <View
      style={{ marginBottom: 15, minHeight: 48 }}
      // Out of sight it measures 0: keep the last real width.
      onLayout={({ nativeEvent }) => { if (nativeEvent.layout.width > 0) setChip(chipWidth(nativeEvent.layout.width)); }}
    >
      {chip > 0 && (
        <GestureDetector gesture={drag}>
          <View collapsable={false} style={{ width: chip * WEEK, alignSelf: 'center', overflow: 'hidden' }}>
            <Animated.View style={[{ flexDirection: 'row', width: chip * DAYS }, slide]}>
              <View style={{ width: from * chip }} />
              {Array.from({ length: to - from }, (_, i) => {
                const day = addDays(firstDay, from + i);
                return <Chip key={day} day={day} width={chip} selected={day === selected} today={day === today} calendar={calendar} theme={theme} onSelect={select} />;
              })}
            </Animated.View>
          </View>
        </GestureDetector>
      )}
    </View>
  );
});
