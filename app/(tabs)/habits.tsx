import React, { useState, useCallback, useRef, useMemo, useEffect } from 'react';
import { StyleSheet, View, TouchableOpacity, ScrollView, Platform, UIManager, Pressable, Keyboard, Dimensions, useWindowDimensions, Modal, BackHandler, AppState, type ScrollViewProps } from 'react-native';
import { Text, TextInput } from '../../lib/typography';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { IntentPanel } from '../../components/IntentPanel';
import { DayRatingCheckIn } from '../../components/DayRatingCheckIn';
import { getTheme, hexToRgba, strengthColor } from '../../lib/timelineTheme';
import { DateStrip, type DateStripHandle } from '../../components/habits/DateStrip';
import { HabitCard } from '../../components/habits/HabitCard';
import { JumpToDay } from '../../components/habits/JumpToDay';
import { StrengthHistory } from '../../components/habits/StrengthHistory';
import { PactCard } from '../../components/habits/PactCard';
import { PactSheet } from '../../components/habits/PactSheet';
import { ChainSection, HabitChainSheet } from '../../components/habits/HabitChainSheet';
import { HabitTemplates } from '../../components/habits/HabitTemplates';
import { StickerRow } from '../../components/habits/ReviewHeader';
import { WeeklyReview } from '../../components/habits/WeeklyReview';
import { dayToDate, diffInDays, getFormatDateStr, isEditableDay } from '../../lib/days';
import { getPactQuestion, getPactStatus } from '../../lib/pactRules';
import { chainPlaces, keepChains } from '../../lib/habitChains';
import { habitFromTemplate, type HabitTemplate } from '../../lib/habitTemplates';
import { scheduleText } from '../../lib/habitText';
import { playSfx } from '../../lib/sounds';
import { DeadlineCheck } from '../../components/DeadlineCheck';
import { ReorderButton, ReorderSheet } from '../../components/ReorderSheet';
import { countRatings, getWeeklyReviewWindow, type ReviewDraft } from '../../lib/weeklyReview';
import { dirIcon, textAlignFor } from '../../lib/rtl';
import { SettingsSheet } from '../../components/SettingsSheet';
import notifee from '@notifee/react-native';
import * as Haptics from 'expo-haptics';
import { BlurView } from 'expo-blur';
import { Feather } from '@expo/vector-icons';
import { GestureHandlerRootView, ScrollView as GHScrollView } from 'react-native-gesture-handler';
import Animated, { FadeInDown, FadeIn, FadeOut, Easing, useAnimatedStyle, useSharedValue, interpolate, Extrapolation } from 'react-native-reanimated';

import { useFocusEffect } from 'expo-router';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useShallow } from 'zustand/react/shallow';
import { BottomSheetModal, BottomSheetModalProvider, BottomSheetBackdrop, BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { KeyboardAvoidingView, KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { PALETTE, DEFAULT_COLOR } from '../../lib/palette';
import { readTime } from '../../lib/clockTime';
import { habitRemindersBroken, notificationsAllowed } from '../../lib/reminders';
import { EmptyState } from '../../components/EmptyState';
import { ColorPicker } from '../../components/ColorPicker';
import { useAppStore, Habit, HabitStatus, TimeBlock } from '../../store/useAppStore';
import { MAX_EXTRA, calculateGlobalStrength, calculateStreak, calculateStrength, calculateStrengthScore, scoreDay } from '../../lib/habitScore';
import { FEATURE_IDS, useIsUnlocked, useIsNew } from '../../lib/unlocks';
import { Eclipse_Horizon } from '../../components/DayConqueredVariations';
import { LIST_SEPARATOR, num, percentText, ratio, toLatinDigits, tr } from '../../lib/i18n';
import { GREGORIAN_MONTHS_SHORT, SHAMSI_MONTHS_SHORT, WEEKDAYS_SHORT, dayLabel, dayMonth } from '../../lib/i18n/dates';

const SCREEN_HEIGHT = Dimensions.get('window').height;

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  try { UIManager.setLayoutAnimationEnabledExperimental(true); } catch(e){}
}

// Color palettes now live in lib/palette.ts (single source of truth).
// Ordered by expected usage frequency — most-used habits first
const ICONS: (keyof typeof Feather.glyphMap)[] = [
  // tier 1 — the usual suspects (water, exercise, read, sleep, morning)
  'droplet',      // water
  'activity',     // exercise / run
  'book-open',    // read
  'sun',          // morning / wake
  'moon',         // sleep / night
  'heart',        // health
  'coffee',       // morning routine
  'zap',          // energy / workout

  // tier 2 — common but less universal
  'edit-3',       // journal / write
  'wind',         // meditate / breath
  'code',         // study / work
  'clock',        // timer / focus
  'target',       // goal / aim
  'check-circle', // generic "done"
  'star',         // priority
  'feather',      // gentle writing

  // tier 3 — specialized
  'music',        // practice instrument
  'headphones',   // listen / podcast
  'cpu',          // deep work / tech
  'terminal',     // code / build
  'briefcase',    // work
  'calendar',     // plan / schedule
  'eye',          // review / observe
  'camera',       // photo / art

  // tier 4 — thematic, rare
  'crosshair',    // focus / aim
  'anchor',       // grounding
  'sunrise',      // early
  'sunset',       // evening routine
  'compass',      // direction
  'map-pin',      // place-based
  'tool',         // maintenance
  'user',         // self-care
  'award',        // achievement
  'flag',         // milestone
  'shield',       // discipline
];

const TIME_BLOCKS = [
  { id: 'morning', label: tr('Morning'), icon: 'sunrise', time: tr('Wake - 12 PM') },
  { id: 'afternoon', label: tr('Afternoon'), icon: 'sun', time: tr('12 PM - 5 PM') },
  { id: 'evening', label: tr('Evening'), icon: 'moon', time: tr('5 PM - Sleep') },
  { id: 'anytime', label: tr('Anytime'), icon: 'clock', time: tr('Floating Habit') },
] as const;

/** Filled in when a reminder is turned on: without a time it would never ring. */
const USUAL_TIME: Record<TimeBlock, string> = { morning: '08:30', afternoon: '14:00', evening: '20:00', anytime: '10:00' };

const JS_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const UI_DAYS = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

// --- CALENDAR & MATH HELPERS ---
// Android-only: disable font padding so deep descenders (ر / ز / ژ) don't bump the TextInput's measured height.
// Ignored on iOS. Apply to every TextInput that can receive Persian/Arabic input.
const persianSafeInputStyle = { includeFontPadding: false as const };

function getShamsiDateParts(date: Date) {
  const j_days_in_month = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, 30, 29];
  let gy = date.getFullYear() - 1600; let gm = date.getMonth(); let gd = date.getDate() - 1;
  let g_day_no = 365 * gy + Math.floor((gy + 3) / 4) - Math.floor((gy + 99) / 100) + Math.floor((gy + 399) / 400);
  for (let i = 0; i < gm; ++i) g_day_no += [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][i];
  if (gm > 1 && ((gy % 4 === 0 && gy % 100 !== 0) || (gy % 400 === 0))) g_day_no++;
  g_day_no += gd; let j_day_no = g_day_no - 79; let j_np = Math.floor(j_day_no / 12053); j_day_no %= 12053;
  let jy = 979 + 33 * j_np + 4 * Math.floor(j_day_no / 1461); j_day_no %= 1461;
  if (j_day_no >= 366) { jy += Math.floor((j_day_no - 1) / 365); j_day_no = (j_day_no - 1) % 365; }
  let i = 0; for (i; i < 11 && j_day_no >= j_days_in_month[i]; ++i) j_day_no -= j_days_in_month[i];
  return { year: jy, month: i + 1, day: j_day_no + 1 };
}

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

// Longest consecutive-day run in a habit's completion history — the "best streak"
// stat shown on storage trophy medallions.
function longestRun(dates: string[] = []): number {
  if (!dates.length) return 0;
  const set = [...new Set(dates)].sort();
  let best = 1, run = 1;
  for (let i = 1; i < set.length; i++) {
    const diff = Math.round((new Date(set[i]).getTime() - new Date(set[i - 1]).getTime()) / 86400000);
    run = diff === 1 ? run + 1 : 1;
    if (run > best) best = run;
  }
  return best;
}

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
    addOrUpdateHabit, deleteHabit, reorderHabits, retireHabit, unretireHabit, updateHabitStatus, toggleHabitAction, tickHabit,
    setHabitCompletionNote, markWhisperSeen,
    lastDayConqueredCelebrated, setLastDayConqueredCelebrated,
    weeklyReflections, pact, setPact,
  } = useAppStore(useShallow(s => ({
    // Named one by one: the whole store would draw this screen again for every change in any tab.
    habits: s.habits, isDarkMode: s.isDarkMode, themeMode: s.themeMode, calendarType: s.calendarType, toggleCalendar: s.toggleCalendar,
    addOrUpdateHabit: s.addOrUpdateHabit, deleteHabit: s.deleteHabit, reorderHabits: s.reorderHabits, retireHabit: s.retireHabit,
    unretireHabit: s.unretireHabit, updateHabitStatus: s.updateHabitStatus, toggleHabitAction: s.toggleHabitAction, tickHabit: s.tickHabit,
    setHabitCompletionNote: s.setHabitCompletionNote, markWhisperSeen: s.markWhisperSeen,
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
  const markDotSeen = useAppStore(s => s.markDotSeen);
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
  // Global settings sheet (rehomed from the Timeline — the surface that
  // survives the cut; holds end-of-week, weekly reflection, and backup).
  const [showSettings, setShowSettings] = useState(false);
  // The weekly review page, and what was left in it unsaved.
  const [weeklyReviewOpen, setWeeklyReviewOpen] = useState(false);
  const [reviewDraft, setReviewDraft] = useState<{ anchor: string; draft: ReviewDraft } | null>(null);
  // Which retired card has revealed its hidden "bring back" button (via a long
  // ~2s hold — deliberately not discoverable by accident).
  const [bringBackId, setBringBackId] = useState<string | null>(null);
  const [returnToDetail, setReturnToDetail] = useState<string | null>(null);

  // ── Whisper system (must be declared early — used by effects below) ──
  const [whisperText, setWhisperText] = useState<string | null>(null);

  const lastWhisperRef = useRef(0);
  const showWhisper = useCallback((text: string) => {
    if (Date.now() - lastWhisperRef.current < 10000) return;
    lastWhisperRef.current = Date.now();
    setWhisperText(text);
    setTimeout(() => setWhisperText(null), 4000);
  }, []);
  const [storageTab, setStorageTab] = useState<'trophies' | 'active' | 'paused'>('trophies');

  const [habitModalVisible, setHabitModalVisible] = useState(false);
  // A new habit: a ready-made one, or written by hand.
  const [showTemplates, setShowTemplates] = useState(false);
  const storageSheetRef = useRef<BottomSheetModal>(null);
  // Close the storage when leaving this tab — a sheet shouldn't linger open across
  // a tab switch. useFocusEffect's cleanup runs on blur.
  useFocusEffect(useCallback(() => () => storageSheetRef.current?.dismiss(), []));
  const snapPoints = useMemo(() => ['100%'], []);
  const [storageIndex, setStorageIndex] = useState(-1);

  // Safe Android Back Handler
  useEffect(() => {
    const backAction = () => {
      if (showSettings) { setShowSettings(false); return true; }
      if (habitModalVisible) { setHabitModalVisible(false); return true; }
      if (storageIndex >= 0) { storageSheetRef.current?.dismiss(); return true; }
      if (detailHabit) { setDetailHabit(null); return true; }
      return false;
    };
    const backHandler = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => backHandler.remove();
  }, [habitModalVisible, storageIndex, detailHabit, showSettings]);

  const renderBackdrop = useCallback(
    (props: any) => <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} opacity={0.6} />,
    []
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newTargetCount, setNewTargetCount] = useState('1');
  const [newUnit, setNewUnit] = useState('');
  const [newTimeBlock, setNewTimeBlock] = useState<TimeBlock>('morning');
  const [newColor, setNewColor] = useState(DEFAULT_COLOR);
  const [newIcon, setNewIcon] = useState<keyof typeof Feather.glyphMap>('activity');
  const [newScheduleType, setNewScheduleType] = useState<'days' | 'interval'>('days');
  const [newFrequency, setNewFrequency] = useState<string[]>(UI_DAYS);
  const [newIntervalDays, setNewIntervalDays] = useState('2');
  const [newStartDate, setNewStartDate] = useState(getFormatDateStr());
  const [newHasReminder, setNewHasReminder] = useState(false);
  const [newReminderTime, setNewReminderTime] = useState('');

  // Screen theme = the shared 3-mode palette (light / graphite dark / navy blue).
  const theme = useMemo(() => getTheme(themeMode), [themeMode]);

  // Same palette, passed to the rehomed-from-Timeline components (IntentPanel /
  // DayRatingCheckIn / SettingsSheet) — kept as its own name for clarity.
  const tlTheme = useMemo(() => getTheme(themeMode), [themeMode]);

  // ── Weekly Review window ──────────────────────────────────────────────────
  // The "close the week" prompt lives in the tab content (not Settings) and is
  // only due during its 30h window (6pm on the end-of-week day → end of the next
  // day). Recomputed each render so it flips as the window opens/closes; the
  // submitted review saves into the Notes tab. weeklyReflections[anchor] records
  // the close; until the window ends it can still be opened and changed.
  const reviewWindow = getWeeklyReviewWindow(endOfWeekDay);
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
    const seen = useAppStore.getState().whispersSeen || {};

    const tryFire = (key: string, line: string, delay = 1500) => {
      if (seen[key]) return false;
      markWhisperSeen(key);
      setTimeout(() => showWhisper(line), delay);
      return true;
    };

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
  }, [habits, showWhisper, markWhisperSeen]));

  // Checked when the tab opens, when the app comes back (from the phone's settings) and after an edit.
  useFocusEffect(useCallback(() => {
    let left = false;
    const verify = () => { habitRemindersBroken().then(broken => { if (!left) setNotifCompromised(broken); }).catch(() => {}); };
    // After the edit's own reminders are in place.
    const timer = setTimeout(verify, 1500);
    const app = AppState.addEventListener('change', (state) => { if (state === 'active') verify(); });
    return () => { left = true; clearTimeout(timer); app.remove(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [habits]));

  const repairNotifications = useCallback(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      await notifee.requestPermission();
      // Refused twice, Android no longer asks: only its settings can turn them on.
      if (!await notificationsAllowed()) { await notifee.openNotificationSettings(); return; }
      setNotifCompromised(await habitRemindersBroken());
    } catch (e) { console.warn('Could not repair reminders', e); }
  }, []);

  const handleReminderTimeChange = useCallback((text: string) => {
    let cleaned = toLatinDigits(text).replace(/[^0-9]/g, '').slice(0, 4);
    if (cleaned.length >= 3) { cleaned = cleaned.slice(0, 2) + ':' + cleaned.slice(2); }
    setNewReminderTime(cleaned);
  }, []);

  const openSheet = useCallback((habit?: Habit, { templates = false, isNew = false } = {}) => {
    Keyboard.dismiss();
    setShowTemplates(templates);
    if (habit) {
      setEditingId(isNew ? null : habit.id); setNewTitle(habit.title); setNewDescription(habit.description || ''); setNewColor(habit.color); setNewIcon(habit.icon);
      setNewTargetCount(habit.targetCount.toString()); setNewUnit(habit.unit || ''); setNewTimeBlock(habit.timeBlock);
      setNewScheduleType(habit.scheduleType || 'days'); setNewFrequency(habit.frequency || []);
      setNewIntervalDays(habit.intervalDays?.toString() || '2'); setNewStartDate(habit.startDate || getFormatDateStr());
      setNewHasReminder(habit.hasReminder || false); setNewReminderTime(habit.reminderTime || '');
    } else {
      setEditingId(null); setNewTitle(''); setNewDescription(''); setNewTargetCount('1'); setNewUnit(''); setNewTimeBlock('morning');
      setNewScheduleType('days'); setNewFrequency(UI_DAYS); setNewIntervalDays('2'); setNewStartDate(getFormatDateStr());
      setNewHasReminder(false); setNewReminderTime('');
    }
    setHabitModalVisible(true);
  }, []);

  const closeSheet = useCallback(() => {
    Keyboard.dismiss();
    setHabitModalVisible(false);
  }, []);

  const openStorage = useCallback(() => {
    Keyboard.dismiss();
    storageSheetRef.current?.present();
  }, []);

  const closeStorage = useCallback(() => {
    storageSheetRef.current?.dismiss();
  }, []);

  /** What follows a habit that was just made, by hand or from a template. */
  const welcomeHabit = useCallback(() => {
    const store = useAppStore.getState();
    // Monotonic unlock counter (PACT + STORAGE at >=3).
    store.incrementTotalHabitsCreated();
    // First-habit whisper, once ever.
    if (store.habits.length <= 1 && !store.whispersSeen?.first_habit) {
      markWhisperSeen('first_habit');
      setTimeout(() => showWhisper(tr("One habit. That's how everything starts.")), 800);
    }
  }, [markWhisperSeen, showWhisper]);

  const addTemplate = useCallback((template: HabitTemplate) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    addOrUpdateHabit(habitFromTemplate(template, `${Date.now()}_${template.id}`, getFormatDateStr(), Date.now()));
    welcomeHabit();
  }, [addOrUpdateHabit, welcomeHabit]);

  const saveHabit = useCallback(() => {
    if (!newTitle.trim()) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    // Always read the current snapshot from the store — avoids stale closure bug
    const existing = editingId ? useAppStore.getState().habits.find((h: Habit) => h.id === editingId) : null;
    const newHabit: Habit = {
      // addOrUpdateHabit replaces the whole record: whatever the editor doesn't show
      // (completion notes, pauses, its chain, the score before an edit) stays as it was.
      ...existing,
      id: editingId || Date.now().toString(),
      title: newTitle.trim(), color: newColor, icon: newIcon, timeBlock: newTimeBlock,
      description: newDescription.trim() || undefined,
      targetCount: Math.max(1, parseInt(newTargetCount) || 1),
      unit: newUnit.trim(),
      scheduleType: newScheduleType,
      frequency: newScheduleType === 'days' ? newFrequency : [],
      intervalDays: newScheduleType === 'interval' ? Math.max(1, parseInt(newIntervalDays) || 1) : undefined,
      startDate: newScheduleType === 'interval' ? newStartDate : undefined,
      hasReminder: newHasReminder && !!readTime(newReminderTime),
      reminderTime: newHasReminder ? readTime(newReminderTime) : '',
      history: existing?.history || [],
      restDays: existing?.restDays || [],
      skippedDays: existing?.skippedDays || [],
      createdAt: existing?.createdAt || Date.now(),
      status: 'active',
    };
    // Forward-freeze: if the schedule or target changed on an existing habit, the live
    // score would re-grade the whole past under the new rules. Snapshot the pre-edit
    // score as a baseline so the walk resumes from today's value forward.
    if (existing) {
      const freqKey = (f?: string[]) => [...(f ?? [])].sort().join(',');
      const scheduleOrTargetChanged =
        existing.scheduleType !== newHabit.scheduleType ||
        existing.targetCount !== newHabit.targetCount ||
        (existing.intervalDays ?? null) !== (newHabit.intervalDays ?? null) ||
        (existing.startDate ?? null) !== (newHabit.startDate ?? null) ||
        freqKey(existing.frequency) !== freqKey(newHabit.frequency);
      if (scheduleOrTargetChanged) {
        const today = getFormatDateStr();
        const { score, extra } = calculateStrength(existing, today);
        newHabit.scoreBaseline = { date: today, value: score, extra };
      }
    }
    addOrUpdateHabit(newHabit);
    if (!editingId) welcomeHabit();
    closeSheet();
  }, [
    newTitle, newDescription, newColor, newIcon, newTimeBlock, newTargetCount, newUnit,
    newScheduleType, newFrequency, newIntervalDays, newStartDate,
    newHasReminder, newReminderTime, editingId, addOrUpdateHabit, closeSheet, welcomeHabit,
  ]);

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

  const next14Days = useMemo(() => {
    const today = new Date();
    return Array.from({length: 14}).map((_, i) => { 
      const d = new Date(today); 
      d.setDate(today.getDate() + i); 
      return d; 
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [getFormatDateStr(new Date())]);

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

  // Memoized storage list
  const storageActive = useMemo(() => habits.filter((h: Habit) => h.status === 'active'), [habits]);
  const storageArchived = useMemo(() => habits.filter((h: Habit) => h.status === 'archived'), [habits]);

  // Retired habits kept as trophies (vanished ones are excluded — they still
  // count in the grade but the user chose not to memorialize them).
  const retiredHabits = useMemo(
    () => habits.filter((h: Habit) => h.status === 'retired' && !h.vanished),
    [habits]
  );

  // ─── THE ECLIPSE LOGIC ───
  const eclipseProgress = useSharedValue(0);
  const prevIsAllDone = useRef(false);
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
    prevIsAllDone.current = isAllDone;
  }, [isAllDone, habits, pact, selectedDateStr, lastDayConqueredCelebrated, setLastDayConqueredCelebrated]);

  const eclipseUiShift = useAnimatedStyle(() => ({
    opacity: interpolate(eclipseProgress.value, [0, 0.6], [1, 0], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(eclipseProgress.value, [0, 0.6], [1, 0.95], Extrapolation.CLAMP) }]
  }));

  const eclipseStamp = useAnimatedStyle(() => ({
    opacity: interpolate(eclipseProgress.value, [0.4, 1], [0, 1], Extrapolation.CLAMP),
    transform: [
      { scale: interpolate(eclipseProgress.value, [0.4, 1], [0.95, 1], Extrapolation.CLAMP) },
      { translateY: interpolate(eclipseProgress.value, [0.4, 1], [10, 0], Extrapolation.CLAMP) }
    ]
  }));

  // Wrapper for habit action that checks for recovery whisper
  const handleHabitAction = useCallback((id: string, action: string, dateStr: string) => {
    if (action === 'done') {
      const todayStr = getFormatDateStr();
      const h = useAppStore.getState().habits.find(hb => hb.id === id);
      if (h) {
        // Recovery whisper — fires exactly once ever (first time user returns after 3+ day gap)
        const sorted = [...h.history].sort().reverse();
        const lastDone = sorted[0];
        if (lastDone && diffInDays(lastDone, dateStr) >= 3) {
          const seen = useAppStore.getState().whispersSeen || {};
          if (!seen['recovery']) {
            markWhisperSeen('recovery');
            setTimeout(() => showWhisper(tr('You missed. You returned. The record continues.')), 1000);
          }
        }
        // Past-completion whisper — fires exactly once ever
        const gap = diffInDays(dateStr, todayStr);
        if (gap >= 1 && gap <= 3) {
          const seen = useAppStore.getState().whispersSeen || {};
          if (!seen['past_completion']) {
            markWhisperSeen('past_completion');
            setTimeout(() => showWhisper(tr('The past was rewritten. The system permits this.')), 1000);
          }
        }
      }
    }
    // A tick moves the linked intent and challenges forward (tickHabit). Skip, rest and
    // clear don't, and clearing a habit doesn't take a challenge back: that is its own −1.
    if (action === 'done') tickHabit(id, dateStr); else toggleHabitAction(id, action as any, dateStr);
  }, [tickHabit, toggleHabitAction, showWhisper, markWhisperSeen]);

  const handleOpenDetail = useCallback((habit: Habit) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const fresh = useAppStore.getState().habits.find(h => h.id === habit.id);
    setDetailHabit(fresh || habit);
  }, []);

  // Days ahead and days more than 3 back are look-only. Say why for the past; ahead, the buzz is enough.
  const handleLocked = useCallback((dateStr: string) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    if (dateStr < getFormatDateStr()) showWhisper(tr('Only the last 3 days can be changed.'));
  }, [showWhisper]);

  const handleNotePress = useCallback((habitId: string, dateStr: string) => {
    if (!isEditableDay(dateStr, getFormatDateStr())) { handleLocked(dateStr); return; }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const habit = useAppStore.getState().habits.find(h => h.id === habitId);
    setNoteModal({ habitId, dateStr, text: habit?.completionNotes?.[dateStr] || '' });
  }, [handleLocked]);

  const saveCompletionNote = useCallback(() => {
    if (!noteModal) return;
    setHabitCompletionNote(noteModal.habitId, noteModal.dateStr, noteModal.text);
    const savedHabitId = noteModal.habitId;
    setNoteModal(null);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    // If coming from detail view (returnToDetail set), reopen it with fresh data
    if (detailHabit?.id === savedHabitId) {
      setTimeout(() => {
        const fresh = useAppStore.getState().habits.find(h => h.id === savedHabitId);
        if (fresh) setDetailHabit({ ...fresh });
      }, 250);
    }
  }, [noteModal, setHabitCompletionNote, detailHabit]);

  const renderFlashListItem = useCallback(({ item }: any) => {
    if (item.type === 'empty') {
      if (item.noHabits) return <EmptyState scene="sprout" title={tr('No habits yet.')} body={tr('Start with one small enough to do on a bad day.')} theme={theme} action={{ label: tr('Pick a ready-made one'), onPress: () => openSheet(undefined, { templates: true }) }} />;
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
        onArchive={updateHabitStatus}
        // Completion-note button is gated by passing undefined when locked;
        // the card only renders the Note pressable when onNotePress exists.
        onNotePress={completionNotesUnlocked ? handleNotePress : undefined}
        notesUnlocked={completionNotesUnlocked}
      />
    );
  }, [selectedDateStr, theme, handleHabitAction, handleOpenDetail, handleLocked, updateHabitStatus, handleNotePress, strengthScoreUnlocked, completionNotesUnlocked, openSheet]);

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

  // Memoized frequency toggle
  const handleFrequencyToggle = useCallback((day: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setNewFrequency(prev => prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day]);
  }, []);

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

          {/* MAIN UI (WRAPPED IN ECLIPSE SHIFT) */}
          <Animated.View style={[{ flex: 1 }, eclipseUiShift]}>
            <View style={{ paddingHorizontal: 24, paddingTop: 30, paddingBottom: 15, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Text style={{ fontSize: 36, fontWeight: '900', color: theme.textMain, letterSpacing: -1 }}>{tr('Habits.')}</Text>
                  {(selectedDateStr !== todayStr || !todayVisible) && (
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
                    <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowStrengthHistory(true); }} hitSlop={10} style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, backgroundColor: hexToRgba(strengthColor(globalStrength, theme.isDark, theme.success), 0.15) }}>
                      <Text style={{ fontSize: 10, fontWeight: '900', color: strengthColor(globalStrength, theme.isDark, theme.success) }}>{percentText(globalStrength)}</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
                {/* Settings — rehomed from the Timeline (now the app's only Settings entry). */}
                <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowSettings(true); }} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}>
                  <Feather name="settings" size={20} color={theme.textMain} />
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
                <TouchableOpacity onPress={() => openSheet()} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}>
                  <Feather name="plus-circle" size={22} color={theme.textMain} />
                </TouchableOpacity>
              </View>
            </View>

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
                          <Text style={{ color: theme.danger, fontWeight: '800', fontSize: 13 }}>{tr('Notifications compromised')}</Text>
                          <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '600', marginTop: 2 }}>{tr('Tap to repair permissions and reschedule alerts.')}</Text>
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
                      theme={tlTheme}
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
                      <DayRatingCheckIn theme={tlTheme} isDarkMode={isDarkMode} todayStr={todayStr} />
                    </View>
                  ) : null
                }
              />
            </View>
          </Animated.View>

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

          {jumpOpen && (
            <JumpToDay selected={selectedDateStr} today={todayStr} calendar={calendarType} theme={theme} onPick={goToDay} onClose={() => setJumpOpen(false)} />
          )}

          {/* GLOBAL SETTINGS — rehomed from the Timeline. */}
          <SettingsSheet
            visible={showSettings}
            onClose={() => setShowSettings(false)}
            theme={tlTheme}
            insetsBottom={insets.bottom}
          />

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
                  deleteHabit(deleteConfirmId); closeSheet();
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
                    onPress={() => { const id = retireTarget.id; setRetireTarget(null); setDetailHabit(null); retireHabit(id, true, getFormatDateStr()); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); }}
                    style={{ paddingVertical: 14, borderRadius: 12, alignItems: 'center', backgroundColor: retireTarget.color, marginBottom: 10 }}
                  >
                    <Text style={{ color: '#FFF', fontWeight: '900', fontSize: 14 }}>{tr('Keep as a trophy')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => { const id = retireTarget.id; setRetireTarget(null); setDetailHabit(null); retireHabit(id, false, getFormatDateStr()); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); }}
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
          <Modal visible={showStrengthHistory} transparent animationType="fade" onRequestClose={() => setShowStrengthHistory(false)}>
            <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' }}>
              {/* Backdrop is a sibling BEHIND the sheet: tapping outside closes, but
                  taps on the sheet don't reach it — so the sheet can be a plain View
                  instead of a Pressable, which was swallowing the list's scroll. */}
              <Pressable style={StyleSheet.absoluteFill} onPress={() => setShowStrengthHistory(false)} />
              <View style={{ backgroundColor: theme.surface, borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingTop: 28, paddingBottom: 48, paddingHorizontal: 28, minHeight: '62%', maxHeight: '88%' }}>
                <StrengthHistory
                  habits={habits}
                  theme={theme}
                  ascending={strengthSortAsc}
                  onSort={() => setStrengthSortAsc(v => !v)}
                  onClose={() => setShowStrengthHistory(false)}
                />
              </View>
            </View>
          </Modal>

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
                      // Refresh detail view
                      const fresh = useAppStore.getState().habits.find(h => h.id === noteDeleteTarget.habitId);
                      if (fresh && detailHabit) setDetailHabit({ ...fresh });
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
                <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', marginBottom: 16 }}>{noteModal ? (() => {
                  const [y, m, d] = noteModal.dateStr.split('-').map(Number);
                  const date = new Date(y, m - 1, d);
                  if (calendarType === 'shamsi') { const p = getShamsiDateParts(date); return dayMonth(p.day, SHAMSI_MONTHS_SHORT[p.month - 1], p.year); }
                  return dayMonth(d, GREGORIAN_MONTHS_SHORT[m - 1], y);
                })() : ''}</Text>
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
          <BottomSheetModal ref={storageSheetRef} snapPoints={snapPoints} enableDynamicSizing={false} index={0} topInset={insets.top} onChange={setStorageIndex} backdropComponent={renderBackdrop} backgroundStyle={{ backgroundColor: theme.bg, borderRadius: 32 }} handleIndicatorStyle={{ backgroundColor: theme.border, width: 40, height: 5 }}>
            <View style={{ paddingHorizontal: 24, paddingTop: 10, paddingBottom: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontSize: 28, fontWeight: '900', color: theme.textMain, letterSpacing: -1 }}>{tr('Storage.')}</Text>
              <TouchableOpacity onPress={closeStorage} hitSlop={15}><Feather name="x" size={24} color={theme.textMain} /></TouchableOpacity>
            </View>
            {/* Segmented tabs — Trophies (retired, merged in here) / Active / Paused. */}
            <View style={{ flexDirection: 'row', gap: 6, paddingHorizontal: 24, marginBottom: 18 }}>
              {([['trophies', tr('Trophies'), retiredHabits.length], ['active', tr('Active'), storageActive.length], ['paused', tr('Paused'), storageArchived.length]] as const).map(([key, label, count]) => {
                const on = storageTab === key;
                return (
                  <TouchableOpacity key={key} onPress={() => { setStorageTab(key); setBringBackId(null); }} style={{ flex: 1, paddingVertical: 9, borderRadius: 12, alignItems: 'center', backgroundColor: on ? theme.textMain : theme.surface, borderWidth: 1, borderColor: on ? theme.textMain : theme.border }}>
                    <Text style={{ color: on ? theme.bg : theme.textSub, fontWeight: '800', fontSize: 13 }}>{label}</Text>
                    <Text style={{ color: on ? theme.bg : theme.textSub, fontSize: 10, fontWeight: '700', opacity: 0.7, marginTop: 1 }}>{num(count)}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <BottomSheetScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
              {/* TROPHIES — retired habits as medallions; long-press one to Bring back. */}
              {storageTab === 'trophies' && (
                retiredHabits.length === 0
                  ? <EmptyState scene="shelf" title={tr('The shelf is empty.')} body={tr('A habit you retire is kept here with the strength it earned.')} theme={theme} />
                  : <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                      {retiredHabits.map((h: Habit) => {
                        const totalDays = new Set(h.history).size;
                        const best = longestRun(h.history);
                        return (
                          <TouchableOpacity key={h.id} onLongPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); setBringBackId(bringBackId === h.id ? null : h.id); }} delayLongPress={400} activeOpacity={0.85} style={{ width: '47%', padding: 14, borderRadius: 16, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, alignItems: 'center' }}>
                            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: hexToRgba(h.color, 0.15), alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}><Feather name="award" size={25} color={h.color} /></View>
                            <Text numberOfLines={1} style={{ color: theme.textMain, fontSize: 13.5, fontWeight: '800', marginBottom: 8 }}>{h.title}</Text>
                            {bringBackId === h.id ? (
                              <TouchableOpacity onPress={() => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); unretireHabit(h.id, getFormatDateStr()); setBringBackId(null); }} style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 8, backgroundColor: theme.textMain }}>
                                <Text style={{ color: theme.bg, fontSize: 11, fontWeight: '900' }}>{tr('Bring back')}</Text>
                              </TouchableOpacity>
                            ) : (
                              <View style={{ flexDirection: 'row', gap: 12 }}>
                                <View style={{ alignItems: 'center' }}><Text style={{ color: h.color, fontSize: 15, fontWeight: '900' }}>{num(best)}</Text><Text style={{ color: theme.textSub, fontSize: 9, fontWeight: '700' }}>{tr('BEST')}</Text></View>
                                <View style={{ width: 1, backgroundColor: theme.border }} />
                                <View style={{ alignItems: 'center' }}><Text style={{ color: theme.textMain, fontSize: 15, fontWeight: '900' }}>{num(totalDays)}</Text><Text style={{ color: theme.textSub, fontSize: 9, fontWeight: '700' }}>{tr('DAYS')}</Text></View>
                              </View>
                            )}
                          </TouchableOpacity>
                        );
                      })}
                    </View>
              )}
              {/* ACTIVE — tap to edit, archive, or delete (only if never completed). */}
              {storageTab === 'active' && (
                storageActive.length === 0
                  ? <EmptyState scene="sprout" title={tr('No active habits.')} body={tr('Start with one small enough to do on a bad day.')} theme={theme} />
                  : storageActive.map((h: Habit) => (
                      <View key={h.id} style={{ backgroundColor: theme.surface, borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: theme.border, flexDirection: 'row', alignItems: 'center' }}>
                        <TouchableOpacity style={{ flex: 1 }} onPress={() => { closeStorage(); openSheet(h); }}>
                          <Text style={{ color: theme.textMain, fontSize: 16, fontWeight: '800' }}>{h.title}</Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                            <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', textTransform: 'capitalize' }}>{tr(h.timeBlock)}</Text>
                            <Feather name="edit-2" size={10} color={theme.textSub} />
                          </View>
                        </TouchableOpacity>
                        <View style={{ flexDirection: 'row', gap: 12 }}>
                          <TouchableOpacity onPress={() => updateHabitStatus(h.id, 'archived')} hitSlop={15} style={{ padding: 8, backgroundColor: theme.bg, borderRadius: 8 }}><Feather name="archive" size={18} color={theme.textSub} /></TouchableOpacity>
                          {h.history.length === 0 && <TouchableOpacity onPress={() => setDeleteConfirmId(h.id)} hitSlop={15} style={{ padding: 8, backgroundColor: theme.bg, borderRadius: 8 }}><Feather name="trash-2" size={18} color={theme.danger} /></TouchableOpacity>}
                        </View>
                      </View>
                    ))
              )}
              {/* PAUSED — archived; restore or delete (only if never completed). */}
              {storageTab === 'paused' && (
                storageArchived.length === 0
                  ? <EmptyState scene="bench" title={tr('Nothing is paused.')} body={tr('A paused habit waits here, and its strength waits with it.')} theme={theme} />
                  : storageArchived.map((h: Habit) => (
                      <View key={h.id} style={{ backgroundColor: theme.surface, borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: theme.border, flexDirection: 'row', alignItems: 'center' }}>
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: theme.textMain, fontSize: 16, fontWeight: '800' }}>{h.title}</Text>
                          <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', textTransform: 'capitalize', marginTop: 4 }}>{tr(h.timeBlock)}</Text>
                        </View>
                        <View style={{ flexDirection: 'row', gap: 12 }}>
                          <TouchableOpacity onPress={() => updateHabitStatus(h.id, 'active')} hitSlop={15} style={{ padding: 8, backgroundColor: theme.bg, borderRadius: 8 }}><Feather name="refresh-ccw" size={18} color={theme.success} /></TouchableOpacity>
                          {h.history.length === 0 && <TouchableOpacity onPress={() => setDeleteConfirmId(h.id)} hitSlop={15} style={{ padding: 8, backgroundColor: theme.bg, borderRadius: 8 }}><Feather name="trash-2" size={18} color={theme.danger} /></TouchableOpacity>}
                        </View>
                      </View>
                    ))
              )}
            </BottomSheetScrollView>
          </BottomSheetModal>

          {/* ── EDIT HABIT — pageSheet Modal (Persian-safe, stable layout, keyboard handled by KeyboardAvoidingView) ── */}
          <Modal
            visible={habitModalVisible}
            animationType="slide"
            presentationStyle="pageSheet"
            onRequestClose={() => {
              setHabitModalVisible(false);
              // Refresh detail view with latest habit data if it's open
              if (detailHabit) {
                const h = useAppStore.getState().habits.find(hb => hb.id === detailHabit.id);
                if (h) setDetailHabit({ ...h });
              }
            }}
            onDismiss={() => {
              if (detailHabit) {
                const h = useAppStore.getState().habits.find(hb => hb.id === detailHabit.id);
                if (h) setDetailHabit({ ...h });
              }
            }}
          >
            <View style={{ flex: 1, backgroundColor: theme.surface }}>
              <SafeAreaView style={{ flex: 1 }} edges={['top']}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: theme.border, backgroundColor: theme.bg }}>
                  {/* With ready-made ones there is nothing to cancel, only Done: the space stays. */}
                  <Pressable hitSlop={15} onPress={closeSheet} disabled={!editingId && showTemplates} style={{ opacity: !editingId && showTemplates ? 0 : 1 }}>
                    <Text style={{ color: theme.textSub, fontWeight: '800', fontSize: 16 }}>{tr('Cancel')}</Text>
                  </Pressable>
                  <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '900', letterSpacing: 2 }}>{editingId ? tr('EDIT HABIT') : tr('NEW HABIT')}</Text>
                  {/* Ready-made ones are saved by their own +. */}
                  <Pressable onPress={!editingId && showTemplates ? closeSheet : saveHabit} style={{ backgroundColor: theme.textMain, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 100 }}>
                    <Text style={{ color: theme.bg, fontWeight: '900', fontSize: 13 }}>{!editingId && showTemplates ? tr('Done') : tr('Commit')}</Text>
                  </Pressable>
                </View>
            <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: 16, paddingBottom: 60, paddingHorizontal: 24 }} keyboardShouldPersistTaps="handled">
              
              {!editingId && (
                <View style={{ flexDirection: 'row', backgroundColor: theme.bg, padding: 4, borderRadius: 12, borderWidth: 1, borderColor: theme.border, marginBottom: 20 }}>
                  {[false, true].map(ready => (
                    <Pressable key={String(ready)} onPress={() => { Haptics.selectionAsync(); Keyboard.dismiss(); setShowTemplates(ready); }} accessibilityRole="tab" accessibilityState={{ selected: showTemplates === ready }} style={{ flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 8, backgroundColor: showTemplates === ready ? theme.surface : 'transparent' }}>
                      <Text style={{ color: showTemplates === ready ? theme.textMain : theme.textSub, fontWeight: '800', fontSize: 13 }}>{ready ? tr('Ready-made') : tr('Your own')}</Text>
                    </Pressable>
                  ))}
                </View>
              )}

              {!editingId && showTemplates ? (
                <HabitTemplates habits={habits} theme={theme} onAdd={addTemplate} onEdit={t => openSheet(habitFromTemplate(t, '', getFormatDateStr(), Date.now()), { isNew: true })} />
              ) : (<>
              <TextInput style={[{ fontSize: 28, fontWeight: '900', marginBottom: 12, color: theme.textMain }, persianSafeInputStyle]} placeholder={tr("What's the habit?")} placeholderTextColor={theme.textSub} value={newTitle} onChangeText={setNewTitle} />

              <TextInput style={[{ fontSize: 15, fontWeight: '500', lineHeight: 22, marginBottom: 24, color: theme.textSub }, persianSafeInputStyle]} placeholder={tr('Why it matters (optional)')} placeholderTextColor={theme.textSub} value={newDescription} onChangeText={setNewDescription} multiline maxLength={200} />

              <View style={{flexDirection: 'row', gap: 15, marginBottom: 30}}>
                <View style={{flex: 1}}>
                  <Text style={{ fontSize: 11, fontWeight: '900', textTransform: 'uppercase', letterSpacing: 1, color: theme.textSub, marginBottom: 8 }}>{tr('Daily Target')}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: isDarkMode ? '#111' : '#F0F0F0', borderRadius: 14, paddingHorizontal: 8, paddingVertical: 4 }}>
                    <Pressable onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setNewTargetCount(prev => Math.max(1, parseInt(prev||'1') - 1).toString()); }} style={{ padding: 12 }}><Feather name="minus" size={20} color={theme.textMain} /></Pressable>
                    <TextInput style={{ flex: 1, color: theme.textMain, fontSize: 18, fontWeight: '800', textAlign: 'center' }} value={num(newTargetCount)} onChangeText={(val) => setNewTargetCount(toLatinDigits(val).replace(/[^0-9]/g, ''))} keyboardType="numeric" />
                    <Pressable onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setNewTargetCount(prev => (parseInt(prev||'1') + 1).toString()); }} style={{ padding: 12 }}><Feather name="plus" size={20} color={theme.textMain} /></Pressable>
                  </View>
                </View>
                <View style={{flex: 1}}>
                  <Text style={{ fontSize: 11, fontWeight: '900', textTransform: 'uppercase', letterSpacing: 1, color: theme.textSub, marginBottom: 8 }}>{tr('Unit')}</Text>
                  <TextInput style={[{ fontSize: 16, fontWeight: '700', paddingHorizontal: 16, borderRadius: 14, backgroundColor: isDarkMode ? '#111' : '#F0F0F0', color: theme.textMain, flex: 1, paddingVertical: 0 }, persianSafeInputStyle]} placeholder={tr('e.g. ml')} placeholderTextColor={theme.textSub} value={newUnit} onChangeText={setNewUnit} />
                </View>
              </View>

              <View style={{ marginBottom: 30 }}>
                <Text style={{ fontSize: 11, fontWeight: '900', textTransform: 'uppercase', letterSpacing: 1, color: theme.textSub, marginBottom: 12 }}>{tr('Time Block')}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                  {TIME_BLOCKS.map(block => {
                    const isSelected = newTimeBlock === block.id;
                    return (
                      <Pressable key={block.id} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setNewTimeBlock(block.id); }} style={{ width: '48%', padding: 16, borderRadius: 20, borderWidth: 1, backgroundColor: isSelected ? theme.textMain : theme.bg, borderColor: isSelected ? theme.textMain : theme.border }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}><Feather name={block.icon} size={22} color={isSelected ? theme.bg : theme.textSub} />{isSelected && <Feather name="check-circle" size={16} color={theme.bg} />}</View>
                        <Text style={{ color: isSelected ? theme.bg : theme.textMain, fontSize: 16, fontWeight: '800', marginTop: 12 }}>{block.label}</Text>
                      </Pressable>
                    )
                  })}
                </View>
              </View>

              <View style={{ marginBottom: 30 }}>
                <Text style={{ fontSize: 11, fontWeight: '900', textTransform: 'uppercase', letterSpacing: 1, color: theme.textSub, marginBottom: 12 }}>{tr('How Often?')}</Text>
                <View style={{ flexDirection: 'row', backgroundColor: theme.bg, padding: 4, borderRadius: 12, borderWidth: 1, borderColor: theme.border, marginBottom: 16 }}>
                  {(['days', 'interval'] as const).map(type => (
                    <Pressable key={type} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setNewScheduleType(type); }} style={{ flex: 1, paddingVertical: 10, alignItems: 'center', backgroundColor: newScheduleType === type ? theme.surface : 'transparent', borderRadius: 8 }}>
                      <Text style={{ color: newScheduleType === type ? theme.textMain : theme.textSub, fontWeight: '800', fontSize: 13, textTransform: 'capitalize' }}>{type === 'days' ? tr('Specific Days') : tr('Intervals')}</Text>
                    </Pressable>
                  ))}
                </View>
                
                <View>
                  {newScheduleType === 'days' ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
                      {UI_DAYS.map(day => {
                        const isSelected = newFrequency.includes(day);
                        return (
                          <Pressable key={day} onPress={() => handleFrequencyToggle(day)} style={{ paddingHorizontal: 0, paddingVertical: 10, borderRadius: 12, width: '22%', minWidth: 60, alignItems: 'center', borderWidth: 1, backgroundColor: isSelected ? theme.textMain : theme.bg, borderColor: isSelected ? theme.textMain : theme.border }}>
                            <Text style={{ color: isSelected ? theme.bg : theme.textSub, fontWeight: '800', fontSize: 12, textTransform: 'uppercase' }}>{WEEKDAYS_SHORT[JS_DAYS.indexOf(day)]}</Text>
                          </Pressable>
                        )
                      })}
                    </View>
                  ) : (
                    <View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: theme.bg, borderRadius: 12, borderWidth: 1, borderColor: theme.border, padding: 16 }}>
                        <Text style={{ color: theme.textMain, fontWeight: '800', fontSize: 16, flex: 1 }}>{tr('Every')}</Text>
                        <TextInput style={{ fontSize: 16, fontWeight: '700', paddingHorizontal: 16, borderRadius: 14, backgroundColor: isDarkMode ? '#111' : '#F0F0F0', color: theme.textMain, width: 80, textAlign: 'center', paddingVertical: 8, marginHorizontal: 12 }} value={num(newIntervalDays)} onChangeText={(val) => setNewIntervalDays(toLatinDigits(val))} keyboardType="numeric" />
                        <Text style={{ color: theme.textMain, fontWeight: '800', fontSize: 16, flex: 1 }}>{tr('Days')}</Text>
                      </View>
                      <Text style={{ fontSize: 11, fontWeight: '900', textTransform: 'uppercase', letterSpacing: 1, color: theme.textSub, marginTop: 16, marginBottom: 8 }}>{tr('Starting From:')}</Text>
                      <GHScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 5 }}>
                        {next14Days.map(date => {
                          const dStr = getFormatDateStr(date);
                          const isSelected = newStartDate === dStr;
                          const isToday = dStr === getFormatDateStr(new Date());
                          const dateNum = calendarType === 'shamsi' ? getShamsiDateParts(date).day : date.getDate();
                          return (
                            <Pressable key={dStr} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setNewStartDate(dStr); }} style={{ paddingVertical: 10, borderRadius: 12, borderWidth: 1, width: 'auto', paddingHorizontal: 16, backgroundColor: isSelected ? theme.textMain : theme.surface, borderColor: isSelected ? theme.textMain : theme.border, alignItems: 'center' }}>
                              <Text style={{ color: isSelected ? theme.bg : theme.textSub, fontWeight: '800', fontSize: 10, textTransform: 'uppercase' }}>{isToday ? tr('Today') : WEEKDAYS_SHORT[date.getDay()]}</Text>
                              <Text style={{ color: isSelected ? theme.bg : theme.textMain, fontWeight: '900', fontSize: 16, marginTop: 2 }}>{num(dateNum)}</Text>
                            </Pressable>
                          )
                        })}
                      </GHScrollView>
                    </View>
                  )}
                </View>
              </View>

              <View style={{ marginBottom: 30 }}>
                <Text style={{ fontSize: 11, fontWeight: '900', textTransform: 'uppercase', letterSpacing: 1, color: theme.textSub, marginBottom: 12 }}>{tr('Appearance')}</Text>
                <ColorPicker colors={PALETTE} value={newColor} onChange={setNewColor} ringColor={theme.textMain} borderColor={theme.border} style={{ marginBottom: 20 }} />
                <GHScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
                  {ICONS.map(i => (
                    <Pressable key={i} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setNewIcon(i); }} style={{ padding: 12, backgroundColor: newIcon === i ? theme.textMain : theme.bg, borderRadius: 14, borderWidth: 1, borderColor: newIcon === i ? theme.textMain : theme.border }}>
                      <Feather name={i} size={22} color={newIcon === i ? theme.bg : theme.textSub} />
                    </Pressable>
                  ))}
                </GHScrollView>
              </View>

              <View>
                <Text style={{ fontSize: 11, fontWeight: '900', textTransform: 'uppercase', letterSpacing: 1, color: theme.textSub, marginBottom: 12 }}>{tr('Alert')}</Text>
                <View style={{ backgroundColor: theme.bg, borderRadius: 16, borderWidth: 1, borderColor: theme.border, overflow: 'hidden' }}>
                  <Pressable onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setNewHasReminder(!newHasReminder); if (!newHasReminder && !newReminderTime) setNewReminderTime(USUAL_TIME[newTimeBlock]); }} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Feather name="bell" size={20} color={newHasReminder ? theme.textMain : theme.textSub} /><Text style={{ color: theme.textMain, fontSize: 16, fontWeight: '700' }}>{tr('Send Notification')}</Text></View>
                    <View style={{ width: 44, height: 24, borderRadius: 12, backgroundColor: newHasReminder ? theme.textMain : theme.surface, borderWidth: 1, borderColor: theme.border, justifyContent: 'center', paddingHorizontal: 2 }}>
                      <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: newHasReminder ? theme.bg : theme.textSub, alignSelf: newHasReminder ? 'flex-end' : 'flex-start' }} />
                    </View>
                  </Pressable>
                  {newHasReminder && (
                    <View style={{ paddingHorizontal: 20, paddingBottom: 20, paddingTop: 5, borderTopWidth: 1, borderTopColor: theme.border }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 15 }}>
                        <Text style={{ color: theme.textSub, fontWeight: '800', flex: 1 }}>{tr('Time (24h)')}</Text>
                        <TextInput 
                          style={{ fontSize: 16, fontWeight: '700', paddingHorizontal: 16, borderRadius: 14, backgroundColor: isDarkMode ? '#111' : '#F0F0F0', color: theme.textMain, width: 90, textAlign: 'center', paddingVertical: 8 }} 
                          placeholder={num('08:30')} 
                          placeholderTextColor={theme.textSub} 
                          value={num(newReminderTime)} 
                          onChangeText={handleReminderTimeChange} 
                          onBlur={() => setNewReminderTime(readTime(newReminderTime))} 
                          keyboardType="numeric" 
                        />
                      </View>
                    </View>
                  )}
                </View>
              </View>

              {editingId && (() => {
                // Habits with real history can only be Retired (progress is
                // respected); only a blank, never-completed habit can be Removed.
                const editingHabit = useAppStore.getState().habits.find(h => h.id === editingId);
                const hasHistory = (editingHabit?.history?.length || 0) > 0;
                if (hasHistory) {
                  return (
                    <TouchableOpacity
                      style={{ marginTop: 24, padding: 16, backgroundColor: theme.surface, borderRadius: 16, alignItems: 'center', borderWidth: 1, borderColor: theme.border }}
                      onPress={() => { closeSheet(); if (editingHabit) setRetireTarget(editingHabit); }}
                    >
                      <Text style={{ color: theme.textMain, fontWeight: '800', fontSize: 16 }}>{tr('Retire Habit')}</Text>
                    </TouchableOpacity>
                  );
                }
                return (
                  <TouchableOpacity
                    style={{ marginTop: 24, padding: 16, backgroundColor: theme.danger + '15', borderRadius: 16, alignItems: 'center', borderWidth: 1, borderColor: theme.danger + '30' }}
                    onPress={() => { setDeleteConfirmId(editingId); }}
                  >
                    <Text style={{ color: theme.danger, fontWeight: '800', fontSize: 16 }}>{tr('Remove Habit')}</Text>
                  </TouchableOpacity>
                );
              })()}

              </>)}
              </ScrollView>
            </KeyboardAvoidingView>
              </SafeAreaView>
            </View>
          </Modal>


          {/* ── HABIT DETAIL VIEW — positioned overlay so BottomSheet edit can stack above it ── */}
          {detailHabit && (() => {
              const dh = useAppStore.getState().habits.find(h => h.id === detailHabit.id) || detailHabit;
              const { score: dhStrength, extra: dhExtra } = calculateStrength(dh, getFormatDateStr());
              const dhStreak = calculateStreak(dh, getFormatDateStr());
              const dhCreated = new Date(dh.createdAt);
              const dhDaysActive = diffInDays(getFormatDateStr(dhCreated), getFormatDateStr());
              const dhTotalCompletions = dh.history.length;
              const dhNotes = Object.entries(dh.completionNotes || {}).sort(([a], [b]) => b.localeCompare(a));

              // Cross-tab: challenges that link this habit (only active ones worth showing).
              // Reads the new `links` model, with a legacy linkedHabitIds fallback for
              // any challenge not yet migrated.
              const linkedChallenges = (useAppStore.getState().challenges || []).filter(
                c => (c.links?.some(l => l.habitId === dh.id) || c.linkedHabitIds?.includes(dh.id)) && c.deadState === 'active'
              );

              // Format a YYYY-MM-DD string according to the active calendar
              const formatCalDate = (dateStr: string) => {
                const [y, m, d] = dateStr.split('-').map(Number);
                const date = new Date(y, m - 1, d);
                if (calendarType === 'shamsi') {
                  const parts = getShamsiDateParts(date);
                  return dayMonth(parts.day, SHAMSI_MONTHS_SHORT[parts.month - 1], parts.year);
                }
                return dayMonth(d, GREGORIAN_MONTHS_SHORT[m - 1], y);
              };

              return (
                <Animated.View entering={FadeInDown.duration(260)} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: theme.bg, zIndex: 50 }}>
                  <SafeAreaView style={{ flex: 1 }} edges={['top']}>
                    {/* Header */}
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: theme.border }}>
                      <TouchableOpacity onPress={() => setDetailHabit(null)} hitSlop={15} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Feather name={dirIcon('chevron-left')} size={22} color={theme.textMain} />
                        <Text style={{ color: theme.textSub, fontSize: 14, fontWeight: '700' }}>{tr('Habits')}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => { openSheet(dh); }} style={{ backgroundColor: theme.surface, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 100, borderWidth: 1, borderColor: theme.border }}>
                        <Text style={{ color: theme.textMain, fontWeight: '800', fontSize: 13 }}>{tr('Edit')}</Text>
                      </TouchableOpacity>
                    </View>

                    <GHScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 24, paddingBottom: 120 }}>
                      {/* Title + icon */}
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 24 }}>
                        <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: hexToRgba(dh.color, 0.15), justifyContent: 'center', alignItems: 'center' }}>
                          <Feather name={dh.icon} size={24} color={dh.color} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: theme.textMain, fontSize: 26, fontWeight: '900', letterSpacing: -0.5 }}>{dh.title}</Text>
                          <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '600', marginTop: 2 }}>{tr('{targetCount} {unit} • {timeBlock} • {dhDaysActive}d active', { targetCount: dh.targetCount, unit: dh.unit, timeBlock: tr(dh.timeBlock), dhDaysActive })}</Text>
                        </View>
                      </View>

                      {/* Description — the "why", shown only when set */}
                      {dh.description ? (
                        <Text style={{ color: theme.textMain, fontSize: 15, fontWeight: '500', lineHeight: 22, marginBottom: 24, opacity: 0.85 }}>{dh.description}</Text>
                      ) : null}

                      {/* Strength Score — large */}
                      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 24 }}>
                        <View style={{ flex: 1, backgroundColor: theme.surface, borderRadius: 16, paddingVertical: 18, paddingHorizontal: 8, borderWidth: 1, borderColor: theme.border, alignItems: 'center' }}>
                          <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 32, fontWeight: '900', color: strengthColor(dhStrength, theme.isDark, dh.color) }}>{percentText(dhStrength)}</Text>
                          <Text numberOfLines={1} style={{ fontSize: 10, fontWeight: '700', color: theme.textSub, marginTop: 4, textTransform: 'uppercase', letterSpacing: 0.5 }}>{tr('Strength')}</Text>
                        </View>
                        <View style={{ flex: 1, backgroundColor: theme.surface, borderRadius: 16, paddingVertical: 18, paddingHorizontal: 8, borderWidth: 1, borderColor: theme.border, alignItems: 'center' }}>
                          <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 32, fontWeight: '900', color: dhStreak > 0 ? '#FF8C00' : theme.textSub }}>{num(dhStreak)}</Text>
                          <Text numberOfLines={1} style={{ fontSize: 10, fontWeight: '700', color: theme.textSub, marginTop: 4, textTransform: 'uppercase', letterSpacing: 0.5 }}>{tr('Streak')}</Text>
                        </View>
                        <View style={{ flex: 1, backgroundColor: theme.surface, borderRadius: 16, paddingVertical: 18, paddingHorizontal: 8, borderWidth: 1, borderColor: theme.border, alignItems: 'center' }}>
                          <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 32, fontWeight: '900', color: theme.textMain }}>{num(dhTotalCompletions)}</Text>
                          <Text numberOfLines={1} style={{ fontSize: 10, fontWeight: '700', color: theme.textSub, marginTop: 4, textTransform: 'uppercase', letterSpacing: 0.5 }}>{tr('Total')}</Text>
                        </View>
                      </View>

                      {/* A full score has nowhere to go: say what doing it still brings. */}
                      {strengthScoreUnlocked && dhStrength === 100 && dh.status === 'active' && (
                        <View style={{ marginTop: -12, marginBottom: 24 }}>
                          <View style={{ height: 4, borderRadius: 2, backgroundColor: theme.border, overflow: 'hidden', marginBottom: 8 }}>
                            <View style={{ width: `${(dhExtra / MAX_EXTRA) * 100}%`, height: '100%', backgroundColor: dh.color }} />
                          </View>
                          <Text style={{ color: theme.textSub, fontSize: 12.5, fontWeight: '600', lineHeight: 19 }}>
                            {dhExtra >= MAX_EXTRA ? tr('It counts twice in your total. Going on keeps it there.') : tr('At 100, every completion makes this habit count for more in your total, up to twice.')}
                          </Text>
                        </View>
                      )}

                      {/* 30-day strip — larger version */}
                      <View style={{ marginBottom: 24 }}>
                        <Text style={{ fontSize: 11, fontWeight: '800', color: theme.textSub, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10 }}>{tr('Last 30 days')}</Text>
                        <View style={{ flexDirection: 'row', gap: 3, flexWrap: 'nowrap' }}>
                          {Array.from({ length: 30 }).map((_, i) => {
                            const d = new Date(); d.setDate(d.getDate() - (29 - i));
                            const dStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                            const count = dh.history.filter((h: string) => h === dStr).length;
                            const isDone = count >= dh.targetCount;
                            const isRest = dh.restDays?.includes(dStr);
                            const isSkip = dh.skippedDays?.includes(dStr);
                            const isFut = dStr > getFormatDateStr();
                            const color = isFut ? theme.border + '30' : isDone ? dh.color : isRest ? theme.freeze + '60' : isSkip ? theme.danger + '60' : theme.border + '40';
                            return <View key={i} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: color }} />;
                          })}
                        </View>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
                          <Text style={{ fontSize: 9, fontWeight: '700', color: theme.textSub, opacity: 0.5 }}>{tr('30d ago')}</Text>
                          <Text style={{ fontSize: 9, fontWeight: '700', color: theme.textSub, opacity: 0.5 }}>{tr('Today')}</Text>
                        </View>
                      </View>

                      {/* Schedule info */}
                      <View style={{ backgroundColor: theme.surface, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: theme.border, marginBottom: 24 }}>
                        <Text style={{ fontSize: 11, fontWeight: '800', color: theme.textSub, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10 }}>{tr('Schedule')}</Text>
                        <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: '600' }}>
                          {scheduleText(dh, dh.scheduleType === 'interval')}
                        </Text>
                        {dh.hasReminder && <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', marginTop: 4 }}>{tr('Reminder at {reminderTime}', { reminderTime: num(dh.reminderTime) })}</Text>}
                      </View>

                      <ChainSection habit={dh} theme={theme} />

                      {/* Linked challenges — cross-tab reference */}
                      {linkedChallenges.length > 0 && (
                        <View style={{ marginBottom: 24 }}>
                          <Text style={{ fontSize: 11, fontWeight: '800', color: theme.textSub, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10 }}>{tr('Powers')}</Text>
                          {linkedChallenges.map(c => (
                            <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: theme.surface, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: theme.border, borderLeftWidth: 3, borderLeftColor: c.color, marginBottom: 8 }}>
                            <Feather name="award" size={16} color={c.color} />
                            <View style={{ flex: 1 }}>
                              <Text style={{ color: theme.textMain, fontSize: 13, fontWeight: '800' }} numberOfLines={1}>{c.title}</Text>
                              <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '600', marginTop: 2 }}>{ratio(c.current, c.target)} {c.unit}</Text>
                            </View>
                            <View style={{ width: 60, height: 3, backgroundColor: theme.border, borderRadius: 2, overflow: 'hidden' }}>
                              <View style={{ width: `${Math.min(100, (c.current / c.target) * 100)}%`, height: '100%', backgroundColor: c.color }} />
                            </View>
                          </View>
                          ))}
                        </View>
                      )}

                      {/* Completion notes */}
                      {dhNotes.length > 0 && (
                        <View style={{ marginBottom: 24 }}>
                          <Text style={{ fontSize: 11, fontWeight: '800', color: theme.textSub, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10 }}>{tr('Notes')}</Text>
                          {dhNotes.slice(0, 10).map(([date, note]) => {
                            const noteIsRtl = /[\u0600-\u06FF]/.test(note);
                            const daysSince = diffInDays(date, getFormatDateStr());
                            const isEditable = daysSince <= 3;
                            return (
                              <Pressable
                                key={date}
                                onPress={() => {
                                  if (!isEditable) { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error); return; }
                                  setDetailHabit(null);
                                  setTimeout(() => handleNotePress(dh.id, date), 250);
                                }}
                                onLongPress={() => {
                                  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                                  setNoteDeleteTarget({ habitId: dh.id, dateStr: date });
                                }}
                                delayLongPress={1500}
                                style={{ backgroundColor: theme.surface, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: theme.border, marginBottom: 8, opacity: isEditable ? 1 : 0.75 }}
                              >
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                                  <Text style={{ fontSize: 10, fontWeight: '800', color: theme.textSub }}>{formatCalDate(date)}</Text>
                                  {!isEditable && <Feather name="lock" size={9} color={theme.textSub} style={{ opacity: 0.5 }} />}
                                </View>
                                <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: '500', lineHeight: 20, textAlign: textAlignFor(noteIsRtl), writingDirection: noteIsRtl ? 'rtl' : 'ltr' }}>{note}</Text>
                              </Pressable>
                            );
                          })}
                          <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '600', opacity: 0.5, marginTop: 4, fontStyle: 'italic' }}>{tr('Tap within 3 days to edit. Hold to delete.')}</Text>
                        </View>
                      )}
                    </GHScrollView>

                    {/* Bottom bar — sits on the scene's bottom; tab layout already handles home indicator */}
                    <View style={{ borderTopWidth: 1, borderTopColor: theme.border, paddingHorizontal: 24, paddingVertical: 14, flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', backgroundColor: theme.bg }}>
                      {/* Archive = long-pause: set it aside, comes back later. */}
                      <TouchableOpacity onPress={() => { updateHabitStatus(dh.id, 'archived'); setDetailHabit(null); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning); }} hitSlop={15} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Feather name="archive" size={18} color={theme.textSub} />
                        <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '800' }}>{tr('Archive')}</Text>
                      </TouchableOpacity>
                      {dh.history.length === 0 ? (
                        // No track record yet → a clean Remove is allowed (mistake scrub).
                        <TouchableOpacity onPress={() => { setDetailHabit(null); setDeleteConfirmId(dh.id); }} hitSlop={15} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Feather name="trash-2" size={18} color={theme.danger} />
                          <Text style={{ color: theme.danger, fontSize: 13, fontWeight: '800' }}>{tr('Remove')}</Text>
                        </TouchableOpacity>
                      ) : (
                        // Has history → honor it: Retire keeps the trophy + frozen score.
                        <TouchableOpacity onPress={() => setRetireTarget(dh)} hitSlop={15} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Feather name="award" size={18} color={theme.textMain} />
                          <Text style={{ color: theme.textMain, fontSize: 13, fontWeight: '800' }}>{tr('Retire')}</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </SafeAreaView>
                </Animated.View>
              );
            })()}

          {pactOpen && <PactSheet theme={theme} today={todayStr} onWhisper={showWhisper} onClose={() => setPactOpen(false)} />}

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

          {/* ── WHISPER TOAST — V4 Bare Sentence with glass panel ── */}
          {whisperText && (
            <Animated.View
              entering={FadeIn.duration(900).easing(Easing.out(Easing.cubic))}
              exiting={FadeOut.duration(700).easing(Easing.in(Easing.cubic))}
              style={{
                position: 'absolute', bottom: 130, left: 24, right: 24, zIndex: 999,
                borderRadius: 20, overflow: 'hidden',
                ...Platform.select({
                  ios: { shadowColor: '#000', shadowOpacity: isDarkMode ? 0.55 : 0.18, shadowRadius: 30, shadowOffset: { width: 0, height: 12 } },
                  android: {}, // elevation causes a square opaque shadow that ignores borderRadius — skip
                }),
              }}
              pointerEvents="none"
            >
              <BlurView
                intensity={isDarkMode ? 40 : 60}
                tint={isDarkMode ? 'dark' : 'light'}
                style={{
                  paddingHorizontal: 24, paddingVertical: 18,
                  alignItems: 'center',
                  backgroundColor: isDarkMode ? 'rgba(20,20,22,0.55)' : 'rgba(255,255,255,0.55)',
                  borderWidth: 1,
                  borderColor: isDarkMode ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
                }}
              >
                <Text style={{
                  color: theme.textMain, fontSize: 17, fontWeight: '500', textAlign: 'center',
                  lineHeight: 26, fontStyle: 'italic', letterSpacing: 0.3,
                }}>{whisperText}</Text>
              </BlurView>
            </Animated.View>
          )}

        </SafeAreaView>
      </BottomSheetModalProvider>
    </GestureHandlerRootView>
  );
}
