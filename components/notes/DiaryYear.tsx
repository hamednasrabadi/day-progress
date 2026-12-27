/**
 * Every day of the diary at once. The first tab is the year as skies, month by month; the second
 * is the days that have something in them, newest first. The filters (words, or one mood) and the
 * search work on both: in the skies the days that do not fit are dimmed, in the list they go.
 */
import React, { useMemo, useState } from 'react';
import { ScrollView, TouchableOpacity, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import type { CalendarSystem, Note } from '../../store/useAppStore';
import { Text, TextInput } from '../../lib/typography';
import { num, tr } from '../../lib/i18n';
import { GREGORIAN_MONTHS, SHAMSI_MONTHS, WEEKDAYS_MIN, WEEKDAYS_MIN_FROM_SATURDAY } from '../../lib/i18n/dates';
import { partsOf } from '../../lib/diaryDays';
import { firstYear, monthsOfYear, yearOf } from '../../lib/diaryYear';
import { fieldsOf, isWordless } from '../../lib/noteFields';
import { withoutMedia } from '../../lib/noteMedia';
import { dirIcon, inputAlignFor, inputIsRtl } from '../../lib/rtl';
import { DayRow } from './DayRow';
import { monthLabel } from './dayLabels';
import { MOOD_OPTIONS, type Paper } from './shared';
import { SkyTile } from './SkyTile';

type Filter = { kind: 'all' } | { kind: 'words' } | { kind: 'mood'; mood: string };
type Item = { kind: 'month'; day: string; count: number } | { kind: 'day'; day: string };
type Tab = 'skies' | 'list';

const hasWords = (n: Note) => !isWordless(fieldsOf(n));

export function DiaryYear({ today, byDay, calSystem, paper: C, dark, onClose, onOpenDay, initialTab = 'skies' }: {
  today: string; byDay: Map<string, Note[]>; calSystem: CalendarSystem; paper: Paper; dark: boolean;
  onClose: () => void; onOpenDay: (ymd: string) => void;
  /** The tab it opens on. */
  initialTab?: Tab;
}) {
  const thisYear = yearOf(today, calSystem);
  const first = useMemo(() => firstYear(byDay.keys(), thisYear, calSystem), [byDay, thisYear, calSystem]);
  const [year, setYear] = useState(thisYear);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [filter, setFilter] = useState<Filter>({ kind: 'all' });
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const filtering = filter.kind !== 'all' || q !== '';

  // What each day says, lower-cased once, for the search.
  const texts = useMemo(() => new Map([...byDay].map(([ymd, entries]) => [ymd, entries.map((n) => `${n.title ?? ''}\n${withoutMedia(n.content)}`).join('\n').toLowerCase()] as const)), [byDay]);
  const fits = (ymd: string) => {
    const entries = byDay.get(ymd);
    if (!entries?.length) return !filtering;
    if (filter.kind === 'words' && !entries.some(hasWords)) return false;
    if (filter.kind === 'mood' && !entries.some((n) => n.mood === filter.mood)) return false;
    return !q || (texts.get(ymd) ?? '').includes(q);
  };
  const look = (ymd: string) => { const e = byDay.get(ymd) ?? []; return { mood: e.find((n) => n.mood)?.mood ?? null, words: e.some(hasWords) }; };

  const names = calSystem === 'shamsi' ? SHAMSI_MONTHS : GREGORIAN_MONTHS;
  const months = useMemo(() => monthsOfYear(year, calSystem), [year, calSystem]);
  const items = useMemo<Item[]>(() => {
    const days = [...byDay.keys()].filter(fits).sort().reverse();
    const key = (d: string) => { const p = partsOf(d, calSystem); return `${p.year}-${p.month}`; };
    const counts = new Map<string, number>();
    for (const d of days) counts.set(key(d), (counts.get(key(d)) ?? 0) + 1);
    return days.flatMap((d, i): Item[] => (i === 0 || key(days[i - 1]) !== key(d) ? [{ kind: 'month', day: d, count: counts.get(key(d)) ?? 0 }, { kind: 'day', day: d }] : [{ kind: 'day', day: d }]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [byDay, texts, filter, q, calSystem]);

  const names5 = calSystem === 'shamsi' ? WEEKDAYS_MIN_FROM_SATURDAY : WEEKDAYS_MIN;
  const chip = (label: React.ReactNode, on: boolean, press: () => void, key: string, text: string) => (
    <TouchableOpacity key={key} onPress={() => { Haptics.selectionAsync(); press(); }} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={text}
      style={{ height: 34, paddingHorizontal: 14, borderRadius: 17, flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: on ? C.accent : 'transparent', borderWidth: 1, borderColor: on ? C.accent : C.line }}>
      {label}
    </TouchableOpacity>
  );
  const chipText = (text: string, on: boolean) => <Text style={{ color: on ? C.onAccent : C.sub, fontSize: 13, fontWeight: '700' }}>{text}</Text>;
  const arrow = (by: -1 | 1, icon: 'chevron-left' | 'chevron-right', enabled: boolean) => (
    <TouchableOpacity onPress={() => { Haptics.selectionAsync(); setYear(year + by); }} disabled={!enabled} hitSlop={8} accessibilityRole="button" style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center', opacity: enabled ? 1 : 0.25 }}>
      <Feather name={dirIcon(icon)} size={20} color={C.sub} />
    </TouchableOpacity>
  );

  const month = ({ item }: { item: typeof months[number] }) => {
    const cells: (string | null)[] = [...Array(item.blanks).fill(null), ...item.days];
    while (cells.length % 7) cells.push(null);
    const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
    const written = item.days.filter((d) => byDay.has(d) && fits(d)).length;
    return (
      <View style={{ paddingHorizontal: 22, paddingTop: 18, paddingBottom: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, marginBottom: 8 }}>
          <Text style={{ color: C.ink, fontSize: 22, fontWeight: '300' }}>{names[item.month - 1]}</Text>
          {written > 0 ? <Text style={{ color: C.faint, fontSize: 12, fontWeight: '700' }}>{written === 1 ? tr('1 day written') : tr('{count} days written', { count: written })}</Text> : null}
        </View>
        <View style={{ gap: 5 }}>
          {weeks.map((week, w) => (
            <View key={w} style={{ flexDirection: 'row', gap: 5 }}>
              {week.map((ymd, i) => {
                if (!ymd) return <View key={i} style={{ flex: 1, aspectRatio: 1 }} />;
                if (ymd > today) return <View key={ymd} style={{ flex: 1, aspectRatio: 1, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: 3, height: 3, borderRadius: 2, backgroundColor: C.line }} /></View>;
                const l = look(ymd);
                return (
                  <TouchableOpacity key={ymd} onPress={() => { Haptics.selectionAsync(); onOpenDay(ymd); }} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={`${num(partsOf(ymd, calSystem).date)} ${names[item.month - 1]}`}
                    style={{ flex: 1, aspectRatio: 1, borderRadius: 8, borderWidth: ymd === today ? 2 : 0, borderColor: C.ink, padding: ymd === today ? 1.5 : 0, opacity: fits(ymd) ? 1 : 0.14 }}>
                    <SkyTile mood={l.mood} words={l.words} dark={dark} radius={7} />
                  </TouchableOpacity>
                );
              })}
            </View>
          ))}
        </View>
      </View>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingTop: 6 }}>
        <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onClose(); }} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr('Close')} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
          <Feather name="x" size={22} color={C.sub} />
        </TouchableOpacity>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
          {tab === 'skies' ? arrow(-1, 'chevron-left', year > first) : null}
          <Text style={{ color: C.ink, fontSize: 18, fontWeight: '700', minWidth: tab === 'skies' ? 90 : 0, textAlign: 'center' }}>{tab === 'skies' ? num(year) : tr('All days')}</Text>
          {tab === 'skies' ? arrow(1, 'chevron-right', year < thisYear) : null}
        </View>
        <View style={{ width: 40 }} />
      </View>

      <View style={{ flexDirection: 'row', gap: 6, marginHorizontal: 22, marginTop: 6, padding: 3, borderRadius: 14, backgroundColor: C.soft }}>
        {([['skies', tr('Skies')], ['list', tr('List')]] as const).map(([id, label]) => (
          <TouchableOpacity key={id} onPress={() => { Haptics.selectionAsync(); setTab(id); }} accessibilityRole="tab" accessibilityState={{ selected: tab === id }} style={{ flex: 1, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: tab === id ? C.raised : 'transparent' }}>
            <Text style={{ color: tab === id ? C.ink : C.sub, fontSize: 14, fontWeight: '700' }}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={{ marginHorizontal: 22, marginTop: 10, height: 40, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, backgroundColor: C.raised, borderWidth: 1, borderColor: C.line }}>
        <Feather name="search" size={16} color={C.faint} />
        <TextInput value={query} onChangeText={setQuery} placeholder={tr('Search the diary')} placeholderTextColor={C.faint} returnKeyType="search" autoCorrect={false}
          style={{ flex: 1, color: C.ink, fontSize: 15, padding: 0, textAlign: inputAlignFor(inputIsRtl(query)) }} />
        {query ? <TouchableOpacity onPress={() => setQuery('')} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr('Close')}><Feather name="x" size={16} color={C.faint} /></TouchableOpacity> : null}
      </View>

      <View style={{ height: 52 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 22, alignItems: 'center' }} style={{ flexGrow: 0, height: 52 }}>
          {chip(chipText(tr('All'), filter.kind === 'all'), filter.kind === 'all', () => setFilter({ kind: 'all' }), 'all', tr('All'))}
          {chip(chipText(tr('With words'), filter.kind === 'words'), filter.kind === 'words', () => setFilter(filter.kind === 'words' ? { kind: 'all' } : { kind: 'words' }), 'words', tr('With words'))}
          {MOOD_OPTIONS.map((m) => {
            const on = filter.kind === 'mood' && filter.mood === m.id;
            return chip(<><View style={{ width: 20, height: 20 }}><SkyTile mood={m.id} dark={dark} radius={6} /></View>{chipText(m.label, on)}</>, on, () => setFilter(on ? { kind: 'all' } : { kind: 'mood', mood: m.id }), m.id, m.label);
          })}
        </ScrollView>
      </View>

      <View style={{ flex: 1 }}>
        {tab === 'skies' ? (
          <FlashList data={months} renderItem={month} keyExtractor={(m) => `${year}-${m.month}`} extraData={[filter, q, byDay, dark]} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 120 }}
            ListHeaderComponent={(
              <View style={{ flexDirection: 'row', gap: 5, paddingHorizontal: 22, paddingTop: 2 }}>
                {names5.map((n, i) => <Text key={i} style={{ flex: 1, textAlign: 'center', color: C.faint, fontSize: 12, fontWeight: '700' }}>{n}</Text>)}
              </View>
            )} />
        ) : items.length === 0 ? (
          <View style={{ flex: 1, alignItems: 'center', paddingTop: 60 }}><Text style={{ color: C.sub, fontSize: 15, fontWeight: '600' }}>{tr('No matches.')}</Text></View>
        ) : (
          <FlashList data={items} getItemType={(i) => i.kind} keyExtractor={(i) => `${i.kind}:${i.day}`} extraData={[byDay, dark]} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 120 }}
            renderItem={({ item }) => item.kind === 'month' ? (
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, paddingHorizontal: 22, paddingTop: 20, paddingBottom: 6 }}>
                <Text style={{ color: C.ink, fontSize: 22, fontWeight: '300' }}>{monthLabel(item.day, today, calSystem)}</Text>
                <Text style={{ color: C.faint, fontSize: 12, fontWeight: '700' }}>{item.count === 1 ? tr('1 day written') : tr('{count} days written', { count: item.count })}</Text>
              </View>
            ) : <DayRow day={item.day} today={today} entries={byDay.get(item.day) ?? []} calSystem={calSystem} paper={C} dark={dark} onPress={() => onOpenDay(item.day)} />} />
        )}
      </View>
    </View>
  );
}
