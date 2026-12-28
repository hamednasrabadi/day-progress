/**
 * The Notes tab and, on its other side, the diary: the list with its folders and search, and
 * which page or sheet is open over it. The cards, the diary and every sheet are their own files in
 * components/notes; the diary's rules are in lib/diary*.
 */
import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { AppState, BackHandler, Keyboard, Platform, ScrollView, StyleSheet, TouchableOpacity, UIManager, View, useWindowDimensions } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { FadeIn, LayoutAnimationConfig, useAnimatedStyle, withTiming } from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { BottomSheetBackdrop, BottomSheetModal, BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { FlashList } from "@shopify/flash-list";
import Feather from "@expo/vector-icons/Feather";
import * as Haptics from "expo-haptics";
import { useFocusEffect, useNavigation } from "expo-router";
import * as LocalAuthentication from "expo-local-authentication";
import { EmptyState } from '../../components/EmptyState';
import { GlidePills } from "../../components/motion/GlidePills";
import { CapsuleReader } from "../../components/notes/CapsuleReader";
import { ConfirmModal, type ConfirmRequest } from "../../components/notes/ConfirmModal";
import { DiaryDatePicker } from "../../components/notes/DiaryDatePicker";
import { DiaryEntrySheet } from "../../components/notes/DiaryEntrySheet";
import { DiarySettingsSheet } from "../../components/notes/DiarySettingsSheet";
import { DiaryView } from "../../components/notes/DiaryView";
import { GroupModal } from "../../components/notes/GroupModal";
import { HelpLines } from "../../components/notes/HelpLines";
import { MoodDiaryComposer, type CreateOpts } from "../../components/notes/MoodDiaryComposer";
import { CapsuleCard, NoteCard } from "../../components/notes/NoteCards";
import { NoteEditor, type NextPage } from "../../components/notes/NoteEditor";
import { NoteStorage, type NoteStorageTab } from "../../components/notes/NoteStorage";
import { askForDiary, hasPhoneLock } from "../../components/notes/diaryLock";
import { artAccent, getTheme, groupLabel, moodById, paperOf } from "../../components/notes/shared";
import { UndoToast } from "../../components/UndoToast";
import { WhisperToast } from "../../components/WhisperToast";
import { isStillSealed, unlockDay } from "../../lib/capsule";
import { reconcileCapsules } from "../../lib/capsuleActions";
import { dayToDate } from "../../lib/days";
import { compareEntries, entryDateOf, toYmd } from "../../lib/diaryDate";
import { keepLine, keepMood } from "../../lib/diaryKeep";
import { IS_FA, tr } from '../../lib/i18n';
import { SHAMSI_MONTHS_SHORT, WEEKDAYS_SHORT, gregorianDate, monthDay, withWeekday } from '../../lib/i18n/dates';
import { dropDraft, type NoteDraft } from "../../lib/noteDraft";
import { deleteNotesForever, deleteUnusedMedia } from "../../lib/noteFiles";
import { mediaUris, withoutMedia } from "../../lib/noteMedia";
import { pagesByNote, rootOf, withoutPages } from "../../lib/notePages";
import { recoverDrafts } from "../../lib/noteSave";
import { useNotesMode } from "../../lib/notesMode";
import { stripAllMarkdown } from "../../lib/notesRichText";
import { persianSafeInputStyle, rtlInputStyle } from "../../lib/rtl";
import { g2j } from "../../lib/shamsi";
import { SHEET } from "../../lib/springs";
import { Text, TextInput } from "../../lib/typography";
import { putNoteAway } from "../../lib/undo";
import { FEATURE_IDS, useIsUnlocked } from "../../lib/unlocks";
import { useToday } from "../../lib/useMinute";
import { REVIEW_GROUP, isReviewNote } from "../../lib/weeklyReview";
import { whisper } from "../../lib/whisper";
import { storage, useAppStore, type Note } from "../../store/useAppStore";

if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
  try { UIManager.setLayoutAnimationEnabledExperimental(true); } catch {}
}

const SNAPS = ["100%"];
const FEED_PADDING = { paddingHorizontal: 20, paddingBottom: 120 };

/** The filters that aren't folders, after the divider. */
const SPECIAL_FILTERS: Record<string, { label: string; icon: "feather" | "clock" | "lock" } | undefined> = {
  $SYS_REVIEWS: { label: groupLabel(REVIEW_GROUP), icon: "feather" },
  $SYS_CAPSULES: { label: tr('Capsules'), icon: "clock" },
  $SYS_LOCKED: { label: tr('Locked'), icon: "lock" },
};

// What a search looks through, made once for each version of a note.
const searched = new WeakMap<Note, string>();
function hasWords(note: Note, query: string): boolean {
  let words = searched.get(note);
  if (words === undefined) searched.set(note, words = `${withoutMedia(note.content)}\0${note.title ?? ''}`.toLowerCase());
  return words.includes(query);
}

const CAPSULE_TOASTS = [
  tr('You kept your promise to wait.'),
  tr('Time moved. So did you.'),
  tr('The past version of you left this behind.'),
  tr('Some things are worth the patience.'),
  tr('Memory retrieved. Handle with care.'),
];
export default function NotesScreen() {
  // One by one: the whole store would draw this screen again for every change in any tab.
  const notes = useAppStore(s => s.notes);
  const isDarkMode = useAppStore(s => s.isDarkMode);
  const calendarType = useAppStore(s => s.calendarType);
  const toggleCalendar = useAppStore(s => s.toggleCalendar);
  const addOrUpdateNote = useAppStore(s => s.addOrUpdateNote);
  const toggleNotePin = useAppStore(s => s.toggleNotePin);
  const themeMode = useAppStore(s => s.themeMode);
  const theme = useMemo(() => getTheme(themeMode), [themeMode]);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const today = useToday();

  const [searchText, setSearchText] = useState("");
  // The letters show as they are typed; the list follows right behind them.
  const searchQuery = useDeferredValue(searchText);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState<string>("$SYS_ALL");

  // ── Progressive unlock gates ──
  // diary (3 notes) → the book-open toggle + diary mode, absent until then. The
  // editor's own unlocks (highlight, mood, sealing) live in NoteEditor.
  const diaryUnlocked = useIsUnlocked(FEATURE_IDS.DIARY);
  // Diary mode: when true, the tab swaps the regular notes feed for the
  // chronological DiaryView. Diary entries are still notes (Note objects with
  // kind === 'diary'); the toggle just changes what's rendered and how new
  // entries are tagged on save.
  const diaryChosen = useNotesMode(s => s.diary);
  const setDiaryMode = useNotesMode(s => s.setDiary);
  // The tab turns first and the diary is drawn right behind it. Leaving never waits: a locked
  // diary has to be gone at once.
  const diaryDrawn = useDeferredValue(diaryChosen);
  const diaryMode = diaryChosen && diaryDrawn;
  const paperIn = useAnimatedStyle(() => ({ opacity: withTiming(diaryMode ? 1 : 0, { duration: 200 }) }));
  // Once the user has authenticated for diary this session, don't re-prompt
  // every time they toggle in/out. Reset on tab/app blur so a phone left
  // unattended doesn't leak diary access.
  const diaryAuthedRef = useRef(false);
  const diaryLocked = useAppStore(s => s.diaryLocked);
  const [diarySettingsVisible, setDiarySettingsVisible] = useState(false);
  // App-level blur: the focus-effect cleanup below covers tab switches, but
  // not the home button / app switcher — without this, a locked diary left
  // open stayed readable when the phone came back from the background. Drop
  // the cached auth and re-lock the moment the app backgrounds. 'background'
  // only, NOT 'inactive': 'inactive' fires for the iOS app-switcher swipe,
  // control centre, and the biometric prompt itself, which would re-lock the
  // diary mid-authentication. (A system picker launched from the diary
  // composer backgrounds the app on Android — the composer modal itself stays
  // mounted; only the diary list behind it re-locks.)
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'background') return;
      diaryAuthedRef.current = false;
      if (useAppStore.getState().diaryLocked) setDiaryMode(false);
    });
    return () => sub.remove();
  }, [setDiaryMode]);

  const [activeAudioUri, setActiveAudioUri] = useState<string | null>(null);
  const player = useMemo(() => ({ activeAudioUri, setActiveAudioUri }), [activeAudioUri]);
  // `key` is new for every opening, so the editor always starts from scratch.
  const [editor, setEditor] = useState<{ key: number; open: boolean; note: Note | null; draft?: NoteDraft; parentId?: string; read?: boolean } | null>(null);
  // Notes the app was closed on while auto-save is off. Everything else is saved here.
  const [drafts, setDrafts] = useState<NoteDraft[]>([]);
  useEffect(() => { setDrafts(recoverDrafts()); }, []);
  
  // Time Capsule States
  const [readingCapsule, setReadingCapsule] = useState<Note | null>(null);

  // Group management
  const [groupModal, setGroupModal] = useState<{ opened: number; visible: boolean; group: string }>({ opened: 0, visible: false, group: "" });
  
  const [confirmModal, setConfirmModal] = useState<ConfirmRequest | null>(null);

  const storageSheetRef = useRef<BottomSheetModal>(null);
  // Close the storage when leaving this tab — a sheet shouldn't linger open across
  // a tab switch. useFocusEffect's cleanup runs on blur.
  useFocusEffect(useCallback(() => () => storageSheetRef.current?.dismiss(), []));
  const [sheetIndex, setSheetIndex] = useState(-1);
  const [storageTab, setStorageTab] = useState<NoteStorageTab>("archived");

  // Notes to diary and back: the book in the header, and a tap on this tab while it is open.
  const asking = useRef(false);
  const turnDiary = useCallback(async () => {
    if (asking.current) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const enter = !useNotesMode.getState().diary;
    // Entering diary mode while a lock is active triggers a biometric (or device-PIN
    // fallback) prompt. Cached for the session so toggling out and back doesn't re-prompt;
    // the ref resets when the user leaves the tab. Leaving diary mode never requires auth.
    if (enter && diaryLocked && !diaryAuthedRef.current) {
      asking.current = true;
      const answer = await askForDiary().catch(() => 'refused' as const);
      asking.current = false;
      if (answer === 'refused') { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning); return; }
      if (answer === 'allowed') diaryAuthedRef.current = true;
    }
    setDiaryMode(enter);
  }, [diaryLocked, setDiaryMode]);

  const navigation = useNavigation();
  useEffect(() => navigation.addListener('tabPress' as never, () => {
    // The tap that opens the tab only opens it.
    if (!navigation.isFocused()) return;
    // With the storage open, the tab goes back to the notes behind it.
    if (sheetIndex >= 0) { storageSheetRef.current?.dismiss(); return; }
    if (diaryUnlocked) turnDiary();
  }), [navigation, sheetIndex, diaryUnlocked, turnDiary]);

  // Long-press on a diary entry opens this action sheet — Edit / Delete.
  // Diary entries don't get archived; trashing is the only "remove" path
  // because diary is private memory, not project material that's worth
  // a separate archived state.
  const [diaryActionTarget, setDiaryActionTarget] = useState<Note | null>(null);


  const renderBackdrop = useCallback((props: any) => <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} opacity={0.6} />, []);

  const closeEditor = (noteId: string, next?: NextPage) => {
    const waiting = drafts.filter((d) => d.target.id !== noteId);
    setDrafts(waiting);
    // Another tab of the same note: the window stays open and gets that page.
    const draft = waiting.find((d) => d.target.id === next?.note?.id);
    setEditor((prev) => prev && (next
      ? { key: Date.now(), open: true, note: next.note, parentId: next.parentId, draft, read: !!next.note && !draft }
      : { ...prev, open: false }));
  };

  useFocusEffect(useCallback(() => {
    // Reset diary auth + drop user out of diary mode on tab blur. Phone left
    // unattended on the notes tab in diary mode shouldn't keep diary
    // accessible after the user switches tabs and comes back.
    const resetDiaryAuthOnBlur = () => {
      diaryAuthedRef.current = false;
      // Only collapse diary mode if locking is active — otherwise users
      // who don't lock would lose their place every time they switch tabs.
      if (useAppStore.getState().diaryLocked) {
        setDiaryMode(false);
      }
    };
    reconcileCapsules();
    return resetDiaryAuthOnBlur;
  }, [setDiaryMode]));

  useEffect(() => {
    const backAction = () => {
      // The note is its own window and answers Back itself.
      if (editor?.open) return true;
      if (readingCapsule) { setReadingCapsule(null); return true; }
      if (sheetIndex >= 0) { storageSheetRef.current?.dismiss(); return true; }
      return false;
    };
    const backHandler = BackHandler.addEventListener("hardwareBackPress", backAction);
    return () => backHandler.remove();
  }, [sheetIndex, editor, readingCapsule]);

  const handleOpenCapsule = useCallback((note: Note) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    setReadingCapsule(note);
    addOrUpdateNote({ ...note, isSealed: false, status: 'archived', group: '$SYS_OPENED_CAPSULE' });
    setTimeout(() => whisper(CAPSULE_TOASTS[Math.floor(Math.random() * CAPSULE_TOASTS.length)]), 800);
  }, [addOrUpdateNote]);

  // Diary entries live in the same `notes` slice but render in DiaryView, so
  // every list/filter that powers the regular feed has to exclude them. Once
  // the user toggles diaryMode on, the regular feed is hidden anyway, but the
  // group chips, storage counts, and search results all keep working only
  // because diary is excluded here at the source.
  const ownNotes = useMemo(() => withoutPages(notes), [notes]);
  const pages = useMemo(() => pagesByNote(notes), [notes]);
  const activeUnlockedNotes = useMemo(() => ownNotes.filter((n) => n.status === "active" && !n.isLocked && !n.isSealed && n.kind !== 'diary'), [ownNotes]);
  const uniqueGroups = useMemo(() => Array.from(new Set(activeUnlockedNotes.map((n) => n.group).filter(g => g && g !== '$SYS_OPENED_CAPSULE' && g !== REVIEW_GROUP))) as string[], [activeUnlockedNotes]);
  // Weekly reviews have a pill of their own instead, from the first one on.
  const hasReviews = useMemo(() => activeUnlockedNotes.some(isReviewNote), [activeUnlockedNotes]);

  // Diary feed — every diary-kind note still in active or archived state.
  // We deliberately keep archived diary entries visible; archiving in diary
  // context means "older / set aside," not "deleted." Trashed entries drop
  // out (they're in the storage).
  const diaryNotes = useMemo(
    () => notes.filter(n => n.kind === 'diary' && n.status !== 'trash'),
    [notes]
  );

  // Capsules that have unlocked but haven't been opened yet — still sealed
  // (the user hasn't read them), unlock moment passed, and not an event-locked
  // capsule still waiting on its challenge. Drives the purple "you have a
  // message waiting" dot on the Capsules filter chip; clears once each is
  // opened (opening flips isSealed false, dropping it from this set).
  const readyCapsules = useMemo(() => notes.filter((n) => {
    if (!n.isSealed || n.status !== 'active') return false;
    const eventLockedWaiting = !!n.unlockOnChallengeId && !n.unlockDate && !n.unlockDateStr;
    if (eventLockedWaiting) return false;
    // The current-format capsule opens at the start of its day. A legacy timestamp keeps its own time.
    return n.unlockDateStr ? unlockDay(n) <= today : !isStillSealed(n);
  }), [notes, today]);

  const feedData = useMemo(() => {
    const query = searchQuery.toLowerCase();
    const has = (n: Note) => !query || hasWords(n, query);
    const pageWith = (n: Note) => (query && !n.isSealed && !has(n) ? pages.get(n.id)?.find(has) : undefined);
    const raw = ownNotes.filter((n) => {
      // Diary entries never appear in the regular feed — they have their own
      // chronological view, and surfacing them as cards alongside notes muddies
      // the mental model.
      if (n.kind === 'diary') return false;
      // SEARCH PATCH: Do not allow searching inside sealed capsules
      const matchesSearch = n.isSealed
        ? (tr('sealed object').includes(query))
        : has(n) || !!pageWith(n);

      if (!matchesSearch) return false;
      // Challenge-linked capsules (event-locked, no unlock date yet) are
      // hidden EVERYWHERE — including the dedicated Capsules filter. The
      // whole point of a capsule sealed against a challenge outcome is that
      // the user forgets they wrote it; seeing it sitting in the list every
      // day erodes that forgetting. They reappear the instant the challenge
      // achieves and stamps an unlock date onto the note.
      const isHiddenEventCapsule = !!n.unlockOnChallengeId && !n.unlockDate && !n.unlockDateStr;
      if (isHiddenEventCapsule) return false;
      if (activeFilter === "$SYS_CAPSULES") return n.isSealed && n.status === "active";
      if (n.isSealed) return false;
      if (activeFilter === "$SYS_LOCKED") return n.isLocked && n.status === "active";
      if (n.isLocked) return false;
      if (activeFilter === "$SYS_REVIEWS") return n.status === "active" && isReviewNote(n);
      // Weekly reviews stay out of "All", and out of a search in it, like the diary.
      if (activeFilter === "$SYS_ALL") return n.status === "active" && n.group !== '$SYS_OPENED_CAPSULE' && !isReviewNote(n);
      return n.status === "active" && n.group === activeFilter;
    });
    const sorted = raw.sort((a, b) => a.isPinned === b.isPinned ? a.order - b.order : a.isPinned ? -1 : 1);
    return sorted.map((note, i) => ({
      note,
      hit: pageWith(note),
      pageCount: pages.get(note.id)?.length ?? 0,
      isFirst: i === 0 || sorted[i - 1]?.isPinned !== note.isPinned,
      isLast: i === sorted.length - 1 || sorted[i + 1]?.isPinned !== note.isPinned,
    }));
  }, [ownNotes, pages, searchQuery, activeFilter]);

  const todayLabel = useMemo(() => {
    const d = dayToDate(today);
    if (calendarType === "shamsi") {
      const [, jm, jd] = g2j(d.getFullYear(), d.getMonth() + 1, d.getDate());
      return withWeekday(WEEKDAYS_SHORT[d.getDay()], monthDay(SHAMSI_MONTHS_SHORT[jm - 1], jd));
    }
    return withWeekday(WEEKDAYS_SHORT[d.getDay()], gregorianDate(d));
  }, [calendarType, today]);

  const handleFilterPress = async (id: string) => {
    if (id === "$SYS_LOCKED") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      if (await hasPhoneLock()) {
        const auth = await LocalAuthentication.authenticateAsync({ promptMessage: tr('Unlock Biometric Storage') });
        if (auth.success) { setActiveFilter(id); } 
        else { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error); }
      } else {
        setConfirmModal({ title: tr('Storage Unavailable'), message: tr('No biometric security is configured on this device.'), label: tr('OK'), onConfirm: () => setConfirmModal(null) });
      }
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setActiveFilter(id);
    }
  };


  const deleteForever = useCallback((id: string) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    setConfirmModal({ title: tr('Obliterate Note'), message: tr('This cannot be undone. Are you sure?'), label: tr('Obliterate'), onConfirm: () => {
      deleteNotesForever([id]);
      setConfirmModal(null);
    } });
  }, []);

  const forgetCapsule = useCallback((id: string) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    setConfirmModal({ title: tr('Obliterate Memory'), message: tr('Permanently delete this consumed Time Capsule? This action cannot be undone.'), label: tr('Obliterate'), onConfirm: () => {
      deleteNotesForever([id]);
      setConfirmModal(null);
    } });
  }, []);

  const emptyTrash = useCallback(() => {
    const current = useAppStore.getState().notes.filter((n) => n.status === "trash");
    if (current.length === 0) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    setConfirmModal({ title: tr('Purge trash?'), message: tr("Permanently delete every note in the trash? This can't be undone."), label: tr('Purge all'), onConfirm: () => {
      deleteNotesForever(current.map((n) => n.id));
      setConfirmModal(null);
    } });
  }, []);

  const openDiaryActionsFor = useCallback((note: Note) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setDiaryActionTarget(note);
  }, []);

  const handleOpenNote = useCallback((note: Note) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    // A list row can be a moment behind the store.
    const fresh = useAppStore.getState().notes.find((n) => n.id === note.id) ?? note;
    const draft = drafts.find((d) => d.target.id === note.id);
    setEditor({ key: Date.now(), open: true, note: fresh, draft, read: !draft });
  }, [drafts]);

  // The page a diary entry is written on (components/notes/MoodDiaryComposer). Only
  // reachable in diary mode, which has asked for the lock already. `note` null is a new
  // entry, about `day` or today.
  const [moodComposer, setMoodComposer] = useState<{ key: number; open: boolean; note: Note | null; day?: number; opts?: CreateOpts } | null>(null);
  const openMoodComposer = useCallback((note: Note | null, day?: number, opts?: CreateOpts) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setMoodComposer({ key: Date.now(), open: true, note, day, opts });
  }, []);
  const openEntry = useCallback((note: Note) => openMoodComposer(note), [openMoodComposer]);
  const writeAbout = useCallback((day: number, opts?: CreateOpts) => openMoodComposer(null, day, opts), [openMoodComposer]);
  // An entry whose day is being changed from its long-press menu.
  const [redating, setRedating] = useState<Note | null>(null);

  // Days with entries in the color of the last mood, for the date pickers.
  const diaryMarks = useMemo(() => {
    const marks: Record<string, string> = {};
    for (const n of [...diaryNotes].sort(compareEntries)) {
      const day = toYmd(entryDateOf(n));
      if (!marks[day]) marks[day] = moodById(n.mood)?.color ?? paperOf(isDarkMode).faint;
    }
    return marks;
  }, [diaryNotes, isDarkMode]);

  const handleGroupLongPress = useCallback((group: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setGroupModal(m => ({ opened: m.opened + 1, visible: true, group }));
  }, []);
  // The filter goes along with a folder that gets another name, or back to all notes when it is gone.
  const handleGroupMoved = (to: string | undefined) => setActiveFilter(on => (to === undefined ? "$SYS_ALL" : on === groupModal.group ? to : on));

  /** Opens the page ready to write. Notes from the list open to be read: handleOpenNote. */
  const openEditor = (note: Note | null, draft?: NoteDraft) => {
    Keyboard.dismiss();
    setEditor({ key: Date.now(), open: true, note, draft: draft ?? drafts.find((d) => d.target.id === note?.id) });
  };

  // A locked note's draft only shows behind the lock.
  const noteOf = (draft: NoteDraft) => notes.find((n) => n.id === draft.target.id) ?? null;
  const isBehindLock = (draft: NoteDraft) => {
    const note = notes.find((n) => n.id === draft.target.id) ?? notes.find((n) => n.id === draft.target.parentId);
    return note ? rootOf(notes, note).isLocked : draft.target.locked;
  };
  const waitingDraft = drafts.find((d) => isBehindLock(d) === (activeFilter === "$SYS_LOCKED"));
  const discardDraft = (draft: NoteDraft) => setConfirmModal({
    title: tr('Discard this draft?'), message: tr('This cannot be undone. Are you sure?'), label: tr('Discard'),
    onConfirm: () => {
      dropDraft(storage, draft.target.id);
      deleteUnusedMedia(mediaUris(draft.fields));
      setDrafts((prev) => prev.filter((d) => d !== draft));
      setConfirmModal(null);
    },
  });

  const renderItem = useCallback(({ item }: { item: { note: Note; hit?: Note; pageCount: number; isFirst: boolean; isLast: boolean } }) => {
      const { note } = item;
      if (note.isSealed) {
        return (
          <CapsuleCard
            note={note} theme={theme}
            onOpenCapsule={handleOpenCapsule}
            onStatusChange={putNoteAway} onDeleteForever={deleteForever}
          />
        );
      }
      return (
        <NoteCard
          note={note} hit={item.hit} pageCount={item.pageCount} theme={theme} calSystem={calendarType}
          onOpen={handleOpenNote} onStatusChange={putNoteAway}
          onPin={toggleNotePin} onDeleteForever={deleteForever}
          searchQuery={searchQuery}
        />
      );
    }, [theme, calendarType, toggleNotePin, deleteForever, handleOpenCapsule, handleOpenNote, searchQuery]);

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: theme.bg }}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: paperOf(isDarkMode).bg }, paperIn]} />
      <BottomSheetModalProvider>
        <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
          
          <View style={{ paddingHorizontal: 24, paddingTop: 30, paddingBottom: 15, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <View>
              {/* «یادداشت‌ها» is the longest title and has four icons beside it. */}
              <Text numberOfLines={1} style={{ fontSize: IS_FA && width < 380 ? 30 : 36, fontWeight: "900", color: theme.textMain, letterSpacing: -1 }}>{diaryMode ? tr('Diary.') : tr('Notes.')}</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 3 }}>
                <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: "700" }}>{todayLabel}</Text>
                <TouchableOpacity onPress={toggleCalendar} hitSlop={15}><Text style={{ fontSize: 9, color: theme.textSub, opacity: 0.5, fontWeight: "900", letterSpacing: 0.5 }}>• {calendarType === 'shamsi' ? tr('SHAMSI') : tr('GREGORIAN')}</Text></TouchableOpacity>
              </View>
            </View>
            <View style={{ flexDirection: "row", gap: 16, alignItems: "center" }}>
              <TouchableOpacity onPress={() => {
                // Closing the search bar drops the query too. Otherwise the
                // search filter silently persists after the bar disappears
                // and feedData stays filtered with no visible affordance to
                // unfilter — users had to reopen, manually clear, then close.
                setIsSearchOpen(prev => {
                  if (prev) setSearchText('');
                  return !prev;
                });
              }} hitSlop={15}><Feather name="search" size={20} color={theme.textMain} /></TouchableOpacity>
              {/* Storage hidden in diary mode — diary entries don't get
                  archived to a separate place; archiving and deleting them
                  happen via long-press on each entry instead. Mixing the
                  storage button into a diary view also implies cross-mode
                  archiving that doesn't actually exist. */}
              {!diaryMode && (
                <TouchableOpacity onPress={() => storageSheetRef.current?.present()} hitSlop={15}><Feather name="archive" size={20} color={theme.textMain} /></TouchableOpacity>
              )}
              {/* Diary settings — only visible in diary mode. Sits BEFORE the
                  diary toggle so the toggle stays in the same position
                  (right before plus) regardless of mode — moving icons
                  around when modes change makes the header feel unstable. */}
              {diaryMode && (
                <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setDiarySettingsVisible(true); }} hitSlop={15}>
                  <Feather name="settings" size={20} color={theme.textMain} />
                </TouchableOpacity>
              )}
              {/* Diary toggle — flip between the regular notes feed and the
                  chronological journal. Filled book icon when active so users
                  can see at a glance which mode they're in. Search stays
                  open across the toggle so a query carried over works in
                  both modes (DiaryView filters its own list by searchQuery).
                  Gated on DIARY (3 notes) — completely absent until then,
                  fades in on unlock. */}
              {diaryUnlocked ? (
              <Animated.View entering={FadeIn.duration(300)}>
              <TouchableOpacity onPress={turnDiary} hitSlop={15} accessibilityRole="button" accessibilityLabel={diaryMode ? tr('Notes') : tr('Diary')}>
                <Feather name="book-open" size={20} color={diaryMode ? theme.textMain : theme.textSub} />
              </TouchableOpacity>
              </Animated.View>
              ) : null}
              <TouchableOpacity onPress={() => (diaryMode ? openMoodComposer(null) : openEditor(null))} hitSlop={15}><Feather name="plus-circle" size={22} color={theme.textMain} /></TouchableOpacity>
            </View>
          </View>

          {isSearchOpen && (
            <View style={{ paddingHorizontal: 20, marginBottom: 15 }}>
              <View style={{ backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12, flexDirection: "row", alignItems: "center", gap: 10 }}>
                <Feather name="search" size={16} color={theme.textSub} />
                <TextInput placeholder={tr('Search thoughts...')} placeholderTextColor={theme.textSub} style={[{ flex: 1, fontSize: 16, fontWeight: "600", color: theme.textMain }, persianSafeInputStyle, rtlInputStyle(searchText)]} value={searchText} onChangeText={setSearchText} autoFocus />
              </View>
            </View>
          )}

          {!diaryMode && (
          <View style={{ paddingHorizontal: 20, marginBottom: 15 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <GlidePills
                ids={["$SYS_ALL", ...uniqueGroups, null, ...(hasReviews || activeFilter === "$SYS_REVIEWS" ? ["$SYS_REVIEWS"] : []), "$SYS_CAPSULES", "$SYS_LOCKED"]}
                value={activeFilter} onPress={handleFilterPress} onLongPress={(id) => { if (!id.startsWith("$")) handleGroupLongPress(id); }}
                divider={<View style={{ width: 1, height: 20, backgroundColor: theme.border, marginHorizontal: 2 }} />}
                style={{ gap: 8 }} chip={{ paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, borderWidth: 1, flexDirection: "row", alignItems: "center", gap: 6 }}
                off={{ backgroundColor: theme.surface, borderColor: theme.border }} on={theme.textMain}
              >
                {(id, on) => {
                  const special = SPECIAL_FILTERS[id];
                  const color = on ? theme.bg : theme.textSub;
                  return (
                    <>
                      {special ? <Feather name={special.icon} size={10} color={color} /> : null}
                      <Text style={{ color, fontWeight: "800", fontSize: 12, textTransform: id.startsWith("$") ? "uppercase" : "capitalize" }}>{special ? special.label : id === "$SYS_ALL" ? tr('All') : groupLabel(id)}</Text>
                      {/* A capsule has unlocked but isn't opened yet: the only quiet signal that a
                          message from the past is here (deliberately kept off the Timeline). */}
                      {id === "$SYS_CAPSULES" && readyCapsules.length > 0 ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: artAccent, marginLeft: 1 }} /> : null}
                    </>
                  );
                }}
              </GlidePills>
            </ScrollView>
          </View>
          )}

          {!diaryMode && waitingDraft && (
            <View style={{ marginHorizontal: 20, marginBottom: 12, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 16, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface, flexDirection: "row", alignItems: "center", gap: 16 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: "800" }}>{tr('An unsaved note was kept.')}</Text>
                <Text numberOfLines={1} style={{ color: theme.textSub, fontSize: 13, fontWeight: "500", marginTop: 2 }}>{stripAllMarkdown(waitingDraft.fields.title.trim() || waitingDraft.fields.content.trim()).split("\n")[0]}</Text>
              </View>
              <TouchableOpacity onPress={() => discardDraft(waitingDraft)} hitSlop={10}><Text style={{ color: theme.textSub, fontSize: 13, fontWeight: "800" }}>{tr('Discard')}</Text></TouchableOpacity>
              <TouchableOpacity onPress={() => openEditor(noteOf(waitingDraft), waitingDraft)} hitSlop={10}><Text style={{ color: theme.textMain, fontSize: 13, fontWeight: "900" }}>{tr('Open')}</Text></TouchableOpacity>
            </View>
          )}

          <LayoutAnimationConfig skipEntering>
          <Animated.View key={diaryMode ? 'diary' : 'notes'} entering={FadeIn.duration(200)} style={{ flex: 1 }}>
            {diaryMode ? (
              <DiaryView
                notes={diaryNotes}
                isDarkMode={isDarkMode}
                calSystem={calendarType}
                onOpen={openEntry}
                onLongPress={openDiaryActionsFor}
                onCreate={writeAbout}
                onLine={keepLine}
                onMood={keepMood}
                player={player}
                searchQuery={searchQuery}
              />
            ) : searchQuery.trim().toLowerCase() === "help" ? (
              <HelpLines theme={theme} />
            ) : feedData.length === 0 ? (
              <View style={{ flex: 1, justifyContent: "center", paddingBottom: 60 }}>
                {searchQuery ? <EmptyState scene="lens" title={tr('No results.')} body={tr('Try a different search.')} theme={theme} />
                  : activeFilter === "$SYS_CAPSULES" ? <EmptyState scene="letter" title={tr('No sealed capsules.')} body={tr('Seal a note until a day you choose, and it waits here.')} theme={theme} />
                    : activeFilter === "$SYS_LOCKED" ? <EmptyState scene="padlock" title={tr('No locked notes.')} body={tr('The notes you lock are kept here.')} theme={theme} />
                      : activeFilter === "$SYS_REVIEWS" ? <EmptyState scene="page" title={tr('No past weeks yet.')} body={tr('Each week you close is kept here.')} theme={theme} />
                        : <EmptyState scene="page" title={tr('Nothing here yet.')} body={tr('Tap + to start writing.')} theme={theme} />}
              </View>
            ) : (
              <FlashList
                data={feedData}
                keyExtractor={(item) => item.note.id}
                renderItem={renderItem}
                // A sealed one is another kind of card: a cell keeps to its kind, or it would be built anew.
                getItemType={({ note }) => (note.isSealed ? "capsule" : "note")}
                contentContainerStyle={FEED_PADDING}
              />
            )}
          </Animated.View>
          </LayoutAnimationConfig>

          {editor && (
            <NoteEditor
              pageKey={editor.key} visible={editor.open} note={editor.note} draft={editor.draft} parentId={editor.parentId} read={editor.read}
              group={activeFilter.startsWith("$SYS_") ? "" : activeFilter} locked={activeFilter === "$SYS_LOCKED"}
              theme={theme} calSystem={calendarType} onClosed={closeEditor}
            />
          )}

          <DiaryEntrySheet
            entry={diaryActionTarget} theme={theme} bottom={insets.bottom} onClose={() => setDiaryActionTarget(null)}
            onEdit={openEntry} onRedate={setRedating} onFullEditor={openEditor}
            onDelete={(entry) => {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
              setConfirmModal({
                title: tr('Delete this entry?'),
                message: tr('The text, photos, voice memos and videos in this diary entry will be permanently removed.'),
                label: tr('Delete'),
                onConfirm: () => { deleteNotesForever([entry.id]); setConfirmModal(null); },
              });
            }}
          />

          {moodComposer && (
            <MoodDiaryComposer
              key={moodComposer.key} visible={moodComposer.open} note={moodComposer.note} forDay={moodComposer.day} opts={moodComposer.opts} marks={diaryMarks}
              isDark={isDarkMode} calSystem={calendarType}
              onClosed={() => setMoodComposer((prev) => prev && { ...prev, open: false })}
            />
          )}

          <DiaryDatePicker
            visible={!!redating} value={redating ? entryDateOf(redating) : Date.now()} marks={diaryMarks}
            calSystem={calendarType} theme={theme} onClose={() => setRedating(null)}
            onPick={(day) => { if (redating) addOrUpdateNote({ ...redating, entryDate: day }); setRedating(null); }}
          />

          <DiarySettingsSheet
            visible={diarySettingsVisible} theme={theme} bottom={insets.bottom} onClose={() => setDiarySettingsVisible(false)}
            onUnlocked={() => { diaryAuthedRef.current = false; }} onSay={(notice) => setConfirmModal({ ...notice, onConfirm: () => setConfirmModal(null) })}
          />
          <CapsuleReader letter={readingCapsule} theme={theme} calSystem={calendarType} onClose={() => setReadingCapsule(null)} />
          {groupModal.opened > 0 && (
            <GroupModal
              key={groupModal.opened} visible={groupModal.visible} group={groupModal.group} theme={theme}
              onClose={() => setGroupModal(m => ({ ...m, visible: false }))} onMoved={handleGroupMoved} onAsk={setConfirmModal}
            />
          )}

          {/* NARRATOR TOAST */}
          <WhisperToast theme={theme} bottom={16} />
          <UndoToast tab="notes" theme={theme} bottom={16} />

          {confirmModal && <ConfirmModal {...confirmModal} theme={theme} onCancel={() => setConfirmModal(null)} />}

          <BottomSheetModal ref={storageSheetRef} animationConfigs={SHEET} snapPoints={SNAPS} enableDynamicSizing={false} index={0} topInset={insets.top} onChange={setSheetIndex} backdropComponent={renderBackdrop} backgroundStyle={{ backgroundColor: theme.bg, borderRadius: 32 }} handleIndicatorStyle={{ backgroundColor: theme.border, width: 40, height: 5 }}>
            <NoteStorage
              tab={storageTab} onTab={setStorageTab} theme={theme} onClose={() => storageSheetRef.current?.dismiss()}
              onRead={setReadingCapsule} onDelete={deleteForever} onForget={forgetCapsule} onEmptyTrash={emptyTrash}
            />
          </BottomSheetModal>
        </SafeAreaView>
      </BottomSheetModalProvider>
    </GestureHandlerRootView>
  );
}
