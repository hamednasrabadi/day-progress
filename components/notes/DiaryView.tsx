/**
 * DiaryView — the diary's warm "Paper" reading surface.
 *
 * A different room from the Notes feed: cream by day / candle-lit by night,
 * serif type, and a calm vertical reading flow instead of stacked cards. The top
 * is a greeting + an inviting "today" door (→ the Mood-door composer); below,
 * entries flow under big serif date headers, each a clean text block carrying its
 * time, mood, and any photos/voice inline, set off by a mood-colored edge rather
 * than a boxy card. "On This Day" turns one-time use into a ritual.
 *
 * Sorted newest-first by the entry's own date (entryDate; createdAt for legacy
 * entries). Search narrows by substring and expands matches to full markdown.
 *
 * Self-skinned (Paper palette from isDarkMode) so the diary keeps its identity
 * regardless of the app theme — the Notes tab warms its own background to match.
 */
import React, { useMemo } from 'react';
import { TouchableOpacity, View, ScrollView, Pressable } from 'react-native';
import { SERIF, Text } from '../../lib/typography';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { Feather } from '@expo/vector-icons';
import type { AudioMemo, Note, CalendarSystem } from '../../store/useAppStore';
import { MarkdownContent } from './MarkdownContent';
import { EmptyScene } from '../EmptyState';
import { AudioPlayer } from './AudioPlayer';
import { formatDisplayDate, moodById, shortDate } from './shared';
import { isRtl, textAlignFor } from '../../lib/rtl';
import { lineDirectionText, stripAllMarkdown } from '../../lib/notesRichText';
import { isMediaLine, mediaAt, unplacedMedia, withoutMedia, type Media } from '../../lib/noteMedia';
import { compareEntries, daysSince, entryDateOf, entryTime } from '../../lib/diaryDate';
import { IS_FA, tr } from '../../lib/i18n';
import { WEEKDAYS, clockTime, withWeekday } from '../../lib/i18n/dates';

// "Today", "Yesterday", a weekday for this week, or a formatted date for older.
function formatHeaderDate(ms: number, cal: CalendarSystem): string {
  const diffDays = daysSince(ms);
  if (diffDays === 0) return tr('Today');
  if (diffDays === 1) return tr('Yesterday');
  if (diffDays > 0 && diffDays < 7) return WEEKDAYS[new Date(ms).getDay()];
  return shortDate(ms, cal);
}

function formatTimeOfDay(ms: number): string {
  return clockTime(new Date(ms), undefined, { hour: '2-digit', minute: '2-digit', hour12: false });
}

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return tr('Good morning');
  if (h < 18) return tr('Good afternoon');
  return tr('Good evening');
}

// "Tuesday, 12 Jun" — the dateline under the greeting.
function longToday(cal: CalendarSystem): string {
  return withWeekday(WEEKDAYS[new Date().getDay()], formatDisplayDate(Date.now(), cal, false));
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
  notes, isDarkMode, calSystem, onOpen, onLongPress, onCreate,
  activeAudioUri, setActiveAudioUri, searchQuery,
}: {
  notes: Note[];
  theme: { bg: string; surface: string; border: string; textMain: string; textSub: string };
  isDarkMode: boolean;
  calSystem: CalendarSystem;
  onOpen: (note: Note) => void;
  onLongPress: (note: Note) => void;
  onCreate: () => void;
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

  const hasTodayEntry = sorted.some(n => daysSince(entryDateOf(n)) === 0);
  const showHome = !searchQuery.trim();

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 6, paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
        {/* ── HOME: greeting + the door into today ── */}
        {showHome && (
          <View style={{ marginBottom: 6 }}>
            <Text style={{ fontFamily: SERIF, fontStyle: 'italic', color: C.sub, fontSize: 15, marginBottom: 2 }}>{greeting()}.</Text>
            <Text style={{ color: C.faint, fontSize: 12, fontWeight: '700', letterSpacing: 0.5, marginBottom: 16 }}>{longToday(calSystem)}</Text>
            <TouchableOpacity
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); onCreate(); }}
              activeOpacity={0.85}
              style={{ backgroundColor: C.raised, borderRadius: 22, borderWidth: 1, borderColor: C.line, paddingVertical: 22, paddingHorizontal: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.accent, fontSize: 11, fontWeight: '900', letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 8 }}>{tr('Today')}</Text>
                <Text style={{ fontFamily: SERIF, color: C.ink, fontSize: 20 }}>{hasTodayEntry ? tr('Add another moment') : tr('What’s on your mind?')}</Text>
              </View>
              <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', marginLeft: 12 }}>
                <Feather name="edit-3" size={18} color={onAccent} />
              </View>
            </TouchableOpacity>
          </View>
        )}

        {/* ── ON THIS DAY ── the ritual hook */}
        {onThisDay.length > 0 && (
          <View style={{ marginTop: 26, marginBottom: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <Feather name="rotate-ccw" size={13} color={C.sub} />
              <Text style={{ color: C.sub, fontSize: 11, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' }}>{tr('On this day')}</Text>
              <View style={{ flex: 1, height: 1, backgroundColor: C.line, marginLeft: 4 }} />
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 4 }}>
              {onThisDay.map(({ note, yearsAgo }) => {
                const titleRtl = isRtl(lineDirectionText(note.title || ''));
                const snippet = (withoutMedia(note.content || '').split('\n').find(l => l.trim()) || '').replace(/==\{[^}]+\}/g, '').replace(/[*=]/g, '').slice(0, 120);
                const snippetRtl = isRtl(lineDirectionText(snippet));
                return (
                  <Pressable key={note.id} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onOpen(note); }}
                    style={{ width: 240, backgroundColor: C.raised, borderRadius: 18, borderWidth: 1, borderColor: C.line, paddingVertical: 16, paddingHorizontal: 18 }}>
                    <Text style={{ color: C.accent, fontSize: 10, fontWeight: '900', letterSpacing: 0.6, textTransform: 'uppercase', marginBottom: 6 }}>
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

        {/* ── THE TIMELINE ── */}
        <View style={{ marginTop: showHome ? 26 : 4 }}>
          {sorted.map((note, idx) => {
            const dateMs = entryDateOf(note);
            const headerLabel = formatHeaderDate(dateMs, calSystem);
            const time = entryTime(note);
            const prevHeader = idx > 0 ? formatHeaderDate(entryDateOf(sorted[idx - 1]), calSystem) : null;
            const showHeader = headerLabel !== prevHeader;
            const preview = previewOf(note);
            // In a search the text is shown whole and without media, so all of it goes below.
            const rest = unplacedMedia('', note).filter((media) => searchQuery.trim() || !preview.shown.has(media.name));
            const restPhotos = rest.flatMap((media) => (media.kind === 'photo' ? [media.uri] : []));
            const restMemos = rest.flatMap((media) => (media.kind === 'voice' ? [media.memo] : []));
            const m = moodById(note.mood);
            return (
              <View key={note.id} style={{ marginBottom: 22 }}>
                {showHeader && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: idx > 0 ? 16 : 0, marginBottom: 12 }}>
                    <Text style={{ fontFamily: SERIF, color: C.ink, fontSize: 23 }}>{headerLabel}</Text>
                    <View style={{ flex: 1, height: 1, backgroundColor: C.line }} />
                  </View>
                )}
                <Pressable
                  onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onOpen(note); }}
                  onLongPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); onLongPress(note); }}
                  delayLongPress={400}
                  // A mood-colored left edge sets each entry off without a boxy
                  // card — calmer to read, and the diary's own register.
                  style={{ borderLeftWidth: 2, borderLeftColor: m ? m.color : C.line, paddingLeft: 16 }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: note.title ? 6 : (note.content ? 10 : 0) }}>
                    {time !== null ? <Text style={{ fontFamily: SERIF, color: C.sub, fontSize: 13 }}>{formatTimeOfDay(time)}</Text> : null}
                    {note.isLocked && <Feather name="lock" size={11} color={C.faint} />}
                    {m ? <Text style={{ color: C.faint, fontSize: 12, fontWeight: '700' }}>{IS_FA || time === null ? '' : '· '}{m.label}</Text> : null}
                  </View>
                  {note.title ? (() => {
                    const titleRtl = isRtl(lineDirectionText(note.title || ''));
                    return (
                      <Text style={{ fontFamily: SERIF, color: C.ink, fontSize: 19, marginBottom: note.content ? 6 : 0, textAlign: textAlignFor(titleRtl), writingDirection: titleRtl ? 'rtl' : 'ltr' }} numberOfLines={2}>{note.title}</Text>
                    );
                  })() : null}
                  {searchQuery.trim() ? (
                    <MarkdownContent text={note.content} theme={warmTheme} accent={C.accent} size="list" highlight={searchQuery} />
                  ) : preview.items.map((item, i) => {
                    if (typeof item !== 'string') {
                      return (
                        <View key={i} style={{ marginVertical: 8 }}>
                          {item.kind === 'photo'
                            ? <Image source={{ uri: item.uri }} contentFit="cover" style={{ width: '100%', height: 180, borderRadius: 12, backgroundColor: C.line }} />
                            : voice(item.memo)}
                        </View>
                      );
                    }
                    // Each paragraph judges its own direction, so an English first line does
                    // not pull the Persian ones after it to the left.
                    const lineRtl = isRtl(lineDirectionText(item));
                    return <Text key={i} numberOfLines={preview.single ? 4 : 2} style={{ fontFamily: SERIF, color: C.ink, fontSize: 16, lineHeight: 25, textAlign: textAlignFor(lineRtl), writingDirection: lineRtl ? 'rtl' : 'ltr' }}>{item}</Text>;
                  })}
                  {preview.more && !searchQuery.trim() ? (
                    <Text style={{ fontFamily: SERIF, color: C.faint, fontSize: 16, lineHeight: 22, textAlign: textAlignFor(isRtl(lineDirectionText(note.content))) }}>…</Text>
                  ) : null}
                  {restPhotos.length > 0 && (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginTop: 12 }}>
                      {restPhotos.map((uri) => (
                        <Image key={uri} source={{ uri }} contentFit="cover" style={{ width: 120, height: 120, borderRadius: 12, backgroundColor: C.line }} />
                      ))}
                    </ScrollView>
                  )}
                  {restMemos.length > 0 && (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, marginTop: 12 }}>
                      {restMemos.map((memo) => <View key={memo.id} style={{ minWidth: 160 }}>{voice(memo)}</View>)}
                    </ScrollView>
                  )}
                </Pressable>
              </View>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}
