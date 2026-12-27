import React, { useState, useCallback, useRef, useMemo, useEffect } from 'react';
import { StyleSheet, View, TouchableOpacity, ScrollView, Platform, UIManager, Pressable, Keyboard, useWindowDimensions, Modal, BackHandler, AppState, type ScrollViewProps } from 'react-native';
import { Text, TextInput } from '../../lib/typography';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { IntentPanel } from '../../components/IntentPanel';
import { DayRatingCheckIn } from '../../components/DayRatingCheckIn';
import { getTheme, hexToRgba, strengthColor } from '../../lib/timelineTheme';
import { DateStrip, type DateStripHandle } from '../../components/habits/DateStrip';
import { HabitCard } from '../../components/habits/HabitCard';
import { HabitDetail, type CardFace } from '../../components/habits/HabitDetail';
import { HabitEditor, TIME_BLOCKS } from '../../components/habits/HabitEditor';
import { HabitStorage, type StorageTab } from '../../components/habits/HabitStorage';
import { JumpToDay } from '../../components/habits/JumpToDay';
import { StrengthHistory } from '../../components/habits/StrengthHistory';
import { PactCard } from '../../components/habits/PactCard';
import { PactSheet } from '../../components/habits/PactSheet';
import { HabitChainSheet } from '../../components/habits/HabitChainSheet';
import { StickerRow } from '../../components/habits/Stickers';
import { WeeklyReview } from '../../components/habits/WeeklyReview';
import { useReviewWindow } from '../../components/habits/useReviewWindow';
import { dayToDate, diffInDays, getFormatDateStr, isEditableDay } from '../../lib/days';
import { getPactQuestion, getPactStatus } from '../../lib/pactRules';
import { chainPlaces, keepChains } from '../../lib/habitChains';
import { playSfx } from '../../lib/sounds';
import { DeadlineCheck } from '../../components/DeadlineCheck';
import { ReorderButton, ReorderSheet } from '../../components/ReorderSheet';
import { countRatings, type ReviewDraft } from '../../lib/weeklyReview';
import { persianSafeInputStyle } from '../../lib/rtl';
import { openProfile } from '../../lib/profileSheet';
import { WhisperToast } from '../../components/WhisperToast';
import { CirclesView, SpaceSwitch, type Space } from '../../components/circles/CirclesView';
import type { StartMode } from '../../components/circles/StartSheet';
import { isSignedOut } from '../../lib/circles';
import { useInvite } from '../../lib/circles/invite';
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
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { useFocusEffect } from 'expo-router';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useShallow } from 'zustand/react/shallow';
import { BottomSheetModal, BottomSheetModalProvider, BottomSheetBackdrop } from '@gorhom/bottom-sheet';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { habitRemindersBroken, notificationsAllowed } from '../../lib/reminders';
import { EmptyState } from '../../components/EmptyState';
import { useAppStore, Habit, TimeBlock } from '../../store/useAppStore';
import { calculateGlobalStrength, calculateStreak, calculateStrengthScore, scoreDay } from '../../lib/habitScore';
import { FEATURE_IDS, useIsUnlocked } from '../../lib/unlocks';
import { Eclipse_Horizon } from '../../components/DayConqueredVariations';
import { LIST_SEPARATOR, num, percentText, ratio, tr } from '../../lib/i18n';
import { dayLabel, fullDay } from '../../lib/i18n/dates';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  try { UIManager.setLayoutAnimationEnabledExperimental(true); } catch(e){}
}

const JS_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// Strength Score — implementation lives in `lib/habitScore.ts` so the
// Challenges-tab unlock can read it without dragging this whole file in.

// --- UI COMPONENTS ---
const CustomConfirmModal = ({ visible, title, message, destructiveLabel = tr('Delete'), onCancel, onConfirm, theme }: any) => (
  <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
    <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', alignItems: 'center', padding: 24 }}>
      <View style={{ backgroundColor: theme.surface, width: '100%', maxWidth: 340, borderRadius: 24, padding: 24, borderWidth: 1, borderColor: theme.border }}>
        <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: hexToRgba(theme.danger, 0.15), justifyContent: 'center', alignItems: 'center', marginBottom: 16 }}>
          <Feather name="alert-triangle" size={24} color={theme.danger} />
        </View>
        <Text style={{ color: theme.textMain, fontSize: 20, fontWeight: '900', marginBottom: 8 }}>{title}</Text>
        <Text style={{ color: theme.textSub, fontSize: 14, lineHeight: 22, marginBottom: 24 }}>{message}</Text>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <TouchableOpacity onPress={onCancel} style={{ flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: 'center', backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border }}>
            <Text style={{ color: theme.textMain, fontWeight: '800', fontSize: 14 }}>{tr('Cancel')}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={onConfirm} style={{ flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: 'center', backgroundColor: theme.danger }}>
            <Text style={{ color: '#FFF', fontWeight: '900', fontSize: 14 }}>{destructiveLabel}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  </Modal>
);

const habitsIn = (habits: Habit[], block: TimeBlock) => habits.filter(h => h.status === 'active' && h.timeBlock === block);

// Keeps the intent being typed above the keyboard.
const KeyboardList = React.forwardRef<ScrollView, ScrollViewProps>(function KeyboardList(props, ref) {
  return <KeyboardAwareScrollView {...props} ref={ref} bottomOffset={24} />;
});

// ─── MAIN ENGINE ───
export default function HabitsScreen() {
  const insets = useSafeAreaInsets();
  // Room for the title, "Back to today" and three icons on one line.
  const narrow = useWindowDimensions().width < 400;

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
  const [noteModal, setNoteModal] = useState<{ habitId: string; dateStr: string; text: string } | null>(null);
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

  // Notification permission verification on tab focus
  const [notifCompromised, setNotifCompromised] = useState(false);

  // Focus-triggered whispers — each key fires exactly ONCE, ever. No per-session repetition.
  useFocusEffect(useCallback(() => {
    const todayStr = getFormatDateStr();
    const activeHabits = habits.filter(h => h.status === 'active');
    if (activeHabits.length === 0) return;
    const tryFire = (key: string, line: string, delay = 1500) => whisperOnce(key, line, delay);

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
  }, [habits]));

  // Checked when the tab opens, when the app comes back (from the phone's settings) and after an
  // edit of a reminder; a tick changes none of them.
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

  // --- DATA PREP ---
  const selectedJsDayName = JS_DAYS[dayToDate(selectedDateStr).getDay()];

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

  const scheduledHabits = useMemo(() => habits.filter((h: Habit) => {
    if (h.status !== 'active') return false;
    // A habit only exists from its creation day forward — a freshly-made habit
    // shouldn't appear on past dates in the window (mirrors the createdAt guard
    // in wasDayConquered). Future dates are fine.
    if (getFormatDateStr(new Date(h.createdAt)) > selectedDateStr) return false;
    if (h.scheduleType === 'interval') {
       if (!h.startDate) return false;
       const diff = diffInDays(h.startDate, selectedDateStr); return diff >= 0 && diff % (h.intervalDays || 1) === 0;
    }
    return h.frequency.length === 0 || h.frequency.includes(selectedJsDayName);
  }), [habits, selectedDateStr, selectedJsDayName]);

  // Compute streak + status once here so renderFlashListItem doesn't recompute per render
  const flashListData = useMemo(() => {
    const data: any[] = [];
    const strengthDay = scoreDay(selectedDateStr, todayStr);
    const chains = chainPlaces(scheduledHabits, selectedDateStr);
    TIME_BLOCKS.forEach(block => {
      const blockHabits = keepChains(scheduledHabits.filter((h: Habit) => h.timeBlock === block.id));
      if (blockHabits.length > 0) {
        const completed = blockHabits.filter((h: Habit) => {
          const todayCount = h.history.filter((d: string) => d === selectedDateStr).length;
          return h.skippedDays?.includes(selectedDateStr) || h.restDays?.includes(selectedDateStr) || todayCount >= h.targetCount;
        }).length;
        
        const blockStrength = calculateGlobalStrength(blockHabits, strengthDay);
        data.push({ type: 'header', id: `header-${block.id}`, block, total: blockHabits.length, completed, blockStrength, canReorder: habitsIn(habits, block.id).length > 1 });

        blockHabits.forEach((h: Habit, i) => {
          // Pre-compute all derived values here — renderFlashListItem just reads them
          const todayCount = h.history.filter((d: string) => d === selectedDateStr).length;
          let currentStatus = 'pending';
          if (h.skippedDays?.includes(selectedDateStr)) currentStatus = 'skipped';
          else if (h.restDays?.includes(selectedDateStr)) currentStatus = 'rest';
          else if (todayCount >= h.targetCount) currentStatus = 'done';
          const currentStreak = calculateStreak(h, todayStr);
          const strengthScore = calculateStrengthScore(h, strengthDay);

          const place = chains.get(h.id);
          data.push({
            type: 'habit', id: h.id, habit: h, todayCount, currentStatus, currentStreak, strengthScore,
            chain: place && ratio(place.pos, place.total),
            isNext: !!place?.isNext && selectedDateStr === todayStr,
            joinsNext: !!place && blockHabits[i + 1]?.chainId === h.chainId,
          });
        });
      }
    });

    if (data.length === 0) data.push({ type: 'empty', id: 'empty', noHabits: !habits.some(h => h.status === 'active') });
    return data;
  }, [habits, scheduledHabits, selectedDateStr, todayStr]);

  // ─── THE ECLIPSE LOGIC ───
  const eclipseFiredForDate = useRef<string | null>(null);

  // isAllDone derived from already-memoized scheduledHabits
  const isAllDone = useMemo(() => {
    // Eclipse only fires for TODAY — not past, not future
    if (selectedDateStr !== todayStr) return false;
    return scheduledHabits.length > 0 && scheduledHabits.every((h: Habit) => {
      const todayCount = h.history.filter((d: string) => d === selectedDateStr).length;
      return h.skippedDays?.includes(selectedDateStr) || h.restDays?.includes(selectedDateStr) || todayCount >= h.targetCount;
    });
  }, [scheduledHabits, selectedDateStr, todayStr]);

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
        const sorted = [...h.history].sort().reverse();
        const lastDone = sorted[0];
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
    setNoteModal({ habitId, dateStr, text: habit?.completionNotes?.[dateStr] || '' });
  }, [handleLocked]);

  const saveCompletionNote = useCallback(() => {
    if (!noteModal) return;
    setHabitCompletionNote(noteModal.habitId, noteModal.dateStr, noteModal.text);
    setNoteModal(null);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }, [noteModal, setHabitCompletionNote]);

  const renderFlashListItem = useCallback(({ item }: any) => {
    if (item.type === 'empty') {
      if (item.noHabits) return <EmptyState scene="sprout" title={tr('No habits yet.')} body={tr('Start with one small enough to do on a bad day.')} theme={theme} action={{ label: tr('Pick a ready-made one'), onPress: () => openEditor(undefined, true) }} />;
      const emptyLines = [
        tr('Nothing scheduled. The day is an open field.'),
        tr('No habits today. Rest is part of the system.'),
        tr('Blank slate. What you do next is up to you.'),
        tr('The schedule is clear. Use it wisely.'),
        tr("No demands today. That's rare."),
        tr('Empty day. Not every day needs a mission.'),
        tr("Nothing here. Sometimes that's the point."),
      ];
      const msg = emptyLines[new Date().getDay() % emptyLines.length];
      return <EmptyState scene="field" title={msg} theme={theme} />;
    }
    if (item.type === 'header') {
      const isBlockDone = item.completed === item.total;
      const accentColor = isBlockDone ? theme.success : theme.textSub;
      return (
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14, marginTop: 20, paddingHorizontal: 4, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Feather name={item.block.icon as any} size={13} color={accentColor} style={{ opacity: 0.7 }} />
            <Text style={{ color: accentColor, fontSize: 11, fontWeight: '800', letterSpacing: 1.5, textTransform: 'uppercase', opacity: 0.7 }}>{item.block.label}</Text>
          </View>
          <View style={{ flex: 1, height: 1, backgroundColor: theme.border }} />
          <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '800', opacity: 0.5 }}>{percentText(item.blockStrength)}</Text>
          <View style={{ width: 1, height: 10, backgroundColor: theme.border, marginHorizontal: 4 }} />
          <Text style={{ color: accentColor, fontSize: 11, fontWeight: '900', opacity: 0.6 }}>{ratio(item.completed, item.total)}</Text>
          {item.canReorder && <View style={{ marginLeft: 4 }}><ReorderButton theme={theme} onPress={() => setReorderBlock(item.block.id)} /></View>}
        </View>
      );
    }

    // All values pre-computed in flashListData memo — zero work here
    return (
      <HabitCard
        habit={item.habit}
        selectedDateStr={selectedDateStr}
        todayCount={item.todayCount}
        currentStatus={item.currentStatus}
        currentStreak={item.currentStreak}
        // Strength % chip is gated by passing 0 when locked — the card
        // already hides the chip at 0, so no extra prop needed.
        strengthScore={strengthScoreUnlocked ? item.strengthScore : 0}
        chain={item.chain}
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
  }, [selectedDateStr, theme, handleHabitAction, handleOpenDetail, handleLocked, handleNotePress, strengthScoreUnlocked, completionNotesUnlocked, openEditor]);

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
  // Leaving the tab puts the strip back on the chosen day, so that is what you return to.
  const selectedRef = useRef(selectedDateStr);
  useEffect(() => { selectedRef.current = selectedDateStr; }, [selectedDateStr]);
  // A day chosen ahead that has become today moves on with the date like any other today.
  useEffect(() => { if (selectedDateStr === todayStr) viewingTodayRef.current = true; }, [selectedDateStr, todayStr]);
  useFocusEffect(useCallback(() => () => strip.current?.show(selectedRef.current, false), []));

  // A new intent pushes the field it was typed in down: the list moves along with it.
  const listRef = useRef<FlashListRef<any>>(null);
  const followComposer = useCallback((by: number) => {
    const list = listRef.current;
    if (list && Keyboard.isVisible()) list.scrollToOffset({ offset: list.getAbsoluteLastScrollOffset() + by, animated: true });
  }, []);

  // ── Circles: the other half of the tab ──
  const [space, setSpace] = useState<Space>('personal');
  const [startingCircle, setStartingCircle] = useState<StartMode | null>(null);
  const inCircles = space === 'circles';
  const invited = useInvite(s => s.code !== null);
  useEffect(() => { if (invited && hasCloud) setSpace('circles'); }, [invited]);
  const newCircle = () => { if (isSignedOut()) openProfile('profile'); else setStartingCircle('create'); };

  const tappedRows = useRef(flashListData);
  useEffect(() => { tappedRows.current = flashListData; }, [flashListData]);
  // A tapped reminder: today's list, moved to the habit, where it can be ticked. The Pact opens its sheet.
  useTappedItem('/habits', (item) => {
    closeEditor(); setDetailHabit(null); storageSheetRef.current?.dismiss();
    setSpace('personal');
    goToDay(getFormatDateStr());
    if (item === 'pact') { setPactOpen(true); return; }
    // Once the list for today is there.
    setTimeout(() => {
      const row = tappedRows.current.findIndex(r => r.type === 'habit' && r.habit?.id === item);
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
            <View style={{ paddingHorizontal: 24, paddingTop: 30, paddingBottom: 15, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Text style={{ fontSize: 36, fontWeight: '900', color: theme.textMain, letterSpacing: -1 }}>{tr('Habits.')}</Text>
                  {!inCircles && (selectedDateStr !== todayStr || !todayVisible) && (
                    <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)}>
                      <TouchableOpacity onPress={() => goToDay(todayStr)} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr('Back to today')} style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface }}>
                        <Text style={{ color: theme.textMain, fontSize: 11, fontWeight: '800' }}>{narrow ? tr('Today') : tr('Back to today')}</Text>
                      </TouchableOpacity>
                    </Animated.View>
                  )}
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 3 }}>
                  <TouchableOpacity
                    onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setJumpOpen(true); }}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 6 }}
                    accessibilityRole="button"
                    accessibilityHint={tr('Go to a day')}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
                  >
                    <Feather name="calendar" size={12} color={theme.textMain} />
                    <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '700' }}>{dayLabel(selectedDateStr, calendarType, { weekday: true })}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={toggleCalendar} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}>
                    <Text style={{ fontSize: 9, color: theme.textSub, opacity: 0.5, fontWeight: '900', letterSpacing: 0.5 }}>• {calendarType === 'shamsi' ? tr('SHAMSI') : tr('GREGORIAN')}</Text>
                  </TouchableOpacity>
                  {globalStrength !== null && strengthScoreUnlocked && (
                    <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowStrengthHistory(true); }} hitSlop={10} style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, backgroundColor: hexToRgba(strengthColor(globalStrength, theme, theme.success), 0.15) }}>
                      <Text style={{ fontSize: 10, fontWeight: '900', color: strengthColor(globalStrength, theme, theme.success) }}>{percentText(globalStrength)}</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
                {/* The profile, and the app's only way into the settings. */}
                <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); openProfile('profile'); }} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }} accessibilityRole="button" accessibilityLabel={tr('Profile and settings')}>
                  <Feather name="user" size={20} color={theme.textMain} />
                </TouchableOpacity>
                {/* Storage/archive — always available (ungated). Count is an absolute
                    superscript so a changing archived total never reflows the row. */}
                <TouchableOpacity onPress={openStorage} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}>
                  <View style={{ width: 20, height: 20, alignItems: 'center', justifyContent: 'center' }}>
                    <Feather name="archive" size={20} color={theme.textMain} />
                    {habits.filter(h => h.status === 'archived').length > 0 && (
                      <Text style={{ position: 'absolute', top: -7, right: -9, color: theme.textSub, fontSize: 10, fontWeight: '700', opacity: 0.5, fontVariant: ['tabular-nums'] }}>{num(habits.filter(h => h.status === 'archived').length)}</Text>
                    )}
                  </View>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => (inCircles ? newCircle() : openEditor())} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}>
                  <Feather name="plus-circle" size={22} color={theme.textMain} />
                </TouchableOpacity>
              </View>
            </View>

            {hasCloud && <SpaceSwitch value={space} onChange={setSpace} theme={theme} />}
            <View style={{ flex: 1 }}>
              <FlashList
                ref={listRef}
                renderScrollComponent={KeyboardList}
                data={flashListData}
                keyExtractor={(item) => item.id}
                renderItem={renderFlashListItem}
                // @ts-ignore
                estimatedItemSize={100}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120 }}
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
                    {reviewShown && (
                      <TouchableOpacity
                        onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setWeeklyReviewOpen(true); }}
                        activeOpacity={0.85}
                        accessibilityRole="button"
                        style={{ marginBottom: 16, borderRadius: 16, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: theme.surface, borderWidth: 1, borderColor: closedWeek ? theme.border : hexToRgba(theme.freeze, 0.35) }}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: '900', letterSpacing: -0.2 }}>{closedWeek ? tr('This week is closed') : tr('Close the week')}</Text>
                          <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', lineHeight: 18, marginTop: 3 }}>
                            {closedWeek ? tr('It is in Notes, under Weekly review. Tap to change it.')
                              : reviewCounts.strong + reviewCounts.ok + reviewCounts.rough ? tr('{strong} Strong · {ok} Steady · {rough} Off', reviewCounts) : tr('How was this week?')}
                          </Text>
                        </View>
                        {closedWeek?.stickers?.length ? <StickerRow ids={closedWeek.stickers.slice(0, 3)} size={38} /> : <Feather name={closedWeek ? 'check' : 'feather'} size={16} color={closedWeek ? theme.textSub : theme.freeze} />}
                      </TouchableOpacity>
                    )}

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
                        onPress={() => {
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                          if (pactQuestion) setPactQuestionOpen(true); else setPactOpen(true);
                        }}
                      />
                    )}
                  </>
                }
                ListFooterComponent={
                  // Day rating — the end-of-day check-in, rehomed from the
                  // Timeline. A footer so it reads as the day's closing bookend,
                  // after the habits. Today only (you rate the day you're in).
                  selectedDateStr === todayStr ? (
                    <View style={{ marginTop: 28 }}>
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

          <JumpToDay visible={jumpOpen} selected={selectedDateStr} today={todayStr} calendar={calendarType} theme={theme} onPick={goToDay} onClose={() => setJumpOpen(false)} />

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
              <CustomConfirmModal
                visible={!!deleteConfirmId}
                title={title}
                message={message}
                destructiveLabel={tr('Purge')} theme={theme}
                onCancel={() => setDeleteConfirmId(null)}
                onConfirm={() => {
                  detailPage.current?.leave();
                  deleteHabit(deleteConfirmId); closeEditor();
                  setDeleteConfirmId(null);
                }}
              />
            );
          })()}

          {/* RETIRE MODAL — honor a finished habit. "Keep" freezes its score as a
              trophy that can lift the grade but never lower it; "Vanish" drops it
              from both the Retired screen and the grade. */}
          {retireTarget && (
            <Modal visible transparent animationType="fade" onRequestClose={() => setRetireTarget(null)}>
              <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', alignItems: 'center', padding: 24 }}>
                <View style={{ backgroundColor: theme.surface, width: '100%', maxWidth: 360, borderRadius: 24, padding: 24, borderWidth: 1, borderColor: theme.border }}>
                  <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: hexToRgba(retireTarget.color, 0.15), justifyContent: 'center', alignItems: 'center', marginBottom: 16 }}>
                    <Feather name="award" size={24} color={retireTarget.color} />
                  </View>
                  <Text style={{ color: theme.textMain, fontSize: 20, fontWeight: '900', marginBottom: 8 }}>{tr('Retire this habit?')}</Text>
                  <Text style={{ color: theme.textSub, fontSize: 14, lineHeight: 22, marginBottom: 22 }}>{tr('It leaves your active list, but the strength it earned stays in your grade — that effort happened. Keep it as a trophy, or set it down quietly.')}</Text>
                  <TouchableOpacity
                    onPress={() => { const id = retireTarget.id; setRetireTarget(null); detailPage.current?.leave(); retireHabit(id, true, getFormatDateStr()); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); }}
                    style={{ paddingVertical: 14, borderRadius: 12, alignItems: 'center', backgroundColor: retireTarget.color, marginBottom: 10 }}
                  >
                    <Text style={{ color: '#FFF', fontWeight: '900', fontSize: 14 }}>{tr('Keep as a trophy')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => { const id = retireTarget.id; setRetireTarget(null); detailPage.current?.leave(); retireHabit(id, false, getFormatDateStr()); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); }}
                    style={{ paddingVertical: 14, borderRadius: 12, alignItems: 'center', backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border, marginBottom: 10 }}
                  >
                    <Text style={{ color: theme.textMain, fontWeight: '800', fontSize: 14 }}>{tr('Vanish it')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => setRetireTarget(null)} style={{ paddingVertical: 10, alignItems: 'center' }}>
                    <Text style={{ color: theme.textSub, fontWeight: '700', fontSize: 13 }}>{tr('Cancel')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </Modal>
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

          {/* ── NOTE DELETE CONFIRMATION ── */}
          <Modal visible={!!noteDeleteTarget} transparent animationType="fade" onRequestClose={() => setNoteDeleteTarget(null)}>
            <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'center', alignItems: 'center', padding: 24 }}>
              <View style={{ backgroundColor: theme.surface, width: '100%', maxWidth: 340, borderRadius: 24, padding: 24, borderWidth: 1, borderColor: theme.border }}>
                <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: hexToRgba(theme.danger, 0.15), justifyContent: 'center', alignItems: 'center', marginBottom: 16 }}>
                  <Feather name="alert-triangle" size={24} color={theme.danger} />
                </View>
                <Text style={{ color: theme.textMain, fontSize: 20, fontWeight: '900', marginBottom: 8 }}>{tr('Delete Note')}</Text>
                <Text style={{ color: theme.textSub, fontSize: 14, lineHeight: 22, marginBottom: 24 }}>{tr('Remove this completion note? This cannot be undone.')}</Text>
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  <TouchableOpacity onPress={() => setNoteDeleteTarget(null)} style={{ flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: 'center', backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border }}>
                    <Text style={{ color: theme.textMain, fontWeight: '800', fontSize: 14 }}>{tr('Cancel')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => {
                    if (noteDeleteTarget) {
                      setHabitCompletionNote(noteDeleteTarget.habitId, noteDeleteTarget.dateStr, '');
                      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                    }
                    setNoteDeleteTarget(null);
                  }} style={{ flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: 'center', backgroundColor: theme.danger }}>
                    <Text style={{ color: '#FFF', fontWeight: '900', fontSize: 14 }}>{tr('Delete')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Modal>

          {/* ── COMPLETION NOTE MODAL ── */}
          <Modal visible={!!noteModal} transparent animationType="fade" onRequestClose={() => setNoteModal(null)}>
            <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: 24 }} onPress={() => setNoteModal(null)}>
              <Pressable onPress={() => {}} style={{ backgroundColor: theme.surface, borderRadius: 24, padding: 24, borderWidth: 1, borderColor: theme.border }}>
                <Text style={{ color: theme.textMain, fontSize: 18, fontWeight: '900', marginBottom: 4 }}>{tr('Completion Note')}</Text>
                <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', marginBottom: 16 }}>{noteModal ? fullDay(noteModal.dateStr, calendarType) : ''}</Text>
                <View style={{ backgroundColor: theme.bg, borderRadius: 14, borderWidth: 1, borderColor: theme.border, padding: 16, minHeight: 100, marginBottom: 20 }}>
                  <TextInput
                    value={noteModal?.text || ''}
                    onChangeText={(t) => setNoteModal(prev => prev ? { ...prev, text: t } : null)}
                    placeholder={tr('How did it go?')}
                    placeholderTextColor={theme.textSub + '80'}
                    style={[{ color: theme.textMain, fontSize: 15, fontWeight: '500', lineHeight: 24, textAlignVertical: 'top', textAlign: (noteModal?.text && /[\u0600-\u06FF]/.test(noteModal.text)) ? 'right' : 'auto' }, persianSafeInputStyle]}
                    multiline
                    maxLength={200}
                    autoFocus
                  />
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 12 }}>
                  <Pressable onPress={() => setNoteModal(null)} style={{ paddingHorizontal: 20, paddingVertical: 12, borderRadius: 100 }}>
                    <Text style={{ color: theme.textSub, fontWeight: '800', fontSize: 14 }}>{tr('Cancel')}</Text>
                  </Pressable>
                  <Pressable onPress={saveCompletionNote} style={{ paddingHorizontal: 20, paddingVertical: 12, borderRadius: 100, backgroundColor: theme.textMain }}>
                    <Text style={{ color: theme.bg, fontWeight: '900', fontSize: 14 }}>{tr('Save')}</Text>
                  </Pressable>
                </View>
              </Pressable>
            </Pressable>
          </Modal>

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
