/**
 * Every day of the diary at once. The first tab is the year as skies, month by month; the second
 * is the days that have something in them, newest first. The filters (words, or one mood) and the
 * search work on both: in the skies the days that do not fit are dimmed, in the list they go.
 */
import React, { startTransition, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, TouchableOpacity, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import type { CalendarSystem, Note } from '../../store/useAppStore';
import { Text, TextInput } from '../../lib/typography';
import { IS_RTL, num, tr } from '../../lib/i18n';
import { GREGORIAN_MONTHS, SHAMSI_MONTHS, WEEKDAYS, WEEKDAYS_MIN, WEEKDAYS_MIN_FROM_SATURDAY } from '../../lib/i18n/dates';
import { partsOf } from '../../lib/diaryDays';
import { dayToDate } from '../../lib/days';
import { firstYear, monthsOfYear, yearOf } from '../../lib/diaryYear';
import { fieldsOf, isWordless } from '../../lib/noteFields';
import { withoutMedia } from '../../lib/noteMedia';
import { dirIcon, inputAlignFor, inputIsRtl } from '../../lib/rtl';
import { DayRow, firstWords } from './DayRow';
import { DayToCome, NOTHING_KEPT, type DayLook } from './DaySky';
import { monthLabel } from './dayLabels';
import { MOOD_OPTIONS, moodById, type Paper } from './shared';
import { SkyTile } from './SkyTile';

type Filter = { kind: 'all' } | { kind: 'words' } | { kind: 'mood'; mood: string };
type Item = { kind: 'month'; day: string; count: number } | { kind: 'day'; day: string };
type Tab = 'skies' | 'list';

type Month = ReturnType<typeof monthsOfYear>[number];

const GAP = 5;
const SIDE = 22;
/** Months drawn at once when the year opens; the ones further down follow without holding it up. */
const FIRST_MONTHS = 3;

const Day = React.memo(function Day({ ymd, label, mood, words, dim, ringed, ink, dark, onOpen }: DayLook & {
  ymd: string; label: string; dim: boolean; ringed: boolean; ink: string; dark: boolean; onOpen: (ymd: string) => void;
}) {
  return (
    <TouchableOpacity onPress={() => { Haptics.selectionAsync(); onOpen(ymd); }} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={label}
      style={{ flex: 1, aspectRatio: 1, borderRadius: 8, borderWidth: ringed ? 2 : 0, borderColor: ink, padding: ringed ? 1.5 : 0, opacity: dim ? 0.14 : 1 }}>
      <SkyTile mood={mood} words={words} dark={dark} radius={7} />
    </TouchableOpacity>
  );
});

/** Where the skies of a month stand, for a finger that moves over them. */
type Grid = { view: View | null; cells: (string | null)[] };

/** One month of skies. `dimmed`: a letter for each of its days, 1 for one that does not fit the search. */
const MonthSkies = React.memo(function MonthSkies({ month, name, looks, dimmed, written, today, peek, calSystem, paper: C, dark, onOpen, onGrid }: {
  month: Month; name: string; looks: Map<string, DayLook>; dimmed: string; written: number; today: string;
  /** The day under the finger, when it is one of this month's. */
  peek: string | null;
  calSystem: CalendarSystem; paper: Paper; dark: boolean; onOpen: (ymd: string) => void; onGrid: (month: number, grid: Grid) => void;
}) {
  const cells = useMemo(() => {
    const all: (string | null)[] = [...Array(month.blanks).fill(null), ...month.days];
    while (all.length % 7) all.push(null);
    return all;
  }, [month]);
  return (
    <View style={{ paddingHorizontal: SIDE, paddingTop: 18, paddingBottom: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, marginBottom: 8 }}>
        <Text style={{ color: C.ink, fontSize: 22, fontWeight: '300' }}>{name}</Text>
        {written > 0 ? <Text style={{ color: C.faint, fontSize: 12, fontWeight: '700' }}>{written === 1 ? tr('1 day written') : tr('{count} days written', { count: written })}</Text> : null}
      </View>
      <View ref={(view) => { onGrid(month.month, { view, cells }); }} collapsable={false} style={{ gap: GAP }}>
        {Array.from({ length: cells.length / 7 }, (_, w) => (
          <View key={w} style={{ flexDirection: 'row', gap: GAP }}>
            {cells.slice(w * 7, w * 7 + 7).map((ymd, i) => {
              if (!ymd) return <View key={i} style={{ flex: 1, aspectRatio: 1 }} />;
              if (ymd > today) return <DayToCome key={ymd} color={C.line} />;
              return (
                <Day
                  key={ymd} ymd={ymd} label={`${num(partsOf(ymd, calSystem).date)} ${name}`} {...(looks.get(ymd) ?? NOTHING_KEPT)}
                  dim={dimmed[w * 7 + i - month.blanks] === '1'} ringed={ymd === today || ymd === peek} ink={C.ink} dark={dark} onOpen={onOpen}
                />
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
});

export function DiaryYear({ today, byDay, looks, calSystem, paper: C, dark, onClose, onOpenDay, initialTab = 'skies' }: {
  today: string; byDay: Map<string, Note[]>;
  /** How the days with something in them show. */
  looks: Map<string, DayLook>;
  calSystem: CalendarSystem; paper: Paper; dark: boolean;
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
  // The letters show as they are typed; the skies follow right behind them.
  const q = useDeferredValue(query).trim().toLowerCase();
  const filtering = filter.kind !== 'all' || q !== '';

  // What each day says, lower-cased once, for the search.
  const searching = q !== '';
  const texts = useMemo(() => (searching ? new Map([...byDay].map(([ymd, entries]) => [ymd, entries.map((n) => `${n.title ?? ''}\n${withoutMedia(n.content)}`).join('\n').toLowerCase()] as const)) : null), [byDay, searching]);
  // The days that fit the filter and the search, among those with something in them.
  const fitting = useMemo(() => new Set([...byDay].filter(([ymd, entries]) => {
    if (!entries.length) return false;
    if (filter.kind === 'words' && !looks.get(ymd)?.words) return false;
    if (filter.kind === 'mood' && !entries.some((n) => n.mood === filter.mood)) return false;
    return !q || (texts?.get(ymd) ?? '').includes(q);
  }).map(([ymd]) => ymd)), [byDay, looks, texts, filter, q]);

  const names = calSystem === 'shamsi' ? SHAMSI_MONTHS : GREGORIAN_MONTHS;
  const months = useMemo(() => monthsOfYear(year, calSystem), [year, calSystem]);
  // The page is there at once, and the rest of its months a moment later, in pieces.
  const [all, setAll] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => startTransition(() => setAll(true)));
    return () => cancelAnimationFrame(frame);
  }, []);
  const items = useMemo<Item[]>(() => {
    if (tab !== 'list') return [];
    const days = [...fitting].sort().reverse();
    const key = (d: string) => { const p = partsOf(d, calSystem); return `${p.year}-${p.month}`; };
    const counts = new Map<string, number>();
    for (const d of days) counts.set(key(d), (counts.get(key(d)) ?? 0) + 1);
    return days.flatMap((d, i): Item[] => (i === 0 || key(days[i - 1]) !== key(d) ? [{ kind: 'month', day: d, count: counts.get(key(d)) ?? 0 }, { kind: 'day', day: d }] : [{ kind: 'day', day: d }]));
  }, [tab, fitting, calSystem]);

  const weekdays = calSystem === 'shamsi' ? WEEKDAYS_MIN_FROM_SATURDAY : WEEKDAYS_MIN;

  // Press and hold a sky, then drag: the day under the finger is shown in a sheet that stays, with a way in.
  // Each month is measured once, when the finger rests, and its skies are found by counting.
  const grids = useRef(new Map<number, Grid>());
  const onGrid = useCallback((month: number, grid: Grid) => { if (grid.view) grids.current.set(month, grid); else grids.current.delete(month); }, []);
  const rects = useRef<{ cells: (string | null)[]; x: number; y: number; w: number; h: number }[]>([]);
  const peeked = useRef<string | null>(null);
  const [peek, setPeek] = useState<string | null>(null);
  const measure = () => Promise.all([...grids.current.values()].map(({ view, cells }) => new Promise<(typeof rects.current)[number]>((done) => view!.measureInWindow((x, y, w, h) => done({ cells, x, y, w, h })))))
    .then((list) => { rects.current = list; });
  const pick = (x: number, y: number) => {
    const grid = rects.current.find((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
    if (!grid) return;
    const step = (grid.w + GAP) / 7;
    const along = IS_RTL ? grid.x + grid.w - x : x - grid.x;
    const [col, row] = [Math.floor(along / step), Math.floor((y - grid.y) / step)];
    // Between two skies is on neither.
    if (along - col * step > step - GAP || y - grid.y - row * step > step - GAP) return;
    const ymd = grid.cells[row * 7 + col];
    if (ymd && ymd <= today && ymd !== peeked.current) { peeked.current = ymd; Haptics.selectionAsync(); setPeek(ymd); }
  };
  const scrub = Gesture.Pan().activateAfterLongPress(300).runOnJS(true)
    .onStart((e) => { measure().then(() => pick(e.absoluteX, e.absoluteY)); })
    .onUpdate((e) => pick(e.absoluteX, e.absoluteY));
  const closePeek = () => { peeked.current = null; setPeek(null); };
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
          <GestureDetector gesture={scrub}>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: peek ? 230 : 120 }}>
              <View style={{ flexDirection: 'row', gap: 5, paddingHorizontal: 22, paddingTop: 2 }}>
                {weekdays.map((n, i) => <Text key={i} style={{ flex: 1, textAlign: 'center', color: C.faint, fontSize: 12, fontWeight: '700' }}>{n}</Text>)}
              </View>
              {(all ? months : months.slice(0, FIRST_MONTHS)).map((m) => (
                <MonthSkies
                  key={`${year}-${m.month}`} month={m} name={names[m.month - 1]} looks={looks} today={today} peek={peek && m.days.includes(peek) ? peek : null}
                  dimmed={filtering ? m.days.map((d) => (fitting.has(d) ? '0' : '1')).join('') : ''} written={m.days.filter((d) => fitting.has(d)).length}
                  calSystem={calSystem} paper={C} dark={dark} onOpen={onOpenDay} onGrid={onGrid}
                />
              ))}
            </ScrollView>
          </GestureDetector>
        ) : items.length === 0 ? (
          <View style={{ flex: 1, alignItems: 'center', paddingTop: 60 }}><Text style={{ color: C.sub, fontSize: 15, fontWeight: '600' }}>{tr('No matches.')}</Text></View>
        ) : (
          <FlashList data={items} getItemType={(i) => i.kind} keyExtractor={(i) => `${i.kind}:${i.day}`} extraData={[byDay, dark]} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 120 }}
            renderItem={({ item }) => item.kind === 'month' ? (
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, paddingHorizontal: 22, paddingTop: 20, paddingBottom: 6 }}>
                <Text style={{ color: C.ink, fontSize: 22, fontWeight: '300' }}>{monthLabel(item.day, today, calSystem)}</Text>
                <Text style={{ color: C.faint, fontSize: 12, fontWeight: '700' }}>{item.count === 1 ? tr('1 day written') : tr('{count} days written', { count: item.count })}</Text>
              </View>
            ) : <DayRow day={item.day} today={today} entries={byDay.get(item.day) ?? []} calSystem={calSystem} paper={C} dark={dark} query={q} onPress={() => onOpenDay(item.day)} />} />
        )}
      </View>
      {tab === 'skies' && peek ? <PeekSheet day={peek} today={today} entries={byDay.get(peek) ?? []} calSystem={calSystem} paper={C} dark={dark} onOpen={() => onOpenDay(peek)} onClose={closePeek} /> : null}
    </View>
  );
}

/** The day under the finger while scrubbing the skies: its sky, its date, its first words, and a way into its page. */
export function PeekSheet({ day, today, entries, calSystem, paper: C, dark, onOpen, onClose }: {
  day: string; today: string; entries: Note[]; calSystem: CalendarSystem; paper: Paper; dark: boolean; onOpen: () => void; onClose: () => void;
}) {
  const mood = entries.find((n) => n.mood)?.mood ?? null;
  const text = firstWords(entries);
  return (
    <View style={{ position: 'absolute', start: 14, end: 14, bottom: 18, borderRadius: 24, padding: 14, gap: 12, backgroundColor: C.raised, borderWidth: 1, borderColor: C.line, shadowColor: '#0B1A2B', shadowOpacity: 0.18, shadowRadius: 16, shadowOffset: { width: 0, height: 4 }, elevation: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ width: 64, height: 64 }}><SkyTile mood={mood} words={entries.length > 0 && entries.some((n) => !isWordless(fieldsOf(n)))} dark={dark} radius={16} /></View>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ color: C.ink, fontSize: 17, fontWeight: '700' }}>{`${WEEKDAYS[dayToDate(day).getDay()]} ${num(partsOf(day, calSystem).date)} ${monthLabel(day, today, calSystem)}`}</Text>
          <Text numberOfLines={2} style={{ color: C.sub, fontSize: 14.5, lineHeight: 22, marginTop: 2 }}>{text || moodById(mood)?.label || tr('Nothing written')}</Text>
        </View>
        <TouchableOpacity onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr('Close')} style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>
          <Feather name="x" size={18} color={C.faint} />
        </TouchableOpacity>
      </View>
      <TouchableOpacity onPress={onOpen} accessibilityRole="button" style={{ height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: C.accent }}>
        <Text style={{ color: C.onAccent, fontSize: 15, fontWeight: '700' }}>{tr('Open')}</Text>
      </TouchableOpacity>
    </View>
  );
}
