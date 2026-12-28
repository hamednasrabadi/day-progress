/**
 * One day of the diary as a page: its date, then what was written about it. A day with
 * nothing on it asks how it was. One tap on a mood is enough and is kept right away;
 * words can follow now, later or never. The same page serves today and any day before it.
 */
import React from 'react';
import { Pressable, ScrollView, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import Feather from '@expo/vector-icons/Feather';
import type { CalendarSystem, Note } from '../../store/useAppStore';
import { Text } from '../../lib/typography';
import { num, tr } from '../../lib/i18n';
import { WEEKDAYS, clockTime } from '../../lib/i18n/dates';
import { dayToDate, diffInDays } from '../../lib/days';
import { entryTime } from '../../lib/diaryDate';
import { partsOf } from '../../lib/diaryDays';
import { fieldsOf, isWordless } from '../../lib/noteFields';
import { unplacedMedia } from '../../lib/noteMedia';
import { lineDirectionText, stripAllMarkdown } from '../../lib/notesRichText';
import { isRtl, textAlignFor } from '../../lib/rtl';
import { StickerRow } from '../habits/Stickers';
import { AudioPlayer } from './AudioPlayer';
import { DiaryToday } from './DiaryToday';
import { monthLabel } from './dayLabels';
import { MarkdownContent } from './MarkdownContent';
import type { PlayerState } from './MediaBlock';
import { MoodRow } from './MoodRow';
import { moodById, paperTheme, type Paper } from './shared';
import { SkyTile } from './SkyTile';
import type { DayLook } from './WeekGrid';
import type { CreateOpts } from './MoodDiaryComposer';
import { VideoBlock } from './VideoBlock';

const PREVIEW_LINES = 6;
const GAP = 6;

const directionOf = (text: string) => {
  const rtl = isRtl(lineDirectionText(text));
  return { textAlign: textAlignFor(rtl), writingDirection: rtl ? 'rtl' as const : 'ltr' as const };
};

/** One photo across the page, two side by side, or a large one beside two small ones. */
function Photos({ uris, paper: C }: { uris: string[]; paper: Paper }) {
  const photo = (uri: string, more = 0) => (
    <View key={uri} style={{ flex: 1 }}>
      <Image source={{ uri }} contentFit="cover" style={{ flex: 1, borderRadius: 14, backgroundColor: C.line }} />
      {more > 0 ? (
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#FFF', fontSize: 18, fontWeight: '800' }}>{num(`+${more}`)}</Text>
        </View>
      ) : null}
    </View>
  );
  if (uris.length < 3) return <View style={{ height: uris.length === 1 ? 210 : 160, flexDirection: 'row', gap: GAP }}>{uris.map((uri) => photo(uri))}</View>;
  return (
    <View style={{ height: 220, flexDirection: 'row', gap: GAP }}>
      <View style={{ flex: 2 }}>{photo(uris[0])}</View>
      <View style={{ flex: 1, gap: GAP }}>{photo(uris[1])}{photo(uris[2], uris.length - 3)}</View>
    </View>
  );
}

export function Entry({ note, paper: C, player, search, onOpen, onLongPress }: {
  note: Note; paper: Paper; player: PlayerState; search: string; onOpen: () => void; onLongPress: () => void;
}) {
  const theme = paperTheme(C);
  const time = entryTime(note);
  const mood = moodById(note.mood);
  const lines = stripAllMarkdown(note.content).split('\n').filter((line) => line.trim());
  const media = unplacedMedia('', note);
  const photos = media.flatMap((m) => (m.kind === 'photo' ? [m.uri] : []));
  const clips = media.flatMap((m) => (m.kind === 'video' ? [m.clip] : []));
  const memos = media.flatMap((m) => (m.kind === 'voice' ? [m.memo] : []));
  const words = { color: C.ink, fontSize: 17, lineHeight: 29 };
  return (
    <Pressable
      onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onOpen(); }}
      onLongPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); onLongPress(); }}
      delayLongPress={400} style={{ gap: 10 }}
    >
      {mood || time !== null || note.stickers?.length ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
          {mood ? <SkyTile mood={mood.id} size={22} radius={7} /> : null}
          {mood ? <Text style={{ color: C.sub, fontSize: 13, fontWeight: '700' }}>{mood.label}</Text> : null}
          <View style={{ flex: 1 }} />
          {note.stickers?.length ? <View style={{ marginEnd: 8 }}><StickerRow ids={note.stickers} size={40} /></View> : null}
          {time !== null ? <Text style={{ color: C.faint, fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{clockTime(new Date(time), undefined, { hour: '2-digit', minute: '2-digit', hour12: false })}</Text> : null}
        </View>
      ) : null}
      {note.title ? <Text numberOfLines={2} style={{ color: C.ink, fontSize: 20, lineHeight: 29, fontWeight: '700', ...directionOf(note.title) }}>{note.title}</Text> : null}
      {search ? <MarkdownContent text={note.content} theme={theme} accent={C.accent} size="list" highlight={search} /> : lines.length > 0 ? (
        <View>
          {/* Each paragraph goes in its own direction. */}
          {lines.slice(0, PREVIEW_LINES).map((line, i) => <Text key={i} numberOfLines={lines.length === 1 ? 7 : 3} style={{ ...words, ...directionOf(line) }}>{line}</Text>)}
          {lines.length > PREVIEW_LINES ? <Text style={{ ...words, color: C.faint, lineHeight: 20, ...directionOf(lines[0]) }}>…</Text> : null}
        </View>
      ) : null}
      {photos.length > 0 ? <Photos uris={photos} paper={C} /> : null}
      {clips.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
          {clips.map((clip) => <VideoBlock key={clip.id} clip={clip} accent={C.accent} theme={theme} player={player} thumb={128} />)}
        </ScrollView>
      ) : null}
      {memos.map((memo) => <AudioPlayer key={memo.id} uri={memo.uri} durationStr={memo.duration} theme={theme} {...player} />)}
    </Pressable>
  );
}

export function DiaryDay({ day, today, entries, calSystem, paper: C, dark, player, search, look, since, yesterday, onOpen, onLongPress, onCreate, onLine, onMood, onYesterday, onOpenDay, onYear }: {
  day: string; today: string; entries: Note[]; calSystem: CalendarSystem; paper: Paper; dark: boolean; player: PlayerState;
  /** Found words are marked, and entries are shown whole. */
  search: string;
  /** How a day shows in the weeks of today's page. */
  look: (ymd: string) => DayLook;
  /** The first day with something in it, or null. */
  since: string | null;
  onOpen: (note: Note) => void;
  onLongPress: (note: Note) => void;
  /** Write about this day, beginning as `opts` says. */
  onCreate: (opts?: CreateOpts) => void;
  /** Keep one line of words as an entry of this day. */
  onLine: (text: string) => void;
  /** Yesterday's entries, for the morning. */
  yesterday: Note[];
  /** Keep a mood for this day, in `entry` when it is only a mood so far. Null takes it back. */
  onMood: (mood: string | null, entry: Note | null) => void;
  /** Go to yesterday's page. */
  onYesterday: () => void;
  /** Go to a day's page. */
  onOpenDay: (ymd: string) => void;
  /** Open the year. */
  onYear: () => void;
}) {
  const { date } = partsOf(day, calSystem);
  const ago = diffInDays(day, today);
  // Only a mood so far: it can still be changed here. Elsewhere in the book it is one quiet line.
  const only = entries.length === 1 && ago === 0 && isWordless(fieldsOf(entries[0])) ? entries[0] : null;
  const asking = !search && (entries.length === 0 || !!only);
  const tap = (act: () => void) => () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); act(); };
  // Today is a sky first: its mood is moved with the sun, and the words come under it.
  if (ago === 0 && !search) {
    const held = entries.find((n) => n.mood) ?? null;
    const words = only ? [] : entries;
    return (
      <View style={{ paddingBottom: 26 }}>
        <DiaryToday day={day} today={today} first={since} mood={held?.mood ?? null} calSystem={calSystem} paper={C} dark={dark} onMood={(mood) => onMood(mood, held)} look={look} yesterday={yesterday} onCreate={onCreate} onLine={onLine} onYesterday={onYesterday} onOpenDay={onOpenDay} onYear={onYear} />
        {words.length ? (
          <View style={{ gap: 26, paddingHorizontal: 24, paddingTop: 28 }}>
            {words.map((note) => <Entry key={note.id} note={note} paper={C} player={player} search={search} onOpen={() => onOpen(note)} onLongPress={() => onLongPress(note)} />)}
          </View>
        ) : null}
      </View>
    );
  }
  return (
    <View style={{ paddingHorizontal: 24, paddingTop: 22, paddingBottom: 26 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: asking ? 18 : 14 }}>
        <Text style={{ color: C.ink, fontSize: 40, lineHeight: 50 }}>{num(date)}</Text>
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.ink, fontSize: 15, fontWeight: '800' }}>{ago === 0 ? tr('Today') : ago === 1 ? tr('Yesterday') : WEEKDAYS[dayToDate(day).getDay()]}</Text>
          <Text style={{ color: C.sub, fontSize: 12, fontWeight: '600', marginTop: 1 }}>{ago > 1 ? monthLabel(day, today, calSystem) : WEEKDAYS[dayToDate(day).getDay()]}</Text>
        </View>
        {asking || search ? null : (
          <TouchableOpacity onPress={tap(() => onCreate())} hitSlop={6} accessibilityRole="button" accessibilityLabel={ago === 0 ? tr('Add another moment') : tr('Write about this day')} style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line, backgroundColor: C.raised }}>
            <Feather name="plus" size={17} color={C.sub} />
          </TouchableOpacity>
        )}
      </View>

      {asking ? (
        <View style={{ gap: 18 }}>
          {only ? null : <Text style={{ color: C.ink, fontSize: 21, lineHeight: 30 }}>{ago === 0 ? tr('How are you right now?') : tr('How was that day?')}</Text>}
          {only?.stickers?.length ? <StickerRow ids={only.stickers} size={48} /> : null}
          <MoodRow mood={only?.mood ?? null} paper={C} onPick={(mood) => onMood(mood, only)} />
          <TouchableOpacity onPress={tap(() => (only ? onOpen(only) : onCreate()))} activeOpacity={0.8} accessibilityRole="button" style={{ minHeight: 52, borderRadius: 16, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.raised, borderWidth: 1, borderColor: C.line }}>
            <Feather name="edit-3" size={16} color={C.accent} />
            <Text numberOfLines={1} style={{ flex: 1, color: C.sub, fontSize: 17 }}>{ago === 0 ? tr('What’s on your mind?') : tr('What do you remember of that day?')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={{ gap: 26 }}>
          {entries.map((note) => <Entry key={note.id} note={note} paper={C} player={player} search={search} onOpen={() => onOpen(note)} onLongPress={() => onLongPress(note)} />)}
        </View>
      )}
    </View>
  );
}
