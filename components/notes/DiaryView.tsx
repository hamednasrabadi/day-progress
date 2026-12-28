/**
 * DiaryView: the diary in Dawn's own colors (white by day, navy by night). Today is the first page:
 * its sky, its plan, the question and the last five weeks. Under it come the last few days that
 * have something in them, and a way to all of them (the year, as skies or as a list).
 *
 * A day's page and the year open over it, and close back to where they were opened from. A day
 * without entries still has a page, so writing about last Tuesday is the same as writing about
 * today.
 *
 * Days are the entries' own (entryDate; createdAt for the oldest ones). A search shows the
 * days it was found on, as pages.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, Pressable, ScrollView, TouchableOpacity, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import * as Haptics from 'expo-haptics';
import type { CalendarSystem, Note } from '../../store/useAppStore';
import { Text } from '../../lib/typography';
import { tr } from '../../lib/i18n';
import { entryDateOf, pickEntryDate } from '../../lib/diaryDate';
import { addDays } from '../../lib/days';
import { entriesByDay } from '../../lib/diaryDays';
import { fieldsOf, isWordless } from '../../lib/noteFields';
import { withoutMedia } from '../../lib/noteMedia';
import { lineDirectionText, stripAllMarkdown } from '../../lib/notesRichText';
import { isRtl, textAlignFor } from '../../lib/rtl';
import { useToday } from '../../lib/useMinute';
import { EmptyScene } from '../EmptyState';
import { DiaryDay } from './DiaryDay';
import { DayRow } from './DayRow';
import { DiaryDayScreen } from './DiaryDayScreen';
import { DiaryYear } from './DiaryYear';
import type { CreateOpts } from './MoodDiaryComposer';
import type { PlayerState } from './MediaBlock';
import { paperOf, type Paper } from './shared';
import { NOTHING_KEPT, type DayLook } from './DaySky';

type Row =
  | { kind: 'day'; day: string; entries: Note[] }
  | { kind: 'memories'; day: string }
  | { kind: 'earlier'; day: string }
  | { kind: 'recent'; day: string; entries: Note[] }
  | { kind: 'all'; day: string };
/** What is open over the book: the year, or a day's page. */
type Screen = { kind: 'year' } | { kind: 'day'; day: string };

const NO_ENTRIES: Note[] = [];
const BOOK_PADDING = { paddingBottom: 120 };
const momentOf = (ymd: string) => pickEntryDate(ymd) ?? Date.now();

/** How many past days with something in them follow today. */
const RECENT = 5;

/** Entries from this date in earlier years. */
function Memories({ notes, paper: C, onOpen }: { notes: Note[]; paper: Paper; onOpen: (note: Note) => void }) {
  const year = new Date().getFullYear();
  const line = (text: string) => { const rtl = isRtl(lineDirectionText(text)); return { textAlign: textAlignFor(rtl), writingDirection: rtl ? 'rtl' as const : 'ltr' as const }; };
  return (
    <View style={{ paddingTop: 4, paddingBottom: 24 }}>
      <Text style={{ color: C.sub, fontSize: 13, fontWeight: '800', marginBottom: 10, paddingHorizontal: 24 }}>{tr('On this day')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 24 }}>
        {notes.map((note) => {
          const yearsAgo = year - new Date(entryDateOf(note)).getFullYear();
          const words = stripAllMarkdown(note.content).split('\n').find((l) => l.trim());
          return (
            <Pressable key={note.id} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onOpen(note); }} style={{ width: 250, backgroundColor: C.raised, borderRadius: 18, borderWidth: 1, borderColor: C.line, paddingVertical: 14, paddingHorizontal: 18 }}>
              <Text style={{ color: C.accent, fontSize: 12, fontWeight: '800', marginBottom: 6 }}>{yearsAgo === 1 ? tr('1 year ago') : tr('{yearsAgo} years ago', { yearsAgo })}</Text>
              {note.title ? <Text numberOfLines={1} style={{ color: C.ink, fontSize: 16, marginBottom: 4, ...line(note.title) }}>{note.title}</Text> : null}
              {words ? <Text numberOfLines={3} style={{ color: C.sub, fontSize: 15, lineHeight: 24, ...line(words) }}>{words}</Text> : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

export const DiaryView = React.memo(function DiaryView({ notes, isDarkMode, calSystem, onOpen, onLongPress, onCreate, onLine, onMood, player, searchQuery }: {
  notes: Note[];
  isDarkMode: boolean;
  calSystem: CalendarSystem;
  onOpen: (note: Note) => void;
  onLongPress: (note: Note) => void;
  /** Write about a day, beginning as `opts` says. */
  onCreate: (entryDate: number, opts?: CreateOpts) => void;
  /** Keep one line of words as an entry of a day. */
  onLine: (entryDate: number, text: string) => void;
  /** Keep a mood for a day, in `entry` when it is only a mood so far. Null takes it back. */
  onMood: (entryDate: number, mood: string | null, entry: Note | null) => void;
  player: PlayerState;
  searchQuery: string;
}) {
  const C = paperOf(isDarkMode);
  const today = useToday();
  const search = searchQuery.trim();

  // What is open over the book, the last one on top. Closing takes the top one off; a day
  // opened from another day takes its place.
  const [stack, setStack] = useState<Screen[]>([]);
  const [lastToday, setLastToday] = useState(today);
  if (lastToday !== today) { setLastToday(today); setStack([]); }
  const top = stack[stack.length - 1] ?? null;

  const byDay = useMemo(() => entriesByDay(notes), [notes]);
  // The first day with something in it: a new diary shows its first weeks until it is a month old.
  const since = useMemo(() => [...byDay.keys()].sort()[0] ?? null, [byDay]);
  const memories = useMemo(() => {
    const [year, date] = [today.slice(0, 4), today.slice(4)];
    return [...byDay].filter(([ymd]) => ymd.slice(4) === date && ymd.slice(0, 4) < year).flatMap(([, entries]) => entries.filter((n) => n.title || withoutMedia(n.content).trim()));
  }, [byDay, today]);
  const rows = useMemo<Row[]>(() => {
    if (search) {
      const q = search.toLowerCase();
      const found = notes.filter((n) => (n.title ?? '').toLowerCase().includes(q) || withoutMedia(n.content).toLowerCase().includes(q));
      return [...entriesByDay(found)].map(([ymd, entries]) => ({ kind: 'day', day: ymd, entries }));
    }
    const past = [...byDay].filter(([ymd, entries]) => ymd < today && entries.length > 0).sort(([a], [b]) => (a < b ? 1 : -1)).slice(0, RECENT);
    return [
      { kind: 'day', day: today, entries: byDay.get(today) ?? [] },
      ...(memories.length ? [{ kind: 'memories' as const, day: today }] : []),
      ...(past.length ? [{ kind: 'earlier' as const, day: today }, ...past.map(([ymd, entries]) => ({ kind: 'recent' as const, day: ymd, entries }))] : []),
      { kind: 'all', day: today },
    ];
  }, [search, notes, byDay, today, memories]);

  // These stay the same functions, so the skies rest while something else on the page changes.
  const openDay = useCallback((to: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const day = to > today ? today : to;
    setStack((s) => (s[s.length - 1]?.kind === 'day' ? [...s.slice(0, -1), { kind: 'day', day }] : [...s, { kind: 'day', day }]));
  }, [today]);
  const openYear = useCallback(() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setStack((s) => [...s, { kind: 'year' }]); }, []);
  const close = useCallback(() => setStack((s) => s.slice(0, -1)), []);
  // Back closes what is open, not the diary.
  const opened = stack.length > 0;
  useEffect(() => {
    if (!opened) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => { close(); return true; });
    return () => back.remove();
  }, [opened, close]);
  const looks = useMemo(() => new Map([...byDay].map(([ymd, entries]): [string, DayLook] =>
    [ymd, { mood: entries.find((n) => n.mood)?.mood ?? null, words: entries.some((n) => !isWordless(fieldsOf(n))) }])), [byDay]);
  const look = useCallback((ymd: string): DayLook => looks.get(ymd) ?? NOTHING_KEPT, [looks]);

  const yesterday = byDay.get(addDays(today, -1)) ?? NO_ENTRIES;
  const renderItem = useCallback(({ item }: { item: Row }) => {
    if (item.kind === 'memories') return <Memories notes={memories} paper={C} onOpen={onOpen} />;
    if (item.kind === 'earlier') return <Text style={{ color: C.ink, fontSize: 17, fontWeight: '700', paddingHorizontal: 22, paddingTop: 22, paddingBottom: 6 }}>{tr('days|Earlier')}</Text>;
    if (item.kind === 'recent') return <DayRow day={item.day} today={today} entries={item.entries} calSystem={calSystem} paper={C} dark={isDarkMode} onPress={() => openDay(item.day)} />;
    if (item.kind === 'all') {
      return (
        <View style={{ paddingHorizontal: 22, paddingTop: 16 }}>
          <TouchableOpacity onPress={openYear} activeOpacity={0.8} accessibilityRole="button" style={{ height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line, backgroundColor: C.raised }}>
            <Text style={{ color: C.ink, fontSize: 15, fontWeight: '700' }}>{tr('All days')}</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return (
      // Rows are recycled: the key gives every day its own players.
      <DiaryDay
        key={item.day} day={item.day} today={today} entries={item.entries} calSystem={calSystem} paper={C} dark={isDarkMode} player={player} search={search} look={look} since={since}
        onYesterday={() => openDay(addDays(today, -1))} onOpenDay={openDay} onYear={openYear}
        onOpen={onOpen} onLongPress={onLongPress} onCreate={(opts) => onCreate(momentOf(item.day), opts)} onLine={(text) => onLine(momentOf(item.day), text)} onMood={(mood, entry) => onMood(momentOf(item.day), mood, entry)}
        yesterday={yesterday}
      />
    );
  }, [memories, C, onOpen, today, calSystem, isDarkMode, openDay, openYear, player, search, look, since, onLongPress, onCreate, onLine, onMood, yesterday]);

  const searching = search && rows.length === 0;
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ flex: 1, display: top ? 'none' : 'flex' }}>
        {searching ? (
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 34 }}>
            <View style={{ marginBottom: 20 }}><EmptyScene name="lens" ink={C.sub} sun={C.accent} /></View>
            <Text style={{ color: C.ink, fontSize: 22, marginBottom: 8 }}>{tr('No matches.')}</Text>
            <Text style={{ color: C.sub, fontSize: 14, fontWeight: '500', textAlign: 'center', lineHeight: 21 }}>{tr('Try a different search.')}</Text>
          </View>
        ) : (
          <FlashList
            key={search ? 'found' : 'book'} data={rows} renderItem={renderItem} keyExtractor={(row) => `${row.kind}:${row.day}`} getItemType={(row) => row.kind}
            contentContainerStyle={BOOK_PADDING} showsVerticalScrollIndicator={false}
          />
        )}
      </View>
      {stack.some((s) => s.kind === 'year') ? (
        <View style={{ flex: 1, display: top?.kind === 'year' ? 'flex' : 'none' }}>
          <DiaryYear today={today} byDay={byDay} looks={looks} calSystem={calSystem} paper={C} dark={isDarkMode} onClose={close} onOpenDay={openDay} />
        </View>
      ) : null}
      {top?.kind === 'day' ? (
        <DiaryDayScreen
          day={top.day} today={today} entries={byDay.get(top.day) ?? []} calSystem={calSystem} paper={C} dark={isDarkMode} player={player} look={look}
          onClose={close} onGo={openDay} onOpen={onOpen} onLongPress={onLongPress}
          onCreate={() => onCreate(momentOf(top.day))} onMood={(mood, entry) => onMood(momentOf(top.day), mood, entry)}
        />
      ) : null}
    </View>
  );
});
