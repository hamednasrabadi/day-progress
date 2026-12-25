/**
 * The full-screen note editor. It owns everything about the page being written;
 * the Notes tab only opens it and is told when it closed. Mount it with a new
 * `key` for every opening.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LayoutAnimation, Modal, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import Animated, { FadeIn } from 'react-native-reanimated';
import { KeyboardAwareScrollView, KeyboardProvider, KeyboardStickyView } from 'react-native-keyboard-controller';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppStore, type AudioMemo, type CalendarSystem, type Note } from '../../store/useAppStore';
import { Text, TextInput } from '../../lib/typography';
import { num, tr } from '../../lib/i18n';
import { GREGORIAN_MONTHS_SHORT, SHAMSI_MONTHS } from '../../lib/i18n/dates';
import { dirIcon, inputAlignFor, inputIsRtl, isRtl, persianSafeInputStyle, rtlInputStyle } from '../../lib/rtl';
import { DEFAULT_COLOR } from '../../lib/palette';
import { daysSince, entryDateOf } from '../../lib/diaryDate';
import type { Selection, TextEdit } from '../../lib/markdownEdit';
import type { NoteDraft } from '../../lib/noteDraft';
import { emptyFields, fieldsOf, sameFields, type NoteFields, type NoteTarget } from '../../lib/noteFields';
import { deleteUnusedMedia, keepMediaFile } from '../../lib/noteFiles';
import { mediaUris } from '../../lib/noteMedia';
import { saveNote } from '../../lib/noteSave';
import { lineDirectionText } from '../../lib/notesRichText';
import { FEATURE_IDS, useIsUnlocked } from '../../lib/unlocks';
import { AudioPlayer } from './AudioPlayer';
import { ConfirmModal, type ConfirmRequest } from './ConfirmModal';
import { DiaryDatePicker } from './DiaryDatePicker';
import { EditorToolbar } from './EditorToolbar';
import { LeaveSheet } from './LeaveSheet';
import { MoodPicker } from './MoodPicker';
import { PhotoViewer, type ViewedPhotos } from './PhotoViewer';
import { SealPill } from './SealPill';
import { SealSheet } from './SealSheet';
import { artAccent, formatDisplayDate, hexToRgba, moodById, storedDuration, type Theme } from './shared';
import { useDraft } from './useDraft';
import { useNoteDoc } from './useNoteDoc';
import { useVoiceRecorder } from './useVoiceRecorder';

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

const swap = <T,>(list: T[], a: number, b: number): T[] => {
  const next = [...list];
  [next[a], next[b]] = [next[b], next[a]];
  return next;
};

const wordCount = (text: string): number => text.trim().split(/\s+/).filter(Boolean).length;

export function NoteEditor({ visible, note, draft, group, locked, theme, calSystem, onClosed }: {
  visible: boolean;
  /** Null writes a new note into `group`; `locked` puts it behind the lock from the start. */
  note: Note | null;
  /** Unsaved writing to continue; `note` is then what it started from. */
  draft?: NoteDraft;
  group: string;
  locked: boolean;
  theme: Theme;
  calSystem: CalendarSystem;
  onClosed: (noteId: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const [target] = useState<NoteTarget>(() => draft?.target ?? ({ id: note?.id ?? Date.now().toString(), diary: note?.kind === 'diary', locked }));
  const [initial] = useState<NoteFields>(() =>
    note ? { ...fieldsOf(note), entryDate: note.kind === 'diary' ? entryDateOf(note) : note.entryDate ?? null } : emptyFields(DEFAULT_COLOR, group));
  // Undo covers the words and attachments; the settings around them stay as they are.
  const [start] = useState(() => draft?.fields ?? initial);
  const page = useNoteDoc(() => ({ title: start.title, content: start.content, imageUris: start.imageUris, audio: start.audio }));
  const [settings, setSettings] = useState(() => ({ group: start.group, color: start.color, mood: start.mood, entryDate: start.entryDate }));
  const set = (patch: Partial<typeof settings>) => setSettings((prev) => ({ ...prev, ...patch }));
  const { title, content, imageUris, audio } = page.doc;
  const { color, mood, entryDate } = settings;
  const fields = useMemo<NoteFields>(() => ({ ...settings, ...page.doc }), [settings, page.doc]);
  const changed = useMemo(() => !sameFields(initial, fields), [initial, fields]);
  const latest = useRef(fields);
  useEffect(() => { latest.current = fields; }, [fields]);
  const { keepNow, finish: finishDraft } = useDraft(target, fields, changed);
  const autoSave = useAppStore((state) => state.noteAutoSave);

  // The day to seal until, applied on Commit. Null: a regular note.
  const [sealAt, setSealAt] = useState<number | null>(null);
  const [sheet, setSheet] = useState<'seal' | 'mood' | 'date' | null>(null);
  const [mediaCollapsed, setMediaCollapsed] = useState(false);
  const [photos, setPhotos] = useState<ViewedPhotos | null>(null);
  const [activeAudioUri, setActiveAudioUri] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const highlightUnlocked = useIsUnlocked(FEATURE_IDS.HIGHLIGHT_COLORS);
  const moodUnlocked = useIsUnlocked(FEATURE_IDS.MOOD_TAGGING);

  // Files to look at when the page closes: what the note had plus what was added.
  // Those no saved note refers to by then are deleted.
  const touchedMedia = useRef(new Set([...mediaUris(initial), ...mediaUris(start)]));
  const recorder = useVoiceRecorder();
  const closing = useRef(false);

  const finishRecording = async (): Promise<AudioMemo | null> => {
    const take = await recorder.stop();
    if (!take) return null;
    touchedMedia.current.add(take.uri);
    return { id: `a_${Date.now()}`, uri: take.uri, duration: storedDuration(take.seconds), name: tr('Voice Memo {count}', { count: latest.current.audio.length + 1 }) };
  };

  const [asking, setAsking] = useState(false);
  // Close and the phone's Back button. Only Commit seals, so a waiting seal is asked about.
  const leave = () => {
    const pending = changed || recorder.isRecording;
    if (sealAt !== null || (pending && !autoSave)) setAsking(true);
    else close('save');
  };

  const close = async (how: 'commit' | 'save' | 'discard') => {
    if (closing.current) return;
    closing.current = true;
    if (how !== 'discard') {
      // A recording that is still running belongs to the note.
      const memo = await finishRecording();
      const last = latest.current;
      const seal = how === 'commit' && sealAt !== null && sealAt > Date.now() ? sealAt : null;
      saveNote(target, memo ? { ...last, audio: [...last.audio, memo] } : last, seal);
    } else {
      recorder.cancel();
    }
    finishDraft();
    deleteUnusedMedia(touchedMedia.current);
    onClosed(target.id);
  };

  const toggleRecord = async () => {
    if (!recorder.isRecording) { recorder.start(); return; }
    const memo = await finishRecording();
    if (memo) page.change((doc) => ({ audio: [...doc.audio, memo] }));
  };

  const pickImage = async (useCamera: boolean) => {
    try {
      const { status } = useCamera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') return;
      keepNow();
      const result = useCamera ? await ImagePicker.launchCameraAsync({ quality: 0.8 }) : await ImagePicker.launchImageLibraryAsync({ allowsMultipleSelection: true, quality: 0.8 });
      if (result.canceled || closing.current) return;
      const added: string[] = [];
      for (const asset of result.assets) added.push(await keepMediaFile(asset.uri, 'img', 'jpg'));
      added.forEach((uri) => touchedMedia.current.add(uri));
      page.change((doc) => ({ imageUris: [...doc.imageUris, ...added] }));
    } catch (e) { console.warn('[notes] failed to add a photo', e); }
  };

  const applyEdit = (edit: (text: string, selection: Selection) => TextEdit) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    page.edit(edit);
  };

  const step = (move: () => void) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    move();
  };

  const pickDate = (day: number) => {
    const typed = title.trim();
    // An automatic date title follows the entry's day; the writer's own words stay.
    set({ entryDate: day });
    if (typed === '' || AUTO_DATE_TITLE.test(typed)) page.change({ title: formatDisplayDate(day, calSystem, false) });
    setSheet(null);
  };

  const collapseMedia = () => { if (imageUris.length > 0 || audio.length > 0) setMediaCollapsed(true); };
  const moodOption = moodById(mood);
  const chipColor = moodOption?.color ?? artAccent;
  const words = wordCount(content);
  const daysAgo = entryDate === null ? 0 : daysSince(entryDate);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={leave}>
      {/* A Modal is a separate window the root KeyboardProvider can't reach, so the
          editor needs its own. The translucent flags match the edge-to-edge config. */}
      <KeyboardProvider statusBarTranslucent navigationBarTranslucent>
        <View style={{ flex: 1, backgroundColor: theme.surface }}>
          <SafeAreaView style={{ flex: 1 }} edges={['top']}>
            <View style={{ backgroundColor: theme.bg, borderBottomWidth: 1, borderBottomColor: theme.border }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14 }}>
                <TouchableOpacity hitSlop={15} onPress={leave}>
                  <Text style={{ color: theme.textSub, fontWeight: '800', fontSize: 16 }}>{tr('Close')}</Text>
                </TouchableOpacity>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  {words > 0 && <Text style={{ fontSize: 11, fontWeight: '700', color: theme.textSub, opacity: 0.4, fontVariant: ['tabular-nums'] }}>{tr('{count}w', { count: words })}</Text>}
                  {target.diary && entryDate !== null && (
                    <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setSheet('date'); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: hexToRgba(artAccent, 0.1), paddingHorizontal: 12, paddingVertical: 6, borderRadius: 100 }}>
                      <Feather name="calendar" size={12} color={artAccent} />
                      <Text style={{ color: artAccent, fontWeight: '900', fontSize: 13 }}>{daysAgo === 0 ? tr('Today') : daysAgo === 1 ? tr('Yesterday') : formatDisplayDate(entryDate, calSystem, false)}</Text>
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
                  {!target.diary && <SealPill sealAt={sealAt} calSystem={calSystem} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); setSheet('seal'); }} />}
                  <TouchableOpacity onPress={() => close('commit')} style={{ backgroundColor: theme.textMain, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 100 }}>
                    <Text style={{ color: theme.bg, fontWeight: '900', fontSize: 13 }}>{tr('Commit')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            {/* bottomOffset keeps the caret above the toolbar, not just the keyboard. */}
            <KeyboardAwareScrollView bottomOffset={96} style={{ flex: 1 }} keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled">
              <View style={{ paddingHorizontal: 24, paddingTop: 20, paddingBottom: 8 }}>
                <TextInput style={[s.title, { color: theme.textMain }, persianSafeInputStyle, rtlInputStyle(lineDirectionText(title))]} placeholder={tr('Untitled Thought')} placeholderTextColor={theme.textSub} value={title} onChangeText={page.setTitle} onFocus={collapseMedia} />
                <TextInput style={[s.group, { color: theme.textSub }, persianSafeInputStyle, rtlInputStyle(lineDirectionText(fields.group))]} placeholder={tr('Add to a category...')} placeholderTextColor={theme.textSub} value={settings.group} onChangeText={(text) => set({ group: text })} />
              </View>

              {(imageUris.length > 0 || audio.length > 0) && (
                <View style={{ marginHorizontal: 24, marginBottom: 8, borderWidth: 1, borderColor: theme.border, borderRadius: 14, overflow: "hidden" }}>
                  <TouchableOpacity onPress={() => { LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); setMediaCollapsed(!mediaCollapsed); }} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 10, backgroundColor: theme.bg }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                      {audio.length > 0 && <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}><Feather name="mic" size={14} color={theme.textSub} /><Text style={{ fontSize: 12, fontWeight: "800", color: theme.textSub }}>{num(audio.length)}</Text></View>}
                      {imageUris.length > 0 && <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}><Feather name="image" size={14} color={theme.textSub} /><Text style={{ fontSize: 12, fontWeight: "800", color: theme.textSub }}>{num(imageUris.length)}</Text></View>}
                      <Text style={{ fontSize: 11, fontWeight: "700", color: theme.textSub, opacity: 0.5 }}>{tr('attached')}</Text>
                    </View>
                    <Feather name={mediaCollapsed ? "chevron-down" : "chevron-up"} size={16} color={theme.textSub} />
                  </TouchableOpacity>
                  {!mediaCollapsed && (
                    <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
                      {audio.length > 0 && (
                        <View style={{ gap: 8, marginBottom: imageUris.length > 0 ? 12 : 0, marginTop: 8 }}>
                          {audio.map((memo, idx) => {
                            const memoIsRtl = isRtl(memo.name);
                            return (
                              <View key={memo.id} style={{ backgroundColor: theme.surface, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14, borderWidth: 1, borderColor: theme.border, gap: 10 }}>
                                <TextInput value={memo.name} onChangeText={(txt) => page.change({ audio: audio.map((m) => (m.id === memo.id ? { ...m, name: txt } : m)) }, `name:${memo.id}`)} style={[{ color: theme.textMain, fontSize: 15, fontWeight: "700", textAlign: inputAlignFor(inputIsRtl(memo.name)), writingDirection: memoIsRtl ? "rtl" : "ltr", paddingVertical: 2 }, persianSafeInputStyle]} placeholder={tr('Name this voice memo...')} placeholderTextColor={theme.textSub} />
                                <AudioPlayer uri={memo.uri} durationStr={memo.duration} theme={theme} activeAudioUri={activeAudioUri} setActiveAudioUri={setActiveAudioUri} />
                                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 4, borderTopWidth: 1, borderTopColor: theme.border }}>
                                  <View style={{ flexDirection: "row", gap: 16 }}>
                                    <TouchableOpacity onPress={() => page.change({ audio: swap(audio, idx, idx - 1) })} disabled={idx === 0} style={{ opacity: idx === 0 ? 0.2 : 1 }} hitSlop={10}><Feather name="chevron-up" size={16} color={theme.textSub} /></TouchableOpacity>
                                    <TouchableOpacity onPress={() => page.change({ audio: swap(audio, idx, idx + 1) })} disabled={idx === audio.length - 1} style={{ opacity: idx === audio.length - 1 ? 0.2 : 1 }} hitSlop={10}><Feather name="chevron-down" size={16} color={theme.textSub} /></TouchableOpacity>
                                  </View>
                                  <TouchableOpacity onPress={() => {
                                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                                    setConfirm({ title: tr('Delete Voice Memo'), message: tr('Permanently delete "{name}"? This cannot be undone.', { name: memo.name || tr('Voice Memo') }), label: tr('Delete'), onConfirm: () => { page.change({ audio: audio.filter((m) => m.id !== memo.id) }); setConfirm(null); } });
                                  }} hitSlop={10}><Feather name="trash-2" size={16} color={theme.danger} /></TouchableOpacity>
                                </View>
                              </View>
                            );
                          })}
                        </View>
                      )}
                      {imageUris.length > 0 && (
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, marginTop: audio.length > 0 ? 0 : 8 }}>
                          {imageUris.map((uri, idx) => (
                            <View key={`${uri}-${idx}`} style={{ alignItems: "center" }}>
                              <TouchableOpacity activeOpacity={0.8} onPress={() => setPhotos({ uris: imageUris, index: idx })}>
                                <Image source={{ uri }} contentFit="cover" style={{ width: 80, height: 80, borderRadius: 12, backgroundColor: theme.border }} />
                              </TouchableOpacity>
                              {imageUris.length > 1 && (
                                <View style={{ flexDirection: "row", justifyContent: "center", gap: 4, marginTop: 6 }}>
                                  <TouchableOpacity disabled={idx === 0} onPress={() => { page.change({ imageUris: swap(imageUris, idx, idx - 1) }); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }} style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, justifyContent: "center", alignItems: "center", opacity: idx === 0 ? 0.2 : 1 }}><Feather name={dirIcon('chevron-left')} size={12} color={theme.textSub} /></TouchableOpacity>
                                  <TouchableOpacity disabled={idx === imageUris.length - 1} onPress={() => { page.change({ imageUris: swap(imageUris, idx, idx + 1) }); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }} style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, justifyContent: "center", alignItems: "center", opacity: idx === imageUris.length - 1 ? 0.2 : 1 }}><Feather name={dirIcon('chevron-right')} size={12} color={theme.textSub} /></TouchableOpacity>
                                </View>
                              )}
                              <TouchableOpacity onPress={() => {
                                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                                setConfirm({ title: tr('Remove Image'), message: tr('Remove this image from the note?'), label: tr('Remove'), onConfirm: () => { page.change({ imageUris: imageUris.filter((_, i) => i !== idx) }); setConfirm(null); } });
                              }} style={{ position: "absolute", top: -6, right: -6, backgroundColor: theme.surface, borderRadius: 12, padding: 4, borderWidth: 1, borderColor: theme.border }}><Feather name="x" size={12} color={theme.textMain} /></TouchableOpacity>
                            </View>
                          ))}
                        </ScrollView>
                      )}
                    </View>
                  )}
                </View>
              )}

              {!note && !content.trim() && !title.trim() && (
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

              {/* No writingDirection / textAlign on purpose: an input has ONE base
                  direction, so any choice makes every paragraph jump when it flips.
                  Persian still flows right-to-left inside each line, and the reader
                  aligns every paragraph by its own direction.
                  minHeight keeps the page from shifting on every new line. */}
              <TextInput
                style={[s.body, { color: theme.textMain }, persianSafeInputStyle]}
                multiline scrollEnabled={false}
                {...page.contentInput}
                placeholder={tr('Start typing...')} placeholderTextColor={theme.textSub}
                onFocus={collapseMedia}
              />
              <View style={{ height: 40 }} />
            </KeyboardAwareScrollView>
            {/* Rides on the keyboard; its bottom padding is for the closed state only. */}
            <KeyboardStickyView offset={{ opened: insets.bottom }} style={{ backgroundColor: theme.bg, paddingBottom: insets.bottom }}>
              <EditorToolbar
                theme={theme} color={color} onColor={(c) => set({ color: c })} onEdit={applyEdit}
                onUndo={() => step(page.undo)} onRedo={() => step(page.redo)} canUndo={page.canUndo} canRedo={page.canRedo}
                onPhoto={() => pickImage(false)} onCamera={() => pickImage(true)} onRecord={toggleRecord}
                recordingSeconds={recorder.isRecording ? recorder.seconds : null} highlightUnlocked={highlightUnlocked}
              />
            </KeyboardStickyView>
          </SafeAreaView>
        </View>
      </KeyboardProvider>

      {/* Inside the editor's window, so they open above it on iOS too. */}
      <SealSheet visible={sheet === 'seal'} sealAt={sealAt} calSystem={calSystem} theme={theme} onClose={() => setSheet(null)} onPick={(ms) => { setSealAt(ms); setSheet(null); }} />
      <MoodPicker visible={sheet === 'mood'} mood={mood} theme={theme} onClose={() => setSheet(null)} onPick={(m) => { set({ mood: m }); setSheet(null); }} />
      <DiaryDatePicker visible={sheet === 'date'} value={entryDate ?? Date.now()} calSystem={calSystem} theme={theme} onClose={() => setSheet(null)} onPick={pickDate} />
      <PhotoViewer photos={photos} onClose={() => setPhotos(null)} />
      {asking && <LeaveSheet sealing={sealAt !== null} theme={theme} onStay={() => setAsking(false)} onSave={() => { setAsking(false); close('save'); }} onDiscard={() => { setAsking(false); close('discard'); }} />}
      {confirm && <ConfirmModal {...confirm} theme={theme} onCancel={() => setConfirm(null)} />}
    </Modal>
  );
}

const s = StyleSheet.create({
  title: { fontSize: 34, fontWeight: '900', marginBottom: 4 },
  group: { fontSize: 16, fontWeight: '700' },
  body: { paddingHorizontal: 24, paddingTop: 24, fontSize: 18, fontWeight: '500', lineHeight: 30, textAlignVertical: 'top', minHeight: 320 },
});
