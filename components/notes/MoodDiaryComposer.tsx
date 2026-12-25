/**
 * MoodDiaryComposer — the Diary's "Mood door" entry experience.
 *
 * Feeling first, words second. A NEW entry opens on "How are you, right now?" —
 * five moods + a quiet "or just write" escape + a strip of your recent moods.
 * Picking one washes its color into a warm page with a prompt shaped to that
 * feeling. EDITING an existing entry skips straight to the page (mood pill is
 * tap-to-change). The day is on both screens: today, or any day before. Saving lands on a brief "Kept." before it closes.
 *
 * It saves the entry itself. Every way out keeps the words: Close and Back save
 * quietly, and a draft covers the app being closed mid-sentence. Mount it with a new
 * `key` for every opening.
 *
 * Built against ui-ux-pro-max rules: one primary action, progressive disclosure,
 * 44pt targets, vector icons, ease-out motion, success feedback, safe areas, and
 * 4.5:1 contrast on the warm surface (light + dark variants).
 */
import React, { useMemo, useRef, useState } from 'react';
import { Modal, TouchableOpacity, View } from 'react-native';
import { KeyboardAwareScrollView, KeyboardProvider, KeyboardStickyView } from 'react-native-keyboard-controller';
import { SERIF, Text } from '../../lib/typography';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';
import Animated, { FadeIn, FadeInUp } from 'react-native-reanimated';
import { tr } from '../../lib/i18n';
import { DEFAULT_COLOR } from '../../lib/palette';
import { daysSince, entryDateOf } from '../../lib/diaryDate';
import { emptyFields, fieldsOf, isEmpty, sameFields, type NoteFields, type NoteTarget } from '../../lib/noteFields';
import { mediaUris, openBody } from '../../lib/noteMedia';
import { saveNote } from '../../lib/noteSave';
import type { CalendarSystem, Note } from '../../store/useAppStore';
import { DiaryDatePicker } from './DiaryDatePicker';
import { MOOD_OPTIONS, dayLabel, hexToRgba, moodById } from './shared';
import { EditorToolbar } from './EditorToolbar';
import { NoteBody } from './NoteBody';
import { PhotoViewer, type ViewedPhotos } from './PhotoViewer';
import { useDraft } from './useDraft';
import { useNoteDoc } from './useNoteDoc';
import { useNoteMedia } from './useNoteMedia';
import { useWriteOnOpen } from './useWriteOnOpen';
import { VideoNoteRecorder } from './VideoNoteRecorder';

// 2–3 prompts per mood — rotated (tap the prompt / "ask me something else") so the
// daily ritual never goes stale. `_none` covers the "just write" path.
const PROMPTS: Record<string, string[]> = {
  sun:          [tr('A bright day. What made it good?'), tr('What lifted you today?'), tr('What do you want to remember about this one?')],
  heart:        [tr('Loved. Who or what brought that?'), tr('What felt warm today?'), tr('Who are you grateful for tonight?')],
  cloud:        [tr('Calm. What settled you today?'), tr('What gave you a moment of quiet?'), tr('What felt steady today?')],
  'cloud-rain': [tr('A rough one. What happened?'), tr('What weighed on today?'), tr('What do you want to set down?')],
  moon:         [tr('Heavy. What’s sitting on you tonight?'), tr('What’s taking up space?'), tr('What might help, even a little?')],
  // A day that is over is remembered, not reported.
  _past:        [tr('What do you remember of that day?'), tr('What stayed with you from it?'), tr('Who was there?')],
  _none:        [tr('What’s on your mind?'), tr('How was today?'), tr('Anything you want to keep from today?'), tr('What did you learn today?')],
};

export function MoodDiaryComposer({ visible, note, forDay, isDark, calSystem, recentMoods, marks, onClosed }: {
  visible: boolean;
  note: Note | null;       // null = new entry
  /** The day a new entry is about. Today unless a past day was picked. */
  forDay?: number;
  isDark: boolean;
  calSystem: CalendarSystem;
  recentMoods: string[];   // mood ids, most-recent first — the "lately" strip
  marks?: Record<string, string>; // days with entries, for the date picker
  onClosed: () => void;
}) {
  const [target] = useState<NoteTarget>(() => ({ id: note?.id ?? Date.now().toString(), diary: true, locked: false }));
  const [initial] = useState<NoteFields>(() => (note
    ? { ...fieldsOf(note), content: openBody(note.content, note), entryDate: entryDateOf(note) }
    : { ...emptyFields(DEFAULT_COLOR), entryDate: forDay ?? Date.now() }));
  const page = useNoteDoc(() => ({ title: initial.title, content: initial.content, imageUris: initial.imageUris, audio: initial.audio, videos: initial.videos }));
  const [mood, setMood] = useState(initial.mood);
  const [day, setDay] = useState(initial.entryDate ?? 0);
  const fields = useMemo<NoteFields>(() => ({ ...initial, ...page.doc, mood, entryDate: day }), [initial, page.doc, mood, day]);
  const changed = useMemo(() => !sameFields(initial, fields), [initial, fields]);
  const { keepNow, finish: finishDraft } = useDraft(target, fields, changed);
  const media = useNoteMedia(page, () => mediaUris(note ?? {}), keepNow);
  const [photos, setPhotos] = useState<ViewedPhotos | null>(null);
  const [activeAudioUri, setActiveAudioUri] = useState<string | null>(null);
  const insets = useSafeAreaInsets();

  // New → the doorway; edit → straight to the page.
  const [phase, setPhase] = useState<'pick' | 'write'>(note ? 'write' : 'pick');
  const [saved, setSaved] = useState(false);
  const [promptBump, setPromptBump] = useState(0);
  const [pickingDate, setPickingDate] = useState(false);
  // A ref, so a second tap in the same frame already sees it.
  const kept = useRef(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Warm "Paper" skin — cream by day, candle-lit by night.
  const C = isDark
    ? { bg: '#17130E', raised: '#221B13', ink: '#EAE1D2', sub: '#9A8E7B', faint: '#6E6453', line: '#2E2619' }
    : { bg: '#F4EEE1', raised: '#FBF7EE', ink: '#2A2420', sub: '#6F6555', faint: '#A89D8B', line: '#E4DBC9' };
  const skin = { bg: C.bg, surface: C.raised, border: C.line, textMain: C.ink, textSub: C.sub };
  const moodObj = moodById(mood);
  const accent = moodObj ? moodObj.color : (isDark ? '#D9913F' : '#A6552B');
  const past = daysSince(day) > 0;
  const promptList = past ? PROMPTS._past : PROMPTS[mood ?? '_none'] ?? PROMPTS._none;
  const prompt = promptList[promptBump % promptList.length];

  const close = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    onClosed();
  };

  // Done celebrates with "Kept."; Close exits quietly. Both keep the words.
  const commit = async (celebrate: boolean) => {
    // Already kept: "Kept." is on screen, and this tap only closes it sooner.
    if (kept.current) { if (saved) close(); return; }
    kept.current = true;
    const last = { ...fields, ...await media.finalDoc() };
    if (!sameFields(initial, last)) saveNote(target, last);
    finishDraft();
    media.cleanUp();
    if (celebrate && !isEmpty(last)) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setSaved(true);
      closeTimer.current = setTimeout(close, 780);
    } else {
      close();
    }
  };

  const step = (move: () => void) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); move(); };
  // The page opens with the keyboard up for a new entry; an old one opens to be read.
  const [shown, setShown] = useState(false);
  useWriteOnOpen(page, shown && !note && phase === 'write');
  const dateButton = (
    <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setPickingDate(true); }} hitSlop={{ top: 10, bottom: 10, left: 6, right: 10 }} accessibilityRole="button" accessibilityLabel={`${tr('Date for this entry')}: ${dayLabel(day, calSystem)}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 5, paddingHorizontal: 11, borderRadius: 100, borderWidth: 1, borderColor: C.line, backgroundColor: C.raised }}>
      <Feather name="calendar" size={13} color={C.sub} />
      <Text style={{ color: C.sub, fontSize: 12, fontWeight: '700' }}>{dayLabel(day, calSystem)}</Text>
      <Feather name="chevron-down" size={12} color={C.faint} />
    </TouchableOpacity>
  );
  const pickMood = (id: string) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setMood(id); setPromptBump(0); setPhase('write'); };
  const justWrite = () => { setMood(null); setPromptBump(0); setPhase('write'); };

  return (
    <Modal visible={visible} animationType="slide" onShow={() => setShown(true)} onRequestClose={() => commit(false)} statusBarTranslucent>
      <KeyboardProvider statusBarTranslucent navigationBarTranslucent>
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        {phase === 'write' && moodObj ? (
          <LinearGradient pointerEvents="none" colors={[hexToRgba(moodObj.color, isDark ? 0.2 : 0.16), hexToRgba(moodObj.color, 0)]} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 320 }} />
        ) : null}
        <SafeAreaView style={{ flex: 1 }} edges={phase === 'pick' ? ['top', 'bottom'] : ['top']}>
          {phase === 'pick' ? (
            /* ── THE DOORWAY ── feeling first */
            <View style={{ flex: 1, paddingHorizontal: 26 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, minHeight: 44 }}>
                {dateButton}
                {/* Also reached from the mood pill mid-entry, so it keeps the words too. */}
                <TouchableOpacity onPress={() => commit(false)} hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}>
                  <Text style={{ color: C.sub, fontSize: 12, fontWeight: '800', letterSpacing: 1 }}>{tr('CLOSE')}</Text>
                </TouchableOpacity>
              </View>
              <View style={{ flex: 1, justifyContent: 'center', paddingBottom: 24 }}>
                <Text style={{ fontFamily: SERIF, color: C.ink, fontSize: 27, lineHeight: 34, marginBottom: 22 }}>{past ? tr('How was that day?') : `${tr('How are you,')}\n${tr('right now?')}`}</Text>
                {MOOD_OPTIONS.map((m, i) => (
                  <Animated.View key={m.id} entering={FadeInUp.delay(i * 45).duration(300)}>
                    <TouchableOpacity onPress={() => pickMood(m.id)} activeOpacity={0.85}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingHorizontal: 16, marginBottom: 10, borderRadius: 16, borderWidth: 1, borderColor: C.line, backgroundColor: C.raised }}>
                      <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: m.color + '24' }}>
                        <Feather name={m.icon} size={17} color={m.color} />
                      </View>
                      <Text style={{ fontFamily: SERIF, color: C.ink, fontSize: 19 }}>{m.label}</Text>
                    </TouchableOpacity>
                  </Animated.View>
                ))}
                {/* escape hatch — never force a label */}
                <TouchableOpacity onPress={justWrite} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} style={{ alignSelf: 'flex-start', marginTop: 6, paddingVertical: 8 }}>
                  <Text style={{ color: C.sub, fontSize: 15, fontWeight: '600' }}>{tr('or just write  →')}</Text>
                </TouchableOpacity>
                {/* mood pays off — your recent weather */}
                {recentMoods.length > 0 ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 26 }}>
                    <Text style={{ color: C.faint, fontSize: 11, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase', marginRight: 4 }}>{tr('Lately')}</Text>
                    {recentMoods.slice(0, 12).map((id, i) => {
                      const mm = moodById(id);
                      return <View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: mm ? mm.color : C.line }} />;
                    })}
                  </View>
                ) : null}
              </View>
            </View>
          ) : (
            /* ── THE PAGE ── words second */
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24, paddingTop: 12, minHeight: 44 }}>
                <TouchableOpacity onPress={() => commit(false)} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
                  <Text style={{ color: C.sub, fontSize: 14, fontWeight: '600' }}>{tr('Close')}</Text>
                </TouchableOpacity>
                {saved
                  ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Feather name="check" size={16} color={accent} /><Text style={{ color: accent, fontSize: 15, fontWeight: '800' }}>{tr('Kept')}</Text></View>
                  : <TouchableOpacity onPress={() => commit(true)} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}><Text style={{ color: accent, fontSize: 15, fontWeight: '800' }}>{tr('Done')}</Text></TouchableOpacity>}
              </View>
              <Animated.View key={mood ?? 'none'} entering={FadeIn.duration(300)} style={{ flex: 1 }}>
                <KeyboardAwareScrollView bottomOffset={96} contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 30, paddingTop: 18 }} keyboardShouldPersistTaps="handled">
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 }}>
                    {moodObj ? (
                      <TouchableOpacity onPress={() => setPhase('pick')} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 5, paddingHorizontal: 11, borderRadius: 100, backgroundColor: moodObj.color + '22' }}>
                        <Feather name={moodObj.icon} size={13} color={moodObj.color} />
                        <Text style={{ color: C.sub, fontSize: 12, fontWeight: '700' }}>{moodObj.label}</Text>
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity onPress={() => setPhase('pick')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}><Text style={{ color: C.faint, fontSize: 12, fontWeight: '700' }}>{tr('add a feeling')}</Text></TouchableOpacity>
                    )}
                    {/* The day this is about. Any day up to today, for new and old entries alike. */}
                    {dateButton}
                  </View>
                  <TouchableOpacity activeOpacity={0.7} onPress={() => setPromptBump(b => b + 1)} accessibilityRole="button" accessibilityHint={tr('Asks something else')} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 14 }}>
                    <Text style={{ flex: 1, fontFamily: SERIF, color: C.sub, fontSize: 17, lineHeight: 26 }}>{prompt}</Text>
                    <Feather name="refresh-cw" size={13} color={C.faint} style={{ marginTop: 7 }} />
                  </TouchableOpacity>
                  <NoteBody
                    page={page} theme={skin} accent={accent} minHeight={120}
                    textStyle={{ fontFamily: SERIF, color: C.ink, fontSize: 19, lineHeight: 31 }}
                    placeholder={tr('Start where you are…')} placeholderColor={C.faint}
                    player={{ activeAudioUri, setActiveAudioUri }} onOpenPhotos={setPhotos}
                  />
                </KeyboardAwareScrollView>
              </Animated.View>
              <KeyboardStickyView offset={{ opened: insets.bottom }} style={{ backgroundColor: C.bg, paddingBottom: insets.bottom }}>
                <EditorToolbar
                  theme={{ ...skin, danger: '#C2413A' }}
                  onUndo={() => step(page.undo)} onRedo={() => step(page.redo)} canUndo={page.canUndo} canRedo={page.canRedo}
                  media={{ photo: () => media.addPhotos('library'), camera: () => media.addPhotos('camera'), voice: media.toggleRecording, videoNote: media.film, video: media.addVideo }}
                  recordingSeconds={media.recordingSeconds}
                />
              </KeyboardStickyView>
              {saved ? (
                <Animated.View entering={FadeIn.duration(220)} pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' }}>
                  <Feather name="check" size={26} color={accent} />
                  <Text style={{ fontFamily: SERIF, color: C.ink, fontSize: 24, marginTop: 12 }}>{tr('Kept.')}</Text>
                  <Text style={{ color: C.sub, fontSize: 14, marginTop: 6 }}>{daysSince(day) === 0 ? tr('That’s today.') : dayLabel(day, calSystem)}</Text>
                </Animated.View>
              ) : null}
            </View>
          )}
        </SafeAreaView>
      </View>
      </KeyboardProvider>
      <PhotoViewer photos={photos} onClose={() => setPhotos(null)} />
      <VideoNoteRecorder visible={media.filming} theme={skin} accent={accent} onKeep={media.addVideoNote} onClose={media.closeFilming} />
      <DiaryDatePicker
        visible={pickingDate} value={day} calSystem={calSystem} marks={marks}
        theme={skin}
        onClose={() => setPickingDate(false)} onPick={(picked) => { setDay(picked); setPickingDate(false); }}
      />
    </Modal>
  );
}
