/**
 * The full-screen note editor. It owns everything about the page being written;
 * the Notes tab only opens it and is told when it closed, or which page comes next.
 * Give it a new `pageKey` for every opening and every change of page: the window
 * stays, the page in it starts from scratch.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Animated, { FadeIn } from 'react-native-reanimated';
import { KeyboardAwareScrollView, KeyboardProvider, KeyboardStickyView } from 'react-native-keyboard-controller';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppStore, type CalendarSystem, type Note } from '../../store/useAppStore';
import { Text, TextInput } from '../../lib/typography';
import { tr } from '../../lib/i18n';
import { GREGORIAN_MONTHS_SHORT, SHAMSI_MONTHS } from '../../lib/i18n/dates';
import { persianSafeInputStyle, rtlInputStyle } from '../../lib/rtl';
import { DEFAULT_COLOR } from '../../lib/palette';
import { entryDateOf } from '../../lib/diaryDate';
import type { NoteDraft } from '../../lib/noteDraft';
import { emptyFields, fieldsOf, isEmpty, sameFields, type NoteFields, type NoteTarget } from '../../lib/noteFields';
import { mediaUris, openBody, withoutMedia } from '../../lib/noteMedia';
import { saveNote } from '../../lib/noteSave';
import { lineDirectionText } from '../../lib/notesRichText';
import { pagesByNote } from '../../lib/notePages';
import { FEATURE_IDS, useIsUnlocked } from '../../lib/unlocks';
import { DiaryDatePicker } from './DiaryDatePicker';
import { EditorToolbar } from './EditorToolbar';
import { LeaveSheet } from './LeaveSheet';
import { MoodPicker } from './MoodPicker';
import { NoteBody } from './NoteBody';
import { PageTabs } from './PageTabs';
import { PhotoViewer, type ViewedPhotos } from './PhotoViewer';
import { SealPill } from './SealPill';
import { SealSheet } from './SealSheet';
import { artAccent, dayLabel, formatDisplayDate, hexToRgba, moodById, type Theme } from './shared';
import { useDraft } from './useDraft';
import { useNoteDoc } from './useNoteDoc';
import { useNoteMedia } from './useNoteMedia';
import { useWriteOnOpen } from './useWriteOnOpen';
import { VideoNoteRecorder } from './VideoNoteRecorder';

// A diary title that is still an automatic date ("24 Dec", "3 دی"), in either
// calendar of the current UI language.
const AUTO_DATE_TITLE = new RegExp(`^[\\d۰-۹]{1,2}\\s+(?:${[...GREGORIAN_MONTHS_SHORT, ...SHAMSI_MONTHS].join('|')})$`);

const TEMPLATES: { name: string; icon: 'sun' | 'users' | 'book' | 'zap' | 'bar-chart-2'; title: string; content: string }[] = [
  { name: tr('Daily Log'), icon: "sun", title: tr('Daily Log'), content: tr('# Morning\n- \n\n# Afternoon\n- \n\n# Evening\n- ') },
  { name: tr('Meeting'), icon: "users", title: tr('Meeting Notes'), content: tr('# Attendees\n- \n\n# Agenda\n- \n\n# Action Items\n[ ] \n[ ] ') },
  { name: tr('Book Notes'), icon: "book", title: "", content: tr('# Core Argument\n\n\n# Key Ideas\n- \n- \n\n# My Takeaways\n[ ] \n\n# Best Quote\n') },
  { name: tr('Ideas'), icon: "zap", title: tr('Ideas'), content: tr('# Problem\n\n\n# Possible Solutions\n- \n- \n\n# Next Steps\n[ ] ') },
  { name: tr('Review'), icon: "bar-chart-2", title: tr('Weekly Review'), content: tr('# Wins\n- \n\n# Struggles\n- \n\n# Next Week\n[ ] \n[ ] \n\n# One thing to stop doing\n') },
];

const wordCount = (text: string): number => withoutMedia(text).trim().split(/\s+/).filter(Boolean).length;

/** Another page of the same note: a stored one, or a new one inside `parentId`. */
export type NextPage = { note: Note; parentId?: undefined } | { note: null; parentId: string };

type PageProps = {
  /** Null writes a new note into `group`; `locked` puts it behind the lock from the start. */
  note: Note | null;
  /** Unsaved writing to continue; `note` is then what it started from. */
  draft?: NoteDraft;
  /** A new page inside this note. */
  parentId?: string;
  /** Open the keyboard after the last word. A new note always does. */
  write?: boolean;
  group: string;
  locked: boolean;
  theme: Theme;
  calSystem: CalendarSystem;
  onClosed: (noteId: string, next?: NextPage) => void;
};

export function NoteEditor({ visible, pageKey, ...page }: PageProps & { visible: boolean; pageKey: number }) {
  const back = useRef<() => void>(() => {});
  // The keyboard only opens in a window that is already on screen.
  const [shown, setShown] = useState(false);
  if (shown && !visible) setShown(false);
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onShow={() => setShown(true)} onRequestClose={() => back.current()}>
      {/* A Modal is a separate window the root KeyboardProvider can't reach, so the
          editor needs its own. The translucent flags match the edge-to-edge config. */}
      <KeyboardProvider statusBarTranslucent navigationBarTranslucent>
        <EditorPage key={pageKey} shown={shown} back={back} {...page} />
      </KeyboardProvider>
    </Modal>
  );
}

function EditorPage({ shown, back, note, draft, parentId, write, group, locked, theme, calSystem, onClosed }: PageProps & { shown: boolean; back: React.RefObject<() => void> }) {
  const insets = useSafeAreaInsets();
  const [target] = useState<NoteTarget>(() => draft?.target ?? ({ id: note?.id ?? Date.now().toString(), diary: note?.kind === 'diary', locked, parentId: note?.parentId ?? parentId }));
  const [initial] = useState<NoteFields>(() => (note
    ? { ...fieldsOf(note), content: openBody(note.content, note), entryDate: note.kind === 'diary' ? entryDateOf(note) : note.entryDate ?? null }
    : emptyFields(DEFAULT_COLOR, group)));
  // Undo covers the words and attachments; the settings around them stay as they are.
  const [start] = useState(() => draft?.fields ?? initial);
  const page = useNoteDoc(() => ({ title: start.title, content: start.content, imageUris: start.imageUris, audio: start.audio, videos: start.videos }));
  const [settings, setSettings] = useState(() => ({ group: start.group, color: start.color, mood: start.mood, entryDate: start.entryDate }));
  const set = (patch: Partial<typeof settings>) => setSettings((prev) => ({ ...prev, ...patch }));
  const { title, content } = page.doc;
  const { color, mood, entryDate } = settings;
  const fields = useMemo<NoteFields>(() => ({ ...settings, ...page.doc }), [settings, page.doc]);
  const changed = useMemo(() => !sameFields(initial, fields), [initial, fields]);
  const { keepNow, finish: finishDraft } = useDraft(target, fields, changed);
  const autoSave = useAppStore((state) => state.noteAutoSave);

  // The day to seal until, applied on Commit. Null: a regular note.
  const [sealAt, setSealAt] = useState<number | null>(null);
  const [sheet, setSheet] = useState<'seal' | 'mood' | 'date' | null>(null);
  const [photos, setPhotos] = useState<ViewedPhotos | null>(null);
  const [activeAudioUri, setActiveAudioUri] = useState<string | null>(null);
  const highlightUnlocked = useIsUnlocked(FEATURE_IDS.HIGHLIGHT_COLORS);
  const moodUnlocked = useIsUnlocked(FEATURE_IDS.MOOD_TAGGING);

  const media = useNoteMedia(page, () => [...mediaUris(note ?? {}), ...mediaUris(start)], keepNow);
  const closing = useRef(false);

  // A page and a note with pages are never sealed: a capsule opens as a single text.
  const hasPages = useAppStore((state) => pagesByNote(state.notes).has(target.id));
  const canSeal = !target.diary && !target.parentId && !hasPages;

  useWriteOnOpen(page, shown && (!!write || !note));

  const [asking, setAsking] = useState<{ next?: NextPage } | null>(null);
  // Close, the phone's Back button and the other tabs. Only Commit seals, so a waiting seal is asked about.
  const leave = (next?: NextPage) => {
    const pending = changed || media.recordingSeconds !== null;
    if (sealAt !== null || (pending && !autoSave)) setAsking({ next });
    else close('save', next);
  };
  useEffect(() => { back.current = () => leave(); });

  const close = async (how: 'commit' | 'save' | 'discard', next?: NextPage) => {
    if (closing.current) return;
    closing.current = true;
    const seal = how === 'commit' && sealAt !== null && sealAt > Date.now() ? sealAt : null;
    if (how !== 'discard' && (changed || seal !== null || media.recordingSeconds !== null)) {
      saveNote(target, { ...settings, ...await media.finalDoc() }, seal);
    }
    finishDraft();
    media.cleanUp();
    // A new note that was thrown away has no pages to go to.
    const root = target.parentId ?? target.id;
    onClosed(target.id, next && useAppStore.getState().notes.some((n) => n.id === root) ? next : undefined);
  };

  const step = (move: () => void) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    move();
  };

  const pickDate = (day: number) => {
    const typed = title.trim();
    // An automatic date title follows the entry's day; the writer's own words stay.
    set({ entryDate: day });
    if (AUTO_DATE_TITLE.test(typed)) page.change({ title: formatDisplayDate(day, calSystem, false) });
    setSheet(null);
  };

  const moodOption = moodById(mood);
  const chipColor = moodOption?.color ?? artAccent;
  const words = wordCount(content);

  return (
    <>
      <View style={{ flex: 1, backgroundColor: theme.surface }}>
        <SafeAreaView style={{ flex: 1 }} edges={['top']}>
          <View style={{ backgroundColor: theme.bg, borderBottomWidth: 1, borderBottomColor: theme.border }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14 }}>
              <TouchableOpacity hitSlop={15} onPress={() => leave()}>
                <Text style={{ color: theme.textSub, fontWeight: '800', fontSize: 16 }}>{tr('Close')}</Text>
              </TouchableOpacity>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                {words > 0 && <Text style={{ fontSize: 11, fontWeight: '700', color: theme.textSub, opacity: 0.4, fontVariant: ['tabular-nums'] }}>{tr('{count}w', { count: words })}</Text>}
                {target.diary && entryDate !== null && (
                  <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setSheet('date'); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: hexToRgba(artAccent, 0.1), paddingHorizontal: 12, paddingVertical: 6, borderRadius: 100 }}>
                    <Feather name="calendar" size={12} color={artAccent} />
                    <Text style={{ color: artAccent, fontWeight: '900', fontSize: 13 }}>{dayLabel(entryDate, calSystem)}</Text>
                  </TouchableOpacity>
                )}
                {target.diary && moodUnlocked && (
                  <Animated.View entering={FadeIn.duration(300)}>
                    <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setSheet('mood'); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: hexToRgba(chipColor, 0.15), paddingHorizontal: 12, paddingVertical: 6, borderRadius: 100 }}>
                      <Feather name={moodOption?.icon ?? 'smile'} size={12} color={chipColor} />
                      <Text style={{ color: chipColor, fontWeight: '900', fontSize: 13 }}>{moodOption?.label ?? tr('Mood')}</Text>
                    </TouchableOpacity>
                  </Animated.View>
                )}
                {/* Never for the diary: a sealed memory would vanish from the view it lives in. */}
                {canSeal && <SealPill sealAt={sealAt} calSystem={calSystem} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); setSheet('seal'); }} />}
                <TouchableOpacity onPress={() => close('commit')} style={{ backgroundColor: theme.textMain, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 100 }}>
                  <Text style={{ color: theme.bg, fontWeight: '900', fontSize: 13 }}>{tr('Commit')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>

          {/* bottomOffset keeps the caret above the toolbar, not just the keyboard. */}
          <KeyboardAwareScrollView bottomOffset={96} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled">
            {!target.diary && sealAt === null && (
              <PageTabs
                rootId={target.parentId ?? target.id} current={{ id: target.id, title, content }} theme={theme} addDisabled={isEmpty(fields)}
                onOpen={(other) => step(() => leave({ note: other }))} onAdd={() => step(() => leave({ note: null, parentId: target.parentId ?? target.id }))}
              />
            )}
            <View style={{ paddingHorizontal: 24, paddingTop: 20, paddingBottom: 8 }}>
              <TextInput style={[s.title, { color: theme.textMain }, persianSafeInputStyle, rtlInputStyle(lineDirectionText(title))]} placeholder={tr('Untitled Thought')} placeholderTextColor={theme.textSub} value={title} onChangeText={page.setTitle} />
              {target.parentId ? null : <TextInput style={[s.group, { color: theme.textSub }, persianSafeInputStyle, rtlInputStyle(lineDirectionText(fields.group))]} placeholder={tr('Add to a category...')} placeholderTextColor={theme.textSub} value={settings.group} onChangeText={(text) => set({ group: text })} />}
            </View>

            {!note && !target.parentId && !content.trim() && !title.trim() && (
              <View style={{ paddingTop: 8, paddingBottom: 8 }}>
                <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 12, paddingHorizontal: 24 }}>{tr('Start with a template')}</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 24, gap: 8 }}>
                  {TEMPLATES.map((t) => (
                    <TouchableOpacity key={t.name} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); page.change({ title: t.title, content: t.content }); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: theme.bg, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: theme.border }}>
                      <Feather name={t.icon} size={14} color={theme.textSub} />
                      <Text style={{ color: theme.textMain, fontSize: 13, fontWeight: '700' }}>{t.name}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            )}

            <View style={{ flexGrow: 1, paddingHorizontal: 24, paddingTop: 16 }}>
              <NoteBody page={page} theme={theme} accent={color} textStyle={[s.body, { color: theme.textMain }]} minHeight={120} placeholder={tr('Start typing...')} placeholderColor={theme.textSub} player={{ activeAudioUri, setActiveAudioUri }} onOpenPhotos={setPhotos} />
            </View>
          </KeyboardAwareScrollView>
          {/* Rides on the keyboard; its bottom padding is for the closed state only. */}
          <KeyboardStickyView offset={{ opened: insets.bottom }} style={{ backgroundColor: theme.bg, paddingBottom: insets.bottom }}>
            <EditorToolbar
              theme={theme}
              format={{ onEdit: (edit) => step(() => page.edit(edit)), color, onColor: (c) => set({ color: c }), highlightUnlocked }}
              onUndo={() => step(page.undo)} onRedo={() => step(page.redo)} canUndo={page.canUndo} canRedo={page.canRedo}
              media={{ photo: () => media.addPhotos('library'), camera: () => media.addPhotos('camera'), voice: media.toggleRecording, videoNote: media.film, video: media.addVideo }}
              recordingSeconds={media.recordingSeconds}
            />
          </KeyboardStickyView>
        </SafeAreaView>
      </View>

      {/* Inside the editor's window, so they open above it on iOS too. */}
      <SealSheet visible={sheet === 'seal'} sealAt={sealAt} calSystem={calSystem} theme={theme} onClose={() => setSheet(null)} onPick={(ms) => { setSealAt(ms); setSheet(null); }} />
      <MoodPicker visible={sheet === 'mood'} mood={mood} theme={theme} onClose={() => setSheet(null)} onPick={(m) => { set({ mood: m }); setSheet(null); }} />
      <DiaryDatePicker visible={sheet === 'date'} value={entryDate ?? Date.now()} calSystem={calSystem} theme={theme} onClose={() => setSheet(null)} onPick={pickDate} />
      <PhotoViewer photos={photos} onClose={() => setPhotos(null)} />
      <VideoNoteRecorder visible={media.filming} theme={theme} accent={color} onKeep={media.addVideoNote} onClose={media.closeFilming} />
      {asking && <LeaveSheet sealing={sealAt !== null} theme={theme} onStay={() => setAsking(null)} onSave={() => { setAsking(null); close('save', asking.next); }} onDiscard={() => { setAsking(null); close('discard', asking.next); }} />}
    </>
  );
}

const s = StyleSheet.create({
  title: { fontSize: 34, fontWeight: '900', marginBottom: 4 },
  group: { fontSize: 16, fontWeight: '700' },
  body: { fontSize: 18, fontWeight: '500', lineHeight: 30 },
});
