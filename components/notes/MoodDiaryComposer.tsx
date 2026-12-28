/**
 * MoodDiaryComposer: where a diary entry is written. One warm page: the day it is about,
 * how it felt, a question to start from, and the words. New entries open with the
 * keyboard up; the mood is one optional tap above it. The day can be any day up to today,
 * for new and old entries alike. Stickers are no longer added here (the sky of the day says
 * how it felt); an entry that has some keeps them, and they can still be taken off.
 *
 * It saves the entry itself. Every way out keeps the words: Close and Back save quietly,
 * and a draft covers the app being closed mid-sentence. A mood without words is an entry too. Mount it with a new `key` for every opening.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, TouchableOpacity, View } from 'react-native';
import { KeyboardAwareScrollView, KeyboardProvider, KeyboardStickyView } from 'react-native-keyboard-controller';
import { Text } from '../../lib/typography';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import Feather from '@expo/vector-icons/Feather';
import Animated, { FadeIn } from 'react-native-reanimated';
import { tr } from '../../lib/i18n';
import { DEFAULT_COLOR } from '../../lib/palette';
import { daysSince, entryDateOf } from '../../lib/diaryDate';
import { emptyFields, fieldsOf, isEmpty, isWordless, sameFields, type NoteFields, type NoteTarget } from '../../lib/noteFields';
import { mediaUris, openBody } from '../../lib/noteMedia';
import { saveNote } from '../../lib/noteSave';
import type { CalendarSystem, Note } from '../../store/useAppStore';
import { StickerRow } from '../habits/Stickers';
import { DiaryDatePicker } from './DiaryDatePicker';
import { EditorToolbar } from './EditorToolbar';
import { MoodRow } from './MoodRow';
import { NoteBody } from './NoteBody';
import { PhotoViewer, type ViewedPhotos } from './PhotoViewer';
import { dayLabel, hexToRgba, moodById, paperOf, paperTheme } from './shared';
import { useDraft } from './useDraft';
import { useNoteDoc } from './useNoteDoc';
import { useNoteMedia } from './useNoteMedia';
import { useWriteOnOpen } from './useWriteOnOpen';
import { VideoNoteRecorder } from './VideoNoteRecorder';

// 2–3 prompts per mood, rotated by a tap so the daily ritual never goes stale. `_none`
// is for a page without a mood.
export const PROMPTS: Record<string, string[]> = {
  sun:          [tr('A bright day. What made it good?'), tr('What lifted you today?'), tr('What do you want to remember about this one?')],
  heart:        [tr('Loved. Who or what brought that?'), tr('What felt warm today?'), tr('Who are you grateful for tonight?')],
  cloud:        [tr('Calm. What settled you today?'), tr('What gave you a moment of quiet?'), tr('What felt steady today?')],
  'cloud-rain': [tr('A rough one. What happened?'), tr('What weighed on today?'), tr('What do you want to set down?')],
  moon:         [tr('Heavy. What’s sitting on you tonight?'), tr('What’s taking up space?'), tr('What might help, even a little?')],
  // A day that is over is remembered, not reported.
  _past:        [tr('What do you remember of that day?'), tr('What stayed with you from it?'), tr('Who was there?')],
  _none:        [tr('What’s on your mind?'), tr('How was today?'), tr('Anything you want to keep from today?'), tr('What did you learn today?')],
};

/** How a new page begins: with words already typed, or with the camera or the microphone open. */
export type CreateOpts = { text?: string; start?: 'camera' | 'voice' };

export function MoodDiaryComposer({ visible, note, forDay, opts, isDark, calSystem, marks, onClosed }: {
  visible: boolean;
  note: Note | null;       // null = new entry
  /** The day a new entry is about. Today unless a past day was picked. */
  forDay?: number;
  /** For a new entry: the words it begins with, or what opens first. */
  opts?: CreateOpts;
  isDark: boolean;
  calSystem: CalendarSystem;
  marks?: Record<string, string>; // days with entries, for the date picker
  onClosed: () => void;
}) {
  const [target] = useState<NoteTarget>(() => ({ id: note?.id ?? Date.now().toString(), diary: true, locked: false }));
  const [initial] = useState<NoteFields>(() => (note
    ? { ...fieldsOf(note), content: openBody(note.content, note), entryDate: entryDateOf(note) }
    : { ...emptyFields(DEFAULT_COLOR), content: opts?.text ?? '', entryDate: forDay ?? Date.now() }));
  const page = useNoteDoc(() => ({ title: initial.title, content: initial.content, imageUris: initial.imageUris, audio: initial.audio, videos: initial.videos }));
  const [mood, setMood] = useState(initial.mood);
  // Kept as they are; none can be added.
  const [stickers, setStickers] = useState(initial.stickers);
  const [day, setDay] = useState(initial.entryDate ?? 0);
  const fields = useMemo<NoteFields>(() => ({ ...initial, ...page.doc, mood, stickers, entryDate: day }), [initial, page.doc, mood, stickers, day]);
  const changed = useMemo(() => !sameFields(initial, fields), [initial, fields]);
  const { keepNow, finish: finishDraft } = useDraft(target, fields, changed);
  const media = useNoteMedia(page, () => mediaUris(note ?? {}), keepNow);
  const [photos, setPhotos] = useState<ViewedPhotos | null>(null);
  const [activeAudioUri, setActiveAudioUri] = useState<string | null>(null);
  const insets = useSafeAreaInsets();

  const [saved, setSaved] = useState(false);
  const [promptBump, setPromptBump] = useState(0);
  const [pickingDate, setPickingDate] = useState(false);
  // A ref, so a second tap in the same frame already sees it.
  const kept = useRef(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const C = paperOf(isDark);
  const skin = paperTheme(C);
  const moodObj = moodById(mood);
  const accent = moodObj ? moodObj.color : C.accent;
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
  // The page opens with the keyboard up when there are no words yet; an old entry opens to be read.
  const [shown, setShown] = useState(false);
  useWriteOnOpen(page, shown && isWordless(initial) && !opts?.start);
  // Opened from the camera or the microphone of Today: that is what starts, once.
  const started = useRef(false);
  useEffect(() => {
    if (!shown || started.current || !opts?.start || note) return;
    started.current = true;
    if (opts.start === 'camera') media.addPhotos('camera'); else media.toggleRecording();
  }, [shown, opts, note, media]);
  return (
    <Modal visible={visible} animationType="slide" onShow={() => setShown(true)} onRequestClose={() => commit(false)} statusBarTranslucent>
      <KeyboardProvider statusBarTranslucent navigationBarTranslucent>
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        {moodObj ? (
          <LinearGradient pointerEvents="none" colors={[hexToRgba(moodObj.color, isDark ? 0.2 : 0.16), hexToRgba(moodObj.color, 0)]} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 320 }} />
        ) : null}
        <SafeAreaView style={{ flex: 1 }} edges={['top']}>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24, paddingTop: 12, minHeight: 44 }}>
              <TouchableOpacity onPress={() => commit(false)} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
                <Text style={{ color: C.sub, fontSize: 14, fontWeight: '600' }}>{tr('Close')}</Text>
              </TouchableOpacity>
              {saved
                ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Feather name="check" size={16} color={accent} /><Text style={{ color: accent, fontSize: 15, fontWeight: '800' }}>{tr('Kept')}</Text></View>
                : <TouchableOpacity onPress={() => commit(true)} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}><Text style={{ color: C.accent, fontSize: 15, fontWeight: '800' }}>{tr('Done')}</Text></TouchableOpacity>}
            </View>
            <KeyboardAwareScrollView bottomOffset={96} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 28, paddingTop: 14 }} keyboardShouldPersistTaps="handled">
              {/* The day this is about, as the title of the page. */}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', rowGap: 4, minHeight: 52, marginBottom: 12 }}>
                <TouchableOpacity onPress={() => step(() => setPickingDate(true))} hitSlop={8} accessibilityRole="button" accessibilityLabel={`${tr('Date for this entry')}: ${dayLabel(day, calSystem)}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={{ color: C.ink, fontSize: 30, lineHeight: 42 }}>{dayLabel(day, calSystem)}</Text>
                  <Feather name="chevron-down" size={20} color={C.sub} />
                </TouchableOpacity>
                {/* Stickers an old entry already has, on the corner of the page; a long date sends them to a line of their own. */}
                {stickers.length ? <StickerRow ids={stickers} size={48} onRemove={(place) => setStickers((on) => on.filter((_, i) => i !== place))} /> : null}
              </View>
              <MoodRow small mood={mood} paper={C} onPick={(next) => { setMood(next); setPromptBump(0); }} />
              <TouchableOpacity activeOpacity={0.7} onPress={() => setPromptBump(b => b + 1)} accessibilityRole="button" accessibilityHint={tr('Asks something else')} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginTop: 22, marginBottom: 12 }}>
                <Text style={{ flex: 1, color: C.sub, fontSize: 17, lineHeight: 26 }}>{prompt}</Text>
                <Feather name="refresh-cw" size={13} color={C.faint} style={{ marginTop: 7 }} />
              </TouchableOpacity>
              <NoteBody
                page={page} theme={skin} accent={accent} minHeight={120}
                textStyle={{ color: C.ink, fontSize: 19, lineHeight: 31 }}
                placeholder={tr('Start where you are…')} placeholderColor={C.faint}
                player={{ activeAudioUri, setActiveAudioUri }} onOpenPhotos={setPhotos}
              />
            </KeyboardAwareScrollView>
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
                <Text style={{ color: C.ink, fontSize: 24, marginTop: 12 }}>{tr('Kept.')}</Text>
                <Text style={{ color: C.sub, fontSize: 14, marginTop: 6 }}>{daysSince(day) === 0 ? tr('That’s today.') : dayLabel(day, calSystem)}</Text>
              </Animated.View>
            ) : null}
          </View>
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
