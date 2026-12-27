/**
 * The full-screen note: one page that is read and written in the same place. A stored
 * note opens to be read (`read`); a tap on a word turns that word's page into the editor
 * with the cursor there, and Commit turns it back. Title, words and media stay where they
 * are. A new note, a page of one, or a waiting draft opens ready to write.
 *
 * It owns everything about the page; the Notes tab only opens it and is told when it
 * closed, or which page comes next. Give it a new `pageKey` for every opening and every
 * change of page: the window stays, the page in it starts from scratch.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Modal, Pressable, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import Animated, { FadeIn } from 'react-native-reanimated';
import { KeyboardAwareScrollView, KeyboardProvider, KeyboardStickyView } from 'react-native-keyboard-controller';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppStore, type CalendarSystem, type Note } from '../../store/useAppStore';
import { Text, TextInput } from '../../lib/typography';
import { tr } from '../../lib/i18n';
import { GREGORIAN_MONTHS_SHORT, SHAMSI_MONTHS, clockTime } from '../../lib/i18n/dates';
import { dirIcon, inputAlignFor, inputIsRtl, isRtl, persianSafeInputStyle, rtlInputStyle, textAlignFor } from '../../lib/rtl';
import { DEFAULT_COLOR } from '../../lib/palette';
import { entryDateOf, entryTime } from '../../lib/diaryDate';
import { toggleCheck } from '../../lib/markdownEdit';
import type { NoteDraft } from '../../lib/noteDraft';
import { cleanContent, emptyFields, fieldsOf, isEmpty, sameFields, type NoteFields, type NoteTarget } from '../../lib/noteFields';
import { mediaUris, openBody, withoutMedia } from '../../lib/noteMedia';
import { saveNote } from '../../lib/noteSave';
import { lineDirectionText } from '../../lib/notesRichText';
import { FEATURE_IDS, useIsUnlocked } from '../../lib/unlocks';
import { ReviewHeader } from '../habits/ReviewHeader';
import { StickerRow } from '../habits/Stickers';
import { DiaryDatePicker } from './DiaryDatePicker';
import { EditorToolbar } from './EditorToolbar';
import { LeaveSheet } from './LeaveSheet';
import { MoodPicker } from './MoodPicker';
import { NoteActions } from './NoteActions';
import { NoteBody } from './NoteBody';
import { NoteContent } from './NoteContent';
import { NoteHistory } from './NoteHistory';
import { PageTabs } from './PageTabs';
import { PhotoViewer, type ViewedPhotos } from './PhotoViewer';
import { SealPill } from './SealPill';
import { SealSheet } from './SealSheet';
import { artAccent, dayLabel, formatDisplayDate, groupLabel, hexToRgba, moodById, type Theme } from './shared';
import { SkyTile } from './SkyTile';
import { useDraft } from './useDraft';
import { useNoteDoc, type NoteDoc } from './useNoteDoc';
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

const docOf = ({ title, content, imageUris, audio, videos }: NoteFields): NoteDoc => ({ title, content, imageUris, audio, videos });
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
  /** Open it to be read; a tap goes on writing. */
  read?: boolean;
  group: string;
  locked: boolean;
  theme: Theme;
  calSystem: CalendarSystem;
  onClosed: (noteId: string, next?: NextPage) => void;
};

export function NoteEditor({ visible, pageKey, ...page }: PageProps & { visible: boolean; pageKey: number }) {
  const back = useRef<() => void>(() => {});
  const setBack = useCallback((goBack: () => void) => { back.current = goBack; }, []);
  // The keyboard only opens in a window that is already on screen.
  const [shown, setShown] = useState(false);
  if (shown && !visible) setShown(false);
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onShow={() => setShown(true)} onRequestClose={() => back.current()}>
      {/* A Modal is a separate window the root KeyboardProvider can't reach, so the
          editor needs its own. The translucent flags match the edge-to-edge config. */}
      <KeyboardProvider statusBarTranslucent navigationBarTranslucent>
        <EditorPage key={pageKey} shown={shown} onBack={setBack} {...page} />
      </KeyboardProvider>
    </Modal>
  );
}

/** Something the note does not have yet. */
const Extra = ({ label, color, onPress }: { label: string; color: string; onPress: () => void }) => (
  <TouchableOpacity onPress={onPress} hitSlop={{ top: 10, bottom: 10, left: 4, right: 4 }} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
    <Feather name="plus" size={12} color={color} />
    <Text style={{ fontSize: 12, fontWeight: '800', color }}>{label}</Text>
  </TouchableOpacity>
);

function EditorPage({ shown, onBack, note, draft, parentId, read = false, group, locked, theme, calSystem, onClosed }: PageProps & { shown: boolean; /** Is told what the phone's Back button does now. */ onBack: (goBack: () => void) => void }) {
  const insets = useSafeAreaInsets();
  const [target] = useState<NoteTarget>(() => draft?.target ?? ({ id: note?.id ?? Date.now().toString(), diary: note?.kind === 'diary', locked, parentId: note?.parentId ?? parentId }));
  // The page as it was last saved.
  const [initial, setInitial] = useState<NoteFields>(() => (note
    ? { ...fieldsOf(note), content: openBody(note.content, note), entryDate: note.kind === 'diary' ? entryDateOf(note) : note.entryDate ?? null }
    : emptyFields(DEFAULT_COLOR, group)));
  // Undo covers the words and attachments; the settings around them stay as they are.
  const [start] = useState(() => draft?.fields ?? initial);
  const page = useNoteDoc(() => docOf(start));
  const [settings, setSettings] = useState(() => ({ group: start.group, color: start.color, mood: start.mood, stickers: start.stickers, entryDate: start.entryDate }));
  const set = (patch: Partial<typeof settings>) => setSettings((prev) => ({ ...prev, ...patch }));
  const { title, content } = page.doc;
  const { color, mood, entryDate } = settings;
  const fields = useMemo<NoteFields>(() => ({ ...settings, ...page.doc }), [settings, page.doc]);
  const changed = useMemo(() => !sameFields(initial, fields), [initial, fields]);
  const { keepNow, finish: finishDraft } = useDraft(target, fields, changed);
  const autoSave = useAppStore((state) => state.noteAutoSave);
  // As it is in the store: pinned, locked and its History can change while it is open.
  const stored = useAppStore((state) => state.notes.find((n) => n.id === target.id));

  const [writing, setWriting] = useState(!read);
  // A note without a title gets the line for it on request, so its words do not jump at the first tap.
  const [titled, setTitled] = useState(!read || !!start.title);
  const [titleFirst, setTitleFirst] = useState(false);

  // The day to seal until, applied on Commit. Null: a regular note.
  const [sealAt, setSealAt] = useState<number | null>(null);
  const [sheet, setSheet] = useState<'seal' | 'mood' | 'date' | 'history' | null>(null);
  const [photos, setPhotos] = useState<ViewedPhotos | null>(null);
  const [activeAudioUri, setActiveAudioUri] = useState<string | null>(null);
  const highlightUnlocked = useIsUnlocked(FEATURE_IDS.HIGHLIGHT_COLORS);
  const moodUnlocked = useIsUnlocked(FEATURE_IDS.MOOD_TAGGING);

  const media = useNoteMedia(page, () => [...mediaUris(note ?? {}), ...mediaUris(start)], keepNow);
  const closing = useRef(false);

  // A page and a note with pages are never sealed: a capsule opens as a single text.
  const hasPages = useAppStore((state) => state.notes.some((n) => n.parentId === target.id && n.status !== 'trash'));
  const canSeal = !target.diary && !target.parentId && !hasPages;

  useWriteOnOpen(page, shown && !note);

  const light = () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  /** From reading to writing, on the same page. `at`: the tapped place, or the title. */
  const write = (at?: number | 'title') => {
    light();
    setTitleFirst(at === 'title');
    setWriting(true);
    if (typeof at === 'number') page.focusAt(at);
  };

  const pending = changed || media.recordingSeconds !== null;
  const save = async (seal: number | null): Promise<NoteFields> => {
    const last = { ...settings, ...await media.finalDoc() };
    if (pending || seal !== null) saveNote(target, last, seal);
    return last;
  };

  /** From writing back to reading. */
  const rest = async (how: 'save' | 'discard') => {
    if (closing.current) return;
    closing.current = true;
    Keyboard.dismiss();
    const memo = media.recordingSeconds !== null;
    const last = how === 'save' ? await save(null) : initial;
    // An emptied note keeps its old words, so those are shown again.
    const next = isEmpty(last) ? initial : last;
    if (next !== last || how === 'discard' || memo) page.load(docOf(next));
    if (how === 'discard') { media.dropRecording(); setSettings({ group: next.group, color: next.color, mood: next.mood, stickers: next.stickers, entryDate: next.entryDate }); }
    setInitial(next);
    setSealAt(null);
    setTitled(!!next.title.trim());
    setWriting(false);
    closing.current = false;
  };

  const close = async (how: 'commit' | 'save' | 'discard', next?: NextPage) => {
    if (closing.current) return;
    closing.current = true;
    if (how !== 'discard') await save(how === 'commit' && sealAt !== null && sealAt > Date.now() ? sealAt : null);
    finishDraft();
    media.cleanUp();
    // A new note that was thrown away has no pages to go to.
    const root = target.parentId ?? target.id;
    onClosed(target.id, next && useAppStore.getState().notes.some((n) => n.id === root) ? next : undefined);
  };

  const [asking, setAsking] = useState<{ next?: NextPage; stay?: boolean } | null>(null);
  // Only Commit seals, so a waiting seal is asked about.
  const mustAsk = sealAt !== null || (pending && !autoSave);
  /** The back arrow and the other tabs. */
  const leave = (next?: NextPage) => { if (mustAsk) setAsking({ next }); else close('save', next); };
  // The phone's Back button goes one step back: from writing to reading, then to the list.
  useEffect(() => {
    onBack(() => {
      if (!read || !writing) leave();
      else if (mustAsk) setAsking({ stay: true });
      else rest('save');
    });
  });
  const commit = () => { if (read && sealAt === null) { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); rest('save'); } else close('commit'); };

  /** A checkbox on the read page is saved right away, and makes no History version. */
  const tick = (line: number) => {
    light();
    const next = toggleCheck(content, content.split('\n').slice(0, line).join('\n').length + (line > 0 ? 1 : 0));
    page.change({ content: next });
    useAppStore.getState().updateNoteContent(target.id, cleanContent(next));
    setInitial({ ...fields, content: next });
  };

  const step = (move: () => void) => { light(); move(); };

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
  const accent = color || artAccent;
  const titleRtl = isRtl(lineDirectionText(title));
  const writtenAt = !stored ? null : target.diary ? entryTime(stored) : stored.createdAt;
  const day = stored ? formatDisplayDate(target.diary ? entryDate ?? entryDateOf(stored) : stored.createdAt, calSystem) : null;
  const player = { activeAudioUri, setActiveAudioUri };
  const small = { fontSize: 11, fontWeight: '800' as const, color: theme.textSub };
  const pill = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 100 };
  return (
    <>
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <SafeAreaView style={{ flex: 1 }} edges={['top']}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, minHeight: 64, paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: theme.border }}>
            <TouchableOpacity hitSlop={15} onPress={() => leave()} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Feather name={dirIcon('chevron-left')} size={22} color={theme.textMain} />
              <Text style={{ color: theme.textSub, fontWeight: '700', fontSize: 14 }}>{target.diary ? tr('Diary') : tr('Notes')}</Text>
            </TouchableOpacity>
            {writing ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                {words > 0 ? <Text style={[small, { opacity: 0.5, fontVariant: ['tabular-nums'] }]}>{tr('{count}w', { count: words })}</Text> : null}
                {target.diary && entryDate !== null && (
                  <TouchableOpacity onPress={() => step(() => setSheet('date'))} style={[pill, { backgroundColor: hexToRgba(artAccent, 0.1) }]}>
                    <Feather name="calendar" size={12} color={artAccent} />
                    <Text style={{ color: artAccent, fontWeight: '900', fontSize: 13 }}>{dayLabel(entryDate, calSystem)}</Text>
                  </TouchableOpacity>
                )}
                {target.diary && moodUnlocked && (
                  <Animated.View entering={FadeIn.duration(300)}>
                    <TouchableOpacity onPress={() => step(() => setSheet('mood'))} style={[pill, { backgroundColor: hexToRgba(chipColor, 0.15) }]}>
                      {moodOption ? <SkyTile mood={moodOption.id} size={18} radius={6} /> : <Feather name="smile" size={12} color={chipColor} />}
                      <Text style={{ color: chipColor, fontWeight: '900', fontSize: 13 }}>{moodOption?.label ?? tr('Mood')}</Text>
                    </TouchableOpacity>
                  </Animated.View>
                )}
                {/* Never for the diary: a sealed memory would vanish from the view it lives in. */}
                {canSeal && <SealPill sealAt={sealAt} calSystem={calSystem} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); setSheet('seal'); }} />}
                <TouchableOpacity onPress={commit} accessibilityRole="button" style={[pill, { backgroundColor: theme.textMain, paddingHorizontal: 16, paddingVertical: 8 }]}>
                  <Text style={{ color: theme.bg, fontWeight: '900', fontSize: 13 }}>{tr('Commit')}</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity onPress={() => write()} accessibilityRole="button" style={[pill, { backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, paddingHorizontal: 16 }]}>
                <Text style={{ color: theme.textMain, fontWeight: '800', fontSize: 13 }}>{tr('Edit')}</Text>
              </TouchableOpacity>
            )}
          </View>

          {!target.diary && sealAt === null && (hasPages || target.parentId) ? (
            <PageTabs
              rootId={target.parentId ?? target.id} current={{ id: target.id, title, content }} theme={theme} addDisabled={isEmpty(fields)}
              onOpen={(other) => step(() => leave({ note: other }))} onAdd={() => step(() => leave({ note: null, parentId: target.parentId ?? target.id }))}
            />
          ) : null}

          {/* One scroll view for both, so the page stays where it was. bottomOffset keeps the
              caret above the toolbar, not just the keyboard. */}
          <KeyboardAwareScrollView bottomOffset={96} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled">
            {/* A tap beside the words goes on after the last one; boxes, links and media keep their own taps. */}
            <Pressable accessible={false} disabled={writing} onPress={() => write(content.length)} style={{ flexGrow: 1, paddingHorizontal: 24, paddingTop: 20 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 28, marginBottom: 12 }}>
                {day ? <Text style={[small, { letterSpacing: 0.5, textTransform: 'uppercase' }]}>{writtenAt === null ? day : `${day} • ${clockTime(new Date(writtenAt), undefined, { hour: '2-digit', minute: '2-digit' })}`}</Text> : null}
                {!writing && stored?.updatedAt ? <Text style={[small, { opacity: 0.6 }]}>{tr('• Edited {rnEditedStr}', { rnEditedStr: formatDisplayDate(stored.updatedAt, calSystem) })}</Text> : null}
                {!writing && words > 0 ? <Text style={[small, { fontWeight: '700', opacity: 0.5, fontVariant: ['tabular-nums'] }]}>{tr('{rnWords} words', { rnWords: words })}</Text> : null}
                {writing && !titled ? <Extra label={tr('Title')} color={theme.textMain} onPress={() => { light(); setTitleFirst(true); setTitled(true); }} /> : null}
                {writing && !hasPages && !target.parentId && !target.diary && sealAt === null && !isEmpty(fields) ? <Extra label={tr('Page')} color={theme.textMain} onPress={() => step(() => leave({ note: null, parentId: target.id }))} /> : null}
                {target.parentId ? null : writing ? (
                  <TextInput
                    style={[small, { flex: 1, minWidth: 60, height: 28, paddingVertical: 0, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderColor: theme.border, fontSize: 12, textAlign: inputAlignFor(inputIsRtl(settings.group)) }, persianSafeInputStyle, rtlInputStyle(settings.group)]}
                    placeholder={tr('Add to a category...')} placeholderTextColor={hexToRgba(theme.textSub, 0.7)} value={groupLabel(settings.group)} onChangeText={(text) => set({ group: text })}
                  />
                ) : settings.group ? <View style={{ flexShrink: 1, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, backgroundColor: theme.border }}><Text numberOfLines={1} style={[small, { fontSize: 10, textTransform: 'capitalize' }]}>{groupLabel(settings.group)}</Text></View> : null}
              </View>

              {/* Several rows, like the read title, but Enter goes on to the words. */}
              {writing && titled ? (
                <TextInput
                  autoFocus={titleFirst} multiline scrollEnabled={false} submitBehavior="submit" onSubmitEditing={() => page.focusAt(0)}
                  style={[s.title, { color: theme.textMain, paddingVertical: 0, paddingHorizontal: 0, textAlignVertical: 'top', textAlign: inputAlignFor(inputIsRtl(lineDirectionText(title))) }, persianSafeInputStyle, rtlInputStyle(lineDirectionText(title))]}
                  placeholder={tr('Untitled Thought')} placeholderTextColor={hexToRgba(theme.textSub, 0.6)} selectionColor={accent} value={title} onChangeText={(text) => page.setTitle(text.replace(/\n/g, ' '))}
                />
              ) : title && !writing ? (
                <Text onPress={() => write('title')} suppressHighlighting style={[s.title, { color: theme.textMain, textAlign: textAlignFor(titleRtl), writingDirection: titleRtl ? 'rtl' : 'ltr' }]}>{title}</Text>
              ) : null}
              <View style={{ width: 32, height: 3, backgroundColor: accent, borderRadius: 2, marginBottom: 24 }} />

              {!note && !target.parentId && !content.trim() && !title.trim() && (
                <View style={{ marginHorizontal: -24, marginBottom: 20 }}>
                  <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 12, paddingHorizontal: 24 }}>{tr('Start with a template')}</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 24, gap: 8 }}>
                    {TEMPLATES.map((t) => (
                      <TouchableOpacity key={t.name} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); page.change({ title: t.title, content: t.content }); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: theme.surface, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: theme.border }}>
                        <Feather name={t.icon} size={14} color={theme.textSub} />
                        <Text style={{ color: theme.textMain, fontSize: 13, fontWeight: '700' }}>{t.name}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              )}

              {/* A weekly review and a diary entry keep their stickers above the words. */}
              {target.id.startsWith('wr_') ? <ReviewHeader noteId={target.id} /> : null}
              {settings.stickers.length ? <View style={{ flexDirection: 'row', marginBottom: 16 }}><StickerRow ids={settings.stickers} size={60} /></View> : null}
              {writing
                ? <NoteBody page={page} theme={theme} accent={accent} textStyle={[s.body, { color: theme.focusText }]} minHeight={120} placeholder={tr('Start typing...')} placeholderColor={theme.textSub} player={player} onOpenPhotos={setPhotos} />
                : <View style={{ paddingBottom: 120 }}><NoteContent note={page.doc} accent={accent} theme={theme} player={player} onOpenPhotos={setPhotos} onToggleCheckbox={tick} onPressText={write} /></View>}
            </Pressable>
          </KeyboardAwareScrollView>

          {writing ? (
            // Rides on the keyboard; its bottom padding is for the closed state only.
            <KeyboardStickyView offset={{ opened: insets.bottom }} style={{ backgroundColor: theme.bg, paddingBottom: insets.bottom }}>
              <EditorToolbar
                theme={theme}
                format={{ onEdit: (edit) => step(() => page.edit(edit)), color, onColor: (c) => set({ color: c }), highlightUnlocked }}
                onUndo={() => step(page.undo)} onRedo={() => step(page.redo)} canUndo={page.canUndo} canRedo={page.canRedo}
                media={{ photo: () => media.addPhotos('library'), camera: () => media.addPhotos('camera'), voice: media.toggleRecording, videoNote: media.film, video: media.addVideo }}
                recordingSeconds={media.recordingSeconds}
              />
            </KeyboardStickyView>
          ) : stored ? (
            <NoteActions note={stored} theme={theme} onHistory={() => setSheet('history')} onTrashed={(root) => close('discard', root && { note: root })} />
          ) : null}
        </SafeAreaView>
      </View>

      {/* Inside the page's window, so they open above it on iOS too. */}
      <SealSheet visible={sheet === 'seal'} sealAt={sealAt} calSystem={calSystem} theme={theme} onClose={() => setSheet(null)} onPick={(ms) => { setSealAt(ms); setSheet(null); }} />
      <MoodPicker visible={sheet === 'mood'} mood={mood} theme={theme} onClose={() => setSheet(null)} onPick={(m) => { set({ mood: m }); setSheet(null); }} />
      <DiaryDatePicker visible={sheet === 'date'} value={entryDate ?? Date.now()} calSystem={calSystem} theme={theme} onClose={() => setSheet(null)} onPick={pickDate} />
      {stored ? <NoteHistory note={stored} visible={sheet === 'history'} calSystem={calSystem} theme={theme} onClose={() => setSheet(null)} onRestored={(restored) => { const next = { ...fields, ...docOf(fieldsOf(restored)) }; page.load(docOf(next)); setInitial(next); setTitled(!!next.title); setSheet(null); }} /> : null}
      <PhotoViewer photos={photos} onClose={() => setPhotos(null)} />
      <VideoNoteRecorder visible={media.filming} theme={theme} accent={accent} onKeep={media.addVideoNote} onClose={media.closeFilming} />
      {asking && <LeaveSheet sealing={sealAt !== null} theme={theme} onStay={() => setAsking(null)} onSave={() => { setAsking(null); if (asking.stay) rest('save'); else close('save', asking.next); }} onDiscard={() => { setAsking(null); if (asking.stay) rest('discard'); else close('discard', asking.next); }} />}
    </>
  );
}

// The same for reading and writing: nothing moves when one becomes the other.
const s = StyleSheet.create({
  title: { fontSize: 32, fontWeight: '900', letterSpacing: -1, lineHeight: 38, marginBottom: 20 },
  body: { fontSize: 18, fontWeight: '500', lineHeight: 30 },
});
