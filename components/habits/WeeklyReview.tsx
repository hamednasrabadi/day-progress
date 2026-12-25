/**
 * Closing the week, on the diary's paper: first how it felt, then as much or as little as wanted
 * (labels, ratings, stickers, words). Saved as a note as well, so it stands with everything else
 * that was written. Mount it only while it is open; leaving hands the unsaved draft back.
 */
import React, { useMemo, useState } from 'react';
import { Modal, ScrollView, TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { KeyboardAwareScrollView, KeyboardProvider } from 'react-native-keyboard-controller';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { dayToDate } from '../../lib/days';
import { num, tr } from '../../lib/i18n';
import { WEEKDAYS_MIN, dayLabel } from '../../lib/i18n/dates';
import { dirIcon, persianSafeInputStyle, rtlInputStyle, rtlTextStyle } from '../../lib/rtl';
import { hexToRgba } from '../../lib/timelineTheme';
import { SERIF, Text, TextInput } from '../../lib/typography';
import {
  FEELINGS, MAX_RATING, MAX_STICKERS, RATINGS, TOPICS, draftOf, reviewDays, reviewNoteId, reviewText, reviewTitle,
  type ReviewDraft, type ReviewOption,
} from '../../lib/weeklyReview';
import { useAppStore, type DayRating, type Note } from '../../store/useAppStore';
import { EmptyState } from '../EmptyState';
import { MOOD_OPTIONS, moodById } from '../notes/shared';
import { ReviewLook } from './ReviewHeader';
import { STICKER_IDS, Sticker, leanAt, stickerLabel } from './Stickers';

/** The colours of the day ratings (DayRatingCheckIn). */
const DAY_COLOR: Record<DayRating, string> = { strong: '#10B981', ok: '#F59E0B', rough: '#F43F5E' };

// The question over the page follows the mood; a tap on it asks the other one.
const QUESTIONS: Record<string, string[]> = {
  sun: [tr('What made this week a good one?'), tr('What do you want more of next week?')],
  heart: [tr('Who made this week warm?'), tr('What do you want to thank someone for?')],
  cloud: [tr('What kept you calm this week?'), tr('What was quietly good?')],
  'cloud-rain': [tr('What was hard about this week?'), tr('What would you tell a friend who had this week?')],
  moon: [tr('What are you still carrying from this week?'), tr('What can you put down before the next one?')],
  none: [tr("A few sentences. What landed, what didn't."), tr('What will you remember of this week?')],
};

/** The diary's paper. */
const paper = (dark: boolean) => (dark
  ? { bg: '#17130E', raised: '#221B13', textMain: '#EAE1D2', textSub: '#9A8E7B', faint: '#6E6453', border: '#2E2619' }
  : { bg: '#F4EEE1', raised: '#FBF7EE', textMain: '#2A2420', textSub: '#6F6555', faint: '#A89D8B', border: '#E4DBC9' });
type Paper = ReturnType<typeof paper>;

export function WeeklyReview({ anchor, draft: kept, isDark, onClose }: {
  anchor: string;
  /** What was left unsaved the last time. */
  draft: ReviewDraft | null;
  isDark: boolean;
  /** With the draft when it wasn't saved, or null. */
  onClose: (draft: ReviewDraft | null) => void;
}) {
  const saved = useAppStore(s => s.weeklyReflections[anchor]);
  const dayLog = useAppStore(s => s.dayLog);
  const calendar = useAppStore(s => s.calendarType);
  const [draft, setDraft] = useState<ReviewDraft>(() => kept ?? draftOf(saved));
  const change = (part: Partial<ReviewDraft>) => setDraft(d => ({ ...d, ...part }));
  // Feeling first: the rest comes once a mood is chosen, or passed over.
  const [opened, setOpened] = useState(() => !!saved || !!kept);
  const [other, setOther] = useState(0);
  const [past, setPast] = useState(false);
  const C = paper(isDark);
  const mood = moodById(draft.mood);
  const days = useMemo(() => reviewDays(anchor), [anchor]);
  const questions = QUESTIONS[draft.mood ?? 'none'] ?? QUESTIONS.none;

  const save = () => {
    const store = useAppStore.getState();
    const id = reviewNoteId(anchor);
    const before = store.notes.find(n => n.id === id);
    const now = Date.now();
    const note: Note = {
      // A review opened again keeps what was done with its note since: pin, folder, colour.
      ...(before ?? { id, createdAt: now, group: 'weekly review', color: '#82AAFF', isPinned: false, isLocked: false, order: -now }),
      title: before?.title || reviewTitle(dayLabel(anchor, calendar)),
      content: reviewText(draft, anchor, dayLog, mood?.label),
      status: 'active',
    };
    store.addOrUpdateNote(note);
    if (!before) store.incrementTotalNotesCreated();
    store.addWeeklyReflection({
      id: anchor, weekKey: anchor, endedOn: anchor, createdAt: saved?.createdAt ?? now, text: draft.text.trim(),
      mood: draft.mood ?? undefined, ratings: draft.ratings, labels: draft.labels, stickers: draft.stickers,
    });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onClose(null);
  };
  const leave = () => onClose(JSON.stringify(draft) === JSON.stringify(draftOf(saved)) ? null : draft);

  const link = { color: C.textSub, fontSize: 14, fontWeight: '700' } as const;
  return (
    <Modal visible animationType="slide" onRequestClose={() => (past ? setPast(false) : leave())} statusBarTranslucent>
      <KeyboardProvider statusBarTranslucent navigationBarTranslucent>
        <View style={{ flex: 1, backgroundColor: C.bg }}>
          {mood && !past ? <LinearGradient pointerEvents="none" colors={[hexToRgba(mood.color, isDark ? 0.18 : 0.15), hexToRgba(mood.color, 0)]} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 340 }} /> : null}
          <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, minHeight: 52 }}>
              {past ? (
                <TouchableOpacity onPress={() => setPast(false)} hitSlop={12} accessibilityRole="button" accessibilityLabel={tr('Back')} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Feather name={dirIcon('chevron-left')} size={20} color={C.textMain} />
                  <Text style={{ color: C.textMain, fontSize: 16, fontWeight: '800' }}>{tr('Past weeks')}</Text>
                </TouchableOpacity>
              ) : (
                <>
                  <TouchableOpacity onPress={leave} hitSlop={12} accessibilityRole="button"><Text style={link}>{tr('Close')}</Text></TouchableOpacity>
                  <TouchableOpacity onPress={() => setPast(true)} hitSlop={12} accessibilityRole="button"><Text style={link}>{tr('Past weeks')}</Text></TouchableOpacity>
                </>
              )}
            </View>

            {past ? <PastWeeks C={C} except={anchor} /> : (
              <KeyboardAwareScrollView bottomOffset={40} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 24, paddingTop: 10, paddingBottom: 24 }}>
                <Text style={{ fontFamily: SERIF, color: C.textMain, fontSize: 28, lineHeight: 38, marginBottom: 18 }}>{tr('How was this week?')}</Text>

                {/* The days as they were rated. A ring is a day without a rating. */}
                <View style={{ flexDirection: 'row', marginBottom: 26 }}>
                  {days.map((day) => {
                    const rating = dayLog[day];
                    return (
                      <View key={day} style={{ flex: 1, alignItems: 'center', gap: 7 }}>
                        <View style={{ width: 12, height: 12, borderRadius: 6, borderWidth: rating ? 0 : 1.5, borderColor: C.faint, backgroundColor: rating ? DAY_COLOR[rating] : 'transparent' }} />
                        <Text style={{ color: C.textSub, fontSize: 11, fontWeight: '700' }}>{WEEKDAYS_MIN[dayToDate(day).getDay()]}</Text>
                      </View>
                    );
                  })}
                </View>

                <View style={{ flexDirection: 'row', marginBottom: 8 }}>
                  {MOOD_OPTIONS.map((m) => {
                    const on = draft.mood === m.id;
                    return (
                      <TouchableOpacity key={m.id} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); change({ mood: on ? null : m.id }); setOther(0); setOpened(true); }}
                        accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={m.label} style={{ flex: 1, alignItems: 'center', gap: 7 }}>
                        <View style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: on ? m.color : C.border, backgroundColor: on ? hexToRgba(m.color, 0.24) : C.raised }}>
                          <Feather name={m.icon} size={21} color={m.color} />
                        </View>
                        <Text style={{ color: on ? C.textMain : C.textSub, fontSize: 12, fontWeight: '700' }}>{m.label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {!opened ? (
                  <TouchableOpacity onPress={() => setOpened(true)} hitSlop={10} accessibilityRole="button" style={{ alignSelf: 'center', marginTop: 28, padding: 8 }}>
                    <Text style={{ color: C.textSub, fontSize: 15, fontWeight: '600' }}>{tr('or just write  →')}</Text>
                  </TouchableOpacity>
                ) : (
                  <Animated.View entering={FadeIn.duration(280)}>
                    <Labels title={tr('What else did it feel like?')} options={FEELINGS} picked={draft.labels} C={C} accent={mood?.color} onChange={labels => change({ labels })} />
                    <Labels title={tr('What was it about?')} options={TOPICS} picked={draft.labels} C={C} accent={mood?.color} onChange={labels => change({ labels })} />

                    <Heading C={C}>{tr('How much did you have of these?')}</Heading>
                    {RATINGS.map(r => (
                      <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 40 }}>
                        <Text style={{ flex: 1, color: C.textMain, fontSize: 14, fontWeight: '700' }}>{r.label}</Text>
                        {Array.from({ length: MAX_RATING }, (_, i) => i + 1).map((n) => {
                          const value = draft.ratings[r.id] ?? 0;
                          return (
                            <TouchableOpacity key={n} accessibilityRole="button" accessibilityLabel={`${r.label} ${num(n)}`} hitSlop={{ top: 8, bottom: 8 }} style={{ paddingHorizontal: 4, paddingVertical: 8 }}
                              onPress={() => {
                                Haptics.selectionAsync();
                                const { [r.id]: was, ...rest } = draft.ratings;
                                change({ ratings: was === n ? rest : { ...rest, [r.id]: n } });
                              }}>
                              <View style={{ width: 24, height: 12, borderRadius: 6, borderWidth: n <= value ? 0 : 1.5, borderColor: C.border, backgroundColor: n <= value ? mood?.color ?? C.textMain : 'transparent' }} />
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    ))}

                    {/* The page: stickers on its upper edge, the words under them. */}
                    <Heading C={C}>{tr('Your page')}</Heading>
                    <View style={{ borderRadius: 18, borderWidth: 1, borderColor: C.border, backgroundColor: C.raised, padding: 18, paddingTop: 14 }}>
                      {draft.stickers.length ? (
                        <View style={{ flexDirection: 'row', marginBottom: 10 }}>
                          {draft.stickers.map((id, i) => (
                            <TouchableOpacity key={`${id}-${i}`} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); change({ stickers: draft.stickers.filter((_, j) => j !== i) }); }}
                              accessibilityRole="button" accessibilityLabel={tr('Take off: {name}', { name: stickerLabel(id) })} style={{ marginEnd: -4, marginTop: i % 2 ? 6 : 0 }}>
                              <Animated.View entering={FadeIn.duration(140)}><Sticker id={id} size={58} lean={leanAt(i)} /></Animated.View>
                            </TouchableOpacity>
                          ))}
                        </View>
                      ) : null}
                      <TouchableOpacity onPress={() => { Haptics.selectionAsync(); setOther(n => n + 1); }} accessibilityRole="button" accessibilityHint={tr('Asks something else')} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                        <Text style={{ flexShrink: 1, fontFamily: SERIF, color: C.textSub, fontSize: 16, lineHeight: 24 }}>{questions[other % questions.length]}</Text>
                        <Feather name="refresh-cw" size={12} color={C.faint} />
                      </TouchableOpacity>
                      <TextInput
                        value={draft.text} onChangeText={text => change({ text })} multiline placeholder={tr('Write here')} placeholderTextColor={C.faint}
                        style={[{ minHeight: 110, color: C.textMain, fontSize: 16, lineHeight: 26, padding: 0, textAlignVertical: 'top' }, persianSafeInputStyle, rtlInputStyle(draft.text)]}
                      />
                    </View>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -24, marginTop: 10, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 4 }}>
                      {STICKER_IDS.map(id => (
                        <TouchableOpacity key={id} disabled={draft.stickers.length >= MAX_STICKERS} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); change({ stickers: [...draft.stickers, id] }); }}
                          accessibilityRole="button" accessibilityLabel={tr('Stick on: {name}', { name: stickerLabel(id) })} style={{ padding: 5, opacity: draft.stickers.length >= MAX_STICKERS ? 0.35 : 1 }}>
                          <Sticker id={id} size={46} />
                        </TouchableOpacity>
                      ))}
                    </ScrollView>

                    <TouchableOpacity onPress={save} activeOpacity={0.85} accessibilityRole="button" style={{ marginTop: 22, paddingVertical: 16, borderRadius: 14, alignItems: 'center', backgroundColor: C.textMain }}>
                      <Text style={{ color: C.bg, fontSize: 14, fontWeight: '900' }}>{tr('Save to Notes')}</Text>
                    </TouchableOpacity>
                  </Animated.View>
                )}
              </KeyboardAwareScrollView>
            )}
          </SafeAreaView>
        </View>
      </KeyboardProvider>
    </Modal>
  );
}

const Heading = ({ C, children }: { C: Paper; children: string }) => (
  <Text style={{ color: C.textSub, fontSize: 13, fontWeight: '700', marginTop: 26, marginBottom: 10 }}>{children}</Text>
);

function Labels({ title, options, picked, C, accent, onChange }: { title: string; options: ReviewOption[]; picked: string[]; C: Paper; accent?: string; onChange: (ids: string[]) => void }) {
  const tone = accent ?? C.textMain;
  return (
    <>
      <Heading C={C}>{title}</Heading>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {options.map(({ id, label }) => {
          const on = picked.includes(id);
          return (
            <TouchableOpacity key={id} onPress={() => { Haptics.selectionAsync(); onChange(on ? picked.filter(x => x !== id) : [...picked, id]); }} activeOpacity={0.8}
              accessibilityRole="checkbox" accessibilityState={{ checked: on }}
              style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 100, borderWidth: 1.5, borderColor: on ? tone : C.border, backgroundColor: on ? hexToRgba(tone, 0.18) : C.raised }}>
              <Text style={{ color: on ? C.textMain : C.textSub, fontSize: 13.5, fontWeight: '700' }}>{label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </>
  );
}

function PastWeeks({ C, except }: { C: Paper; except: string }) {
  const reviews = useAppStore(s => s.weeklyReflections);
  const calendar = useAppStore(s => s.calendarType);
  const weeks = Object.values(reviews).filter(r => r.weekKey !== except).sort((a, b) => b.createdAt - a.createdAt);
  const labels = [...FEELINGS, ...TOPICS];
  if (!weeks.length) return <EmptyState scene="page" title={tr('No past weeks yet.')} body={tr('Each week you close is kept here.')} theme={C} />;
  return (
    <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 10, gap: 14 }} showsVerticalScrollIndicator={false}>
      {weeks.map(r => (
        <View key={r.weekKey} style={{ padding: 18, gap: 12, borderRadius: 18, borderWidth: 1, borderColor: C.border, backgroundColor: C.raised }}>
          <Text style={{ color: C.textSub, fontSize: 12, fontWeight: '700' }}>{/^\d{4}-\d\d-\d\d$/.test(r.endedOn) ? tr('Week to {date}', { date: dayLabel(r.endedOn, calendar) }) : num(r.weekKey)}</Text>
          <ReviewLook review={r} ink={C} size={46} />
          {r.labels?.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {labels.filter(l => r.labels!.includes(l.id)).map(l => (
                <View key={l.id} style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 100, borderWidth: 1, borderColor: C.border }}><Text style={{ color: C.textSub, fontSize: 12, fontWeight: '700' }}>{l.label}</Text></View>
              ))}
            </View>
          ) : null}
          {r.text ? <Text style={[{ color: C.textMain, fontSize: 15, fontWeight: '500', lineHeight: 25 }, rtlTextStyle(r.text)]}>{r.text}</Text> : null}
        </View>
      ))}
    </ScrollView>
  );
}
