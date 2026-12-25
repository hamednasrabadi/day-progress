import { Feather } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { deleteAsync, documentDirectory, writeAsStringAsync } from "expo-file-system/legacy";
import * as Haptics from "expo-haptics";
import * as Sharing from "expo-sharing";
import * as LocalAuthentication from "expo-local-authentication";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { ConfirmModal, type ConfirmRequest } from "../../components/notes/ConfirmModal";
import { DiaryView } from "../../components/notes/DiaryView";
import { MoodDiaryComposer } from "../../components/notes/MoodDiaryComposer";
import { NoteContent } from "../../components/notes/NoteContent";
import { EmptyState } from '../../components/EmptyState';
import { NoteEditor, type NextPage } from "../../components/notes/NoteEditor";
import { DiaryDatePicker } from "../../components/notes/DiaryDatePicker";
import { PageTabs, pageLabel } from "../../components/notes/PageTabs";
import { PhotoViewer, type ViewedPhotos } from "../../components/notes/PhotoViewer";
import { PinIcon } from "../../components/notes/PinIcon";
import { artAccent, formatDisplayDate, getTheme, hexToRgba, moodById, type Theme } from "../../components/notes/shared";
import { isRtl, rtlInputStyle, persianSafeInputStyle, PHYSICAL_LEFT, PHYSICAL_RIGHT, dirIcon, textAlignFor } from "../../lib/rtl";
import { stripInlineMarkdown, stripAllMarkdown, lineDirectionText } from "../../lib/notesRichText";
import { exportNotesAsMarkdown } from "../../lib/notesExport";
import { getUnlockMoment } from "../../lib/capsule";
import { compareEntries, entryDateOf, entryTime, toYmd } from "../../lib/diaryDate";
import { dropDraft, type NoteDraft } from "../../lib/noteDraft";
import { deleteNotesForever, deleteUnusedMedia, videosLeftOutText } from "../../lib/noteFiles";
import { mediaUris, withoutMedia } from "../../lib/noteMedia";
import { pagesByNote, rootOf, withoutPages } from "../../lib/notePages";
import { recoverDrafts } from "../../lib/noteSave";
import { g2j } from "../../lib/shamsi";
import {
  AppState,
  BackHandler,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  Animated as RNAnimated,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  TouchableOpacity,
  UIManager,
  View,
} from "react-native";
import { Text, TextInput } from "../../lib/typography";
import { GestureHandlerRootView, Swipeable } from "react-native-gesture-handler";
import Animated, { FadeInDown, FadeIn } from "react-native-reanimated";
import { FEATURE_IDS, useIsUnlocked } from "../../lib/unlocks";

import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { BottomSheetBackdrop, BottomSheetModal, BottomSheetModalProvider, BottomSheetScrollView } from "@gorhom/bottom-sheet";
import { FlashList } from "@shopify/flash-list";
import { Note, NoteSnapshot, NoteStatus, storage, useAppStore } from "../../store/useAppStore";
import { num, tr } from '../../lib/i18n';
import { SHAMSI_MONTHS_SHORT, WEEKDAYS, clockTime, gregorianDate, monthDay, withWeekday } from '../../lib/i18n/dates';

if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
  try { UIManager.setLayoutAnimationEnabledExperimental(true); } catch (e) {}
}

// The weekly-review group is saved by the Habits tab under a fixed key; every
// other group name is the user's own text and is shown untouched.
const groupLabel = (group: string) => (group === 'weekly review' ? tr(group) : group);

const getDaysUntil = (ms: number) => Math.ceil((ms - Date.now()) / 86400000);

// eslint-disable-next-line react/display-name -- Swipeable render callback, not a component
const makeLeftActions = (theme: Theme, status: NoteStatus) => (p: any, d: RNAnimated.AnimatedInterpolation<any>) => {
  const action = status === "active" ? "archive" : "corner-up-left";
  const scale = d.interpolate({ inputRange: [0, 100], outputRange: [0.5, 1], extrapolate: "clamp" });
  return (
    <View style={{ justifyContent: "center", width: "100%", borderRadius: 16, backgroundColor: theme.textMain, paddingHorizontal: 24, alignItems: PHYSICAL_LEFT, marginBottom: 12 }}>
      <RNAnimated.View style={{ transform: [{ scale }] }}><Feather name={action} size={24} color={theme.bg} /></RNAnimated.View>
    </View>
  );
};

// eslint-disable-next-line react/display-name -- Swipeable render callback, not a component
const makeRightActions = (theme: Theme, status: NoteStatus) => (p: any, d: RNAnimated.AnimatedInterpolation<any>) => {
  const isTrash = status === "trash";
  const scale = d.interpolate({ inputRange: [-100, 0], outputRange: [1, 0.5], extrapolate: "clamp" });
  return (
    <View style={{ justifyContent: "center", width: "100%", borderRadius: 16, backgroundColor: theme.danger, paddingHorizontal: 24, alignItems: PHYSICAL_RIGHT, marginBottom: 12 }}>
      <RNAnimated.View style={{ transform: [{ scale }] }}><Feather name={isTrash ? "x-circle" : "trash-2"} size={24} color="#FFF" /></RNAnimated.View>
    </View>
  );
};

// --- MONOLITH DESIGN ---
const CapsuleCard = React.memo(function CapsuleCard({ note, theme, onOpenCapsule, onStatusChange, onDeleteForever }: any) {
  const renderLeft = useMemo(() => makeLeftActions(theme, note.status), [theme, note.status]);
  const renderRight = useMemo(() => makeRightActions(theme, note.status), [theme, note.status]);

  // Two unlock modes:
  //   1. Date-locked  — capsule has unlockDate, opens when clock passes it.
  //   2. Event-locked — capsule has unlockOnChallengeId, stays sealed until the
  //      Challenges tab flips isSealed=false + stamps unlockDate on completion.
  // Once unlocked (either mode), unlockDate is in the past and isSealed is false.
  const eventLocked = !!note.unlockOnChallengeId && !note.unlockDate && !note.unlockDateStr;
  const unlockMoment = getUnlockMoment(note);
  const isLocked = eventLocked || (note.isSealed && Date.now() < unlockMoment);
  const isReady = !isLocked && note.status === 'active';
  const daysLeft = getDaysUntil(unlockMoment);

  // Progress Bar Logic — only meaningful for date-locked capsules.
  const totalDuration = unlockMoment - note.createdAt;
  const passedDuration = Date.now() - note.createdAt;
  const progressPercent = totalDuration > 0 ? Math.max(0, Math.min(1, passedDuration / totalDuration)) * 100 : 0;

  const bgColor = isReady ? artAccent : isLocked ? theme.surface : theme.bg;
  const titleColor = isReady ? '#FFFFFF' : theme.textMain;
  const subColor = isReady ? 'rgba(255,255,255,0.7)' : theme.textSub;
  const displayTitle = tr('Anonymous Memory');
  // Event-locked capsules show a dedicated subtitle instead of a date countdown
  // since there's no clock to count toward — only the challenge. Date-locked:
  // when daysLeft hits 0 we're past the calendar boundary but possibly still
  // locked (unlockDate is at midnight, the user could be reading at 11pm the
  // night before — getDaysUntil rounds up so it shows "1 day" until midnight,
  // then drops to 0 once unlockDate is in the past). Showing "0 days remaining"
  // when the card is still locked reads as a bug; "Unlocks today" tells the
  // user the lock is hours-from-now, not days.
  const subtitleText = isReady
    ? tr('Ready for extraction')
    : eventLocked
      ? tr('Awaiting completion')
      : daysLeft <= 0
        ? tr('Unlocks today')
        : daysLeft === 1
          ? tr('1 day remaining')
          : tr('{daysLeft} days remaining', { daysLeft });

  return (
    <View style={{ marginBottom: 12 }}>
      <Swipeable activeOffsetX={[-40, 40]} renderLeftActions={renderLeft} renderRightActions={renderRight} onSwipeableOpen={(dir) => {
        if (dir === "left") onStatusChange(note.id, note.status === "active" ? "archived" : "active");
        else if (dir === "right") { if (note.status === "trash") onDeleteForever(note.id); else onStatusChange(note.id, "trash"); }
      }}>
        <TouchableOpacity activeOpacity={isLocked ? 0.9 : 0.7} onPress={() => {
            if (isLocked) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
            else onOpenCapsule(note);
        }} style={{ backgroundColor: bgColor, borderRadius: 32, borderWidth: isLocked ? 1 : 0, borderColor: theme.border, paddingVertical: 24, paddingHorizontal: 20 }}>
          
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={{ flex: 1, paddingRight: 16 }}>
              <Text style={{ color: titleColor, fontSize: 20, fontWeight: '900', letterSpacing: -0.5, marginBottom: 4 }} numberOfLines={1}>
                {isLocked ? tr('Sealed Object') : displayTitle}
              </Text>
              <Text style={{ color: subColor, fontSize: 14, fontWeight: '700' }}>
                  {subtitleText}
              </Text>
            </View>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: isReady ? 'rgba(255,255,255,0.2)' : theme.bg, justifyContent: 'center', alignItems: 'center' }}>
              <Feather name={isReady ? 'zap' : 'lock'} size={20} color={isReady ? '#FFF' : theme.textMain} />
            </View>
          </View>
          
          {/* Progress Bar for date-locked State only — event-locked capsules
              have no time arc, so we render a quiet hairline instead. */}
          {isLocked && !eventLocked && (
            <View style={{ height: 4, backgroundColor: theme.bg, borderRadius: 2, marginTop: 20, overflow: 'hidden' }}>
              <View style={{ width: `${progressPercent}%`, height: '100%', backgroundColor: theme.textSub, borderRadius: 2 }} />
            </View>
          )}
          {isLocked && eventLocked && (
            <View style={{ height: 1, backgroundColor: theme.border, marginTop: 20 }} />
          )}

        </TouchableOpacity>
      </Swipeable>
    </View>
  );
});

const HighlightText = ({ text, highlight, style, theme }: { text: string; highlight: string; style: any; theme: Theme }) => {
  if (!highlight || highlight.length < 2) return <Text style={style}>{text}</Text>;
  const parts = text.split(new RegExp(`(${highlight.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'));
  return (
    <Text style={style}>
      {parts.map((part, i) =>
        part.toLowerCase() === highlight.toLowerCase()
          ? <Text key={i} style={{ backgroundColor: hexToRgba(artAccent, 0.3), color: theme.textMain, borderRadius: 2 }}>{part}</Text>
          : part
      )}
    </Text>
  );
};

const NoteCard = React.memo(function NoteCard({ note, theme, calSystem, onOpen, onStatusChange, onPin, onDeleteForever, searchQuery, pageCount, hit }: any) {
  const renderLeft = useMemo(() => makeLeftActions(theme, note.status), [theme, note.status]);
  const renderRight = useMemo(() => makeRightActions(theme, note.status), [theme, note.status]);

  const dateStr = formatDisplayDate(note.createdAt, calSystem);
  const editedStr = note.updatedAt ? formatDisplayDate(note.updatedAt, calSystem) : null;
  // Direction detection deliberately uses the markdown-stripped + highlight-
  // sanitized text so a line like `==hello== چیزی` reads RTL (the Persian
  // outside the highlight is dominant) instead of LTR (which the raw `h` in
  // `==hello==` would otherwise force via the first-strong rule).
  const titleClean = stripInlineMarkdown(note.title || '');
  const titleIsRtl = isRtl(titleClean);

  return (
    <View style={{ marginBottom: 12 }}>
      <Swipeable activeOffsetX={[-40, 40]} renderLeftActions={renderLeft} renderRightActions={renderRight} onSwipeableOpen={(dir) => {
        if (dir === "left") onStatusChange(note.id, note.status === "active" ? "archived" : "active");
        else if (dir === "right") { if (note.status === "trash") onDeleteForever(note.id); else onStatusChange(note.id, "trash"); }
      }}>
        <TouchableOpacity activeOpacity={0.7} onPress={() => onOpen(hit ?? note)} onLongPress={() => onPin(note.id)} delayLongPress={400}>
          <View style={{ backgroundColor: theme.surface, borderRadius: 16, borderWidth: 1, borderLeftWidth: 4, borderColor: theme.border, borderLeftColor: note.color, padding: 20 }}>
            {/* Header row */}
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: note.title ? 8 : 4 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap", flex: 1, paddingRight: 8 }}>
                <Text style={{ fontSize: 10, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.5, color: theme.textSub }}>
                  {dateStr}{editedStr ? ` ${tr('• Edited')}` : ""}
                </Text>
                {note.group && <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, backgroundColor: theme.border }}><Text style={{ fontSize: 10, fontWeight: "800", color: theme.textSub, textTransform: "capitalize" }}>{groupLabel(note.group)}</Text></View>}
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                {pageCount > 0 && (
                  <View accessible accessibilityLabel={tr('{count} pages', { count: pageCount })} style={{ flexDirection: "row", alignItems: "center", gap: 3, opacity: 0.6 }}>
                    <Feather name="layers" size={12} color={theme.textSub} />
                    <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: "800" }}>{num(pageCount)}</Text>
                  </View>
                )}
                {note.videos && note.videos.length > 0 && <Feather name="video" size={12} color={theme.textSub} style={{ opacity: 0.5 }} />}
                {note.imageUris && note.imageUris.length > 0 && <Feather name="image" size={12} color={theme.textSub} style={{ opacity: 0.5 }} />}
                {note.audio && note.audio.length > 0 && <Feather name="mic" size={12} color={theme.textSub} style={{ opacity: 0.5 }} />}
                {note.isPinned && <PinIcon size={13} color={theme.textMain} filled />}
              </View>
            </View>

            {/* Title — same markdown-strip rationale as the preview below.
                Search-match highlighting still works because we strip BEFORE
                feeding the text to HighlightText. */}
            {note.title ? (
              searchQuery ? (
                <HighlightText text={titleClean} highlight={searchQuery} theme={theme} style={{ color: theme.textMain, fontSize: 18, fontWeight: "900", marginBottom: 6, letterSpacing: -0.5, textAlign: textAlignFor(titleIsRtl), writingDirection: titleIsRtl ? "rtl" : "ltr" }} />
              ) : (
                <Text style={{ color: theme.textMain, fontSize: 18, fontWeight: "900", marginBottom: 6, letterSpacing: -0.5, textAlign: textAlignFor(titleIsRtl), writingDirection: titleIsRtl ? "rtl" : "ltr" }} numberOfLines={1}>{titleClean}</Text>
              )
            ) : null}

            {/* Preview — first 3 non-empty paragraphs, each rendered with
                its own direction. Mirrors the reader's per-line model so a
                mixed-language note doesn't get pulled into one direction
                because of its first line. ALL markdown stripped here
                (inline + block) because the preview is a glanceable
                summary; checkboxes become unicode glyphs (✓/○) so the
                preview still hints at their structure without showing `[ ]`. */}
            {(() => {
              const previewLines = stripAllMarkdown(note.content || '')
                .split('\n')
                .filter(l => l.trim().length > 0)
                .slice(0, 3);
              return previewLines.map((line, i) => {
                const lineRtl = isRtl(lineDirectionText(line));
                return (
                  <Text
                    key={i}
                    numberOfLines={1}
                    style={{
                      color: theme.textSub,
                      fontSize: 14,
                      fontWeight: "500",
                      lineHeight: 22,
                      textAlign: textAlignFor(lineRtl),
                      writingDirection: lineRtl ? "rtl" : "ltr",
                    }}
                  >
                    {line}
                  </Text>
                );
              });
            })()}
            {/* The search found its words in a page of this note; a tap opens that page. */}
            {hit ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 }}>
                <Feather name="layers" size={12} color={theme.textMain} />
                <Text numberOfLines={1} style={{ flex: 1, color: theme.textMain, fontSize: 13, fontWeight: "800" }}>{pageLabel(hit)}</Text>
              </View>
            ) : null}
          </View>
        </TouchableOpacity>
      </Swipeable>
    </View>
  );
}, (prev, next) => {
  return (
    prev.note.id === next.note.id &&
    prev.note.content === next.note.content &&
    prev.note.title === next.note.title &&
    prev.note.updatedAt === next.note.updatedAt &&
    prev.note.color === next.note.color &&
    prev.note.isPinned === next.note.isPinned &&
    prev.note.isLocked === next.note.isLocked &&
    prev.note.group === next.note.group &&
    prev.note.status === next.note.status &&
    prev.note.imageUris === next.note.imageUris &&
    prev.note.audio === next.note.audio &&
    prev.note.videos === next.note.videos &&
    prev.pageCount === next.pageCount &&
    prev.hit === next.hit &&
    prev.theme === next.theme &&
    prev.calSystem === next.calSystem &&
    prev.searchQuery === next.searchQuery
  );
});

const CAPSULE_TOASTS = [
  tr('You kept your promise to wait.'),
  tr('Time moved. So did you.'),
  tr('The past version of you left this behind.'),
  tr('Some things are worth the patience.'),
  tr('Memory retrieved. Handle with care.'),
];

export default function NotesScreen() {
  const {
    notes,
    isDarkMode,
    calendarType,
    toggleCalendar,
    addOrUpdateNote,
    updateNoteStatus,
    toggleNoteLock,
    toggleNotePin,
    updateNoteContent,
  } = useAppStore();
  const themeMode = useAppStore(s => s.themeMode);
  const theme = useMemo(() => getTheme(themeMode), [themeMode]);
  const insets = useSafeAreaInsets();

  const [searchQuery, setSearchQuery] = useState("");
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
  const [diaryMode, setDiaryMode] = useState(false);
  // Once the user has authenticated for diary this session, don't re-prompt
  // every time they toggle in/out. Reset on tab/app blur so a phone left
  // unattended doesn't leak diary access.
  const diaryAuthedRef = useRef(false);
  const diaryLocked = useAppStore(s => s.diaryLocked);
  const setDiaryLocked = useAppStore(s => s.setDiaryLocked);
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
  }, []);

  // Interaction States
  const [viewingImages, setViewingImages] = useState<ViewedPhotos | null>(null);
  const [activeAudioUri, setActiveAudioUri] = useState<string | null>(null);
  // `key` is new for every opening, so the editor always starts from scratch.
  const [editor, setEditor] = useState<{ key: number; open: boolean; note: Note | null; draft?: NoteDraft; parentId?: string; write?: boolean } | null>(null);
  // Notes the app was closed on while auto-save is off. Everything else is saved here.
  const [drafts, setDrafts] = useState<NoteDraft[]>([]);
  useEffect(() => { setDrafts(recoverDrafts()); }, []);
  const [readingNote, setReadingNote] = useState<Note | null>(null);
  
  // Time Capsule States
  const [readingCapsule, setReadingCapsule] = useState<Note | null>(null);
  // Version History
  const [historyNote, setHistoryNote] = useState<Note | null>(null);
  const [viewingSnapshot, setViewingSnapshot] = useState<NoteSnapshot | null>(null);

  // Narrator toast
  const [narratorToast, setNarratorToast] = useState<string | null>(null);

  // Group management
  const [groupModal, setGroupModal] = useState<{ group: string; action: "rename" | "delete" } | null>(null);
  const [renameText, setRenameText] = useState("");
  
  const [confirmModal, setConfirmModal] = useState<ConfirmRequest | null>(null);

  const storageSheetRef = useRef<BottomSheetModal>(null);
  // Close the storage when leaving this tab — a sheet shouldn't linger open across
  // a tab switch. useFocusEffect's cleanup runs on blur.
  useFocusEffect(useCallback(() => () => storageSheetRef.current?.dismiss(), []));
  const [sheetIndex, setSheetIndex] = useState(-1);
  const [storageTab, setStorageTab] = useState<"archived" | "trash" | "capsules">("archived");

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
    setEditor((prev) => prev && (next
      ? { key: Date.now(), open: true, note: next.note, parentId: next.parentId, draft: waiting.find((d) => d.target.id === next.note?.id) }
      : { ...prev, open: false }));
    // The reader may still be mounted underneath: show it the page that was just saved.
    const saved = useAppStore.getState().notes.find((n) => n.id === noteId);
    setReadingNote((prev) => (prev && saved ? saved : prev));
  };

  // ── Capsule reconciliation ──────────────────────────────────────────────
  // On every focus. Their notifications follow by themselves (lib/reminders.ts),
  // at the CURRENT local midnight of unlockDateStr.
  // Migrates legacy capsules (unlockDate but no unlockDateStr) by
  // deriving the date string from the original timestamp in the current
  // timezone — best-effort, may be off by one day for users who travelled
  // before this build landed.
  useFocusEffect(useCallback(() => {
    let cancelled = false;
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
    (async () => {
      try {
        const allNotes = useAppStore.getState().notes;
        const sealed = allNotes.filter(n => n.isSealed);
        for (const note of sealed) {
          if (cancelled) return;
          // Accumulate field changes into one write at the end so migration +
          // force-surface don't clobber each other.
          const patch: Partial<Note> = {};
          // Migration: derive unlockDateStr from legacy unlockDate if missing.
          let dateStr = note.unlockDateStr;
          if (!dateStr && note.unlockDate) {
            const d = new Date(note.unlockDate);
            dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            patch.unlockDateStr = dateStr;
          }
          if (!dateStr) continue; // event-locked or otherwise no date
          const targetMs = getUnlockMoment({ unlockDateStr: dateStr });
          // If the unlock moment has passed but the capsule is buried in
          // trash/archive, force it back to active so the ready message
          // surfaces instead of staying hidden where the user never sees it.
          if (targetMs <= Date.now() && note.status !== 'active') {
            patch.status = 'active';
          }
          if (Object.keys(patch).length > 0) addOrUpdateNote({ ...note, ...patch });
        }
      } catch (e) { console.warn('[notes] capsule reconciliation failed', e); }
    })();
    return () => { cancelled = true; resetDiaryAuthOnBlur(); };
  }, [addOrUpdateNote]));

  useEffect(() => {
    const backAction = () => {
      // The editor is its own window and answers Back itself.
      if (editor?.open) return true;
      if (viewingSnapshot) { setViewingSnapshot(null); return true; }
      if (historyNote) { setHistoryNote(null); return true; }
      if (readingNote) { setReadingNote(null); return true; }
      if (readingCapsule) { setReadingCapsule(null); return true; }
      if (viewingImages) { setViewingImages(null); return true; }
      if (sheetIndex >= 0) { storageSheetRef.current?.dismiss(); return true; }
      return false;
    };
    const backHandler = BackHandler.addEventListener("hardwareBackPress", backAction);
    return () => backHandler.remove();
  }, [sheetIndex, viewingImages, editor, readingCapsule, readingNote, historyNote, viewingSnapshot]);

  const handleOpenCapsule = useCallback((note: Note) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    setReadingCapsule(note);
    addOrUpdateNote({ ...note, isSealed: false, status: 'archived', group: '$SYS_OPENED_CAPSULE' });
    // Narrator toast
    const msg = CAPSULE_TOASTS[Math.floor(Math.random() * CAPSULE_TOASTS.length)];
    setTimeout(() => {
      setNarratorToast(msg);
      setTimeout(() => setNarratorToast(null), 4000);
    }, 800);
  }, [addOrUpdateNote]);

  // Diary entries live in the same `notes` slice but render in DiaryView, so
  // every list/filter that powers the regular feed has to exclude them. Once
  // the user toggles diaryMode on, the regular feed is hidden anyway, but the
  // group chips, storage counts, and search results all keep working only
  // because diary is excluded here at the source.
  const ownNotes = useMemo(() => withoutPages(notes), [notes]);
  const pages = useMemo(() => pagesByNote(notes), [notes]);
  const activeUnlockedNotes = useMemo(() => ownNotes.filter((n) => n.status === "active" && !n.isLocked && !n.isSealed && n.kind !== 'diary'), [ownNotes]);
  const uniqueGroups = useMemo(() => Array.from(new Set(activeUnlockedNotes.map((n) => n.group).filter(g => g && g !== '$SYS_OPENED_CAPSULE'))) as string[], [activeUnlockedNotes]);

  // Diary feed — every diary-kind note still in active or archived state.
  // We deliberately keep archived diary entries visible; archiving in diary
  // context means "older / set aside," not "deleted." Trashed entries drop
  // out (they're in the storage).
  const diaryNotes = useMemo(
    () => notes.filter(n => n.kind === 'diary' && n.status !== 'trash'),
    [notes]
  );

  // Storage Data
  const archivedNotes = useMemo(() => ownNotes.filter((n) => n.status === "archived" && n.group !== '$SYS_OPENED_CAPSULE' && n.kind !== 'diary'), [ownNotes]);
  // A page thrown away on its own is here too, unless its whole note is.
  const trashNotes = useMemo(() => notes.filter((n) => n.status === "trash" && (rootOf(notes, n) === n || rootOf(notes, n).status !== "trash")), [notes]);
  const storageCapsules = useMemo(() => notes.filter((n) => n.group === '$SYS_OPENED_CAPSULE' && n.status !== 'trash'), [notes]);

  // Capsules that have unlocked but haven't been opened yet — still sealed
  // (the user hasn't read them), unlock moment passed, and not an event-locked
  // capsule still waiting on its challenge. Drives the purple "you have a
  // message waiting" dot on the Capsules filter chip; clears once each is
  // opened (opening flips isSealed false, dropping it from this set).
  const readyCapsules = useMemo(() => notes.filter((n) => {
    if (!n.isSealed || n.status !== 'active') return false;
    const eventLockedWaiting = !!n.unlockOnChallengeId && !n.unlockDate && !n.unlockDateStr;
    if (eventLockedWaiting) return false;
    return getUnlockMoment(n) <= Date.now();
  }), [notes]);

  const feedData = useMemo(() => {
    const query = searchQuery.toLowerCase();
    const has = (n: Note) => withoutMedia(n.content).toLowerCase().includes(query) || !!n.title?.toLowerCase().includes(query);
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
      if (activeFilter === "$SYS_ALL") return n.status === "active" && n.group !== '$SYS_OPENED_CAPSULE';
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
    const d = new Date();
    if (calendarType === "shamsi") {
      const [, jm, jd] = g2j(d.getFullYear(), d.getMonth() + 1, d.getDate());
      return withWeekday(WEEKDAYS[d.getDay()], monthDay(SHAMSI_MONTHS_SHORT[jm - 1], jd));
    }
    return withWeekday(WEEKDAYS[d.getDay()], gregorianDate(d));
  }, [calendarType]);

  const handleFilterPress = async (id: string) => {
    if (id === "$SYS_LOCKED") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const isEnrolled = await LocalAuthentication.isEnrolledAsync();
      if (hasHardware && isEnrolled) {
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

  const emptyTrash = useCallback(() => {
    const current = useAppStore.getState().notes.filter((n) => n.status === "trash");
    if (current.length === 0) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    setConfirmModal({ title: tr('Purge trash?'), message: tr("Permanently delete every note in the trash? This can't be undone."), label: tr('Purge all'), onConfirm: () => {
      deleteNotesForever(current.map((n) => n.id));
      setConfirmModal(null);
    } });
  }, []);

  const handleToggleCheckbox = useCallback((noteId: string, lineIndex: number) => {
    const note = useAppStore.getState().notes.find((n) => n.id === noteId);
    if (!note) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const lines = note.content.split("\n");
    const targetLine = lines[lineIndex];
    if (targetLine.startsWith("[ ] ")) lines[lineIndex] = "[x] " + targetLine.slice(4);
    else if (targetLine.startsWith("[x] ") || targetLine.startsWith("[X] ")) lines[lineIndex] = "[ ] " + targetLine.slice(4);
    updateNoteContent(noteId, lines.join("\n"));
  }, [updateNoteContent]);


  const openDiaryActionsFor = useCallback((note: Note) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setDiaryActionTarget(note);
  }, []);

  const handleOpenNote = useCallback((note: Note) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    // Re-read from store for freshest data
    const fresh = useAppStore.getState().notes.find(n => n.id === note.id);
    setReadingNote(fresh || note);
  }, []);

  // ── MOOD-DOOR DIARY COMPOSER ──────────────────────────────────────────────
  // The diary's new-entry + edit surface (components/notes/MoodDiaryComposer):
  // pick a feeling → write on a warm page → "Kept." `initial` null = new entry;
  // a Note = edit (its photos/audio survive — we merge onto the existing note).
  // Only reachable inside diaryMode, which is already biometric-gated, so there's
  // no extra auth here.
  const [moodComposer, setMoodComposer] = useState<{ key: number; open: boolean; note: Note | null; day?: number } | null>(null);
  const openMoodComposer = useCallback((note: Note | null, day?: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setMoodComposer({ key: Date.now(), open: true, note, day });
  }, []);
  // An entry whose day is being changed from its long-press menu.
  const [redating, setRedating] = useState<Note | null>(null);

  // Days with entries in the color of the last mood, for the date pickers.
  const diaryMarks = useMemo(() => {
    const marks: Record<string, string> = {};
    for (const n of [...diaryNotes].sort(compareEntries)) marks[toYmd(entryDateOf(n))] ??= moodById(n.mood)?.color ?? (isDarkMode ? '#9A8E7B' : '#A89D8B');
    return marks;
  }, [diaryNotes, isDarkMode]);

  // Recent moods (most-recent first) feed the composer's "lately" strip — the
  // payoff that makes picking a feeling worth it.
  const recentDiaryMoods = useMemo(() =>
    [...diaryNotes]
      .sort((a, b) => entryDateOf(b) - entryDateOf(a))
      .map(n => n.mood)
      .filter((m): m is string => !!m)
      .slice(0, 12),
  [diaryNotes]);

  const handleGroupLongPress = useCallback((group: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setRenameText(group);
    setGroupModal({ group, action: "rename" });
  }, []);

  const handleRenameGroup = useCallback(() => {
    if (!groupModal || !renameText.trim()) return;
    const oldGroup = groupModal.group;
    const newGroup = renameText.trim().toLowerCase();
    if (newGroup === oldGroup) { setGroupModal(null); return; }
    const allNotes = useAppStore.getState().notes;
    const performRename = () => {
      allNotes.filter(n => n.group === oldGroup).forEach(n => {
        addOrUpdateNote({ ...n, group: newGroup });
      });
      if (activeFilter === oldGroup) setActiveFilter(newGroup);
      setGroupModal(null);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    };
    // If the target group name already exists, renaming silently merges the
    // two groups. That's surprising data loss in the user's mental model
    // (their notes "moved into" another folder). Surface the merge as an
    // explicit confirmation instead.
    const targetExists = allNotes.some(n => n.group === newGroup);
    if (targetExists) {
      const movingCount = allNotes.filter(n => n.group === oldGroup).length;
      setGroupModal(null);
      setConfirmModal({
        title: tr('Merge into existing group?'),
        message: tr(movingCount === 1 ? '"{newGroup}" already exists. {movingCount} note from "{oldGroup}" will be merged into it.' : '"{newGroup}" already exists. {movingCount} notes from "{oldGroup}" will be merged into it.', { newGroup, movingCount, oldGroup }),
        label: tr('Merge'),
        onConfirm: () => { setConfirmModal(null); performRename(); },
      });
      return;
    }
    performRename();
  }, [groupModal, renameText, activeFilter, addOrUpdateNote]);

  const handleDeleteGroup = useCallback(() => {
    if (!groupModal) return;
    const allNotes = useAppStore.getState().notes;
    allNotes.filter(n => n.group === groupModal.group).forEach(n => {
      addOrUpdateNote({ ...n, group: undefined });
    });
    setActiveFilter("$SYS_ALL");
    setGroupModal(null);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }, [groupModal, addOrUpdateNote]);

  const handleShareNote = useCallback(async (note: Note) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const md = `${note.title ? `# ${note.title}\n\n` : ""}${withoutMedia(note.content)}`;
    try {
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        const filename = `${(note.title || "note").replace(/[^a-zA-Z0-9\u0600-\u06FF ]/g, "").trim().replace(/\s+/g, "-").toLowerCase() || "note"}.md`;
        const filePath = `${documentDirectory}${filename}`;
        await writeAsStringAsync(filePath, md);
        await Sharing.shareAsync(filePath, { mimeType: "text/markdown", dialogTitle: tr('Share Note') });
        deleteAsync(filePath, { idempotent: true }).catch(() => {});
      } else {
        await Share.share({ message: md });
      }
    } catch (e) { console.warn(e); }
  }, []);

  const handleShowHistory = useCallback((note: Note) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setHistoryNote(note);
  }, []);

  const handleRestoreSnapshot = useCallback((noteId: string, snapshot: NoteSnapshot) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const note = useAppStore.getState().notes.find(n => n.id === noteId);
    if (!note) return;
    // Older versions did not note their attachments: then the current ones stay.
    addOrUpdateNote({ ...note, content: snapshot.content, title: snapshot.title, imageUris: snapshot.imageUris ?? note.imageUris, audio: snapshot.audio ?? note.audio, videos: snapshot.videos ?? note.videos });
    deleteUnusedMedia(mediaUris(note)); // the version this pushed out of History
    setViewingSnapshot(null);
    setHistoryNote(null);
    // Refresh the reader underneath with restored content
    setTimeout(() => {
      const fresh = useAppStore.getState().notes.find(n => n.id === noteId);
      if (fresh) setReadingNote({ ...fresh });
    }, 50);
  }, [addOrUpdateNote]);

  /** `write` opens the keyboard after the last word; without it the note opens as it is. */
  const openEditor = (note: Note | null, { draft = drafts.find((d) => d.target.id === note?.id), ...how }: { draft?: NoteDraft; parentId?: string; write?: boolean } = {}) => {
    Keyboard.dismiss();
    setEditor({ key: Date.now(), open: true, note, draft, ...how });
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
            note={note} theme={theme} calSystem={calendarType}
            onOpenCapsule={handleOpenCapsule}
            onStatusChange={updateNoteStatus} onDeleteForever={deleteForever}
          />
        );
      }
      return (
        <NoteCard
          note={note} hit={item.hit} pageCount={item.pageCount} theme={theme} calSystem={calendarType}
          onOpen={handleOpenNote} onStatusChange={updateNoteStatus}
          onPin={toggleNotePin} onDeleteForever={deleteForever}
          searchQuery={searchQuery}
        />
      );
    }, [theme, calendarType, updateNoteStatus, toggleNotePin, deleteForever, handleOpenCapsule, handleOpenNote, searchQuery]);

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: diaryMode ? (isDarkMode ? '#17130E' : '#F4EEE1') : theme.bg }}>
      <BottomSheetModalProvider>
        <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
          
          <View style={{ paddingHorizontal: 24, paddingTop: 30, paddingBottom: 15, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <View>
              <Text style={{ fontSize: 36, fontWeight: "900", color: theme.textMain, letterSpacing: -1 }}>{diaryMode ? tr('Diary.') : tr('Notes.')}</Text>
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
                  if (prev) setSearchQuery('');
                  return !prev;
                });
              }} hitSlop={15}><Feather name="search" size={20} color={isSearchOpen ? theme.textMain : theme.textMain} /></TouchableOpacity>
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
              <TouchableOpacity onPress={async () => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                // Entering diary mode while a lock is active triggers a
                // biometric (or device-PIN fallback) prompt. Cached for the
                // session so toggling out and back doesn't re-prompt — the
                // ref resets when the user leaves the tab. Leaving diary
                // mode never requires auth.
                if (!diaryMode && diaryLocked && !diaryAuthedRef.current) {
                  try {
                    const hasHardware = await LocalAuthentication.hasHardwareAsync();
                    const enrolled = await LocalAuthentication.isEnrolledAsync();
                    if (hasHardware && enrolled) {
                      const result = await LocalAuthentication.authenticateAsync({
                        promptMessage: tr('Unlock diary'),
                        // Allow device-PIN as fallback so users without
                        // Face/Touch ID can still get in.
                        disableDeviceFallback: false,
                      });
                      if (!result.success) {
                        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                        return; // bail without flipping the toggle
                      }
                      diaryAuthedRef.current = true;
                    }
                    // No hardware/enrollment → silently skip the gate. We
                    // could pop a "set up Face ID first" warning here but
                    // that's friction for a first-time tap.
                  } catch {
                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                    return;
                  }
                }
                setDiaryMode(prev => !prev);
              }} hitSlop={15}>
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
                <TextInput placeholder={tr('Search thoughts...')} placeholderTextColor={theme.textSub} style={[{ flex: 1, fontSize: 16, fontWeight: "600", color: theme.textMain }, persianSafeInputStyle, rtlInputStyle(searchQuery)]} value={searchQuery} onChangeText={setSearchQuery} autoFocus />
              </View>
            </View>
          )}

          {!diaryMode && (
          <View style={{ paddingHorizontal: 20, marginBottom: 15 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, alignItems: "center" }}>
              {["$SYS_ALL", ...uniqueGroups].map((id) => {
                const isSelected = activeFilter === id;
                const isSystem = id.startsWith("$");
                return (
                  <TouchableOpacity key={id} onPress={() => handleFilterPress(id)} onLongPress={isSystem ? undefined : () => handleGroupLongPress(id)} delayLongPress={500} style={{ paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: isSelected ? theme.textMain : theme.surface, borderWidth: 1, borderColor: theme.border }}>
                    <Text style={{ color: isSelected ? theme.bg : theme.textSub, fontWeight: "800", fontSize: 12, textTransform: isSystem ? "uppercase" : "capitalize" }}>{id === "$SYS_ALL" ? tr('All') : groupLabel(id)}</Text>
                  </TouchableOpacity>
                );
              })}
              <View style={{ width: 1, height: 20, backgroundColor: theme.border, marginHorizontal: 2 }} />
              {[ { id: "$SYS_CAPSULES", label: tr('Capsules'), icon: "clock" as const }, { id: "$SYS_LOCKED", label: tr('Locked'), icon: "lock" as const } ].map(({ id, label, icon }) => {
                const isSelected = activeFilter === id;
                // Purple dot when a capsule has unlocked but isn't opened yet —
                // the user's only quiet signal that "a message from the past is
                // here" (we deliberately keep this off the crowded Timeline).
                const showReadyDot = id === "$SYS_CAPSULES" && readyCapsules.length > 0;
                return (
                  <TouchableOpacity key={id} onPress={() => handleFilterPress(id)} style={{ paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: isSelected ? theme.textMain : theme.surface, borderWidth: 1, borderColor: theme.border, flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Feather name={icon} size={10} color={isSelected ? theme.bg : theme.textSub} />
                    <Text style={{ color: isSelected ? theme.bg : theme.textSub, fontWeight: "800", fontSize: 12, textTransform: "uppercase" }}>{label}</Text>
                    {showReadyDot && <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: artAccent, marginLeft: 1 }} />}
                  </TouchableOpacity>
                );
              })}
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
              <TouchableOpacity onPress={() => openEditor(noteOf(waitingDraft), { draft: waitingDraft })} hitSlop={10}><Text style={{ color: theme.textMain, fontSize: 13, fontWeight: "900" }}>{tr('Open')}</Text></TouchableOpacity>
            </View>
          )}

          <View style={{ flex: 1 }}>
            {diaryMode ? (
              <DiaryView
                notes={diaryNotes}
                theme={theme}
                isDarkMode={isDarkMode}
                calSystem={calendarType}
                // Tap → the Mood-door composer in edit mode (warm page, mood +
                // text; photos/audio on the entry are preserved). Long-press →
                // Edit / Photos & voice (full editor) / Delete. New → the doorway.
                onOpen={(n) => openMoodComposer(n)}
                onLongPress={(n) => openDiaryActionsFor(n)}
                onCreate={(day) => openMoodComposer(null, day)}
                marks={diaryMarks}
                activeAudioUri={activeAudioUri}
                setActiveAudioUri={setActiveAudioUri}
                searchQuery={searchQuery}
              />
            ) : searchQuery.trim().toLowerCase() === "help" ? (
              <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 120 }}>
                <View style={{ backgroundColor: theme.surface, borderRadius: 16, padding: 24, borderWidth: 1, borderColor: theme.border }}>
                  <Text style={{ color: theme.textMain, fontSize: 18, fontWeight: "900", marginBottom: 16, letterSpacing: -0.3 }}>{tr("You're not alone.")}</Text>
                  <View style={{ gap: 16 }}>
                    {[
                      { label: tr('Crisis Text Line'), detail: tr('Text HOME to 741741'), region: tr('US') },
                      { label: tr('National Suicide Prevention'), detail: tr('988 (call or text)'), region: tr('US') },
                      { label: "Samaritans", detail: "116 123", region: tr('UK') },
                      { label: "Befrienders Worldwide", detail: "befrienders.org", region: tr('Global') },
                      { label: "AASRA", detail: "9820466726", region: tr('India') },
                    ].map((r, i) => (
                      <View key={i} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: theme.textMain, fontSize: 15, fontWeight: "700" }}>{r.label}</Text>
                          <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: "600", marginTop: 2 }}>{r.detail}</Text>
                        </View>
                        <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: "800", opacity: 0.5 }}>{r.region}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              </ScrollView>
            ) : feedData.length === 0 ? (
              <View style={{ flex: 1, justifyContent: "center", paddingBottom: 60 }}>
                {searchQuery ? <EmptyState scene="lens" title={tr('No results.')} body={tr('Try a different search.')} theme={theme} />
                  : activeFilter === "$SYS_CAPSULES" ? <EmptyState scene="letter" title={tr('No sealed capsules.')} body={tr('Seal a note until a day you choose, and it waits here.')} theme={theme} />
                    : activeFilter === "$SYS_LOCKED" ? <EmptyState scene="padlock" title={tr('No locked notes.')} body={tr('The notes you lock are kept here.')} theme={theme} />
                      : <EmptyState scene="page" title={tr('Nothing here yet.')} body={tr('Tap + to start writing.')} theme={theme} />}
              </View>
            ) : (
              <FlashList
                data={feedData}
                keyExtractor={(item) => item.note.id}
                renderItem={renderItem}
                // @ts-ignore
                estimatedItemSize={150}
                contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120 }}
              />
            )}
          </View>

          {/* FULL-SCREEN NOTE READER */}
          <Modal visible={!!readingNote} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setReadingNote(null)}>
            {readingNote && (() => {
              const rn = useAppStore.getState().notes.find(n => n.id === readingNote.id) || readingNote;
              const rnTitleIsRtl = isRtl(lineDirectionText(rn.title || ''));
              // For diary entries, the meaningful "when" is the user-chosen
              // entryDate (the day the entry is ABOUT) rather than createdAt
              // (when it was typed). Falls back to createdAt for legacy
              // entries written before backdating support landed.
              const rnIsDiary = rn.kind === 'diary';
              const rnRoot = rootOf(notes, rn);
              const rnIsPage = rnRoot.id !== rn.id;
              const rnAnchorMs = rnIsDiary ? entryDateOf(rn) : rn.createdAt;
              const rnTimeMs = rnIsDiary ? entryTime(rn) : rn.createdAt;
              const rnDateStr = formatDisplayDate(rnAnchorMs, calendarType);
              const rnTimeStr = rnTimeMs === null ? null : clockTime(new Date(rnTimeMs), undefined, { hour: "2-digit", minute: "2-digit" });
              const rnEditedStr = rn.updatedAt ? formatDisplayDate(rn.updatedAt, calendarType) : null;
              const rnWords = withoutMedia(rn.content).trim().split(/\s+/).filter(Boolean).length;

              return (
                <View style={{ flex: 1, backgroundColor: theme.bg }}>
                  <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
                    {/* Header */}
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: theme.border }}>
                      <TouchableOpacity onPress={() => setReadingNote(null)} hitSlop={15} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <Feather name={dirIcon('chevron-left')} size={22} color={theme.textMain} />
                        <Text style={{ color: theme.textSub, fontSize: 14, fontWeight: "700" }}>{rnIsDiary ? tr('Diary') : tr('Notes')}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => openEditor(rn)} style={{ backgroundColor: theme.surface, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 100, borderWidth: 1, borderColor: theme.border }}>
                        <Text style={{ color: theme.textMain, fontWeight: "800", fontSize: 13 }}>{tr('Edit')}</Text>
                      </TouchableOpacity>
                    </View>

                    {!rnIsDiary && (rnIsPage || pages.has(rn.id)) ? (
                      <PageTabs rootId={rnRoot.id} current={rn} theme={theme} onOpen={handleOpenNote} onAdd={() => openEditor(null, { parentId: rnRoot.id })} />
                    ) : null}

                    {/* Content. A tap on it goes on writing; boxes, links and media keep their own taps. */}
                    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }}>
                    <Pressable accessible={false} onPress={() => openEditor(rn, { write: true })} style={{ flexGrow: 1, padding: 24, paddingBottom: 120 }}>
                      {/* Meta */}
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
                        <Text style={{ fontSize: 11, fontWeight: "800", color: theme.textSub, textTransform: "uppercase", letterSpacing: 0.5 }}>
                          {rnTimeStr ? `${rnDateStr} • ${rnTimeStr}` : rnDateStr}
                        </Text>
                        {rnEditedStr && <Text style={{ fontSize: 11, fontWeight: "800", color: theme.textSub, opacity: 0.6 }}>{tr('• Edited {rnEditedStr}', { rnEditedStr })}</Text>}
                        <Text style={{ fontSize: 11, fontWeight: "700", color: theme.textSub, opacity: 0.4 }}>{tr('{rnWords} words', { rnWords })}</Text>
                        {rn.group && <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, backgroundColor: theme.border }}><Text style={{ fontSize: 10, fontWeight: "800", color: theme.textSub, textTransform: "capitalize" }}>{groupLabel(rn.group)}</Text></View>}
                      </View>

                      {/* Title */}
                      {rn.title ? (
                        <Text style={{
                          color: theme.textMain,
                          fontSize: 32,
                          fontWeight: "900",
                          letterSpacing: -1,
                          lineHeight: 38,
                          marginBottom: 20,
                          textAlign: textAlignFor(rnTitleIsRtl),
                          writingDirection: rnTitleIsRtl ? "rtl" : "ltr",
                        }}>{rn.title}</Text>
                      ) : null}

                      {/* Color accent bar */}
                      <View style={{ width: 32, height: 3, backgroundColor: rn.color, borderRadius: 2, marginBottom: 24 }} />

                      {/* Rich text content */}
                      <NoteContent note={rn} accent={rn.color || artAccent} theme={theme} player={{ activeAudioUri, setActiveAudioUri }} onOpenPhotos={setViewingImages} onToggleCheckbox={(lineIndex) => {
                        handleToggleCheckbox(rn.id, lineIndex);
                        // Refresh the reading note
                        setTimeout(() => {
                          const updated = useAppStore.getState().notes.find(n => n.id === rn.id);
                          if (updated) setReadingNote({ ...updated });
                        }, 50);
                      }} />
                    </Pressable>
                    </ScrollView>

                    {/* Bottom toolbar */}
                    <SafeAreaView edges={["bottom"]} style={{ backgroundColor: theme.bg }}>
                      <View style={{ borderTopWidth: 1, borderTopColor: theme.border, paddingHorizontal: 24, paddingVertical: 14, flexDirection: "row", justifyContent: "space-around", alignItems: "center" }}>
                        <TouchableOpacity onPress={() => { Clipboard.setStringAsync(`${rn.title ? rn.title + "\n" : ""}${withoutMedia(rn.content)}`); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); }} hitSlop={15}>
                          <Feather name="copy" size={20} color={theme.textSub} />
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => handleShareNote(rn)} hitSlop={15}>
                          <Feather name="share" size={20} color={theme.textSub} />
                        </TouchableOpacity>
                        {/* Version-history affordance — contextual, default-on
                            (not a store unlock). Surfaces only after the note
                            has been edited 3+ times (history caps at 3
                            snapshots, so length>=3 == "edited 3+ times"). Kept
                            as the clock icon to match this reader's icon row
                            rather than a standalone text line. */}
                        {rn.history && rn.history.length >= 3 && (
                          <TouchableOpacity onPress={() => handleShowHistory(rn)} hitSlop={15}>
                            <Feather name="clock" size={20} color={theme.textSub} />
                          </TouchableOpacity>
                        )}
                        {/* Per-entry lock is hidden for diary entries — the
                            entire diary mode is gated by its own biometric
                            setting, so a lock-inside-a-lock toggle here is
                            redundant and confusing. Pin is also dropped for
                            diary because diary already orders by entryDate;
                            "pinning" doesn't have meaning in a chronological
                            timeline. Notes-mode entries keep both. */}
                        {!rnIsDiary && !rnIsPage && (
                          <>
                            <TouchableOpacity onPress={() => { toggleNoteLock(rn.id); const updated = { ...rn, isLocked: !rn.isLocked }; setReadingNote(updated); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); }} hitSlop={15}>
                              <Feather name={rn.isLocked ? "unlock" : "lock"} size={20} color={theme.textSub} />
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => { toggleNotePin(rn.id); const updated = { ...rn, isPinned: !rn.isPinned }; setReadingNote(updated); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }} hitSlop={15}>
                              <PinIcon size={20} color={rn.isPinned ? theme.textMain : theme.textSub} filled={rn.isPinned} />
                            </TouchableOpacity>
                          </>
                        )}
                        <TouchableOpacity onPress={() => { setReadingNote(rnIsPage ? rnRoot : null); updateNoteStatus(rn.id, "trash"); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning); }} hitSlop={15}>
                          <Feather name="trash-2" size={20} color={theme.textSub} />
                        </TouchableOpacity>
                      </View>
                    </SafeAreaView>
                  </SafeAreaView>
                </View>
              );
            })()}
          </Modal>

          {editor && (
            <NoteEditor
              pageKey={editor.key} visible={editor.open} note={editor.note} draft={editor.draft} parentId={editor.parentId} write={editor.write}
              group={activeFilter.startsWith("$SYS_") ? "" : activeFilter} locked={activeFilter === "$SYS_LOCKED"}
              theme={theme} calSystem={calendarType} onClosed={closeEditor}
            />
          )}

          {/* DIARY ENTRY ACTIONS — long-press on a diary entry opens this
              compact sheet with Edit and Delete. We don't offer archive
              here because diary entries are private memory, not workflow
              items that benefit from a separate "set aside" state. */}
          <Modal visible={!!diaryActionTarget} transparent animationType="fade" onRequestClose={() => setDiaryActionTarget(null)}>
            <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' }}>
              <TouchableOpacity style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} activeOpacity={1} onPress={() => setDiaryActionTarget(null)} />
              <View style={{ backgroundColor: theme.surface, borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: 24, paddingBottom: Math.max(insets.bottom, 16) + 12 }}>
                <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: theme.border, alignSelf: 'center', marginBottom: 18 }} />
                <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '900', letterSpacing: 1.5, marginBottom: 12 }}>
                  {tr('DIARY ENTRY')}
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    const target = diaryActionTarget;
                    setDiaryActionTarget(null);
                    if (target) setTimeout(() => openMoodComposer(target), 50);
                  }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16, paddingHorizontal: 16, borderRadius: 14, backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border, marginBottom: 10 }}
                >
                  <Feather name="edit-3" size={18} color={theme.textMain} />
                  <Text style={{ color: theme.textMain, fontWeight: '800', fontSize: 15 }}>{tr('Edit')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    const target = diaryActionTarget;
                    setDiaryActionTarget(null);
                    if (target) setTimeout(() => setRedating(target), 50);
                  }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16, paddingHorizontal: 16, borderRadius: 14, backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border, marginBottom: 10 }}
                >
                  <Feather name="calendar" size={18} color={theme.textMain} />
                  <Text style={{ color: theme.textMain, fontWeight: '800', fontSize: 15 }}>{tr('Change the date')}</Text>
                </TouchableOpacity>
                {/* The full editor: a title, formatting and everything attached. */}
                <TouchableOpacity
                  onPress={() => {
                    const target = diaryActionTarget;
                    setDiaryActionTarget(null);
                    if (target) setTimeout(() => openEditor(target), 50);
                  }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16, paddingHorizontal: 16, borderRadius: 14, backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border, marginBottom: 10 }}
                >
                  <Feather name="maximize-2" size={18} color={theme.textMain} />
                  <Text style={{ color: theme.textMain, fontWeight: '800', fontSize: 15 }}>{tr('Full editor')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    const target = diaryActionTarget;
                    setDiaryActionTarget(null);
                    if (target) {
                      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                      setConfirmModal({
                        title: tr('Delete this entry?'),
                        message: tr('The text, photos, voice memos and videos in this diary entry will be permanently removed.'),
                        label: tr('Delete'),
                        onConfirm: () => {
                          deleteNotesForever([target.id]);
                          setConfirmModal(null);
                        },
                      });
                    }
                  }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16, paddingHorizontal: 16, borderRadius: 14, backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border, marginBottom: 18 }}
                >
                  <Feather name="trash-2" size={18} color={theme.danger} />
                  <Text style={{ color: theme.danger, fontWeight: '800', fontSize: 15 }}>{tr('Delete')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setDiaryActionTarget(null)}
                  style={{ paddingVertical: 14, alignItems: 'center', borderRadius: 14, backgroundColor: theme.textMain }}
                >
                  <Text style={{ color: theme.bg, fontWeight: '900', fontSize: 14 }}>{tr('Cancel')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </Modal>

          {/* MOOD-DOOR DIARY COMPOSER — the new-entry + edit surface for the diary. */}
          {moodComposer && (
            <MoodDiaryComposer
              key={moodComposer.key} visible={moodComposer.open} note={moodComposer.note} forDay={moodComposer.day} marks={diaryMarks}
              isDark={isDarkMode} calSystem={calendarType} recentMoods={recentDiaryMoods}
              onClosed={() => setMoodComposer((prev) => prev && { ...prev, open: false })}
            />
          )}

          <DiaryDatePicker
            key={redating?.id} visible={!!redating} value={redating ? entryDateOf(redating) : Date.now()} marks={diaryMarks}
            calSystem={calendarType} theme={theme} onClose={() => setRedating(null)}
            onPick={(day) => { if (redating) addOrUpdateNote({ ...redating, entryDate: day }); setRedating(null); }}
          />

          {/* DIARY SETTINGS SHEET — diary-only preferences. Currently houses
              the biometric lock toggle. Anything else diary-specific (export,
              On-This-Day cadence, future stats) belongs here too so the
              diary doesn't pollute the app-wide settings surface. */}
          <Modal visible={diarySettingsVisible} animationType="fade" transparent onRequestClose={() => setDiarySettingsVisible(false)}>
            <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' }}>
              <TouchableOpacity style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} activeOpacity={1} onPress={() => setDiarySettingsVisible(false)} />
              <View style={{ backgroundColor: theme.surface, borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: 24, paddingBottom: 32 }}>
                <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: theme.border, alignSelf: 'center', marginBottom: 18 }} />
                <Text style={{ color: theme.textMain, fontSize: 20, fontWeight: '900', letterSpacing: -0.4, marginBottom: 4 }}>{tr('Diary settings')}</Text>
                <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', marginBottom: 20 }}>
                  {tr("Tied to this device. Defers all auth to your phone's lock system.")}
                </Text>
                <View style={{ backgroundColor: theme.bg, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: theme.surface, alignItems: 'center', justifyContent: 'center' }}>
                    <Feather name={diaryLocked ? 'lock' : 'unlock'} size={16} color={theme.textMain} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: theme.textMain, fontWeight: '800', fontSize: 14, marginBottom: 2 }}>{tr('Lock diary')}</Text>
                    <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '600' }}>
                      {tr('Biometric or device PIN required to enter diary mode.')}
                    </Text>
                  </View>
                  <Switch
                    value={diaryLocked}
                    onValueChange={async (next) => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      // Turning lock ON: confirm hardware/enrollment so users
                      // don't enable a setting they can't satisfy. If their
                      // device has no biometrics enrolled, leave the toggle
                      // off and surface a one-line explanation.
                      if (next) {
                        try {
                          const hasHardware = await LocalAuthentication.hasHardwareAsync();
                          const enrolled = await LocalAuthentication.isEnrolledAsync();
                          if (!hasHardware || !enrolled) {
                            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                            setConfirmModal({
                              title: tr('No biometric set up'),
                              message: tr('Set up Face ID, Touch ID, or a device PIN in your phone settings first, then come back to enable this.'),
                              label: tr('OK'),
                              onConfirm: () => setConfirmModal(null),
                            });
                            return;
                          }
                        } catch { /* fall through and just enable */ }
                      } else {
                        // Turning lock OFF: clear the cached auth so a
                        // re-enable doesn't silently inherit the existing
                        // session's auth — make the user re-prove next time.
                        diaryAuthedRef.current = false;
                      }
                      setDiaryLocked(next);
                    }}
                    trackColor={{ true: theme.textMain }}
                    thumbColor="#FFF"
                  />
                </View>
                {/* Export diary — single markdown bundle with YAML
                    frontmatter per entry. Anti-lock-in trust feature. The
                    OS share sheet appears so the user can save to Files,
                    Drive, or send themselves. */}
                <TouchableOpacity
                  onPress={async () => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    const all = useAppStore.getState().notes;
                    const res = await exportNotesAsMarkdown(all, 'diary');
                    if (res.ok && res.videosLeftOut > 0) {
                      setConfirmModal({ title: tr('Export diary'), message: videosLeftOutText(res.videosLeftOut), label: tr('OK'), onConfirm: () => setConfirmModal(null) });
                    }
                    if (!res.ok) {
                      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
                      setConfirmModal({
                        title: tr('Export failed'),
                        message: res.reason,
                        label: tr('OK'),
                        onConfirm: () => setConfirmModal(null),
                      });
                    }
                  }}
                  style={{ backgroundColor: theme.bg, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10 }}
                >
                  <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: theme.surface, alignItems: 'center', justifyContent: 'center' }}>
                    <Feather name="download" size={16} color={theme.textMain} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: theme.textMain, fontWeight: '800', fontSize: 14, marginBottom: 2 }}>{tr('Export diary')}</Text>
                    <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '600' }}>
                      {tr('ZIP with all entries, photos, voice memos and videos.')}
                    </Text>
                  </View>
                  <Feather name={dirIcon('chevron-right')} size={16} color={theme.textSub} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setDiarySettingsVisible(false)} style={{ alignItems: 'center', paddingVertical: 14, marginTop: 12 }}>
                  <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '700' }}>{tr('Done')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </Modal>

          {/* READER VIEW (When unsealed) */}
          <Modal visible={!!readingCapsule} animationType="fade" presentationStyle="fullScreen" onRequestClose={() => setReadingCapsule(null)}>
           <View style={{ flex: 1, backgroundColor: theme.surface }}>
              <SafeAreaView style={{ flex: 1 }}>
                <TouchableOpacity style={s.closeReader} onPress={() => setReadingCapsule(null)}>
                  <Feather name="x" size={24} color={theme.textMain} />
                </TouchableOpacity>
                <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
                  {readingCapsule && (
                    <View style={[s.readerBase, { backgroundColor: theme.surface, padding: 40 }]}>
                        <View style={{ marginBottom: 30 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                                <View style={{ width: 12, height: 2, backgroundColor: artAccent }} />
                                <Text style={s.minimalMeta}>{tr('ARCHIVE ENTRY: {date}', { date: formatDisplayDate(readingCapsule.createdAt, calendarType) })}</Text>
                            </View>
                            <Text style={[s.minimalTitle, { color: theme.textMain }]}>{readingCapsule.title}</Text>
                        </View>
                        
                        <View style={{ flexDirection: 'row', gap: 20 }}>
                            <View style={{ flex: 1 }}>
                                <NoteContent note={readingCapsule} accent={theme.textMain} theme={theme} player={{ activeAudioUri, setActiveAudioUri }} onOpenPhotos={setViewingImages} />
                            </View>
                        </View>
                    </View>
                  )}
                </ScrollView>
              </SafeAreaView>
           </View>
          </Modal>

          {/* SNAPSHOT FULL READER */}
          <Modal visible={!!viewingSnapshot} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setViewingSnapshot(null)}>
            {viewingSnapshot && (
              <View style={{ flex: 1, backgroundColor: theme.bg }}>
                <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: theme.border }}>
                    <TouchableOpacity onPress={() => setViewingSnapshot(null)} hitSlop={15} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Feather name={dirIcon('chevron-left')} size={22} color={theme.textMain} />
                      <Text style={{ color: theme.textSub, fontSize: 14, fontWeight: "700" }}>{tr('History')}</Text>
                    </TouchableOpacity>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <Feather name="clock" size={14} color={theme.textSub} />
                      <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: "700" }}>
                        {formatDisplayDate(viewingSnapshot.savedAt, calendarType)} • {clockTime(new Date(viewingSnapshot.savedAt), undefined, { hour: "2-digit", minute: "2-digit" })}
                      </Text>
                    </View>
                  </View>
                  <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 24, paddingBottom: 80 }}>
                    {viewingSnapshot.title ? (
                      <Text style={{ color: theme.textMain, fontSize: 32, fontWeight: "900", letterSpacing: -1, lineHeight: 38, marginBottom: 20 }}>{viewingSnapshot.title}</Text>
                    ) : null}
                    <View style={{ width: 32, height: 3, backgroundColor: artAccent, borderRadius: 2, marginBottom: 24, opacity: 0.5 }} />
                    <NoteContent note={viewingSnapshot} accent={artAccent} theme={theme} player={{ activeAudioUri, setActiveAudioUri }} onOpenPhotos={setViewingImages} />
                  </ScrollView>
                  <SafeAreaView edges={["bottom"]} style={{ backgroundColor: theme.bg }}>
                    <View style={{ borderTopWidth: 1, borderTopColor: theme.border, paddingHorizontal: 24, paddingVertical: 14, alignItems: "center" }}>
                      <TouchableOpacity onPress={() => {
                        setViewingSnapshot(null);
                        setConfirmModal({
                          title: tr('Restore Version'), message: tr('Replace current content with this version? Your current content will be saved in history.'),
                          label: tr('Restore'), isSuccess: true,
                          onConfirm: () => { if (historyNote) handleRestoreSnapshot(historyNote.id, viewingSnapshot); setConfirmModal(null); },
                        });
                      }} style={{ backgroundColor: artAccent, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 100 }}>
                        <Text style={{ color: "#FFF", fontWeight: "900", fontSize: 14 }}>{tr('Restore this version')}</Text>
                      </TouchableOpacity>
                    </View>
                  </SafeAreaView>
                </SafeAreaView>
              </View>
            )}
          </Modal>

          {/* GROUP MANAGEMENT MODAL */}
          <Modal visible={!!groupModal} transparent animationType="fade" onRequestClose={() => setGroupModal(null)}>
            <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.7)", justifyContent: "center", alignItems: "center", padding: 24 }}>
              <View style={{ backgroundColor: theme.surface, width: "100%", maxWidth: 340, borderRadius: 24, padding: 24, borderWidth: 1, borderColor: theme.border }}>
                <Text style={{ color: theme.textMain, fontSize: 20, fontWeight: "900", marginBottom: 4 }}>{tr('Manage Group')}</Text>
                <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: "600", marginBottom: 20 }}>&quot;{groupModal?.group}&quot;</Text>
                <TextInput
                  value={renameText}
                  onChangeText={setRenameText}
                  placeholder={tr('New name...')}
                  placeholderTextColor={theme.textSub}
                  style={[{ backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, fontSize: 16, fontWeight: "700", color: theme.textMain, marginBottom: 16 }, persianSafeInputStyle, rtlInputStyle(renameText)]}
                  autoFocus
                />
                <View style={{ gap: 8 }}>
                  <TouchableOpacity onPress={handleRenameGroup} style={{ paddingVertical: 14, borderRadius: 12, alignItems: "center", backgroundColor: theme.textMain }}>
                    <Text style={{ color: theme.bg, fontWeight: "900", fontSize: 14 }}>{tr('Rename')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={handleDeleteGroup} style={{ paddingVertical: 14, borderRadius: 12, alignItems: "center", backgroundColor: hexToRgba(theme.danger, 0.1) }}>
                    <Text style={{ color: theme.danger, fontWeight: "800", fontSize: 14 }}>{tr('Remove Group (keep notes)')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => setGroupModal(null)} style={{ paddingVertical: 14, borderRadius: 12, alignItems: "center" }}>
                    <Text style={{ color: theme.textSub, fontWeight: "800", fontSize: 14 }}>{tr('Cancel')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Modal>

          {/* NARRATOR TOAST */}
          {narratorToast && (
            <Animated.View entering={FadeInDown.duration(600).springify()} style={{ position: "absolute", bottom: 100, left: 24, right: 24, zIndex: 999, backgroundColor: theme.surface, borderRadius: 16, paddingHorizontal: 20, paddingVertical: 16, borderWidth: 1, borderColor: hexToRgba(artAccent, 0.3), shadowColor: "#000", shadowOpacity: 0.3, shadowRadius: 16, elevation: 8 }}>
              <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: "600", fontStyle: "italic", textAlign: "center", lineHeight: 22 }}>{narratorToast}</Text>
            </Animated.View>
          )}

          {/* VERSION HISTORY MODAL */}
          <Modal visible={!!historyNote} animationType="fade" transparent onRequestClose={() => setHistoryNote(null)}>
            <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.85)", justifyContent: "flex-end" }}>
              <View style={{ backgroundColor: theme.surface, borderTopLeftRadius: 32, borderTopRightRadius: 32, maxHeight: "80%", borderWidth: 1, borderColor: theme.border }}>
                <View style={{ paddingHorizontal: 24, paddingTop: 24, paddingBottom: 16, flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderBottomWidth: 1, borderBottomColor: theme.border }}>
                  <View>
                    <Text style={{ fontSize: 22, fontWeight: "900", color: theme.textMain, letterSpacing: -0.5 }}>{tr('History')}</Text>
                    <Text style={{ fontSize: 12, fontWeight: "600", color: theme.textSub, marginTop: 2 }}>{tr((historyNote?.history?.length || 0) !== 1 ? '{count} previous versions' : '{count} previous version', { count: historyNote?.history?.length || 0 })}</Text>
                  </View>
                  <TouchableOpacity onPress={() => setHistoryNote(null)} hitSlop={15}><Feather name="x" size={22} color={theme.textMain} /></TouchableOpacity>
                </View>
                <ScrollView contentContainerStyle={{ padding: 24, gap: 16, paddingBottom: 50 }}>
                  {historyNote?.history?.map((snap: NoteSnapshot, idx: number) => {
                    const snapDate = new Date(snap.savedAt);
                    const label = `${formatDisplayDate(snap.savedAt, calendarType)} • ${clockTime(snapDate, undefined, { hour: "2-digit", minute: "2-digit" })}`;
                    return (
                      <TouchableOpacity key={idx} activeOpacity={0.7} onPress={() => setViewingSnapshot(snap)} style={{ backgroundColor: theme.bg, borderRadius: 16, padding: 20, borderWidth: 1, borderColor: theme.border }}>
                        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                          <Text style={{ fontSize: 10, fontWeight: "800", color: theme.textSub, textTransform: "uppercase", letterSpacing: 0.5 }}>{label}</Text>
                          <TouchableOpacity onPress={() => {
                            setConfirmModal({
                              title: tr('Restore Version'), message: tr('Replace current content with this version? Your current content will be saved in history.'),
                              label: tr('Restore'), isSuccess: true,
                              onConfirm: () => { handleRestoreSnapshot(historyNote!.id, snap); setConfirmModal(null); },
                            });
                          }} style={{ backgroundColor: hexToRgba(artAccent, 0.1), paddingHorizontal: 14, paddingVertical: 6, borderRadius: 100 }}>
                            <Text style={{ color: artAccent, fontWeight: "800", fontSize: 12 }}>{tr('Restore')}</Text>
                          </TouchableOpacity>
                        </View>
                        {snap.title ? <Text style={{ color: theme.textMain, fontSize: 16, fontWeight: "900", marginBottom: 8, letterSpacing: -0.3 }} numberOfLines={1}>{snap.title}</Text> : null}
                        <Text style={{ color: theme.textSub, fontSize: 14, lineHeight: 22, fontWeight: "500" }} numberOfLines={8}>{withoutMedia(snap.content)}</Text>
                        <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: "700", marginTop: 10, opacity: 0.5 }}>{tr('Tap to read full version')}</Text>
                      </TouchableOpacity>
                    );
                  })}
                  {(!historyNote?.history || historyNote.history.length === 0) && (
                    <EmptyState compact scene="layers" title={tr('No history yet.')} body={tr('When you change this note, how it was before is kept here.')} theme={theme} />
                  )}
                </ScrollView>
              </View>
            </View>
          </Modal>

          {/* Last, so it opens above whichever page asked for the photo. */}
          <PhotoViewer photos={viewingImages} onClose={() => setViewingImages(null)} />
          {confirmModal && <ConfirmModal {...confirmModal} theme={theme} onCancel={() => setConfirmModal(null)} />}

          <BottomSheetModal ref={storageSheetRef} snapPoints={["100%"]} enableDynamicSizing={false} index={0} topInset={insets.top} onChange={setSheetIndex} backdropComponent={renderBackdrop} backgroundStyle={{ backgroundColor: theme.bg, borderRadius: 32 }} handleIndicatorStyle={{ backgroundColor: theme.border, width: 40, height: 5 }}>
            <View style={{ paddingHorizontal: 24, paddingTop: 10, paddingBottom: 16, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ fontSize: 28, fontWeight: "900", color: theme.textMain, letterSpacing: -1 }}>{tr('Storage.')}</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
                {storageTab === "trash" && trashNotes.length > 0 && (<TouchableOpacity onPress={emptyTrash} hitSlop={10}><Text style={{ color: theme.danger, fontWeight: "800", fontSize: 14 }}>{tr('Purge all')}</Text></TouchableOpacity>)}
                <TouchableOpacity onPress={() => storageSheetRef.current?.dismiss()} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}><Feather name="x" size={24} color={theme.textMain} /></TouchableOpacity>
              </View>
            </View>
            <View style={{ paddingHorizontal: 24, marginBottom: 20 }}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                {(["archived", "trash", "capsules"] as const).map((t) => (
                  <TouchableOpacity key={t} onPress={() => setStorageTab(t)} style={{ paddingVertical: 10, paddingHorizontal: 16, borderRadius: 20, backgroundColor: storageTab === t ? theme.textMain : theme.surface, borderWidth: 1, borderColor: theme.border }}>
                    <Text style={{ color: storageTab === t ? theme.bg : theme.textSub, fontWeight: "800", fontSize: 13, textTransform: "capitalize" }}>{tr(t)}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
            <BottomSheetScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
              {storageTab === "trash" && trashNotes.length === 0 ? (
                <EmptyState scene="bin" title={tr('Trash is empty.')} body={tr('Your deleted notes will appear here.')} theme={theme} />
              ) : null}
              {storageTab === "archived" && archivedNotes.length === 0 ? (
                <EmptyState scene="box" title={tr('Archive is empty.')} body={tr('Notes you tuck away for later will live here.')} theme={theme} />
              ) : null}
              {storageTab === "capsules" && storageCapsules.length === 0 ? (
                <EmptyState scene="openLetter" title={tr('No consumed memories yet.')} body={tr('A capsule you have opened is kept here.')} theme={theme} />
              ) : null}

              {/* Render Standard Archived/Trash Notes (Protecting Sealed Items) */}
              {(storageTab === "trash" ? trashNotes : storageTab === "archived" ? archivedNotes : []).map((n: Note) => {
                if (n.isSealed) {
                    return (
                      <View key={n.id} style={{ backgroundColor: theme.bg, borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: hexToRgba(artAccent, 0.4), flexDirection: "row", alignItems: "center" }}>
                        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: hexToRgba(artAccent, 0.15), justifyContent: 'center', alignItems: 'center', marginRight: 16 }}>
                          <Feather name="lock" size={18} color={artAccent} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: theme.textMain, fontSize: 16, fontWeight: "900", letterSpacing: -0.5 }}>{tr('Sealed Object')}</Text>
                          <Text style={{ color: artAccent, fontSize: 10, fontWeight: "800", letterSpacing: 1, marginTop: 4 }}>{tr('ENCRYPTED')}</Text>
                        </View>
                        <View style={{ flexDirection: "row", gap: 12 }}>
                          <TouchableOpacity onPress={() => updateNoteStatus(n.id, "active")} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }} style={{ padding: 8, backgroundColor: theme.surface, borderRadius: 8 }}><Feather name="refresh-ccw" size={16} color={theme.success} /></TouchableOpacity>
                          <TouchableOpacity onPress={() => deleteForever(n.id)} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }} style={{ padding: 8, backgroundColor: theme.surface, borderRadius: 8 }}><Feather name="x" size={16} color={theme.danger} /></TouchableOpacity>
                        </View>
                      </View>
                    );
                }

                return (
                  <View key={n.id} style={{ backgroundColor: theme.surface, borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: theme.border, borderLeftWidth: 4, borderLeftColor: n.color, flexDirection: "row", alignItems: "center" }}>
                    <View style={{ flex: 1, paddingRight: 16 }}>
                      <Text style={{ color: theme.textMain, fontSize: 16, fontWeight: "800" }} numberOfLines={1}>{n.title || tr('Untitled Thought')}</Text>
                      <Text style={{ color: theme.textSub, fontSize: 12, marginTop: 4 }} numberOfLines={1}>{withoutMedia(n.content)}</Text>
                    </View>
                    <View style={{ flexDirection: "row", gap: 12 }}>
                      <TouchableOpacity onPress={() => updateNoteStatus(n.id, "active")} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }} style={{ padding: 8, backgroundColor: theme.bg, borderRadius: 8 }}><Feather name="refresh-ccw" size={16} color={theme.success} /></TouchableOpacity>
                      <TouchableOpacity onPress={() => deleteForever(n.id)} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }} style={{ padding: 8, backgroundColor: theme.bg, borderRadius: 8 }}><Feather name="x" size={16} color={theme.danger} /></TouchableOpacity>
                    </View>
                  </View>
                );
              })}

              {/* Render Consumed Capsules with Invisible Long-Press Delete */}
              {storageTab === "capsules" && storageCapsules.map((n: Note) => (
                <TouchableOpacity 
                  key={n.id} 
                  onPress={() => setReadingCapsule(n)} 
                  onLongPress={() => {
                      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                      setConfirmModal({ 
                          title: tr('Obliterate Memory'), 
                          message: tr('Permanently delete this consumed Time Capsule? This action cannot be undone.'), 
                          label: tr('Obliterate'), 
                          onConfirm: () => { deleteNotesForever([n.id]); setConfirmModal(null); } 
                      });
                  }}
                  delayLongPress={2000}
                  style={{ backgroundColor: theme.surface, borderRadius: 16, padding: 20, marginBottom: 12, borderWidth: 1, borderColor: theme.border, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}
                >
                   <View style={{ flex: 1 }}>
                      <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: "900", letterSpacing: 1, textTransform: "uppercase", marginBottom: 6 }}>{tr('ARCHIVED MEMORY')}</Text>
                      <Text style={{ color: theme.textMain, fontSize: 18, fontWeight: "900", letterSpacing: -0.5 }} numberOfLines={1}>{n.title}</Text>
                   </View>
                   <Feather name="book-open" size={20} color={theme.textSub} />
                </TouchableOpacity>
              ))}
            </BottomSheetScrollView>
          </BottomSheetModal>
        </SafeAreaView>
      </BottomSheetModalProvider>
    </GestureHandlerRootView>
  );
}

const s = StyleSheet.create({
  // Reader Modal Styles
  readerBase: { flex: 1, minHeight: 800 },
  closeReader: { position: 'absolute', top: 20, right: 20, zIndex: 10, padding: 15, backgroundColor: 'rgba(0,0,0,0.05)', borderRadius: 30 },
  
  minimalMeta: { fontSize: 11, fontWeight: '900', textTransform: 'uppercase', letterSpacing: 1.5, color: '#6B7280' },
  minimalTitle: { fontSize: 38, fontWeight: '900', letterSpacing: -1.5, lineHeight: 42 },
});