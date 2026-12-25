/**
 * DiaryView — the diary's warm "Paper" reading surface.
 *
 * A different room from the Notes feed: cream by day / candle-lit by night, and nothing
 * on it but days, moods and words. On top the last seven days as a row of moods: an
 * empty one is an invitation to write about it, the calendar reaches any older day.
 * Below, the entries by day, each with its mood, its text and a small look at what is
 * attached. "On This Day" turns one-time use into a ritual.
 *
 * Sorted newest-first by the entry's own date (entryDate; createdAt for legacy
 * entries). Search narrows by substring and expands matches to full markdown.
 *
 * Self-skinned (Paper palette from isDarkMode) so the diary keeps its identity
 * regardless of the app theme — the Notes tab warms its own background to match.
 */
import React, { useMemo, useState } from 'react';
import { TouchableOpacity, View, ScrollView, Pressable } from 'react-native';
import { SERIF, Text } from '../../lib/typography';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { Feather } from '@expo/vector-icons';
import type { AudioMemo, Note, CalendarSystem } from '../../store/useAppStore';
import { MarkdownContent } from './MarkdownContent';
import { EmptyScene } from '../EmptyState';
import { AudioPlayer } from './AudioPlayer';
import { DiaryDatePicker } from './DiaryDatePicker';
import { VideoBlock } from './VideoBlock';
import { hexToRgba, moodById } from './shared';
import { isRtl, textAlignFor } from '../../lib/rtl';
import { lineDirectionText, stripAllMarkdown } from '../../lib/notesRichText';
import { isMediaLine, mediaAt, unplacedMedia, withoutMedia, type Media } from '../../lib/noteMedia';
import { compareEntries, daysAgo, daysSince, entryDateOf, entryTime, toYmd } from '../../lib/diaryDate';
import { num, tr } from '../../lib/i18n';
import { GREGORIAN_MONTHS, SHAMSI_MONTHS, WEEKDAYS_MIN, WEEKDAYS_SHORT, clockTime } from '../../lib/i18n/dates';
import { g2j } from '../../lib/shamsi';

/** Day, month name and year of an entry in the user's calendar. */
function dateParts(ms: number, cal: CalendarSystem): { day: number; month: string; year: number } {
  const d = new Date(ms);
  if (cal === 'gregorian') return { day: d.getDate(), month: GREGORIAN_MONTHS[d.getMonth()], year: d.getFullYear() };
  const [year, month, day] = g2j(d.getFullYear(), d.getMonth() + 1, d.getDate());
  return { day, month: SHAMSI_MONTHS[month - 1], year };
}

/** The small line under a day's number. */
function dayName(ms: number): string {
  const days = daysSince(ms);
  return days === 0 ? tr('Today') : days === 1 ? tr('Yesterday') : WEEKDAYS_SHORT[new Date(ms).getDay()];
}

function formatTimeOfDay(ms: number): string {
  return clockTime(new Date(ms), undefined, { hour: '2-digit', minute: '2-digit', hour12: false });
}

/**
 * The start of an entry for the timeline: its first four lines, with the photos and
 * memos placed among them. The others go below the text.
 */
function previewOf(note: Note): { items: (string | Media)[]; shown: Set<string>; more: boolean; single: boolean } {
  const items: (string | Media)[] = [];
  const shown = new Set<string>();
  const total = stripAllMarkdown(note.content).trim().split('\n').length;
  let lines = 0;
  for (const line of note.content.trim().split('\n')) {
    const media = mediaAt(line, note);
    if (lines === 4 && !media) break;
    if (media) { items.push(media); shown.add(media.name); continue; }
    const words = stripAllMarkdown(line);
    // Empty lines next to media are only there for the editor's cursor.
    if (isMediaLine(line) || (!words.trim() && typeof items[items.length - 1] !== 'string')) continue;
    items.push(words);
    lines++;
  }
  return { items, shown, more: total > 4, single: lines === 1 };
}

export function DiaryView({
  notes, isDarkMode, calSystem, marks, onOpen, onLongPress, onCreate,
  activeAudioUri, setActiveAudioUri, searchQuery,
}: {
  notes: Note[];
  theme: { bg: string; surface: string; border: string; textMain: string; textSub: string };
  isDarkMode: boolean;
  calSystem: CalendarSystem;
  /** Days with entries, in the colors of their moods. */
  marks: Record<string, string>;
  onOpen: (note: Note) => void;
  onLongPress: (note: Note) => void;
  /** Write about today, or about the given day. */
  onCreate: (day?: number) => void;
  activeAudioUri: string | null;
  setActiveAudioUri: (uri: string | null) => void;
  searchQuery: string;
}) {
  // Warm "Paper" skin — cream by day, candle-lit by night.
  const C = isDarkMode
    ? { bg: '#17130E', raised: '#211B13', ink: '#EAE1D2', sub: '#9A8E7B', faint: '#6E6453', line: '#2E2619', accent: '#D9913F' }
    : { bg: '#F4EEE1', raised: '#FBF7EE', ink: '#2A2420', sub: '#6F6555', faint: '#A89D8B', line: '#E4DBC9', accent: '#A6552B' };
  const onAccent = isDarkMode ? '#17130E' : '#FFFFFF';
  // Theme shape MarkdownContent / AudioPlayer expect — mapped to the warm palette.
  const warmTheme = { bg: C.bg, surface: C.raised, border: C.line, textMain: C.ink, textSub: C.sub };

  const [pickingDay, setPickingDay] = useState(false);
  const sorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base = q
      ? notes.filter(n => (n.title ?? '').toLowerCase().includes(q) || withoutMedia(n.content ?? '').toLowerCase().includes(q))
      : notes;
    return [...base].sort(compareEntries);
  }, [notes, searchQuery]);

  const voice = (memo: AudioMemo) => (
    <>
      {memo.name ? <Text numberOfLines={1} style={{ color: C.sub, fontSize: 11, fontWeight: '700', marginBottom: 6 }}>{memo.name}</Text> : null}
      <AudioPlayer uri={memo.uri} durationStr={memo.duration} theme={warmTheme} activeAudioUri={activeAudioUri} setActiveAudioUri={setActiveAudioUri} />
    </>
  );

  /** A photo or a video: across the text where it was placed, small in the row below it. */
  const picture = (media: Exclude<Media, { kind: 'voice' }>, as: 'wide' | 'thumb') => {
    if (media.kind === 'video') return <VideoBlock clip={media.clip} accent={C.accent} theme={warmTheme} player={{ activeAudioUri, setActiveAudioUri }} thumb={as === 'thumb' || media.clip.round ? 112 : 160} />;
    return <Image source={{ uri: media.uri }} contentFit="cover" style={{ ...(as === 'wide' ? { width: '100%', height: 160 } : { width: 112, height: 112 }), borderRadius: 12, backgroundColor: C.line }} />;
  };

  // "On This Day" — entries on this calendar date in previous years. Computed
  // BEFORE the empty-state early return so the hook count is stable.
  const onThisDay = useMemo(() => {
    if (searchQuery.trim()) return [];
    const now = new Date();
    const tm = now.getMonth(); const td = now.getDate(); const ty = now.getFullYear();
    return sorted
      .filter(n => { const d = new Date(entryDateOf(n)); return d.getMonth() === tm && d.getDate() === td && d.getFullYear() < ty; })
      .map(n => ({ note: n, yearsAgo: ty - new Date(entryDateOf(n)).getFullYear() }));
  }, [sorted, searchQuery]);

  if (sorted.length === 0) {
    const isFiltered = searchQuery.trim().length > 0;
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 34 }}>
        <View style={{ marginBottom: 20 }}><EmptyScene name={isFiltered ? 'lens' : 'book'} ink={C.sub} sun={C.accent} /></View>
        <Text style={{ fontFamily: SERIF, color: C.ink, fontSize: 22, marginBottom: 8 }}>
          {isFiltered ? tr('No matches.') : tr('Your diary is empty.')}
        </Text>
        <Text style={{ color: C.sub, fontSize: 14, fontWeight: '500', textAlign: 'center', lineHeight: 21, marginBottom: 26 }}>
          {isFiltered ? tr('Try a different search.') : tr('Start with one line about today. Future-you will be glad you did.')}
        </Text>
        {!isFiltered && (
          <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onCreate(); }}
            style={{ backgroundColor: C.accent, paddingHorizontal: 26, paddingVertical: 14, borderRadius: 100 }}>
            <Text style={{ color: onAccent, fontSize: 14, fontWeight: '900', letterSpacing: 0.3 }}>{tr("Write today's entry")}</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  const showHome = !searchQuery.trim();
  const tap = (move: () => void) => () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); move(); };
  // Newest first, so the first entry of a day is its latest.
  const week = [6, 5, 4, 3, 2, 1, 0].map((n) => ({ ago: n, ms: daysAgo(n), latest: sorted.find((note) => daysSince(entryDateOf(note)) === n) }));
  const days = sorted.reduce<Note[][]>((groups, note) => {
    const last = groups[groups.length - 1];
    if (last && toYmd(entryDateOf(last[0])) === toYmd(entryDateOf(note))) last.push(note);
    else groups.push([note]);
    return groups;
  }, []);

  const entry = (note: Note) => {
    const time = entryTime(note);
    const preview = previewOf(note);
    // In a search the text is shown whole and without media, so all of it goes below.
    const rest = unplacedMedia('', note).filter((media) => searchQuery.trim() || !preview.shown.has(media.name));
    const memos = rest.flatMap((media) => (media.kind === 'voice' ? [media.memo] : []));
    const pictures = rest.filter((media) => media.kind !== 'voice');
    const m = moodById(note.mood);
    const titleRtl = isRtl(lineDirectionText(note.title || ''));
    return (
      <Pressable
        key={note.id}
        onPress={tap(() => onOpen(note))}
        onLongPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); onLongPress(note); }}
        delayLongPress={400}
      >
        {m || time !== null || note.isLocked ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 24, marginBottom: 4 }}>
            {m ? (
              <>
                <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: hexToRgba(m.color, 0.2) }}>
                  <Feather name={m.icon} size={12} color={m.color} />
                </View>
                <Text style={{ color: C.sub, fontSize: 13, fontWeight: '700' }}>{m.label}</Text>
              </>
            ) : null}
            {note.isLocked && <Feather name="lock" size={11} color={C.faint} />}
            <View style={{ flex: 1 }} />
            {time !== null ? <Text style={{ color: C.faint, fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{formatTimeOfDay(time)}</Text> : null}
          </View>
        ) : null}
        {note.title ? (
          <Text style={{ fontFamily: SERIF, color: C.ink, fontSize: 19, fontWeight: '700', marginBottom: note.content ? 4 : 0, textAlign: textAlignFor(titleRtl), writingDirection: titleRtl ? 'rtl' : 'ltr' }} numberOfLines={2}>{note.title}</Text>
        ) : null}
        {searchQuery.trim() ? (
          <MarkdownContent text={note.content} theme={warmTheme} accent={C.accent} size="list" highlight={searchQuery} />
        ) : preview.items.map((item, i) => {
          if (typeof item !== 'string') return <View key={i} style={{ marginVertical: 8 }}>{item.kind === 'voice' ? voice(item.memo) : picture(item, 'wide')}</View>;
          // Each paragraph judges its own direction, so an English first line does
          // not pull the Persian ones after it to the left.
          const lineRtl = isRtl(lineDirectionText(item));
          return <Text key={i} numberOfLines={preview.single ? 4 : 2} style={{ fontFamily: SERIF, color: C.ink, fontSize: 17, lineHeight: 27, textAlign: textAlignFor(lineRtl), writingDirection: lineRtl ? 'rtl' : 'ltr' }}>{item}</Text>;
        })}
        {preview.more && !searchQuery.trim() ? (
          <Text style={{ fontFamily: SERIF, color: C.faint, fontSize: 16, lineHeight: 20, textAlign: textAlignFor(isRtl(lineDirectionText(note.content))) }}>…</Text>
        ) : null}
        {pictures.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginTop: 10 }}>
            {pictures.map((media) => <View key={media.name}>{picture(media, 'thumb')}</View>)}
          </ScrollView>
        )}
        {memos.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, marginTop: 10 }}>
            {memos.map((memo) => <View key={memo.id} style={{ minWidth: 160 }}>{voice(memo)}</View>)}
          </ScrollView>
        )}
      </Pressable>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 4, paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
        {showHome && (
          <View style={{ marginBottom: 10 }}>
            {/* ── THE WEEK ── a mood a day; an empty day can still be written */}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              {week.map(({ ago, ms, latest }) => {
                const m = moodById(latest?.mood);
                const { day } = dateParts(ms, calSystem);
                return (
                  <TouchableOpacity
                    key={ago} onPress={tap(() => (latest ? onOpen(latest) : onCreate(ms)))} style={{ alignItems: 'center', gap: 6, minWidth: 40, paddingVertical: 6 }}
                    accessibilityRole="button" accessibilityLabel={`${dayName(ms)} ${num(day)}. ${latest ? m?.label ?? tr('Written') : tr('Write about this day')}`}
                  >
                    <Text style={{ color: ago === 0 ? C.accent : C.faint, fontSize: 11, fontWeight: '800' }}>{WEEKDAYS_MIN[new Date(ms).getDay()]}</Text>
                    <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: m ? hexToRgba(m.color, 0.22) : latest ? C.line : 'transparent', borderWidth: latest ? 0 : 1, borderStyle: ago === 0 ? 'solid' : 'dashed', borderColor: ago === 0 ? C.accent : C.line }}>
                      {m ? <Feather name={m.icon} size={16} color={m.color} /> : <Feather name={latest ? 'edit-3' : 'plus'} size={latest ? 13 : 14} color={ago === 0 && !latest ? C.accent : C.faint} />}
                    </View>
                    <Text style={{ color: C.sub, fontSize: 12, fontWeight: ago === 0 ? '800' : '600', fontVariant: ['tabular-nums'] }}>{num(day)}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* ── WRITE ── today, or any day before it */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 }}>
              <TouchableOpacity onPress={tap(() => onCreate())} activeOpacity={0.8} style={{ flex: 1, height: 52, borderRadius: 26, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.raised, borderWidth: 1, borderColor: C.line }}>
                <Feather name="edit-3" size={16} color={C.accent} />
                <Text numberOfLines={1} style={{ flex: 1, fontFamily: SERIF, color: C.sub, fontSize: 17 }}>{week[6].latest ? tr('Add another moment') : tr('What’s on your mind?')}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={tap(() => setPickingDay(true))} accessibilityRole="button" accessibilityLabel={tr('Write about another day')} style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: C.raised, borderWidth: 1, borderColor: C.line }}>
                <Feather name="calendar" size={18} color={C.sub} />
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* ── ON THIS DAY ── the ritual hook */}
        {onThisDay.length > 0 && (
          <View style={{ marginTop: 18 }}>
            <Text style={{ color: C.faint, fontSize: 12, fontWeight: '800', marginBottom: 10 }}>{tr('On this day')}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 4 }}>
              {onThisDay.map(({ note, yearsAgo }) => {
                const titleRtl = isRtl(lineDirectionText(note.title || ''));
                const snippet = (withoutMedia(note.content || '').split('\n').find(l => l.trim()) || '').replace(/==\{[^}]+\}/g, '').replace(/[*=]/g, '').slice(0, 120);
                const snippetRtl = isRtl(lineDirectionText(snippet));
                return (
                  <Pressable key={note.id} onPress={tap(() => onOpen(note))}
                    style={{ width: 240, backgroundColor: C.raised, borderRadius: 18, borderWidth: 1, borderColor: C.line, paddingVertical: 14, paddingHorizontal: 18 }}>
                    <Text style={{ color: C.accent, fontSize: 11, fontWeight: '800', marginBottom: 6 }}>
                      {yearsAgo === 1 ? tr('1 year ago') : tr('{yearsAgo} years ago', { yearsAgo })}
                    </Text>
                    {note.title ? (
                      <Text numberOfLines={1} style={{ fontFamily: SERIF, color: C.ink, fontSize: 15, marginBottom: 4, textAlign: textAlignFor(titleRtl), writingDirection: titleRtl ? 'rtl' : 'ltr' }}>{note.title}</Text>
                    ) : null}
                    {snippet ? (
                      <Text numberOfLines={2} style={{ fontFamily: SERIF, color: C.sub, fontSize: 13, lineHeight: 19, textAlign: textAlignFor(snippetRtl), writingDirection: snippetRtl ? 'rtl' : 'ltr' }}>{snippet}</Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* ── THE DAYS ── */}
        {days.map((entries, i) => {
          const ms = entryDateOf(entries[0]);
          const { day, month, year } = dateParts(ms, calSystem);
          const before = i > 0 ? dateParts(entryDateOf(days[i - 1][0]), calSystem) : null;
          return (
            <View key={toYmd(ms)}>
              {before?.month === month && before.year === year ? null : (
                <Text style={{ color: C.faint, fontSize: 13, fontWeight: '800', marginTop: 22, marginBottom: 2 }}>
                  {year === dateParts(Date.now(), calSystem).year ? month : `${month} ${num(year)}`}
                </Text>
              )}
              <View style={{ flexDirection: 'row', gap: 14, paddingVertical: 16, borderBottomWidth: i === days.length - 1 ? 0 : 1, borderBottomColor: C.line }}>
                <View style={{ width: 50, alignItems: 'flex-start' }}>
                  <Text style={{ fontFamily: SERIF, color: C.ink, fontSize: 28, lineHeight: 34 }}>{num(day)}</Text>
                  <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: C.faint, fontSize: 11, fontWeight: '700' }}>{dayName(ms)}</Text>
                </View>
                <View style={{ flex: 1, gap: 20, paddingTop: 5 }}>{entries.map(entry)}</View>
              </View>
            </View>
          );
        })}
      </ScrollView>
      <DiaryDatePicker visible={pickingDay} choosing value={Date.now()} marks={marks} calSystem={calSystem} theme={warmTheme} onClose={() => setPickingDay(false)} onPick={(day) => { setPickingDay(false); setTimeout(() => onCreate(day), 50); }} />
    </View>
  );
}
