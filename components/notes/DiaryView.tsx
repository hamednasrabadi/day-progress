/**
 * DiaryView: the diary as a book of days, on paper of its own (cream by day, candle-lit
 * by night). The calendar stays on top and the days are turned under it, newest first.
 *
 * The two go together: a tap on a day goes to its page, and scrolling the pages moves the
 * calendar along. A day without entries gets a blank page in its place, so writing about
 * last Tuesday is the same as writing about today. Today's page is always the first.
 *
 * Days are the entries' own (entryDate; createdAt for the oldest ones). A search shows the
 * days it was found on, without the calendar.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import * as Haptics from 'expo-haptics';
import type { CalendarSystem, Note } from '../../store/useAppStore';
import { SERIF, Text } from '../../lib/typography';
import { tr } from '../../lib/i18n';
import { entryDateOf, pickEntryDate, toYmd } from '../../lib/diaryDate';
import { diaryRows, entriesByDay, type DiaryRow } from '../../lib/diaryDays';
import { withoutMedia } from '../../lib/noteMedia';
import { lineDirectionText, stripAllMarkdown } from '../../lib/notesRichText';
import { isRtl, textAlignFor } from '../../lib/rtl';
import { EmptyScene } from '../EmptyState';
import { DiaryCalendar, monthLabel } from './DiaryCalendar';
import { DiaryDay } from './DiaryDay';
import type { PlayerState } from './MediaBlock';
import { paperOf, type Paper } from './shared';

type Row = DiaryRow<Note> | { kind: 'memories'; day: string } | { kind: 'empty'; day: string };

/** Today as YYYY-MM-DD. The app can stay open past midnight. */
function useToday(): string {
  const [today, setToday] = useState(() => toYmd(Date.now()));
  useEffect(() => {
    const check = () => setToday(toYmd(Date.now()));
    const timer = setInterval(check, 60000);
    const sub = AppState.addEventListener('change', check);
    return () => { clearInterval(timer); sub.remove(); };
  }, []);
  return today;
}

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
              {note.title ? <Text numberOfLines={1} style={{ fontFamily: SERIF, color: C.ink, fontSize: 16, marginBottom: 4, ...line(note.title) }}>{note.title}</Text> : null}
              {words ? <Text numberOfLines={3} style={{ fontFamily: SERIF, color: C.sub, fontSize: 15, lineHeight: 24, ...line(words) }}>{words}</Text> : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

export function DiaryView({ notes, isDarkMode, calSystem, onOpen, onLongPress, onCreate, onMood, player, searchQuery }: {
  notes: Note[];
  isDarkMode: boolean;
  calSystem: CalendarSystem;
  onOpen: (note: Note) => void;
  onLongPress: (note: Note) => void;
  /** Write about a day. */
  onCreate: (entryDate: number) => void;
  /** Keep a mood for a day, in `entry` when it is only a mood so far. Null takes it back. */
  onMood: (entryDate: number, mood: string | null, entry: Note | null) => void;
  player: PlayerState;
  searchQuery: string;
}) {
  const C = paperOf(isDarkMode);
  const today = useToday();
  const search = searchQuery.trim();

  // Where the diary is, the week or month the calendar shows, and the day picked last: it has a
  // page even without entries.
  const [day, setDay] = useState(today);
  const [shown, setShown] = useState(today);
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<{ day: string } | null>(null);
  const [lastToday, setLastToday] = useState(today);
  if (lastToday !== today) { setLastToday(today); setDay(today); setShown(today); setPicked(null); }

  const byDay = useMemo(() => entriesByDay(notes), [notes]);
  const moods = useMemo(() => new Map([...byDay].map(([ymd, entries]) => [ymd, entries.find((n) => n.mood)?.mood] as const)), [byDay]);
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
    const [first, ...rest] = diaryRows(byDay, today, picked?.day ?? null, calSystem);
    return [first, ...(memories.length ? [{ kind: 'memories' as const, day: today }] : []), ...rest, ...(byDay.size === 0 && !picked ? [{ kind: 'empty' as const, day: today }] : [])];
  }, [search, notes, byDay, today, picked, calSystem, memories]);

  const list = useRef<FlashListRef<Row>>(null);
  const { height } = useWindowDimensions();
  // The calendar follows the pages only while a finger moves them, not on the way to a picked day.
  const byHand = useRef(true);
  const goTo = (to: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    byHand.current = false;
    setDay(to);
    setShown(to);
    setOpen(false);
    setPicked({ day: to });
  };
  // After the rows are in: a blank page is only just there.
  useEffect(() => {
    if (!picked) return;
    const index = rows.findIndex((row) => row.kind === 'day' && row.day === picked.day);
    if (index < 0) return;
    let stopped = false;
    const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
    // Near pages are rolled to, far ones jumped to: pages get their real height only once they
    // are drawn, and rolling past them would end at the wrong place. Then the page is put
    // right under the calendar until its place no longer changes. The list alone stops short
    // of the room below the last page.
    const go = async () => {
      const near = Math.abs(index - (list.current?.getFirstVisibleIndex() ?? 0)) < 3;
      // It refuses a row it does not know yet; the rounds below wait for it.
      await list.current?.scrollToIndex({ index, animated: near }).catch(() => {});
      if (near) await wait(200);
      for (let round = 0, at = -1; round < 6; round++) {
        const pages = list.current;
        if (!pages || stopped || byHand.current) return;
        const y = pages.getLayout(index)?.y;
        if (y !== undefined && y === at) return;
        if (y !== undefined) { at = y; pages.scrollToOffset({ offset: y + pages.getFirstItemOffset(), animated: false, skipFirstItemOffset: true }); }
        await wait(80);
      }
    };
    go().catch((e) => console.warn('[diary] could not go to the day', e));
    return () => { stopped = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once for every pick, with the rows it made
  }, [picked]);
  const follow = () => {
    if (!byHand.current || !list.current) return;
    const at = rows[list.current.getFirstVisibleIndex()]?.day;
    if (at && at !== day) { setDay(at); if (!open) setShown(at); }
  };

  const momentOf = (ymd: string) => pickEntryDate(ymd) ?? Date.now();
  const renderItem = ({ item }: { item: Row }) => {
    if (item.kind === 'memories') return <Memories notes={memories} paper={C} onOpen={onOpen} />;
    if (item.kind === 'empty') {
      return (
        <View style={{ alignItems: 'center', paddingTop: 34, paddingHorizontal: 40 }}>
          <EmptyScene name="book" ink={C.sub} sun={C.accent} />
          <Text style={{ fontFamily: SERIF, color: C.ink, fontSize: 20, marginTop: 18, marginBottom: 6 }}>{tr('Your diary is empty.')}</Text>
          <Text style={{ color: C.sub, fontSize: 14, fontWeight: '500', textAlign: 'center', lineHeight: 22 }}>{tr('Start with one line about today. Future-you will be glad you did.')}</Text>
        </View>
      );
    }
    if (item.kind === 'month') {
      return (
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 14, paddingHorizontal: 24, paddingTop: 26, paddingBottom: 6, borderTopWidth: 1, borderTopColor: C.line }}>
          <Text style={{ fontFamily: SERIF, color: C.ink, fontSize: 28, lineHeight: 40 }}>{monthLabel(item.day, today, calSystem)}</Text>
          {item.count > 0 ? <Text style={{ color: C.faint, fontSize: 13, fontWeight: '700' }}>{item.count === 1 ? tr('1 day written') : tr('{count} days written', { count: item.count })}</Text> : null}
        </View>
      );
    }
    return (
      // Rows are recycled: the key gives every day its own players.
      <DiaryDay
        key={item.day} day={item.day} today={today} entries={item.entries} calSystem={calSystem} paper={C} player={player} search={search} picked={item.day === picked?.day}
        onOpen={onOpen} onLongPress={onLongPress} onCreate={() => onCreate(momentOf(item.day))} onMood={(mood, entry) => onMood(momentOf(item.day), mood, entry)}
      />
    );
  };

  if (search && rows.length === 0) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 34 }}>
        <View style={{ marginBottom: 20 }}><EmptyScene name="lens" ink={C.sub} sun={C.accent} /></View>
        <Text style={{ fontFamily: SERIF, color: C.ink, fontSize: 22, marginBottom: 8 }}>{tr('No matches.')}</Text>
        <Text style={{ color: C.sub, fontSize: 14, fontWeight: '500', textAlign: 'center', lineHeight: 21 }}>{tr('Try a different search.')}</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {search ? null : (
        <DiaryCalendar today={today} day={day} shown={shown} open={open} moods={moods} calSystem={calSystem} paper={C} onOpen={(next) => { setOpen(next); if (!next) setShown(day); }} onTurn={setShown} onPick={goTo} />
      )}
      <FlashList
        // The room below lets the first days of the book come up to the calendar too.
        key={search ? 'found' : 'book'} ref={list} data={rows} renderItem={renderItem} keyExtractor={(row) => `${row.kind}:${row.day}`} getItemType={(row) => row.kind}
        extraData={[C, picked, player.activeAudioUri]} contentContainerStyle={{ paddingBottom: picked ? height * 0.6 : 120 }} showsVerticalScrollIndicator={false}
        scrollEventThrottle={64} onScrollBeginDrag={() => { byHand.current = true; }} onScroll={follow}
      />
    </View>
  );
}
