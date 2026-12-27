/**
 * The days on top of the diary, each in the color of its mood. A week; a tap on the
 * month's name opens the whole month in its place. Swiping or the arrows turn it, a tap
 * goes to the day, written or not. Days to come are only there to complete the week.
 */
import React from 'react';
import { LayoutAnimation, TouchableOpacity, View } from 'react-native';
import { Directions, Gesture, GestureDetector } from 'react-native-gesture-handler';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import type { CalendarSystem } from '../../store/useAppStore';
import { Text } from '../../lib/typography';
import { IS_RTL, num, tr } from '../../lib/i18n';
import { GREGORIAN_MONTHS, SHAMSI_MONTHS, WEEKDAYS, WEEKDAYS_MIN, WEEKDAYS_MIN_FROM_SATURDAY } from '../../lib/i18n/dates';
import { dayToDate } from '../../lib/days';
import { monthOf, partsOf, turnTo, weekOf } from '../../lib/diaryDays';
import { dirIcon } from '../../lib/rtl';
import { hexToRgba, moodById, type Paper } from './shared';
import { SkyTile } from './SkyTile';

/** "Dey", with its year when it is not this one. */
export function monthLabel(day: string, today: string, calSystem: CalendarSystem): string {
  const { year, month } = partsOf(day, calSystem);
  const name = (calSystem === 'shamsi' ? SHAMSI_MONTHS : GREGORIAN_MONTHS)[month - 1];
  return year === partsOf(today, calSystem).year ? name : `${name} ${num(year)}`;
}

export function DiaryCalendar({ today, day, shown, open, moods, calSystem, paper: C, onOpen, onTurn, onPick }: {
  today: string;
  /** The day the diary is at. */
  day: string;
  /** A day of the week or month on screen. */
  shown: string;
  /** The whole month instead of a week. */
  open: boolean;
  /** Days with entries, with the mood of the last one that has any. */
  moods: Map<string, string | undefined>;
  calSystem: CalendarSystem;
  paper: Paper;
  onOpen: (open: boolean) => void;
  onTurn: (to: string) => void;
  onPick: (day: string) => void;
}) {
  const span = open ? 'month' : 'week';
  const { days, blanks } = open ? monthOf(shown, calSystem) : { days: weekOf(shown, calSystem), blanks: 0 };
  // This month ends with this week: the rest of it is still to come.
  const end = weekOf(today, calSystem)[6];
  const older = turnTo(shown, -1, span, calSystem, today);
  const newer = turnTo(shown, 1, span, calSystem, today);
  const turn = (to: string | null) => { if (to) { Haptics.selectionAsync(); onTurn(to); } };
  const toggle = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    onOpen(!open);
  };
  // Older days are on the side the week starts from, so the finger pulls them in from there.
  const swipe = Gesture.Race(
    Gesture.Fling().direction(Directions.RIGHT).runOnJS(true).onEnd(() => turn(IS_RTL ? newer : older)),
    Gesture.Fling().direction(Directions.LEFT).runOnJS(true).onEnd(() => turn(IS_RTL ? older : newer)),
  );
  const arrow = (icon: 'chevron-left' | 'chevron-right', label: string, to: string | null) => (
    <TouchableOpacity onPress={() => turn(to)} disabled={!to} hitSlop={{ top: 6, bottom: 6 }} accessibilityRole="button" accessibilityLabel={label} style={{ width: 40, height: 36, alignItems: 'center', justifyContent: 'center', opacity: to ? 1 : 0.25 }}>
      <Feather name={dirIcon(icon)} size={20} color={C.sub} />
    </TouchableOpacity>
  );

  return (
    <GestureDetector gesture={swipe}>
      <View style={{ paddingHorizontal: 14, paddingBottom: 10, backgroundColor: C.bg, borderBottomWidth: 1, borderBottomColor: C.line }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', height: 40, paddingStart: 10 }}>
          <TouchableOpacity onPress={toggle} hitSlop={8} accessibilityRole="button" accessibilityState={{ expanded: open }} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Text style={{ color: C.ink, fontSize: 16, fontWeight: '800' }}>{monthLabel(shown, today, calSystem)}</Text>
            <Feather name={open ? 'chevron-up' : 'chevron-down'} size={16} color={C.sub} />
          </TouchableOpacity>
          <View style={{ flex: 1 }} />
          {day !== today || !days.includes(today) ? (
            <TouchableOpacity onPress={() => onPick(today)} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr('Back to today')} style={{ paddingHorizontal: 12, paddingVertical: 5, borderRadius: 100, borderWidth: 1, borderColor: C.line, backgroundColor: C.raised, marginEnd: 4 }}>
              <Text style={{ color: C.accent, fontSize: 12, fontWeight: '800' }}>{tr('Today')}</Text>
            </TouchableOpacity>
          ) : null}
          {arrow('chevron-left', tr('days|Earlier'), older)}
          {arrow('chevron-right', tr('days|Later'), newer)}
        </View>

        <View style={{ flexDirection: 'row' }}>
          {(calSystem === 'shamsi' ? WEEKDAYS_MIN_FROM_SATURDAY : WEEKDAYS_MIN).map((name, i) => (
            <Text key={i} style={{ width: `${100 / 7}%`, textAlign: 'center', color: C.faint, fontSize: 11, fontWeight: '800', paddingVertical: 4 }}>{name}</Text>
          ))}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {Array.from({ length: blanks }, (_, i) => <View key={i} style={{ width: `${100 / 7}%` }} />)}
          {days.filter((ymd) => ymd <= end).map((ymd) => {
            const written = moods.has(ymd);
            const mood = moodById(moods.get(ymd));
            const future = ymd > today;
            const here = ymd === day;
            const { date } = partsOf(ymd, calSystem);
            return (
              <TouchableOpacity
                key={ymd} onPress={() => onPick(ymd)} disabled={future} accessibilityRole="button" accessibilityState={{ selected: here, disabled: future }}
                accessibilityLabel={`${WEEKDAYS[dayToDate(ymd).getDay()]} ${num(date)}. ${written ? mood?.label ?? tr('Written') : tr('Nothing written')}`}
                style={{ width: `${100 / 7}%`, alignItems: 'center', paddingVertical: open ? 3 : 4, opacity: future ? 0.3 : 1 }}
              >
                <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: mood ? hexToRgba(mood.color, 0.3) : written ? C.line : 'transparent', borderWidth: 2, borderColor: here ? C.ink : 'transparent' }}>
                  <Text style={{ color: ymd === today ? C.accent : written ? C.ink : C.sub, fontSize: 15, fontWeight: ymd === today || here ? '800' : '600', fontVariant: ['tabular-nums'] }}>{num(date)}</Text>
                </View>
                {open ? null : <View style={{ height: 16, justifyContent: 'flex-end' }}>{mood ? <SkyTile mood={mood.id} size={14} radius={4} /> : null}</View>}
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </GestureDetector>
  );
}
