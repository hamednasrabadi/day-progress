import React, { useState, useCallback, useRef, useMemo, useEffect } from 'react';
import { StyleSheet, View, ScrollView, Platform, UIManager, Pressable, Keyboard, Modal, BackHandler, AppState, type ScrollViewProps } from 'react-native';
import { Text } from '../../lib/typography';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { IntentPanel } from '../../components/IntentPanel';
import { DayRatingCheckIn } from '../../components/DayRatingCheckIn';
import { getTheme, hexToRgba } from '../../lib/timelineTheme';
import { DateStrip, type DateStripHandle } from '../../components/habits/DateStrip';
import { CompletionNoteModal } from '../../components/habits/CompletionNoteModal';
import { HabitCard } from '../../components/habits/HabitCard';
import { HabitDetail, type CardFace } from '../../components/habits/HabitDetail';
import { HabitEditor } from '../../components/habits/HabitEditor';
import { ConfirmModal, RetireModal } from '../../components/habits/HabitQuestions';
import { BlockHead, EmptyDay } from '../../components/habits/HabitRows';
import { HabitsHeader } from '../../components/habits/HabitsHeader';
import { HabitStorage, type StorageTab } from '../../components/habits/HabitStorage';
import { JumpToDay } from '../../components/habits/JumpToDay';
import { StrengthHistory } from '../../components/habits/StrengthHistory';
import { PactCard } from '../../components/habits/PactCard';
import { PactSheet } from '../../components/habits/PactSheet';
import { HabitChainSheet } from '../../components/habits/HabitChainSheet';
import { WeekCard } from '../../components/habits/WeekCard';
import { WeeklyReview } from '../../components/habits/WeeklyReview';
import { useReviewWindow } from '../../components/habits/useReviewWindow';
import { diffInDays, getFormatDateStr, isEditableDay } from '../../lib/days';
import { getPactQuestion, getPactStatus } from '../../lib/pactRules';
import { keepChains } from '../../lib/habitChains';
import { habitRows, habitsDue, isDayDone, type HabitRow } from '../../lib/habitFeed';
import { rowKeeper } from '../../lib/rowKeeper';
import { playSfx } from '../../lib/sounds';
import { DeadlineCheck } from '../../components/DeadlineCheck';
import { ReorderSheet } from '../../components/ReorderSheet';
import { countRatings, type ReviewDraft } from '../../lib/weeklyReview';
import { openProfile } from '../../lib/profileSheet';
import { WhisperToast } from '../../components/WhisperToast';
import { CirclesView, SpaceSwitch, type Space } from '../../components/circles/CirclesView';
import type { StartMode } from '../../components/circles/StartSheet';
import { isSignedOut } from '../../lib/circles';
import { useIsInvited } from '../../lib/circles/invite';
import { hasCloud } from '../../lib/cloud';
import { type ExpandHandle, type Place } from '../../components/motion/Expand';
import { Sheet } from '../../components/motion/Sheet';
import { LEAVE, SHEET } from '../../lib/springs';
import { putHabitAway } from '../../lib/undo';
import { UndoToast } from '../../components/UndoToast';
import { whisper, whisperOnce } from '../../lib/whisper';
import { useTappedItem } from '../../lib/tappedItem';
import notifee from '@notifee/react-native';
import * as Haptics from 'expo-haptics';
import Feather from '@expo/vector-icons/Feather';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { useFocusEffect } from 'expo-router';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useShallow } from 'zustand/react/shallow';
import { BottomSheetModal, BottomSheetModalProvider, BottomSheetBackdrop } from '@gorhom/bottom-sheet';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { habitRemindersBroken, notificationsAllowed } from '../../lib/reminders';
import { useAppStore, Habit, TimeBlock } from '../../store/useAppStore';
import { calculateGlobalStrength, calculateStrengthScore } from '../../lib/habitScore';
import { FEATURE_IDS, useIsUnlocked } from '../../lib/unlocks';
import { Eclipse_Horizon } from '../../components/DayConqueredVariations';
import { LIST_SEPARATOR, ratio, tr } from '../../lib/i18n';
import { dayLabel } from '../../lib/i18n/dates';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  try { UIManager.setLayoutAnimationEnabledExperimental(true); } catch {}
}

const habitsIn = (habits: Habit[], block: TimeBlock) => habits.filter(h => h.status === 'active' && h.timeBlock === block);

const LIST_PADDING = { paddingHorizontal: 16, paddingBottom: 48 };

const LOOK_AFTER = 400;
/** Says at most one thing the habits have come to show: a return after days away, or one that has held. */
function sayWhatShows(habits: Habit[]) {
  const todayStr = getFormatDateStr();
  const activeHabits = habits.filter(h => h.status === 'active');
  if (activeHabits.length === 0) return;
  const tryFire = (key: string, line: string, delay = 1500) => whisperOnce(key, line, delay - LOOK_AFTER);

  // Ghost Mode — returning after absence
  const lastDate = activeHabits.reduce((last, h) => h.history.reduce((a, d) => (d > a ? d : a), last), '');
  if (lastDate) {
    const gap = diffInDays(lastDate, todayStr);
    if (gap >= 5 && tryFire('ghost_long', tr('Absence logged. The system waited.'), 1200)) return;
    if (gap >= 3 && tryFire('ghost_short', tr('You came back. That is being noted.'), 1200)) return;
  }

  // Identity whispers — sustained habits at milestones
  for (const h of activeHabits) {
    const created = new Date(h.createdAt);
    const daysActive = diffInDays(getFormatDateStr(created), todayStr);
    const score = calculateStrengthScore(h, todayStr);

    if (daysActive >= 90 && score >= 80 && tryFire('identity_90', tr('Ninety days. This is not a habit. This is identity.'))) return;
    if (daysActive >= 60 && score >= 85 && tryFire('identity_60', tr('Sixty days at eighty-five. The work is no longer effortful.'))) return;
    if (daysActive >= 30 && score >= 80 && tryFire('identity_30', tr('Thirty days. The pattern is holding.'))) return;
  }

  // Global strength 80%+ across 2+ habits. The plain mean must clear the bar too: the
  // weighted number barely counts a new habit, so alone it wouldn't be "across the board".
  const scores = activeHabits.map(h => calculateStrengthScore(h, todayStr));
  const avg = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
  const overall = calculateGlobalStrength(habits, todayStr);
  if (avg >= 80 && overall >= 80 && activeHabits.length >= 2) {
    tryFire('strength_global_80', tr('{avg}% across the board. That is not chance.', { avg: overall }));
  }
}

// Keeps the intent being typed above the keyboard.
const KeyboardList = React.forwardRef<ScrollView, ScrollViewProps>(function KeyboardList(props, ref) {
  return <KeyboardAwareScrollView {...props} ref={ref} bottomOffset={24} />;
});

// ─── MAIN ENGINE ───
export default function HabitsScreen() {
  const insets = useSafeAreaInsets();

  const {
    habits, isDarkMode, themeMode, calendarType, toggleCalendar,
    deleteHabit, reorderHabits, retireHabit, toggleHabitAction, tickHabit,
    setHabitCompletionNote,
    lastDayConqueredCelebrated, setLastDayConqueredCelebrated,
    weeklyReflections, pact, setPact,
  } = useAppStore(useShallow(s => ({
    // Named one by one: the whole store would draw this screen again for every change in any tab.
    habits: s.habits, isDarkMode: s.isDarkMode, themeMode: s.themeMode, calendarType: s.calendarType, toggleCalendar: s.toggleCalendar,
    deleteHabit: s.deleteHabit, reorderHabits: s.reorderHabits, retireHabit: s.retireHabit,
    toggleHabitAction: s.toggleHabitAction, tickHabit: s.tickHabit,
    setHabitCompletionNote: s.setHabitCompletionNote,
    lastDayConqueredCelebrated: s.lastDayConqueredCelebrated, setLastDayConqueredCelebrated: s.setLastDayConqueredCelebrated,
    weeklyReflections: s.weeklyReflections, pact: s.pact, setPact: s.setPact,
  })));

  // ── Progressive unlock gates ──
  // pact (3 habits) → entry point; completion notes (5 single-habit
  // completions) → per-completion note field; strength score (first day
  // conquered) → the % chips + summary display. The storage/archive is NOT
  // gated — it ships available from day one.
  const pactUnlocked = useIsUnlocked(FEATURE_IDS.PACT);
  const completionNotesUnlocked = useIsUnlocked(FEATURE_IDS.COMPLETION_NOTES);
  const strengthScoreUnlocked = useIsUnlocked(FEATURE_IDS.STRENGTH_SCORE);
  const weeklyReviewUnlocked = useIsUnlocked(FEATURE_IDS.WEEKLY_REVIEW);
  // End-of-week anchor + per-day ratings feed the Weekly Review prompt (the
  // in-content "close the week" card, shown only during its 30h window).
  const dayLog = useAppStore(s => s.dayLog);
  const endOfWeekDay = useAppStore(s => s.endOfWeekDay);

  // Active Day Conquered variation — null when nothing is showing
  const [activeEclipse, setActiveEclipse] = useState(false);

  // Strength history modal
  const [showStrengthHistory, setShowStrengthHistory] = useState(false);
  // Sort order for the per-habit breakdown. Default ascending = weakest first,
  // so underperforming habits surface on their own (no nagging review needed).
  const [strengthSortAsc, setStrengthSortAsc] = useState(true);

  // Everything about the Pact is in one sheet.
  const [pactOpen, setPactOpen] = useState(false);

  // Time block whose habits are being put in order.
  const [reorderBlock, setReorderBlock] = useState<TimeBlock | null>(null);
  const [linkingHabits, setLinkingHabits] = useState(false);
  const [todayStr, setTodayStr] = useState(() => getFormatDateStr());
  const [selectedDateStr, setSelectedDateStr] = useState(todayStr);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  // Habit pending retirement — drives the Keep-or-Vanish prompt.
  const [retireTarget, setRetireTarget] = useState<Habit | null>(null);
  // The note of a completion; `opened` counts, so every opening starts from what is saved.
  const [noteModal, setNoteModal] = useState({ opened: 0, visible: false, habitId: '', dateStr: '', text: '' });
  const [noteDeleteTarget, setNoteDeleteTarget] = useState<{ habitId: string; dateStr: string } | null>(null);

  // Clean up old pact schema + self-heal orphaned habit refs. A habit deleted
  // before the deleteHabit-prune landed leaves a dead id in pact.habits that
  // renders as "???": drop any pact habit whose id no longer exists, level the
  // Pact down to the surviving count, and dissolve it if none survive.
  useEffect(() => {
    if (!pact) return;
    if (!pact.habits) { setPact(undefined); return; }
    const live = pact.habits.filter(ph => habits.some(h => h.id === ph.id));
    if (live.length !== pact.habits.length) {
      setPact(live.length === 0 ? undefined : { ...pact, habits: live, level: Math.max(1, live.length) });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for what an older version left behind
  }, []);
  const [detailHabit, setDetailHabit] = useState<Habit | null>(null);
  // The card the page opened from, and goes back into.
  const [openedFrom, setOpenedFrom] = useState<{ place: Place; face: CardFace } | null>(null);
  const detailPage = useRef<ExpandHandle>(null);
  const forgetDetail = useCallback(() => setDetailHabit(null), []);
  // The weekly review page, and what was left in it unsaved.
  const [weeklyReviewOpen, setWeeklyReviewOpen] = useState(false);
  const [reviewDraft, setReviewDraft] = useState<{ anchor: string; draft: ReviewDraft } | null>(null);
  const [storageTab, setStorageTab] = useState<StorageTab>('trophies');

  // The form of a habit; `opened` counts, so every opening starts from scratch.
  const [editor, setEditor] = useState<{ opened: number; visible: boolean; habit?: Habit; templates?: boolean }>({ opened: 0, visible: false });
  const storageSheetRef = useRef<BottomSheetModal>(null);
  // Close the storage when leaving this tab — a sheet shouldn't linger open across
  // a tab switch. useFocusEffect's cleanup runs on blur.
  useFocusEffect(useCallback(() => () => storageSheetRef.current?.dismiss(), []));
  const snapPoints = useMemo(() => ['100%'], []);
  const [storageIndex, setStorageIndex] = useState(-1);

  const openEditor = useCallback((habit?: Habit, templates = false) => {
    Keyboard.dismiss();
    setEditor(e => ({ opened: e.opened + 1, visible: true, habit, templates }));
  }, []);
  const closeEditor = useCallback(() => {
    Keyboard.dismiss();
    setEditor(e => ({ ...e, visible: false }));
  }, []);

  // Safe Android Back Handler
  useEffect(() => {
    const backAction = () => {
      if (editor.visible) { closeEditor(); return true; }
      if (storageIndex >= 0) { storageSheetRef.current?.dismiss(); return true; }
      if (detailHabit) { detailPage.current?.close(); return true; }
      return false;
    };
    const backHandler = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => backHandler.remove();
  }, [editor.visible, closeEditor, storageIndex, detailHabit]);

  const renderBackdrop = useCallback(
    (props: any) => <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} opacity={0.6} />,
    []
  );

  // Screen theme = the shared 3-mode palette (light / graphite dark / navy blue).
  const theme = useMemo(() => getTheme(themeMode), [themeMode]);

  // ── Weekly Review window ──────────────────────────────────────────────────
  // The "close the week" prompt lives in the tab content (not Settings) and is
  // only due during its 30h window (6pm on the end-of-week day → end of the next
  // day) and comes and goes by itself; the submitted review saves into the Notes tab.
  // weeklyReflections[anchor] records the close; until the window ends it can still be opened
  // and changed.
  const reviewWindow = useReviewWindow(endOfWeekDay);
  // Locked by default — the end-of-week prompt only appears once WEEKLY_REVIEW
  // is unlocked (3 "how did it go?" day ratings logged in this tab).
  const reviewShown = weeklyReviewUnlocked && reviewWindow.open;
  const closedWeek = weeklyReflections[reviewWindow.anchor];
  const reviewCounts = useMemo(() => countRatings(reviewWindow.anchor, dayLog), [reviewWindow.anchor, dayLog]);

  const openReview = useCallback(() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setWeeklyReviewOpen(true); }, []);

  // Notification permission verification on tab focus
  const [notifCompromised, setNotifCompromised] = useState(false);

  // Whispers — each key fires exactly ONCE, ever. No per-session repetition. Looked for a moment after
  // the tab opens or a habit changes, out of the way of the tap that changed it.
  useFocusEffect(useCallback(() => {
    const timer = setTimeout(() => sayWhatShows(habits), LOOK_AFTER);
    return () => clearTimeout(timer);
  }, [habits]));

  // Checked when the tab opens, when the app comes back (from the phone's settings) and after an
  // edit of a reminder; a tick changes none of them.
  const archivedCount = habits.filter(h => h.status === 'archived').length;
  const reminders = habits.filter(h => h.status === 'active' && h.hasReminder).map(h => `${h.id} ${h.reminderTime} ${!!h.reminderAlarm}`).join();
  useFocusEffect(useCallback(() => {
    if (!reminders) { setNotifCompromised(false); return; }
    let left = false;
    const verify = () => { habitRemindersBroken().then(broken => { if (!left) setNotifCompromised(broken); }).catch(() => {}); };
    // After the edit's own reminders are in place.
    const timer = setTimeout(verify, 1500);
    const app = AppState.addEventListener('change', (state) => { if (state === 'active') verify(); });
    return () => { left = true; clearTimeout(timer); app.remove(); };
  }, [reminders]));

  const repairNotifications = useCallback(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      await notifee.requestPermission();
      // Refused twice, Android no longer asks: only its settings can turn them on.
      if (!await notificationsAllowed()) { await notifee.openNotificationSettings(); return; }
      setNotifCompromised(await habitRemindersBroken());
    } catch (e) { console.warn('Could not repair reminders', e); }
  }, []);

  const openStorage = useCallback(() => {
    Keyboard.dismiss();
    storageSheetRef.current?.present();
  }, []);

  const closeStorage = useCallback(() => {
    storageSheetRef.current?.dismiss();
  }, []);

  // ── Day rollover ──────────────────────────────────────────────────────────
  // The selected day is captured once at mount and only changes on a chip tap, so
  // it goes stale the moment the user's clock crosses local midnight while the
  // app sits open or backgrounded. A stale day makes isAllDone's TODAY-only
  // guard fail — so completing the last habit after midnight wouldn't fire the
  // day-conquered celebration. Re-sync to today on focus, on app foreground,
  // and at the next local midnight — but ONLY while the user is tracking
  // "today" (never yank them off a past/future day they deliberately selected).
  const viewingTodayRef = useRef(true);
  const rollToTodayIfTracking = useCallback(() => {
    const now = getFormatDateStr();
    // The strip and "Back to today" follow the date also while another day is open.
    setTodayStr(now);
    if (viewingTodayRef.current) setSelectedDateStr(now);
  }, []);
  useFocusEffect(useCallback(() => {
    rollToTodayIfTracking();
    // Catch the rollover even if the tab stays open across midnight, every midnight.
    let t: ReturnType<typeof setTimeout>;
    const armForMidnight = () => {
      const now = new Date();
      const nextMidnight = new Date(now); nextMidnight.setHours(24, 0, 5, 0); // ~5s past local midnight
      t = setTimeout(() => { rollToTodayIfTracking(); armForMidnight(); }, Math.max(1000, nextMidnight.getTime() - now.getTime()));
    };
    armForMidnight();
    return () => clearTimeout(t);
  }, [rollToTodayIfTracking]));
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') rollToTodayIfTracking(); });
    return () => sub.remove();
  }, [rollToTodayIfTracking]);

  const due = useMemo(() => habitsDue(habits, selectedDateStr), [habits, selectedDateStr]);
  // A row that says the same stays the same object, so a tick draws its own card and not the others.
  const [keep] = useState(() => rowKeeper<HabitRow>());
  const rows = useMemo(() => keep(habitRows(habits, due, selectedDateStr, todayStr)), [keep, habits, due, selectedDateStr, todayStr]);

  // ─── THE ECLIPSE LOGIC ───
  const eclipseFiredForDate = useRef<string | null>(null);

  // Only for TODAY — not past, not future.
  const isAllDone = useMemo(() => selectedDateStr === todayStr && isDayDone(due, selectedDateStr), [due, selectedDateStr, todayStr]);

  useEffect(() => {
    // Fire once per calendar day. The in-memory ref guards within a session;
    // lastDayConqueredCelebrated (persisted) guards across remounts/restarts so
    // reopening the tab on an already-conquered day doesn't replay the eclipse.
    if (isAllDone && eclipseFiredForDate.current !== selectedDateStr && lastDayConqueredCelebrated !== selectedDateStr) {
      eclipseFiredForDate.current = selectedDateStr;
      setLastDayConqueredCelebrated(selectedDateStr);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft), 1000);

      // Every scheduled habit is done — let the sun set on the day, once the last
      // habit's own spark has been seen.
      setTimeout(() => setActiveEclipse(true), 600);
    }
  }, [isAllDone, habits, pact, selectedDateStr, lastDayConqueredCelebrated, setLastDayConqueredCelebrated]);

  // Wrapper for habit action that checks for recovery whisper
  const handleHabitAction = useCallback((id: string, action: string, dateStr: string) => {
    if (action === 'done') {
      const todayStr = getFormatDateStr();
      const h = useAppStore.getState().habits.find(hb => hb.id === id);
      if (h) {
        // Recovery whisper — fires exactly once ever (first time user returns after 3+ day gap)
        const lastDone = h.history.reduce((last, d) => (d > last ? d : last), '');
        if (lastDone && diffInDays(lastDone, dateStr) >= 3) whisperOnce('recovery', tr('You missed. You returned. The record continues.'), 1000);
        // Past-completion whisper — fires exactly once ever
        const gap = diffInDays(dateStr, todayStr);
        if (gap >= 1 && gap <= 3) whisperOnce('past_completion', tr('The past was rewritten. The system permits this.'), 1000);
      }
    }
    // A tick moves the linked intent and challenges forward (tickHabit). Skip, rest and
    // clear don't, and clearing a habit doesn't take a challenge back: that is its own −1.
    if (action === 'done') tickHabit(id, dateStr); else toggleHabitAction(id, action as any, dateStr);
  }, [tickHabit, toggleHabitAction]);

  const handleOpenDetail = useCallback((habit: Habit, place: Place | null, face: CardFace) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const fresh = useAppStore.getState().habits.find(h => h.id === habit.id);
    setOpenedFrom(place && { place, face });
    setDetailHabit(fresh || habit);
  }, []);

  // Days ahead and days more than 3 back are look-only. Say why for the past; ahead, the buzz is enough.
  const handleLocked = useCallback((dateStr: string) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    if (dateStr < getFormatDateStr()) whisper(tr('Only the last 3 days can be changed.'));
  }, []);

  const handleNotePress = useCallback((habitId: string, dateStr: string) => {
    if (!isEditableDay(dateStr, getFormatDateStr())) { handleLocked(dateStr); return; }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const habit = useAppStore.getState().habits.find(h => h.id === habitId);
    setNoteModal(m => ({ opened: m.opened + 1, visible: true, habitId, dateStr, text: habit?.completionNotes?.[dateStr] || '' }));
  }, [handleLocked]);

  const closeNote = () => setNoteModal(m => ({ ...m, visible: false }));
  const saveCompletionNote = (text: string) => {
    setHabitCompletionNote(noteModal.habitId, noteModal.dateStr, text);
    closeNote();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const pickReadyMade = useCallback(() => openEditor(undefined, true), [openEditor]);
  const renderRow = useCallback(({ item }: { item: HabitRow }) => {
    if (item.type === 'empty') return <EmptyDay noHabits={item.noHabits} theme={theme} onPickOne={pickReadyMade} />;
    if (item.type === 'header') return <BlockHead row={item} theme={theme} onReorder={setReorderBlock} />;
    return (
      <HabitCard
        habit={item.habit}
        selectedDateStr={selectedDateStr}
        todayCount={item.count}
        currentStatus={item.status}
        currentStreak={item.streak}
        // Strength % chip is gated by passing 0 when locked — the card
        // already hides the chip at 0, so no extra prop needed.
        strengthScore={strengthScoreUnlocked ? item.strength : 0}
        chain={item.chain && ratio(item.chain.pos, item.chain.total)}
        isNext={item.isNext}
        joinsNext={item.joinsNext}
        theme={theme}
        onAction={handleHabitAction}
        onOpen={handleOpenDetail}
        onLocked={handleLocked}
        onArchive={putHabitAway}
        // Completion-note button is gated by passing undefined when locked;
        // the card only renders the Note pressable when onNotePress exists.
        onNotePress={completionNotesUnlocked ? handleNotePress : undefined}
        notesUnlocked={completionNotesUnlocked}
      />
    );
  }, [selectedDateStr, theme, handleHabitAction, handleOpenDetail, handleLocked, handleNotePress, strengthScoreUnlocked, completionNotesUnlocked, pickReadyMade]);

  const globalStrength = useMemo(() => {
    // The ONE grade number, shared with the chart modal and the Challenges gate so
    // they can never disagree. What counts, and how much: calculateGlobalStrength.
    if (!habits.some(h => h.status === 'active' || (h.status === 'retired' && !h.vanished))) return null;
    return calculateGlobalStrength(habits, todayStr);
  }, [habits, todayStr]);

  // Track peak-ever strength for the Sovereign overreach easter egg (read in challenges.tsx).
  const notePeakStrength = useAppStore(s => s.notePeakStrength);
  useEffect(() => { if (globalStrength != null) notePeakStrength(globalStrength); }, [globalStrength, notePeakStrength]);


  // ── Pact logic ──
  // The rules (requirements, deadline, progress) live in lib/pactRules.ts.
  const pactStatus = useMemo(
    () => (pact?.habits ? getPactStatus(pact, habits, todayStr) : null),
    [pact, habits, todayStr],
  );

  // The deadline passed, but it could have been kept with ticks that were only forgotten:
  // ask before calling it expired. "Later" asks again the next time the tab opens.
  const pactQuestion = useMemo(
    () => (pact?.habits ? getPactQuestion(pact, habits, todayStr) : null),
    [pact, habits, todayStr],
  );
  const daysText = (days: string[]) => days.map(day => dayLabel(day, calendarType, { weekday: true })).join(LIST_SEPARATOR);
  const [pactQuestionOpen, setPactQuestionOpen] = useState(false);
  const pactQuestionPutOff = useRef(false);
  useFocusEffect(useCallback(() => () => { pactQuestionPutOff.current = false; }, []));
  useEffect(() => { if (!pactQuestion) setPactQuestionOpen(false); }, [pactQuestion]);

  const answerPactQuestion = useCallback((done: boolean) => {
    if (!pact || !pactQuestion) return;
    if (!done) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setPact({ ...pact, answeredDeadline: pact.deadline });
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    playSfx('check');
    // Real ticks on those days: history, strength, linked intents and goals.
    for (const { habit, days } of pactQuestion) for (const day of days) tickHabit(habit.id, day, true);
  }, [pact, pactQuestion, setPact, tickHabit]);

  const openPact = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (pactQuestion) setPactQuestionOpen(true); else setPactOpen(true);
  }, [pactQuestion]);

  // When a Pact is over the card says so and leads to the choices: nothing opens by itself.
  useFocusEffect(useCallback(() => {
    if (!pactQuestion || pactQuestionPutOff.current) return;
    const t = setTimeout(() => setPactQuestionOpen(true), 600);
    return () => clearTimeout(t);
  }, [pactQuestion]));


  // ── The day strip ── from a month back to a year ahead (components/habits/DateStrip.tsx).
  const strip = useRef<DateStripHandle>(null);
  const [todayVisible, setTodayVisible] = useState(true);
  const [jumpOpen, setJumpOpen] = useState(false);
  const handleDateSelect = useCallback((day: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    // Track whether the user is sitting on "today" so the midnight rollover
    // only auto-advances when they haven't deliberately picked another day.
    viewingTodayRef.current = day === getFormatDateStr();
    setSelectedDateStr(day);
  }, []);
  const goToDay = useCallback((day: string) => {
    setJumpOpen(false);
    handleDateSelect(day);
    strip.current?.show(day);
  }, [handleDateSelect]);
  const backToToday = useCallback(() => goToDay(getFormatDateStr()), [goToDay]);
  const openJump = useCallback(() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setJumpOpen(true); }, []);
  const closeJump = useCallback(() => setJumpOpen(false), []);
  const openStrength = useCallback(() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowStrengthHistory(true); }, []);
  // Leaving the tab puts the strip back on the chosen day, so that is what you return to.
  const selectedRef = useRef(selectedDateStr);
  useEffect(() => { selectedRef.current = selectedDateStr; }, [selectedDateStr]);
  // A day chosen ahead that has become today moves on with the date like any other today.
  useEffect(() => { if (selectedDateStr === todayStr) viewingTodayRef.current = true; }, [selectedDateStr, todayStr]);
  useFocusEffect(useCallback(() => () => strip.current?.show(selectedRef.current, false), []));

  // A new intent pushes the field it was typed in down: the list moves along with it.
  const listRef = useRef<FlashListRef<HabitRow>>(null);
  const followComposer = useCallback((by: number) => {
    const list = listRef.current;
    if (list && Keyboard.isVisible()) list.scrollToOffset({ offset: list.getAbsoluteLastScrollOffset() + by, animated: true });
  }, []);

  // ── Circles: the other half of the tab ──
  const [space, setSpace] = useState<Space>('personal');
  const [startingCircle, setStartingCircle] = useState<StartMode | null>(null);
  const inCircles = space === 'circles';
  const invited = useIsInvited('habit');
  useEffect(() => { if (invited && hasCloud) setSpace('circles'); }, [invited]);
  const add = useCallback(() => {
    if (!inCircles) openEditor(); else if (isSignedOut()) openProfile('profile'); else setStartingCircle('create');
  }, [inCircles, openEditor]);

  const tappedRows = useRef(rows);
  useEffect(() => { tappedRows.current = rows; }, [rows]);
  // A tapped reminder: today's list, moved to the habit, where it can be ticked. The Pact opens its sheet.
  useTappedItem('/habits', (item) => {
    closeEditor(); setDetailHabit(null); storageSheetRef.current?.dismiss();
    setSpace('personal');
    goToDay(getFormatDateStr());
    if (item === 'pact') { setPactOpen(true); return; }
    // Once the list for today is there.
    setTimeout(() => {
      const row = tappedRows.current.findIndex(r => r.type === 'habit' && r.id === item);
      if (row >= 0) listRef.current?.scrollToIndex({ index: row, viewPosition: 0.3, animated: true });
    }, 350);
  });

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: theme.bg }}>
      <BottomSheetModalProvider>
        <SafeAreaView style={{ flex: 1 }} edges={['top']}>
          
          {/* DAY CONQUERED — context-aware variation. Rendered in a Modal so it covers the tab bar too. */}
          <Modal visible={activeEclipse} transparent animationType="none" statusBarTranslucent onRequestClose={() => setActiveEclipse(false)}>
            <View style={{ flex: 1 }} pointerEvents="none">
              {activeEclipse && <Eclipse_Horizon theme={theme} onDone={() => setActiveEclipse(false)} />}
            </View>
          </Modal>

          <View style={{ flex: 1 }}>
            <HabitsHeader
              day={selectedDateStr} calendar={calendarType} strength={strengthScoreUnlocked ? globalStrength : null} archived={archivedCount}
              showBack={!inCircles && (selectedDateStr !== todayStr || !todayVisible)} theme={theme}
              onToday={backToToday} onJump={openJump} onCalendar={toggleCalendar} onStrength={openStrength} onStorage={openStorage} onAdd={add}
            />

            {hasCloud && <SpaceSwitch value={space} onChange={setSpace} theme={theme} />}
            <View style={{ flex: 1 }}>
              <FlashList
                ref={listRef}
                renderScrollComponent={KeyboardList}
                data={rows}
                keyExtractor={(item) => item.id}
                renderItem={renderRow}
                // A cell keeps to its kind: a time block's head never turns into a habit, or it would be built anew.
                getItemType={(item) => item.type}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={LIST_PADDING}
                ListHeaderComponent={
                  <>
                    {notifCompromised && (
                      <Pressable onPress={repairNotifications} style={{ marginBottom: 12, padding: 14, borderRadius: 14, backgroundColor: hexToRgba(theme.danger, 0.1), borderWidth: 1, borderColor: hexToRgba(theme.danger, 0.3), flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <Feather name="alert-circle" size={18} color={theme.danger} />
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: theme.danger, fontWeight: '800', fontSize: 13 }}>{tr("Reminders won't ring")}</Text>
                          <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '600', marginTop: 2 }}>{tr('Tap to fix it.')}</Text>
                        </View>
                      </Pressable>
                    )}

                    <DateStrip
                      ref={strip}
                      selected={selectedDateStr}
                      today={todayStr}
                      calendar={calendarType}
                      theme={theme}
                      onSelect={handleDateSelect}
                      onTodayVisible={setTodayVisible}
                    />

                    {/* WEEKLY REVIEW — "close the week", in-content during its 30h
                        window (6pm end-of-week day → end of next day). Tapping
                        opens the review page; the saved review lands in Notes. */}
                    {reviewShown && <WeekCard closed={closedWeek} counts={reviewCounts} theme={theme} onPress={openReview} />}

                    {/* INTENT — "what is today for?", rehomed from the Timeline.
                        Sits right under the day strip so picking a day shows that
                        day's intent; today/tomorrow are editable, past is a mirror. */}
                    <IntentPanel
                      theme={theme}
                      isDarkMode={isDarkMode}
                      selectedDateStr={selectedDateStr}
                      todayStr={todayStr}
                      insetsBottom={insets.bottom}
                      onComposerMoved={followComposer}
                    />

                    {/* Without a Pact its entry waits for PACT (3 habits). */}
                    {(pactStatus || (pactUnlocked && habits.some(h => h.status === 'active'))) && (
                      <PactCard
                        status={pactStatus}
                        theme={theme}
                        onPress={openPact}
                      />
                    )}
                  </>
                }
                ListFooterComponent={
                  // Day rating — the end-of-day check-in, rehomed from the
                  // Timeline. A footer so it reads as the day's closing bookend,
                  // after the habits. Today only (you rate the day you're in).
                  selectedDateStr === todayStr ? (
                    <View style={{ marginTop: 20 }}>
                      <DayRatingCheckIn theme={theme} isDarkMode={isDarkMode} todayStr={todayStr} />
                    </View>
                  ) : null
                }
              />
              {/* Over the list, which stays where it was. */}
              {inCircles && (
                <View style={StyleSheet.absoluteFill}>
                  <CirclesView theme={theme} starting={startingCircle} onStart={setStartingCircle} />
                </View>
              )}
            </View>
          </View>

          {/* Every active habit of the block, also those not due on the selected day. */}
          {reorderBlock && (
            <ReorderSheet
              title={tr('Change order')}
              items={habitsIn(habits, reorderBlock).map(h => ({ id: h.id, label: h.title, icon: h.icon, color: h.color }))}
              theme={theme}
              actions={[{ icon: 'link', label: tr('Link habits'), onPress: () => { setReorderBlock(null); setLinkingHabits(true); } }]}
              onReorder={(ids, moved) => {
                // A chain moves as one.
                const settled = keepChains(ids.flatMap(id => habits.find(h => h.id === id) ?? []), moved).map(h => h.id);
                reorderHabits(settled);
                return settled;
              }}
              onClose={() => setReorderBlock(null)}
            />
          )}

          {linkingHabits && <HabitChainSheet theme={theme} onClose={() => setLinkingHabits(false)} />}

          <JumpToDay visible={jumpOpen} selected={selectedDateStr} today={todayStr} calendar={calendarType} theme={theme} onPick={goToDay} onClose={closeJump} />

          {weeklyReviewOpen && (
            <WeeklyReview
              anchor={reviewWindow.anchor}
              draft={reviewDraft?.anchor === reviewWindow.anchor ? reviewDraft.draft : null}
              isDark={theme.isDark}
              onClose={(draft) => { setReviewDraft(draft && { anchor: reviewWindow.anchor, draft }); setWeeklyReviewOpen(false); }}
            />
          )}

          {/* DELETE MODAL */}
          {deleteConfirmId && (() => {
            // Deleting a habit that's part of the active Pact: warn, and state the
            // consequence. deleteHabit (store) prunes the Pact down one level — or
            // dissolves it if this was the last habit — so no dead id is left.
            const inPact = !!pact?.habits?.some(ph => ph.id === deleteConfirmId);
            const lastInPact = inPact && pact!.habits.length === 1;
            const title = inPact ? tr('Delete a Pact habit?') : tr('Obliterate Habit');
            const message = lastInPact
                ? tr('This is the only habit in your Level {level} Pact — deleting it dissolves the Pact. The habit and its history are erased.', { level: pact!.level })
                : inPact
                  ? tr('This habit is part of your Level {level} Pact. Deleting it drops the Pact to Level {level2} (the other habits carry on). The habit and its history are erased.', { level: pact!.level, level2: pact!.level - 1 })
                  : tr('Are you sure? This will permanently delete this habit and erase all its history.');
            return (
              <ConfirmModal
                visible={!!deleteConfirmId}
                title={title}
                message={message}
                label={tr('Purge')} theme={theme}
                onCancel={() => setDeleteConfirmId(null)}
                onConfirm={() => {
                  detailPage.current?.leave();
                  deleteHabit(deleteConfirmId); closeEditor();
                  setDeleteConfirmId(null);
                }}
              />
            );
          })()}

          {retireTarget && (
            <RetireModal
              habit={retireTarget} theme={theme} onClose={() => setRetireTarget(null)}
              onRetire={(asTrophy) => { setRetireTarget(null); detailPage.current?.leave(); retireHabit(retireTarget.id, asTrophy, getFormatDateStr()); }}
            />
          )}

          {/* ── STRENGTH HISTORY MODAL ── */}
          <Sheet visible={showStrengthHistory} onClose={() => setShowStrengthHistory(false)} theme={theme} gripGap={14} style={{ paddingBottom: 48, paddingHorizontal: 28, minHeight: '62%', maxHeight: '88%' }}>
            <StrengthHistory
              habits={habits}
              theme={theme}
              ascending={strengthSortAsc}
              onSort={() => setStrengthSortAsc(v => !v)}
              onClose={() => setShowStrengthHistory(false)}
            />
          </Sheet>

          <ConfirmModal
            visible={!!noteDeleteTarget} title={tr('Delete Note')} message={tr('Remove this completion note? This cannot be undone.')} label={tr('Delete')} dim={0.75} theme={theme}
            onCancel={() => setNoteDeleteTarget(null)}
            onConfirm={() => {
              if (noteDeleteTarget) {
                setHabitCompletionNote(noteDeleteTarget.habitId, noteDeleteTarget.dateStr, '');
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              }
              setNoteDeleteTarget(null);
            }}
          />

          {noteModal.opened > 0 && (
            <CompletionNoteModal key={noteModal.opened} visible={noteModal.visible} day={noteModal.dateStr} note={noteModal.text} calendar={calendarType} theme={theme} onClose={closeNote} onSave={saveCompletionNote} />
          )}

          {/* ── GORHOM STORAGE SHEET ── */}
          <BottomSheetModal ref={storageSheetRef} animationConfigs={SHEET} snapPoints={snapPoints} enableDynamicSizing={false} index={0} topInset={insets.top} onChange={setStorageIndex} backdropComponent={renderBackdrop} backgroundStyle={{ backgroundColor: theme.bg, borderRadius: 32 }} handleIndicatorStyle={{ backgroundColor: theme.border, width: 40, height: 5 }}>
            <HabitStorage tab={storageTab} onTab={setStorageTab} theme={theme} onClose={closeStorage} onEdit={openEditor} onRemove={h => setDeleteConfirmId(h.id)} />
          </BottomSheetModal>

          {editor.opened > 0 && (
            <HabitEditor
              key={editor.opened} visible={editor.visible} habit={editor.habit} templates={editor.templates} theme={theme} onClose={closeEditor}
              // The question opens once the sheet is out of its way: iOS shows one window at a time.
              onRetire={h => setTimeout(() => setRetireTarget(h), LEAVE + 40)} onRemove={h => setDeleteConfirmId(h.id)}
            />
          )}

          {/* Over the list, so the form can stand above it. */}
          {detailHabit && (
            <HabitDetail
              key={detailHabit.id} habit={detailHabit} from={openedFrom} page={detailPage} today={todayStr} theme={theme} onClosed={forgetDetail}
              onEdit={openEditor} onRetire={setRetireTarget} onRemove={h => setDeleteConfirmId(h.id)}
              onNote={handleNotePress} onDeleteNote={(habitId, dateStr) => setNoteDeleteTarget({ habitId, dateStr })}
            />
          )}

          {pactOpen && <PactSheet theme={theme} today={todayStr} onWhisper={whisper} onClose={() => setPactOpen(false)} />}

          {pactQuestion && (
            <DeadlineCheck
              visible={pactQuestionOpen}
              theme={theme}
              color={pactQuestion[0].habit.color}
              icon={pactQuestion.length > 1 ? 'shield' : pactQuestion[0].habit.icon}
              kicker={tr('PACT · DEADLINE PASSED')}
              title={pactQuestion.length > 1 ? tr('The Pact') : pactQuestion[0].habit.title}
              details={pactQuestion.length > 1 ? pactQuestion.map(gap => `${gap.habit.title}: ${daysText(gap.days)}`) : undefined}
              question={pactQuestion.length > 1
                ? tr('Did you do these by the deadline? You might have forgotten to check them off.')
                : tr('Did you do this on {date}? You might have forgotten to check it off.', { date: daysText(pactQuestion[0].days) })}
              onYes={() => answerPactQuestion(true)}
              onNo={() => answerPactQuestion(false)}
              onLater={() => { pactQuestionPutOff.current = true; setPactQuestionOpen(false); }}
            />
          )}

          <WhisperToast theme={theme} bottom={16} />
          <UndoToast tab="habits" theme={theme} bottom={16} />

        </SafeAreaView>
      </BottomSheetModalProvider>
    </GestureHandlerRootView>
  );
}
