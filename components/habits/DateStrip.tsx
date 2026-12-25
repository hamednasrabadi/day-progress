/**
 * The days above the habits: seven at a time, scrolling from a month back to a year
 * ahead. Only the days around the visible week are mounted.
 */
import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { PixelRatio, ScrollView, TouchableOpacity, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { DAYS_AHEAD, DAYS_BACK, addDays, dayToDate, diffInDays } from '../../lib/days';
import { IS_RTL, num } from '../../lib/i18n';
import { WEEKDAYS_SHORT, dayLabel, dayParts } from '../../lib/i18n/dates';
import { hexToRgba, type Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import type { CalendarSystem } from '../../store/useAppStore';

const DAYS = DAYS_BACK + 1 + DAYS_AHEAD;
const WEEK = 7;
const LAST_START = DAYS - WEEK;
/** Days mounted before and after the visible week. */
const BEFORE = 14;
const AFTER = 21;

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
export type DateStripHandle = { show: (day: string) => void };

export const DateStrip = React.memo(function DateStrip({ ref, selected, today, calendar, theme, onSelect, onTodayVisible }: {
  ref?: React.Ref<DateStripHandle>;
  selected: string; today: string; calendar: CalendarSystem; theme: Theme;
  onSelect: (day: string) => void; onTodayVisible: (visible: boolean) => void;
}) {
  const scroller = useRef<ScrollView>(null);
  const firstDay = addDays(today, -DAYS_BACK);
  const startFor = (day: string) => Math.min(LAST_START, Math.max(0, diffInDays(firstDay, day) - 3));
  // Index of the first visible day, and the same rounded to whole weeks for mounting.
  const start = useRef(startFor(selected));
  const [week, setWeek] = useState(() => Math.floor(start.current / WEEK) * WEEK);
  // A whole number of physical pixels, or rounding would add up over a year of days.
  const [chip, setChip] = useState(0);

  const settle = useCallback((index: number) => {
    start.current = index;
    setWeek(Math.floor(index / WEEK) * WEEK);
    onTodayVisible(index <= DAYS_BACK && DAYS_BACK < index + WEEK);
  }, [onTodayVisible]);

  // Scroll positions are measured from the physical left, also in a right-to-left
  // layout (React Native does this on both platforms), where day 0 is at the far right.
  const toX = (offset: number) => (IS_RTL ? LAST_START * chip - offset : offset);
  const goTo = (index: number, animated: boolean) => {
    if (!animated) settle(index);
    scroller.current?.scrollTo({ x: toX(index * chip), y: 0, animated });
  };
  const show = (day: string) => {
    const index = startFor(day);
    goTo(index, Math.abs(index - start.current) <= BEFORE);
  };
  useImperativeHandle(ref, () => ({ show }));

  // The window moves with the date: past midnight everything is one day further back.
  const shownFor = useRef(today);
  useEffect(() => {
    if (shownFor.current === today) return;
    shownFor.current = today;
    goTo(startFor(selected), false);
  });

  const onScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!chip) return;
    const index = Math.min(LAST_START, Math.max(0, Math.round(toX(nativeEvent.contentOffset.x) / chip)));
    if (index !== start.current) settle(index);
  };

  const stops = useMemo(() => Array.from({ length: LAST_START + 1 }, (_, i) => i * chip), [chip]);
  const from = Math.max(0, week - BEFORE);
  const to = Math.min(DAYS, week + WEEK + AFTER);

  return (
    <View
      style={{ marginBottom: 15, minHeight: 48 }}
      onLayout={({ nativeEvent }) => {
        const ratio = PixelRatio.get();
        setChip(Math.floor((nativeEvent.layout.width / WEEK) * ratio) / ratio);
      }}
    >
      {chip > 0 && (
        <ScrollView
          // A new width means new positions: start over on the same day.
          key={chip}
          ref={scroller}
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToOffsets={stops}
          scrollEventThrottle={16}
          onScroll={onScroll}
          onContentSizeChange={() => goTo(start.current, false)}
          style={{ width: chip * WEEK, alignSelf: 'center' }}
          contentContainerStyle={{ width: chip * DAYS }}
        >
          <View style={{ width: from * chip }} />
          {Array.from({ length: to - from }, (_, i) => {
            const day = addDays(firstDay, from + i);
            return <Chip key={day} day={day} width={chip} selected={day === selected} today={day === today} calendar={calendar} theme={theme} onSelect={onSelect} />;
          })}
        </ScrollView>
      )}
    </View>
  );
});
