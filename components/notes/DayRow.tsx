/**
 * A day as one line: its sky, its date, and the first words written that day (or how it was, when
 * nothing was). A tap goes to the day's page.
 */
import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import type { CalendarSystem, Note } from '../../store/useAppStore';
import { Text } from '../../lib/typography';
import { num } from '../../lib/i18n';
import { WEEKDAYS } from '../../lib/i18n/dates';
import { dayToDate } from '../../lib/days';
import { partsOf } from '../../lib/diaryDays';
import { fieldsOf, isWordless } from '../../lib/noteFields';
import { withoutMedia } from '../../lib/noteMedia';
import { lineDirectionText, stripAllMarkdown } from '../../lib/notesRichText';
import { isRtl, textAlignFor } from '../../lib/rtl';
import { monthLabel } from './dayLabels';
import { moodById, type Paper } from './shared';
import { SkyTile } from './SkyTile';

/** The first line of words among a day's entries. */
export function firstWords(entries: Note[]): string {
  for (const n of entries) {
    const line = stripAllMarkdown(withoutMedia(n.content)).split('\n').find((l) => l.trim());
    if (n.title?.trim()) return n.title.trim();
    if (line) return line.trim();
  }
  return '';
}

export function DayRow({ day, today, entries, calSystem, paper: C, dark, onPress }: {
  day: string; today: string; entries: Note[]; calSystem: CalendarSystem; paper: Paper; dark: boolean; onPress: () => void;
}) {
  const mood = entries.find((n) => n.mood)?.mood ?? null;
  const words = entries.some((n) => !isWordless(fieldsOf(n)));
  const text = firstWords(entries);
  const rtl = isRtl(lineDirectionText(text));
  const title = `${WEEKDAYS[dayToDate(day).getDay()]} ${num(partsOf(day, calSystem).date)} ${monthLabel(day, today, calSystem)}`;
  return (
    <TouchableOpacity onPress={() => { Haptics.selectionAsync(); onPress(); }} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={title}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8, paddingHorizontal: 22 }}>
      <View style={{ width: 46, height: 46 }}><SkyTile mood={mood} words={words} dark={dark} radius={12} /></View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: C.ink, fontSize: 15, fontWeight: '700' }}>{title}</Text>
        <Text numberOfLines={1} style={{ color: C.sub, fontSize: 14, fontWeight: '500', marginTop: 1, textAlign: textAlignFor(rtl), writingDirection: rtl ? 'rtl' : 'ltr' }}>{text || moodById(mood)?.label || ''}</Text>
      </View>
    </TouchableOpacity>
  );
}
