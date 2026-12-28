/** The weeks on the diary's first page: each day its sky, today ringed, a day to come only a dot. */
import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import type { CalendarSystem } from '../../store/useAppStore';
import { num, tr } from '../../lib/i18n';
import { WEEKDAYS } from '../../lib/i18n/dates';
import { Text } from '../../lib/typography';
import { dayToDate } from '../../lib/days';
import { partsOf } from '../../lib/diaryDays';
import type { Paper } from './shared';
import { SkyTile } from './SkyTile';

/** How a day shows: its mood and whether it has words. */
export type DayLook = { mood: string | null; words: boolean };
export const NOTHING_KEPT: DayLook = { mood: null, words: false };

type Props = { calSystem: CalendarSystem; paper: Paper; dark: boolean; onOpen: (ymd: string) => void };

const Day = React.memo(function Day({ ymd, here, mood, words, calSystem, paper: C, dark, onOpen }: Props & DayLook & { ymd: string; here: boolean }) {
  return (
    <TouchableOpacity
      onPress={() => { Haptics.selectionAsync(); onOpen(ymd); }} activeOpacity={0.7} accessibilityRole="button"
      accessibilityLabel={`${WEEKDAYS[dayToDate(ymd).getDay()]} ${num(partsOf(ymd, calSystem).date)}. ${mood ? tr('Written') : tr('Nothing written')}`}
      style={{ flex: 1, aspectRatio: 1, borderRadius: 11, borderWidth: 2, borderColor: here ? C.ink : 'transparent', padding: here ? 2 : 0 }}
    >
      <SkyTile mood={mood} words={words} dark={dark} radius={9} />
    </TouchableOpacity>
  );
});

/** Rows of seven days. */
export function DaySkies({ rows, today, look, ...rest }: Props & { rows: string[][]; today: string; look: (ymd: string) => DayLook }) {
  return (
    <View style={{ gap: 7 }}>
      {rows.map((row) => (
        <View key={row[0]} style={{ flexDirection: 'row', gap: 7 }}>
          {row.map((ymd) => (ymd > today ? <DayToCome key={ymd} color={rest.paper.line} /> : <Day key={ymd} ymd={ymd} here={ymd === today} {...look(ymd)} {...rest} />))}
        </View>
      ))}
    </View>
  );
}

export const DayToCome = ({ color }: { color: string }) => (
  <View style={{ flex: 1, aspectRatio: 1, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: 3, height: 3, borderRadius: 2, backgroundColor: color }} /></View>
);

/** The weeks with their title, and the way into the year. */
export function Weeks({ title, paper: C, onYear, children }: { title: string; paper: Paper; onYear: () => void; children: React.ReactNode }) {
  return (
    <View style={{ marginTop: 18 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
        <Text style={{ flex: 1, color: C.ink, fontSize: 17, fontWeight: '700' }}>{title}</Text>
        <TouchableOpacity onPress={() => { Haptics.selectionAsync(); onYear(); }} hitSlop={8} accessibilityRole="button" style={{ paddingHorizontal: 12, paddingVertical: 5, borderRadius: 99, borderWidth: 1, borderColor: C.line }}>
          <Text style={{ color: C.sub, fontSize: 12.5, fontWeight: '700' }}>{tr('Year')}</Text>
        </TouchableOpacity>
      </View>
      {children}
    </View>
  );
}
