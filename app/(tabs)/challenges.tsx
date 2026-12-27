import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, Redirect } from 'expo-router';
import { FEATURE_IDS, useIsUnlocked, useIsNew, useDaysSinceInstall } from '../../lib/unlocks';
import { getTheme } from '../../lib/timelineTheme';
import * as Haptics from 'expo-haptics';
import Feather from '@expo/vector-icons/Feather';
import {
  StyleSheet, View, ScrollView, TouchableOpacity, Pressable, Dimensions,
  Platform, Modal, Animated, Easing,
  StatusBar, LayoutAnimation, UIManager, BackHandler, Switch
} from 'react-native';
import { Text, TextInput } from '../../lib/typography';
import { GestureHandlerRootView, ScrollView as GHScrollView } from 'react-native-gesture-handler';
import {
  BottomSheetModal, BottomSheetModalProvider, BottomSheetBackdrop,
  BottomSheetScrollView,
} from '@gorhom/bottom-sheet';
import Svg, { Circle } from 'react-native-svg';
// Keyboard avoidance: use react-native-keyboard-controller's KeyboardAvoidingView
// (same as habits.tsx / todo.tsx) — RN's built-in one with behavior=undefined on
// Android fails to lift inputs inside full-screen Modals (e.g. the Ledger's add row).
import { KeyboardAvoidingView, useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import { CHALLENGE_PALETTE, CHALLENGE_DEFAULT } from '../../lib/palette';
import { EmptyState } from '../../components/EmptyState';
import { ColorPicker } from '../../components/ColorPicker';
import { playSfx } from '../../lib/sounds';
import Reanimated, { useSharedValue, useAnimatedProps, useAnimatedStyle, withTiming, withDelay, withSequence, withSpring, cancelAnimation, interpolate, Easing as ReEasing, runOnJS, FadeIn, FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';

import { logProgress } from '../../lib/challengeLog';
import { dayToDate } from '../../lib/days';
import { g2j, j2g, shamsiMonthLength } from '../../lib/shamsi';
import { useToday } from '../../lib/useMinute';
import { useAppStore, Habit, CalendarSystem, Challenge, Achievement, AchievementId, Milestone, NoteEntry, DeadState, UrgencyStyle, NarratorTone, Note, ChallengeLink, LedgerSource, Stake, StakeKind, inferChallengeCadence, makeLedgerEntry } from '../../store/useAppStore';
import { calculateGlobalStrength } from '../../lib/habitScore';
import { isRtl, dirIcon, inputAlignFor, inputIsRtl, rowFor, textAlignFor } from '../../lib/rtl';
import { ChallengeActions } from '../../components/challenges/ChallengeActions';
import { ChallengeLists } from '../../components/challenges/ChallengeLists';
import { DRAFT_ICON, draftColor, draftTitle, draftUnit } from '../../components/challenges/ChallengeDrafts';
import { draftPresetId, makeDrafts, type Draft } from '../../lib/challengeDrafts';
import { ChallengePage } from '../../components/challenges/ChallengePage';
import { PresetPickerSheet } from '../../components/challenges/PresetPickerSheet';
import { UndoToast } from '../../components/UndoToast';
import { TO_GRAVEYARD, TO_TRASH, offerUndo } from '../../lib/undo';
import { VaultGate } from '../../components/challenges/VaultGate';
import { useTappedItem } from '../../lib/tappedItem';
import { ChallengePreset } from '../../lib/challengePresets';
import { SHEET } from '../../lib/springs';
import type { ExpandHandle, Place } from '../../components/motion/Expand';
import { GlidePills } from '../../components/motion/GlidePills';
import { Sheet, SheetPull, SheetScroll, useTallSheetTop } from '../../components/motion/Sheet';
import { bringBack, putBack, settleChallenge, trashDaysLeft } from '../../lib/challengeState';
import { byItself } from '../../lib/sync/byItself';
import { consecutiveDaysEndingToday } from '../../lib/challengeChain';
import { IS_FA, IS_RTL, num, ratio, toLatinDigits, tr } from '../../lib/i18n';
import { GREGORIAN_MONTHS, SHAMSI_MONTHS, SHAMSI_MONTHS_SHORT, WEEKDAYS, WEEKDAYS_MIN, WEEKDAYS_MIN_FROM_SATURDAY, gregorianDate, monthDay, monthDayYear, withWeekday } from '../../lib/i18n/dates';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  try { UIManager.setLayoutAnimationEnabledExperimental(true); } catch (e) {}
}

const { width } = Dimensions.get('window');

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const L1_COLOR = '#F43F5E';

type NarratorMoment ={ lines: string[]; dismissLabel: string; achievementId?: AchievementId; tone: NarratorTone; firstTime?: boolean; };

function hexToRgba(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.substring(0, 2), 16), g = parseInt(h.substring(2, 4), 16), b = parseInt(h.substring(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

// Curated 18-color palette — full spectrum at jewel saturation, no
// muted tones. Ordered as a rainbow arc so the picker reads as a
// continuous gradient rather than a random grid; the slate at the end
// is the only non-spectrum slot, kept as a "premium / no-color" choice
// for users who want the card to feel like graphite rather than candy.
// Color palettes now live in lib/palette.ts (single source of truth).
// Expanded icon set — picked to span the kinds of challenges users
// actually create (movement, reading, writing, focus, social, sleep,
// money, exploration). Rendered in a horizontal scroll using the
// gesture-handler-aware ScrollView so the side-swipe doesn't fight
// the bottom-sheet's vertical pan handler.
const ICONS: (keyof typeof Feather.glyphMap)[] = [
  'activity', 'navigation-2', 'zap', 'target',
  'crosshair', 'shield', 'book-open', 'edit-3',
  'pen-tool', 'feather', 'code', 'headphones',
  'heart', 'users', 'map', 'compass',
  'moon', 'sunrise',
];

// Deadline quick picks — common durations so the user doesn't have to
// open the calendar and count days. Tapping a chip stamps the deadline
// at end-of-day N days from now; the chip stays selected so the user
// can see at a glance which preset they chose.
/** The last minute of the day `days` from now. */
const endOfDayIn = (days: number) => { const d = new Date(); d.setHours(23, 59, 0, 0); d.setDate(d.getDate() + days); return d.getTime(); };
const DEADLINE_QUICK_PICKS: { label: string; days: number }[] = [
  { label: tr('1 week'),   days: 7 },
  { label: tr('2 weeks'),  days: 14 },
  { label: tr('30 days'),  days: 30 },
  { label: tr('60 days'),  days: 60 },
  { label: tr('90 days'),  days: 90 },
];

// ─── SHAMSI ENGINE ───
function getShamsiDateParts(date: Date) {
  const [year, month, day] = g2j(date.getFullYear(), date.getMonth() + 1, date.getDate());
  return { year, month, day };
}

function shamsiToGregorian(year: number, month: number, day: number) {
  const [y, m, d] = j2g(year, month, day);
  return new Date(y, m - 1, d);
}

// ─── URGENCY & HELPERS ───
function daysUntil(ts?: number) { if (!ts) return null; return Math.ceil((ts - Date.now()) / 86400000); }
// Full-form date used by the schedule header in the edit modal — sentence
// case, month-day-year. Always shows the year so the user knows whether
// "Mar 22" means this year or next.
function formatDeadlineFull(ts: number, cal: CalendarSystem = 'gregorian') {
  const dt = new Date(ts);
  if (cal === 'shamsi') {
    const s = getShamsiDateParts(dt);
    return monthDayYear(SHAMSI_MONTHS[s.month - 1], s.day, s.year);
  }
  return gregorianDate(dt, { month: 'long', year: true });
}
function todayDateStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
// Consecutive-day counting now lives in lib/challengeChain.ts
// (`consecutiveDaysEndingToday`) as the single source of truth, shared with the
// cadence-aware chain used by the cards/detail view.

const EXISTENTIAL_OVERRIDES = new Set<AchievementId>(['first_blood', 'initiation', 'recidivist', 'you_were_watched', 'cleared', 'the_long_game', 'ghost']);
const NARRATOR_CHAR_SPEED: Record<NarratorTone, number> = { cold: 12, existential: 42, clinical: 20 };
const NARRATOR_LINE_PAUSE: Record<NarratorTone, number> = { cold: 120, existential: 520, clinical: 240 };

const ACHIEVEMENT_DEFS: Omit<Achievement, 'unlockedAt'>[] = [
  { id: 'cleared', sym: '◈', name: tr('CLEARED') }, { id: 'first_blood', sym: '◆', name: tr('FIRST BLOOD') },
  { id: 'risen', sym: '†', name: tr('RISEN') }, { id: 'centurion', sym: 'C', name: tr('CENTURION') },
  { id: 'last_second', sym: '⚡', name: tr('LAST SECOND') }, { id: 'early_finish', sym: '◈', name: tr('EARLY FINISH') },
  { id: 'initiation', sym: '∅', name: tr('INITIATION') }, { id: 'second_chance', sym: '↩', name: tr('SECOND CHANCE') },
  { id: 'recidivist', sym: '✕', name: tr('RECIDIVIST') }, { id: 'graveyard_grows', sym: '☽', name: tr('THE GRAVEYARD GROWS') },
  { id: 'clean_record', sym: '□', name: tr('CLEAN RECORD') }, { id: 'insomniac', sym: '◉', name: tr('INSOMNIAC') },
  { id: 'midnight_owl', sym: '◑', name: tr('MIDNIGHT OWL') }, { id: 'obsessive', sym: '|', name: tr('OBSESSIVE') },
  { id: 'witness', sym: '◎', name: tr('WITNESS') }, { id: 'narrator_noticed', sym: '▶', name: tr('THE NARRATOR NOTICED') },
  { id: 'you_were_watched', sym: '◇', name: tr('YOU WERE WATCHED') }, { id: 'archaeologist', sym: '⟳', name: tr('ARCHAEOLOGIST') },
  { id: 'architect', sym: '△', name: tr('ARCHITECT') }, { id: 'momentum', sym: '»', name: tr('MOMENTUM') },
  { id: 'the_long_game', sym: '∞', name: tr('THE LONG GAME') }, { id: 'ghost', sym: '◌', name: tr('GHOST') },
];

const ACHIEVEMENT_NARRATION: Record<AchievementId, { lines: string[]; dismiss: string; tone: NarratorTone; hint: string }> = {
  cleared: { lines: [tr('You earned this.'), tr("Most people don't.")], dismiss: tr('CONTINUE'), tone: 'existential', hint: tr('Unlock tab') },
  first_blood: { lines: [tr('The first one is always the hardest.'), tr('You will remember this one.')], dismiss: tr('CONTINUE'), tone: 'existential', hint: tr('Complete first challenge') },
  risen: { lines: [tr('You came back.'), tr("risen|Most people don't."), tr('That is being noted.')], dismiss: tr('NOTED'), tone: 'cold', hint: tr('Complete resurrected') },
  centurion: { lines: [tr('One hundred.'), tr('Not a coincidence you chose that number.'), tr('We both know what it means.')], dismiss: tr('CONTINUE'), tone: 'existential', hint: tr('Target 100') },
  last_second: { lines: [tr('Some people need the wall to move.'), tr('The deadline was real.'), tr('So were you.')], dismiss: tr('CONTINUE'), tone: 'cold', hint: tr('Under 24h') },
  early_finish: { lines: [tr('That is not discipline.'), tr('That is hunger.'), tr('There is a difference.')], dismiss: tr('CONTINUE'), tone: 'clinical', hint: tr('7+ days before') },
  initiation: { lines: [tr('Your first failure is recorded.'), tr('Everyone who has ever built anything'), tr('has a file that looks like this.')], dismiss: tr('I UNDERSTAND'), tone: 'existential', hint: tr('First death') },
  second_chance: { lines: [tr('You chose to try again.'), tr('The system noted it.'), tr("Don't waste it.")], dismiss: tr("I WON'T"), tone: 'cold', hint: tr('Resurrect') },
  recidivist: { lines: [tr('The second death is worse than the first.'), tr('You knew what this was.'), tr('You chose it anyway.')], dismiss: tr('I KNOW'), tone: 'existential', hint: tr('Die again') },
  graveyard_grows: { lines: [tr('Three now.'), tr('The pattern is yours to interpret.')], dismiss: tr('NOTED'), tone: 'clinical', hint: tr('Third burial') },
  clean_record: { lines: [tr('narrator|The graveyard is empty.'), tr('You are in rare company.'), tr("Don't look away now.")], dismiss: tr("I WON'T"), tone: 'existential', hint: tr('Empty 30 days') },
  insomniac: { lines: [tr('The work you do when no one is watching'), tr('is the only work that counts.')], dismiss: tr('CONTINUE'), tone: 'existential', hint: tr('Log midnight–4am') },
  midnight_owl: { lines: [tr('Three times now.'), tr('The night knows you better than the day does.')], dismiss: tr('CONTINUE'), tone: 'existential', hint: tr('Log after midnight 3x') },
  obsessive: { lines: [tr('Seven consecutive days.'), tr('That is not habit.'), tr('That is identity.')], dismiss: tr('CONTINUE'), tone: 'existential', hint: tr('7 days in a row') },
  witness: { lines: [tr('Five.'), tr("Look at what you've built.")], dismiss: tr('CONTINUE'), tone: 'existential', hint: tr('5+ completions') },
  narrator_noticed: { lines: [tr('You felt it too.')], dismiss: tr('CONTINUE'), tone: 'existential', hint: tr('Trigger fourth-wall') },
  you_were_watched: { lines: [tr("You've been here long enough"), tr('to stop being a visitor.')], dismiss: tr('CONTINUE'), tone: 'existential', hint: tr('5 achievements') },
  archaeologist: { lines: [tr('You changed your mind.'), tr('That takes more honesty than it sounds.')], dismiss: tr('CONTINUE'), tone: 'clinical', hint: tr('Restore trash') },
  architect: { lines: [tr('Five directives issued.'), tr('You are building something.'), tr('Whether it stands is still unknown.')], dismiss: tr('CONTINUE'), tone: 'cold', hint: tr('5th challenge') },
  momentum: { lines: [tr('Two in seven days.'), tr('You are not stopping.'), tr('Good.')], dismiss: tr('CONTINUE'), tone: 'cold', hint: tr('2 completed in 7 days') },
  the_long_game: { lines: [tr('Ninety days.'), tr('You held onto something most people drop in the first week.'), tr('That is rare. That is real.')], dismiss: tr('CONTINUE'), tone: 'existential', hint: tr('90+ day challenge') },
  ghost: { lines: [tr('You remember all of them.'), tr('That matters more than you think.')], dismiss: tr('CONTINUE'), tone: 'existential', hint: tr('Open graveyard 5+ buried') },
};

// Achievement importance — used by queueNarrator to pick a single
// narration when multiple unlock from the same event (e.g., a first-
// completion that's also a centurion). Higher = more important.
// The existential / structurally-rare ones win; meta-achievements
// like 'narrator_noticed' rank lowest so they never beat a real
// progression milestone.
const ACHIEVEMENT_IMPORTANCE: Record<AchievementId, number> = {
  cleared:           100, // tab unlocked, lifetime moment
  first_blood:        95, // first completion ever
  the_long_game:      90, // 90+ days kept
  centurion:          85, // target = 100
  risen:              80, // resurrected → completed
  last_second:        70, // under 24h
  early_finish:       65, // 7+ days early
  obsessive:          60, // 7-day streak
  witness:            55, // 5 completions
  ghost:              50, // graveyard 5+ buried
  clean_record:       50, // 30 empty days
  architect:          45, // 5 challenges
  momentum:           45, // 2 in 7 days
  insomniac:          35, // log midnight–4am
  midnight_owl:       35, // 3× midnight log
  recidivist:         30, // second death
  graveyard_grows:    30, // 3 buried
  initiation:         25, // first death
  second_chance:      25, // resurrect
  archaeologist:      20, // restore trash
  you_were_watched:   15, // 5 achievements (meta)
  narrator_noticed:   10, // fourth-wall trigger (meta)
};

// ─── UI COMPONENTS ───

// Calendar picker — same visual register as the one in the Tasks tab:
// single rounded container, fixed-height (32px) cells instead of square
// aspect-ratio rows, no padding-to-multiple-of-7 trailing cells, no
// loose marginBottom underneath. Tighter than the previous version,
// with the date numbers hugging the bottom edge of the grid.
const CalendarPicker = ({ value, onChange, theme, calSystem = 'gregorian' }: { value?: number; onChange: (ts: number | undefined) => void; theme: any; calSystem?: CalendarSystem; }) => {
  const isShamsi = calSystem === 'shamsi';
  const today = useMemo(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }, []);
  const initV = () => { if (value) { if (isShamsi) { const s = getShamsiDateParts(new Date(value)); return { y: s.year, m: s.month }; } const d = new Date(value); return { y: d.getFullYear(), m: d.getMonth() + 1 }; } if (isShamsi) { const s = getShamsiDateParts(today); return { y: s.year, m: s.month }; } return { y: today.getFullYear(), m: today.getMonth() + 1 }; };
  const init = useMemo(initV, [value]);
  const [viewYear, setViewYear] = useState(init.y); const [viewMonth, setViewMonth] = useState(init.m);
  const prevM = () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); if (viewMonth === 1) { setViewMonth(12); setViewYear(y => y - 1); } else setViewMonth(m => m - 1); };
  const nextM = () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); if (viewMonth === 12) { setViewMonth(1); setViewYear(y => y + 1); } else setViewMonth(m => m + 1); };

  // Days-in-month + weekday offset for the first of the viewed month —
  // the only two values we need to lay out the grid.
  const grid = useMemo(() => {
    if (isShamsi) {
      const dim = shamsiMonthLength(viewYear, viewMonth);
      const firstGreg = shamsiToGregorian(viewYear, viewMonth, 1);
      const offset = (firstGreg.getDay() - 6 + 7) % 7;
      return { dim, offset };
    }
    return {
      dim: new Date(viewYear, viewMonth, 0).getDate(),
      offset: new Date(viewYear, viewMonth - 1, 1).getDay(),
    };
  }, [isShamsi, viewYear, viewMonth]);

  const monthLabel = isShamsi ? `${SHAMSI_MONTHS[viewMonth - 1]} ${num(viewYear)}` : `${GREGORIAN_MONTHS[viewMonth - 1]} ${num(viewYear)}`;
  const wdays = isShamsi ? WEEKDAYS_MIN_FROM_SATURDAY : WEEKDAYS_MIN;

  // Convert a day-of-month (in the active calendar) into a Gregorian
  // Date at local midnight — the canonical timestamp we hand back.
  const toDate = (d: number): Date => {
    if (isShamsi) { const gd = shamsiToGregorian(viewYear, viewMonth, d); gd.setHours(0,0,0,0); return gd; }
    return new Date(viewYear, viewMonth - 1, d);
  };

  return (
    <View style={{ backgroundColor: theme.bg, borderRadius: 12, padding: 10, borderWidth: 1, borderColor: theme.border }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <TouchableOpacity onPress={prevM} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}><Feather name={dirIcon('chevron-left')} size={18} color={theme.textMain} /></TouchableOpacity>
        <Text style={{ color: theme.textMain, fontWeight: '900', fontSize: 13 }}>{monthLabel}</Text>
        <TouchableOpacity onPress={nextM} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}><Feather name={dirIcon('chevron-right')} size={18} color={theme.textMain} /></TouchableOpacity>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {wdays.map((d, i) => <Text key={i} style={{ width: '14.28%', textAlign: 'center', color: theme.textSub, fontSize: 10, fontWeight: '900', paddingVertical: 4 }}>{d}</Text>)}
        {Array.from({ length: grid.offset }).map((_, i) => <View key={`b${i}`} style={{ width: '14.28%', height: 32 }} />)}
        {Array.from({ length: grid.dim }, (_, i) => i + 1).map(d => {
          const gd = toDate(d);
          const isPast = gd.getTime() < today.getTime();
          const isToday = gd.getTime() === today.getTime();
          const isSelected = !!value && new Date(value).setHours(0,0,0,0) === gd.getTime();
          return (
            <TouchableOpacity
              key={d}
              disabled={isPast}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                // Stamp the deadline at the END of the chosen day
                // (23:59:59.999) — the user's mental model is "this is
                // the last day," not "this is the moment the deadline
                // fires." With the old midnight stamp, picking today
                // marked the challenge dead the instant it was set.
                const end = new Date(gd);
                end.setHours(23, 59, 59, 999);
                onChange(isSelected ? undefined : end.getTime());
              }}
              style={{ width: '14.28%', height: 32, justifyContent: 'center', alignItems: 'center', borderRadius: 8, backgroundColor: isSelected ? theme.textMain : 'transparent', opacity: isPast ? 0.25 : 1 }}
            >
              <Text style={{ color: isSelected ? theme.bg : theme.textMain, fontWeight: isSelected || isToday ? '900' : '600', fontSize: 13 }}>{num(d)}</Text>
              {isToday && !isSelected && <View style={{ width: 3, height: 3, borderRadius: 1.5, backgroundColor: theme.textMain, marginTop: 1 }} />}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const CompletionBurst = ({ color, visible }: { color: string; visible: boolean }) => {
  const anims = useRef(Array.from({ length: 12 }, () => new Animated.Value(0))).current;
  useEffect(() => { if (!visible) return; Animated.parallel(anims.map((a, i) => Animated.sequence([Animated.delay(i * 25), Animated.spring(a, { toValue: 1, friction: 5, tension: 80, useNativeDriver: true })]))).start(); const t = setTimeout(() => Animated.parallel(anims.map(a => Animated.timing(a, { toValue: 0, duration: 400, useNativeDriver: true }))).start(), 1400); return () => clearTimeout(t); }, [visible]);
  if (!visible) return null;
  return (<View style={StyleSheet.absoluteFill} pointerEvents="none">{anims.map((anim, i) => { const angle = (i / 12) * Math.PI * 2; return <Animated.View key={i} style={{ position: 'absolute', top: '45%', left: '45%', width: 8, height: 8, borderRadius: 4, backgroundColor: color, opacity: anim, transform: [{ translateX: anim.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(angle) * 90] }) }, { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(angle) * 90] }) }, { scale: anim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1.6, 0.5] }) }] }} />; })}</View>);
};

// The narrator — typed, frame-driven (requestAnimationFrame). Characters are
// revealed from ELAPSED TIME, so the pace self-corrects instead of drifting and
// stuttering the way per-character setTimeout did. The typing lives in its own
// NarratorText component, so only the text repaints while it types — never the
// symbol or the dismiss button — which is what keeps it smooth. Still holds on
// punctuation (the delivery), monospace, no cursor, and runs faster than the
// original (it dragged). Reuses the tone constants the "reframed" build left.
const NARRATOR_LINE_STYLE = { fontSize: 15, lineHeight: 27, letterSpacing: 0.2, textAlign: 'center' as const, marginBottom: 7 };

const NarratorText = React.memo(function NarratorText({ lines, charMs, linePause, color, onDone }: { lines: string[]; charMs: number; linePause: number; color: string; onDone: () => void }) {
  const [done, setDone] = useState<string[]>([]);
  const [cur, setCur] = useState('');
  const linesKey = lines.join('|');

  useEffect(() => {
    let alive = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const add = (fn: () => void, ms: number) => { const t = setTimeout(() => { if (alive) fn(); }, ms); timers.push(t); };
    // The punctuation-pause curve — the soul of it: hold on the sentence's end.
    const pause = (ch: string) =>
      (ch === '.' || ch === '…') ? charMs * 5
      : (ch === '!' || ch === '?') ? charMs * 4
      : ch === ',' ? charMs * 3
      : ch === ' ' ? charMs * 1.3
      : charMs;
    const localDone: string[] = [];
    // ONE character per tick — a true typewriter, not a chunk-reveal. Smooth
    // despite being per-char because only THIS isolated component repaints; the
    // old lag came from re-rendering the whole ceremony on every letter.
    const typeLine = (li: number) => {
      if (!alive) return;
      if (li >= lines.length) { onDone(); return; }
      const line = lines[li];
      let ci = 0;
      const tick = () => {
        if (!alive) return;
        if (ci < line.length) { ci++; setCur(line.slice(0, ci)); add(tick, pause(line[ci - 1])); }
        else { localDone.push(line); setDone(localDone.slice()); setCur(''); add(() => typeLine(li + 1), linePause); }
      };
      tick();
    };
    setDone([]); setCur('');
    add(() => typeLine(0), 420); // a beat after the symbol settles
    return () => { alive = false; timers.forEach(clearTimeout); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linesKey, charMs, linePause]);

  return (
    <View style={{ width: '100%' }}>
      {done.map((line, i) => (<Text key={i} style={[NARRATOR_LINE_STYLE, { color }]}>{line}</Text>))}
      {cur.length > 0 && (<Text style={[NARRATOR_LINE_STYLE, { color }]}>{cur}</Text>)}
    </View>
  );
});

const NarratorCeremony = ({ moment, theme, onDone }: { moment: NarratorMoment; theme: any; onDone: () => void }) => {
  const ach = moment.achievementId ? ACHIEVEMENT_DEFS.find(a => a.id === moment.achievementId) : null;
  const effectiveTone = (moment.achievementId && EXISTENTIAL_OVERRIDES.has(moment.achievementId)) ? 'existential' as NarratorTone : moment.tone;
  // Tone constants. One char per tick at 0.85× the original — a touch quicker
  // than the (laggy) original felt, still a deliberate per-character pace. Tune
  // this single SPEED number if it wants to be faster (lower) or slower (higher).
  const SPEED = 0.85;
  const charMs = NARRATOR_CHAR_SPEED[effectiveTone] * SPEED;
  const linePause = Math.max(200, NARRATOR_LINE_PAUSE[effectiveTone] * 0.7);
  const linesKey = moment.lines.join('|');

  const symAnim = useRef(new Animated.Value(0)).current;
  const btnAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    symAnim.setValue(0); btnAnim.setValue(0);
    Animated.timing(symAnim, { toValue: 1, duration: 600, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [linesKey, moment.achievementId]);

  const handleTypingDone = useCallback(() => {
    Animated.timing(btnAnim, { toValue: 1, duration: 600, delay: 300, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [btnAnim]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg, justifyContent: 'center', alignItems: 'center', padding: 44 }}>
      <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} />
      {ach && (
        <Animated.View style={{ marginBottom: 40, opacity: symAnim, transform: [{ scale: symAnim.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1] }) }], alignItems: 'center' }}>
          <Text style={{ fontSize: 50, color: theme.textMain, fontWeight: '400', textAlign: 'center' }}>{ach.sym}</Text>
          {!moment.firstTime && (<Text style={{ fontSize: 9, fontWeight: '900', letterSpacing: 3, color: theme.textSub, textAlign: 'center', marginTop: 14, opacity: 0.7 }}>{ach.name}</Text>)}
        </Animated.View>
      )}
      <NarratorText key={linesKey} lines={moment.lines} charMs={charMs} linePause={linePause} color={theme.textMain} onDone={handleTypingDone} />
      <Animated.View style={{ position: 'absolute', bottom: 60, opacity: btnAnim }}>
        <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onDone(); }} hitSlop={{ top: 20, bottom: 20, left: 40, right: 40 }}>
          <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '900', letterSpacing: 2.5 }}>{moment.dismissLabel}</Text>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
};

const CompletionCeremony = ({ visible, challenge, isFirst, wasResurrected, theme, onDone, onAchievementQueue }: { visible: boolean; challenge: Challenge | null; isFirst: boolean; wasResurrected: boolean; theme: any; onDone: () => void; onAchievementQueue: (ids: AchievementId[]) => void; }) => {
  // A win is counted out mechanically, like the vault: one click per unit (at most twelve,
  // closer together as it goes), the number rises with the clicks, and the last click is the
  // heavy snap. Then the line, the title and a hold; a tap, or the hold running out, ends it.
  const [displayNum, setDisplayNum] = useState(0);
  const [snapped, setSnapped] = useState(false);
  const numScale = useRef(new Animated.Value(1)).current;
  const ofAnim = useRef(new Animated.Value(0)).current;
  const lineAnim = useRef(new Animated.Value(0)).current;
  const titleAnim = useRef(new Animated.Value(0)).current;
  const rewardAnim = useRef(new Animated.Value(0)).current;
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const alive = useRef(false);
  const closing = useRef(false);
  const isCenturion = challenge?.target === 100;
  const daysLeft = challenge?.deadlineTs ? daysUntil(challenge.deadlineTs) : null;

  const finish = () => { if (closing.current) return; closing.current = true; onDone(); };

  useEffect(() => {
    if (!visible || !challenge) return;
    alive.current = true; closing.current = false; setDisplayNum(0); setSnapped(false);
    numScale.setValue(1); ofAnim.setValue(0); lineAnim.setValue(0); titleAnim.setValue(0); rewardAnim.setValue(0);
    timers.current.forEach(clearTimeout); timers.current = [];
    const add = (fn: () => void, ms: number) => { const t = setTimeout(() => { if (alive.current) fn(); }, ms); timers.current.push(t); };
    const total = Math.max(1, challenge.current);
    const clicks = Math.min(12, Math.max(3, total));
    let at = 260; let gap = 170;
    for (let i = 1; i <= clicks; i++) {
      at += gap; gap = Math.max(70, gap - 8);
      add(() => {
        setDisplayNum(i === clicks ? total : Math.round((i / clicks) * total));
        numScale.setValue(1.07); Animated.timing(numScale, { toValue: 1, duration: 70, useNativeDriver: true }).start();
        if (i < 4) Haptics.selectionAsync(); else if (i < 9) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      }, at);
    }
    const snapAt = at + 150;
    add(() => {
      setSnapped(true); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      numScale.setValue(1.22); Animated.timing(numScale, { toValue: 1, duration: 130, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    }, snapAt);
    add(() => {
      Animated.timing(ofAnim, { toValue: 1, duration: 200, useNativeDriver: true }).start();
      Animated.timing(lineAnim, { toValue: 1, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      Animated.timing(titleAnim, { toValue: 1, duration: 260, delay: 120, useNativeDriver: true }).start();
      Animated.timing(rewardAnim, { toValue: 1, duration: 260, delay: 420, useNativeDriver: true }).start();
    }, snapAt + 90);
    const achIds: AchievementId[] = [];
    if (isCenturion) achIds.push('centurion');
    if (daysLeft !== null && daysLeft >= 7) achIds.push('early_finish');
    else if (daysLeft !== null && daysLeft >= 0 && daysLeft < 1) achIds.push('last_second');
    if (achIds.length > 0) add(() => onAchievementQueue(achIds), snapAt + 800);
    add(finish, snapAt + (challenge.reward ? 5000 : 2300));
    return () => { alive.current = false; timers.current.forEach(clearTimeout); };
  }, [visible, challenge?.id]);

  if (!visible || !challenge) return null;
  return (
    <Modal visible animationType="fade" transparent={false}>
      <Pressable
        onPress={() => { if (snapped) { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); finish(); } }}
        accessibilityRole="button" accessibilityLabel={tr('CONTINUE')}
        style={{ flex: 1, backgroundColor: theme.bg, justifyContent: 'center', alignItems: 'center', padding: 44 }}
      >
        <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} />
        <View style={{ alignItems: 'center', marginBottom: 32 }}>
          <Animated.Text style={{ fontSize: Math.min(90, width * 0.22), fontWeight: '900', color: challenge.color, letterSpacing: -4, transform: [{ scale: numScale }] }}>{num(displayNum)}</Animated.Text>
          <Animated.Text style={{ opacity: ofAnim, color: theme.textSub, fontSize: 12, fontWeight: '800', letterSpacing: 2, marginTop: 4 }}>{tr('OF {target} {unit}', { target: challenge.target, unit: challenge.unit.toUpperCase() })}</Animated.Text>
        </View>
        <Animated.View style={{ width: '100%', height: 2, backgroundColor: challenge.color, marginBottom: 32, transform: [{ scaleX: lineAnim }], transformOrigin: IS_RTL ? 'right' : 'left' }} />
        <Animated.View style={{ opacity: titleAnim, transform: [{ translateY: titleAnim.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] }}>
          <Text style={{ color: theme.textMain, fontSize: 20, letterSpacing: -0.4, textAlign: 'center', fontWeight: '700', paddingHorizontal: 16, writingDirection: isRtl(challenge.title) ? 'rtl' : 'ltr' }}>{challenge.title}</Text>
        </Animated.View>
        {challenge.reward ? (
          <Animated.View style={{ opacity: rewardAnim, marginTop: 24, padding: 16, borderWidth: 1, borderColor: theme.border, borderRadius: 8 }}>
            <Text style={{ color: theme.textSub, fontSize: 9, fontWeight: '900', letterSpacing: 2, marginBottom: 4, opacity: 0.7 }}>{tr('REWARD')}</Text>
            <Text style={{ color: theme.textMain, fontSize: 13, fontWeight: '700', opacity: 0.85 }}>{challenge.reward}</Text>
          </Animated.View>
        ) : null}
      </Pressable>
    </Modal>
  );
};

const AchievementsScreen = ({ visible, achievements, theme, onClose, onTrigger }: { visible: boolean; achievements: Achievement[]; theme: any; onClose: () => void; onTrigger: (id: AchievementId, firstTime: boolean) => void; }) => {
  // Locked achievements stay HIDDEN entirely. The user's spec is that
  // achievements should appear only after they're earned — discovery
  // by surprise, not a checklist. We show a single quiet line at the
  // bottom acknowledging more exist, without naming or hinting at them.
  const unlocked = achievements.filter(a => a.unlockedAt).sort((a, b) => (b.unlockedAt || 0) - (a.unlockedAt || 0));
  const lockedCount = ACHIEVEMENT_DEFS.length - unlocked.length;
  const isDark = theme.isDark;
  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
        <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 24, paddingBottom: 16 }}>
          <Text style={{ color: theme.textMain, fontSize: 22, fontWeight: '900', letterSpacing: -0.5 }}>{tr('Dossier')}</Text>
          <TouchableOpacity onPress={onClose} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}><Feather name="x" size={22} color={theme.textSub} /></TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 60 }} showsVerticalScrollIndicator={false}>
          {unlocked.length === 0 ? (
            <EmptyState scene="medal" title={tr('Empty so far.')} body={tr('Achievements appear here as you earn them. Their names won’t be shown until you do.')} theme={theme} />
          ) : (
            <>
              {/* Trophy-room summary header — large numeral + small
                  caption, anchoring the screen as a destination rather
                  than a settings list. */}
              <View style={{ alignItems: 'center', paddingVertical: 12, marginBottom: 22 }}>
                <Text style={{ fontSize: 56, fontWeight: '900', color: theme.textMain, letterSpacing: -2, fontVariant: ['tabular-nums'] }}>{num(unlocked.length)}</Text>
                <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 2, marginTop: 4, opacity: 0.7 }}>
                  {tr('OF {count} EARNED', { count: ACHIEVEMENT_DEFS.length })}
                </Text>
              </View>
              {/* Surface-card rows with 44×44 monogram tiles. Tap to
                  replay narration. */}
              {unlocked.map(a => {
                const unlockedDate = a.unlockedAt
                  ? gregorianDate(new Date(a.unlockedAt), { year: true }).toUpperCase()
                  : '';
                return (
                  <TouchableOpacity
                    key={a.id}
                    onPress={() => onTrigger(a.id, false)}
                    activeOpacity={0.85}
                    style={{ flexDirection: 'row', alignItems: 'center', padding: 14, marginBottom: 8, borderRadius: 14, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border }}
                  >
                    <View style={{ width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center', backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border }}>
                      <Text style={{ fontSize: 22, color: theme.textMain }}>{a.sym}</Text>
                    </View>
                    <View style={{ flex: 1, marginLeft: 14 }}>
                      <Text style={{ color: theme.textMain, fontSize: 13, fontWeight: '900', letterSpacing: 0.5 }}>{a.name}</Text>
                      {/* Trigger hint — what the user did to earn this.
                          Sourced from ACHIEVEMENT_NARRATION's `hint`
                          field so each row tells a clear story without
                          opening the narration. */}
                      <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '500', marginTop: 4, lineHeight: 17 }}>
                        {ACHIEVEMENT_NARRATION[a.id]?.hint || ''}
                      </Text>
                      {unlockedDate ? (
                        <Text style={{ color: theme.textSub, fontSize: 9, fontWeight: '800', letterSpacing: 1.5, marginTop: 6, opacity: 0.6 }}>
                          {unlockedDate}
                        </Text>
                      ) : null}
                    </View>
                    <Feather name="play" size={11} color={theme.textSub} style={{ opacity: 0.4 }} />
                  </TouchableOpacity>
                );
              })}
              {lockedCount > 0 ? (
                <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '700', textAlign: 'center', marginTop: 24, opacity: 0.4, letterSpacing: 0.5 }}>
                  {tr('{lockedCount} more, hidden until earned.', { lockedCount })}
                </Text>
              ) : null}
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

// ── LOCK THRESHOLDS ──────────────────────────────────────────────────────
// Top-level constants so they're shared between the gate's "is unlocked"
// check and the LockScreen's progress bars — single source of truth.
// Tweak these if the unlock pace needs adjusting; nothing else changes.
const LOCK_FOCUS_HOURS = 6;
const LOCK_TASKS = 10;
const LOCK_HABIT_SCORE = 30;
const LOCK_PROMISES_KEPT = 1;
// Sovereign easter egg — extra needed PAST each requirement to awaken the hidden theme
// (~double the unlock bar). Strength uses peak-ever so an off day can't melt the progress.
const OVER_FOCUS = 4;     // 6 → 10 hrs
const OVER_TASKS = 10;    // 10 → 20
const OVER_HABIT = 20;    // 30 → 50 (peak strength)
const OVER_PROMISE = 2;   // 1 → 3
const SOVEREIGN_ACCENT = '#A855F7';
const SOVEREIGN_ACCENT_SOFT = '#C9A8FF';
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

// Earned action — filled & lifted when all four conditions are met, ghosted
// while locked, and confirmed (green, "UNLOCKED") the moment it's tapped.
const EarnedButton = ({ theme, allMet, unlocked, onPress }: { theme: any; allMet: boolean; unlocked: boolean; onPress: () => void }) => {
  const scale = useRef(new Animated.Value(1)).current;
  const press = (to: number) => Animated.spring(scale, { toValue: to, friction: 6, tension: 220, useNativeDriver: true }).start();
  const lifted = allMet || unlocked;
  const bg = unlocked ? '#10B981' : allMet ? theme.textMain : 'transparent';
  const fg = unlocked ? '#FFFFFF' : allMet ? theme.bg : theme.textSub;
  const icon = unlocked ? 'check' : allMet ? 'unlock' : 'lock';
  return (
    <Animated.View style={{
      marginTop: 30, alignSelf: 'stretch', transform: [{ scale }],
      shadowColor: lifted ? bg : 'transparent', shadowOpacity: lifted ? 0.35 : 0,
      shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: lifted ? 5 : 0,
    }}>
      <TouchableOpacity
        disabled={!allMet || unlocked} activeOpacity={0.9} onPress={onPress}
        onPressIn={() => { if (allMet && !unlocked) press(0.96); }} onPressOut={() => press(1)}
        style={{
          flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9,
          paddingVertical: 17, borderRadius: 14, backgroundColor: bg,
          borderWidth: lifted ? 0 : 1.5, borderColor: theme.border,
        }}
      >
        <Feather name={icon} size={15} color={fg} />
        <Text style={{ fontSize: 13, fontWeight: '900', letterSpacing: 3, color: fg }}>{unlocked ? tr('UNLOCKED') : tr('UNLOCK')}</Text>
      </TouchableOpacity>
    </Animated.View>
  );
};

// LockScreen — the day-3 "Earn access" gate, reskinned to the Ring treatment:
// one aggregate focal (n/4) over per-condition rows, each with a progress bar
// and (while its feature is still locked) a hint on how to unlock it. On mount
// the ring arc and rows fill in a staggered sweep; tapping the earned button
// hands off to a full-screen unlock ceremony, which opens the gate when done.

// Full-screen unlock ceremony — the "Fuse". A spark races around the ring,
// drawing it to full, then a soft green pop + the earned statement, and the
// gate opens. The ring draw + orbiting spark run on reanimated's UI thread
// (the same ReanimatedCircle / useAnimatedProps path the challenge-detail ring
// uses) so the sweep stays smooth even while the gate flip is prepared. The
// backdrop holds on theme.bg and only the content fades at the end — since the
// unlocked tab shares theme.bg, that hand-off reads as one continuous surface.
// No flash. Self-timed (~3.3s); plays once.
const UnlockCeremony = ({ theme, onDone }: { theme: any; onDone: () => void }) => {
  const GREEN = '#10B981';
  const size = 124, stroke = 7, r = (size - stroke) / 2, circ = 2 * Math.PI * r;
  const backdrop = useSharedValue(0);   // screen fade-in (held up)
  const sealIn = useSharedValue(0);     // ring entrance
  const fuse = useSharedValue(0);       // 0→1 ring draw + spark orbit
  const pop = useSharedValue(0);        // soft green shockwave on ignite
  const pulse = useSharedValue(0);      // ring pulse on ignite
  const reveal = useSharedValue(0);     // statement
  const content = useSharedValue(1);    // whole-group fade-out at the end
  const [burst, setBurst] = useState(false);

  // Fired (on the JS thread) the instant the fuse closes the loop.
  const ignite = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setBurst(true);
    pop.value = withTiming(1, { duration: 620, easing: ReEasing.out(ReEasing.cubic) });
    pulse.value = withSequence(withSpring(1, { damping: 5, stiffness: 240 }), withSpring(0, { damping: 10, stiffness: 150 }));
    reveal.value = withDelay(140, withTiming(1, { duration: 600, easing: ReEasing.out(ReEasing.cubic) }));
  };

  useEffect(() => {
    backdrop.value = withTiming(1, { duration: 450, easing: ReEasing.out(ReEasing.cubic) });
    sealIn.value = withDelay(150, withSpring(1, { damping: 13, stiffness: 130 }));
    fuse.value = withDelay(450, withTiming(1, { duration: 1450, easing: ReEasing.inOut(ReEasing.cubic) }, (finished) => {
      'worklet';
      if (finished) runOnJS(ignite)();
    }));
    const tickA = setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}), 950);
    const tickB = setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}), 1450);
    // Hold long enough to actually read all three lines (ACCESS EARNED ·
    // Challenges. · earned, not given.) before the content fades and the gate
    // opens. The text lands ~2.6s in, so end ~5s ≈ 2.4s of comfortable reading.
    const end = setTimeout(() => {
      content.value = withTiming(0, { duration: 600, easing: ReEasing.in(ReEasing.cubic) }, (finished) => {
        'worklet';
        if (finished) runOnJS(onDone)();
      });
    }, 5000);
    return () => {
      clearTimeout(tickA); clearTimeout(tickB); clearTimeout(end);
      cancelAnimation(backdrop); cancelAnimation(sealIn); cancelAnimation(fuse);
      cancelAnimation(pop); cancelAnimation(pulse); cancelAnimation(reveal); cancelAnimation(content);
    };
  }, []);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: backdrop.value }));
  const contentStyle = useAnimatedStyle(() => ({ opacity: content.value }));
  const ringBoxStyle = useAnimatedStyle(() => ({ opacity: sealIn.value, transform: [{ scale: interpolate(sealIn.value, [0, 1], [0.6, 1]) + pulse.value * 0.07 }] }));
  const popStyle = useAnimatedStyle(() => ({ opacity: interpolate(pop.value, [0, 0.1, 1], [0, 0.5, 0]), transform: [{ scale: interpolate(pop.value, [0, 1], [1, 2.5]) }] }));
  const ringProps = useAnimatedProps(() => ({ strokeDashoffset: circ * (1 - fuse.value) } as any));
  const sparkContainerStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${fuse.value * 360}deg` }] }));
  const sparkStyle = useAnimatedStyle(() => ({ opacity: interpolate(fuse.value, [0, 0.05, 0.95, 1], [0, 1, 1, 0]) }));
  const revealStyle = useAnimatedStyle(() => ({ opacity: reveal.value, transform: [{ translateY: interpolate(reveal.value, [0, 1], [14, 0]) }] }));

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={() => {}}>
      <Reanimated.View style={[{ flex: 1, backgroundColor: theme.bg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40 }, backdropStyle]}>
        <Reanimated.View style={[{ alignItems: 'center' }, contentStyle]}>
          <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', marginBottom: 46 }}>
            <Reanimated.View pointerEvents="none" style={[{ position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 3, borderColor: GREEN }, popStyle]} />
            <Reanimated.View style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, ringBoxStyle]}>
              <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
                <Circle cx={size / 2} cy={size / 2} r={r} stroke={hexToRgba(theme.textMain, 0.12)} strokeWidth={stroke} fill="none" />
                <ReanimatedCircle cx={size / 2} cy={size / 2} r={r} stroke={GREEN} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${circ}`} animatedProps={ringProps} />
              </Svg>
              <Reanimated.View style={[{ position: 'absolute', width: 0, height: 0, top: size / 2, left: size / 2 }, sparkContainerStyle]}>
                <Reanimated.View style={[{ position: 'absolute', width: 13, height: 13, borderRadius: 7, backgroundColor: '#FFFFFF', top: -r - 6.5, left: -6.5, shadowColor: GREEN, shadowOpacity: 0.9, shadowRadius: 8 }, sparkStyle]} />
              </Reanimated.View>
            </Reanimated.View>
            <CompletionBurst color={GREEN} visible={burst} />
          </View>
          <Reanimated.View style={[{ alignItems: 'center' }, revealStyle]}>
            <Text style={{ fontSize: 10, fontWeight: '900', letterSpacing: 4, color: theme.textSub, marginBottom: 16 }}>{tr('ACCESS EARNED')}</Text>
            <Text style={{ fontSize: 44, fontWeight: '900', letterSpacing: -1.5, color: theme.textMain, textAlign: 'center' }}>{tr('Challenges.')}</Text>
            <Text style={{ fontSize: 13, fontWeight: '500', fontStyle: 'italic', color: theme.textSub, marginTop: 12, textAlign: 'center' }}>{tr('earned, not given.')}</Text>
          </Reanimated.View>
        </Reanimated.View>
      </Reanimated.View>
    </Modal>
  );
};

const LockScreen = ({ focusHrs, tasksDone, habitScore, habitPeak, promisesKept, deepWorkUnlocked, promiseUnlocked, strengthUnlocked, onUnlock, onAwaken, theme }: {
  focusHrs: number;
  tasksDone: number;
  habitScore: number;
  habitPeak: number;
  promisesKept: number;
  // Whether the FEATURE each condition measures is itself unlocked yet. A
  // condition whose feature is still locked can't be progressed — instead of
  // a dead 0/10 bar we show a hint on how to unlock that feature first. Tasks
  // are core, so that condition is never hidden.
  deepWorkUnlocked: boolean;
  promiseUnlocked: boolean;
  strengthUnlocked: boolean;
  onUnlock: () => void;
  /** The vault was held open: Overlock. Called at the snap, with the page's own look so the plates can keep it. */
  onAwaken: (look: { bg: string; dark: boolean }) => void;
  theme: any;
}) => {
  const isDark = theme.isDark;
  // Sovereign overreach gate (store): null until all four conditions are first met (4/4).
  // It snapshots tasks + promises at that moment so their overreach counts only the
  // additionals earned afterward — the quick-win metrics can't be banked toward the
  // easter egg. (Deep work + habit strength bank from the requirement; not gated here.)
  const overreachGate = useAppStore((s) => s.sovereignOverreachGate);
  const armSovereignOverreach = useAppStore((s) => s.armSovereignOverreach);
  const focusPct = Math.min(1, focusHrs / LOCK_FOCUS_HOURS);
  const tasksPct = Math.min(1, tasksDone / LOCK_TASKS);
  const habitPct = Math.min(1, habitScore / LOCK_HABIT_SCORE);
  const promisePct = Math.min(1, promisesKept / LOCK_PROMISES_KEPT);
  // Sovereign overreach fractions (0..1 toward the hidden target). MIXED model:
  //  • Deep work + Habit strength are slow burns — you can't fake 10 focus-hours or 50
  //    strength in a day — so they bank straight from the requirement line: the surplus
  //    you'd already built when you qualified is real proof, kept. (habitOver uses
  //    habitPeak, peak-ever, so a later dip can't melt it.)
  //  • Tasks + Promises are quick wins — easy to stockpile — so they DON'T bank: their
  //    overreach counts only the additionals earned after the gate armed at 4/4,
  //    measured from the snapshot taken then. 0 until armed.
  // All four are still forced to 0 while their feature is locked (in the conds rows below).
  const focusOver = clamp01((focusHrs - LOCK_FOCUS_HOURS) / OVER_FOCUS);
  const habitOver = clamp01((habitPeak - LOCK_HABIT_SCORE) / OVER_HABIT);
  const tasksOver = overreachGate ? clamp01((tasksDone - overreachGate.tasks) / OVER_TASKS) : 0;
  const promiseOver = overreachGate ? clamp01((promisesKept - overreachGate.promise) / OVER_PROMISE) : 0;
  // Per-condition hints, shown only while the underlying feature is locked.
  // Copy mirrors the real unlock thresholds: Deep Work + Promise both gate on
  // 4 active tasks (lib/unlockTriggers.ts); Strength on dayConqueredEver — a
  // fully conquered day (every scheduled habit done) with 3+ habits
  // (isDayConquered in lib/habitScore.ts).
  const focusHint = deepWorkUnlocked ? undefined : tr('This requires four active tasks to unlock.');
  const promiseHint = promiseUnlocked ? undefined : tr('This requires four active tasks to unlock.');
  const habitHint = strengthUnlocked ? undefined : tr('This requires completing every habit on a day with three or more to unlock.');

  // One row per condition — mirrors the original Bar's display + met logic. A
  // locked feature's condition can never count as met: its bar stays empty and
  // shows the hint, so the gate holds until the user unlocks that feature.
  const conds = [
    { key: 'focus',   label: tr('Deep work'),      pct: focusPct,   display: tr('{hours} / {total} hrs', { hours: Math.round(Math.min(focusHrs, LOCK_FOCUS_HOURS) * 10) / 10, total: LOCK_FOCUS_HOURS }),            met: !focusHint && focusPct >= 1,     over: focusHint ? 0 : focusOver,     locked: !!focusHint,   hint: focusHint },
    { key: 'tasks',   label: tr('Tasks done'),     pct: tasksPct,   display: ratio(Math.min(tasksDone, LOCK_TASKS), LOCK_TASKS, ' / '),                     met: tasksPct >= 1,                   over: tasksOver,                     locked: false,         hint: undefined as string | undefined },
    { key: 'habit',   label: tr('Habit strength'), pct: habitPct,   display: ratio(Math.min(habitScore, LOCK_HABIT_SCORE), LOCK_HABIT_SCORE, ' / '),         met: !habitHint && habitPct >= 1,     over: habitHint ? 0 : habitOver,     locked: !!habitHint,   hint: habitHint },
    { key: 'promise', label: tr('Promises kept'),  pct: promisePct, display: ratio(Math.min(promisesKept, LOCK_PROMISES_KEPT), LOCK_PROMISES_KEPT, ' / '),  met: !promiseHint && promisePct >= 1, over: promiseHint ? 0 : promiseOver, locked: !!promiseHint, hint: promiseHint },
  ];
  const metCount = conds.filter(c => c.met).length;
  const allMet = metCount === 4;
  const frac = metCount / 4;
  // Sovereign trigger — overreaching ALL FOUR conditions awakens the hidden theme. Deep
  // work + habit bank from the requirement; tasks + promises only accrue past the 4/4 gate
  // snapshot. It fires when the last one crosses and is permanent once set.
  const allOverreached = conds.every((c) => !c.locked && c.over >= 1);
  // Arm the overreach gate the first moment all four conditions are met — snapshotting
  // where tasks + promises sit so their overreach counts only the additionals from here
  // on. The store action is latched (idempotent), so re-running on later renders never
  // moves the baseline. allMet counts only unlocked+met conditions, so a still-locked
  // feature holds the gate shut. Lazily evaluated: arms the next time the locked screen
  // sees 4/4 — it can only ever under-count tasks/promises, never hand out free credit.
  useEffect(() => {
    if (!overreachGate && allMet) {
      armSovereignOverreach({ tasks: tasksDone, promise: promisesKept });
    }
  }, [overreachGate, allMet, tasksDone, promisesKept, armSovereignOverreach]);
  const size = 132, stroke = 6, r = (size - stroke) / 2, circ = 2 * Math.PI * r;

  // How full the ring and each bar are drawn, 0 to 1.
  const ringAnim = useRef(new Animated.Value(0)).current;
  const barAnims = useRef([0, 0, 0, 0].map(() => new Animated.Value(0))).current;
  const [displayCount, setDisplayCount] = useState(0);
  const [unlocked, setUnlocked] = useState(false);
  const [ceremony, setCeremony] = useState(false);

  // The first time, everything fills from empty, row after row. After that each moves
  // from where it was to where it is now, back as well as forward: an un-ticked task,
  // a promise taken back or a missed habit is seen leaving the bar.
  const filled = conds.map(c => (c.locked ? 0 : c.pct));
  const swept = useRef(false);
  useEffect(() => {
    const first = !swept.current;
    const to = (value: Animated.Value, toValue: number, duration: number, delay = 0) =>
      Animated.timing(value, { toValue, duration, delay, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    const move = Animated.parallel([
      to(ringAnim, frac, first ? 1000 : 700),
      ...barAnims.map((bar, i) => to(bar, filled[i], first ? 850 : 700, first ? 150 + i * 90 : 0)),
    ]);
    move.start(({ finished }) => { if (finished) swept.current = true; });
    return () => move.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `filled` is a new array each time; its values are what counts
  }, [frac, ...filled]);

  // The number in the middle counts along with the ring.
  useEffect(() => {
    const id = ringAnim.addListener(({ value }) => setDisplayCount(Math.round(value * 4)));
    return () => ringAnim.removeListener(id);
  }, [ringAnim]);

  // Tapping the earned button confirms it (the button morphs to "UNLOCKED"),
  // then hands off to the full-screen ceremony, which opens the gate when done.
  const handleUnlock = () => {
    if (!allMet || ceremony) return;
    setUnlocked(true);
    setCeremony(true);
  };

  // Overreaching all four turns the focal ring amethyst, matching the row checks, just before the
  // page folds shut into the vault.
  const ringColor = allOverreached ? SOVEREIGN_ACCENT : (allMet || unlocked ? '#10B981' : theme.textMain);

  return (
    <View style={{ flex: 1 }}>
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 32, paddingVertical: 48, flexGrow: 1, justifyContent: 'center' }} showsVerticalScrollIndicator={false}>
        <View style={{ alignItems: 'center' }}>
          <Text style={{ fontSize: 10, fontWeight: '900', letterSpacing: 3, color: theme.textSub, marginBottom: 6 }}>{tr('EARN ACCESS')}</Text>
          <Text style={{ fontSize: 13, color: theme.textSub, lineHeight: 20 }}>{tr('Four conditions, met at once.')}</Text>
          <View style={{ width: size, height: size, marginVertical: 28, alignItems: 'center', justifyContent: 'center' }}>
            <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
              <Circle cx={size / 2} cy={size / 2} r={r} stroke={hexToRgba(theme.textMain, 0.1)} strokeWidth={stroke} fill="none" />
              <AnimatedCircle
                cx={size / 2} cy={size / 2} r={r} stroke={ringColor} strokeWidth={stroke} fill="none" strokeLinecap="round"
                strokeDasharray={`${circ}`}
                strokeDashoffset={ringAnim.interpolate({ inputRange: [0, 1], outputRange: [circ, 0] })}
              />
            </Svg>
            <Text style={{ fontSize: 40, fontWeight: '900', color: theme.textMain, fontVariant: ['tabular-nums'] }}>{num(displayCount)}<Text style={{ fontSize: 18, fontWeight: '800', color: theme.textSub }}>{IS_FA ? ' از ۴' : ' / 4'}</Text></Text>
          </View>
          <View style={{ alignSelf: 'stretch', gap: 18 }}>
            {conds.map((c, i) => {
              const col = c.locked ? theme.textSub : c.met ? '#10B981' : theme.textMain;
              return (
                <View key={c.key} style={{ gap: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    {/* fixed-width icon column so labels align across met / overreached / locked */}
                    <View style={{ width: 16, alignItems: 'center' }}>
                      {c.locked
                        ? <Feather name="lock" size={12} color={theme.textSub} />
                        : allMet && c.over >= 1
                          ? <View style={{ width: 15, height: 15, borderRadius: 4.5, backgroundColor: SOVEREIGN_ACCENT, alignItems: 'center', justifyContent: 'center' }}><Feather name="check" size={10} color="#FFFFFF" /></View>
                          : c.met
                            ? <Feather name="check" size={13} color="#10B981" />
                            : <View style={{ width: 13, height: 13, borderRadius: 7, borderWidth: 1.5, borderColor: theme.textSub }} />}
                    </View>
                    <Text style={{ flex: 1, fontSize: 13, fontWeight: '700', color: c.met ? theme.textMain : theme.textSub }}>{c.label}</Text>
                    {/* count stays capped at the requirement — the overshoot is never shown */}
                    <Text style={{ fontSize: 12, fontWeight: '700', color: c.met ? '#10B981' : theme.textSub, fontVariant: ['tabular-nums'] }}>{c.locked ? tr('Locked') : c.display}</Text>
                  </View>
                  {/* hairline + amethyst overreach (Sovereign hint): only AFTER all four are met, push one past its requirement */}
                  <View style={{ height: 8, justifyContent: 'center' }}>
                    {!c.locked && allMet && c.over > 0 && <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${c.over * 100}%`, backgroundColor: hexToRgba(SOVEREIGN_ACCENT, 0.18), borderRadius: 4 }} />}
                    <View style={{ height: 2, backgroundColor: hexToRgba(theme.textMain, isDark ? 0.1 : 0.08), overflow: 'hidden' }}>
                      {!c.locked && <Animated.View style={{ height: '100%', width: barAnims[i].interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }), backgroundColor: col }} />}
                      {!c.locked && allMet && c.over > 0 && <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${c.over * 100}%`, backgroundColor: SOVEREIGN_ACCENT }} />}
                    </View>
                    {!c.locked && allMet && c.over > 0 && c.over < 1 && <View style={{ position: 'absolute', left: `${c.over * 100}%`, top: '50%', width: 4, height: 4, borderRadius: 2, marginLeft: -2, marginTop: -2, backgroundColor: SOVEREIGN_ACCENT_SOFT }} />}
                  </View>
                  {c.locked && c.hint ? <Text style={{ fontSize: 11, color: theme.textSub, marginTop: 2, lineHeight: 16, opacity: 0.85 }}>{c.hint}</Text> : null}
                </View>
              );
            })}
          </View>
          <EarnedButton theme={theme} allMet={allMet} unlocked={unlocked} onPress={handleUnlock} />
        </View>
      </ScrollView>
      {ceremony ? <UnlockCeremony theme={theme} onDone={onUnlock} /> : null}
    </SafeAreaView>
      {/* Overreached all four: the page folds shut into the vault. Hold it and it opens into Overlock. */}
      {allOverreached ? (
        <Reanimated.View style={StyleSheet.absoluteFill} entering={FadeIn.duration(500)}>
          <VaultGate bg={theme.bg} dark={theme.isDark} onSnap={() => onAwaken({ bg: theme.bg, dark: theme.isDark })} />
        </Reanimated.View>
      ) : null}
    </View>
  );
};

// Wrapper that owns the metric computation. Mounted only when the tab
// is locked — once unlocked, this component (and all its expensive
// reductions over tasks/habits/sessions) never instantiates. Cuts the
// "challenges tab takes a while to open" cost for unlocked users.
const LockGate = ({ onUnlock, onAwaken, theme }: { onUnlock: () => void; onAwaken: (look: { bg: string; dark: boolean }) => void; theme: any }) => {
  const deepWorkSessions = useAppStore(s => s.deepWorkSessions);
  const promiseStats = useAppStore(s => s.promiseStats);
  const allHabits = useAppStore(s => s.habits);
  // Each condition measures a feature that may itself still be locked. We pass
  // these down so the LockScreen can hint at how to unlock the feature instead
  // of showing a condition the user has no way to make progress on yet.
  const deepWorkUnlocked = useIsUnlocked(FEATURE_IDS.DEEP_WORK);
  const promiseUnlocked = useIsUnlocked(FEATURE_IDS.PROMISE);
  const strengthUnlocked = useIsUnlocked(FEATURE_IDS.STRENGTH_SCORE);

  const focusHrs = useMemo(
    () => deepWorkSessions.reduce((acc, s) => acc + (s.durationMs || 0), 0) / 3_600_000,
    [deepWorkSessions]
  );
  // Sticky lifetime completed-task count from the store — NOT a filter over the
  // live list, so deleting/sweeping a done task no longer reverts this gate's
  // progress; only un-checking a task lowers it. (Was: tasks.filter(...).length.)
  const tasksDone = useAppStore(s => s.tasksCompletedCount ?? 0);
  // Strength also drops by itself, on a day a habit was missed: follow the date too.
  const today = useToday();
  const habitScore = useMemo(() => calculateGlobalStrength(allHabits, today), [allHabits, today]);
  const promisesKept = promiseStats.keptTotal;
  // Peak-ever strength for the Sovereign overreach — bump the stored peak from the current
  // value, and pass the higher of the two down (so a later dip can't lower the over-fraction).
  const peakStored = useAppStore((s) => s.peakHabitStrength ?? 0);
  const notePeakStrength = useAppStore((s) => s.notePeakStrength);
  useEffect(() => { notePeakStrength(habitScore); }, [habitScore, notePeakStrength]);
  const habitPeak = Math.max(peakStored, habitScore);

  return (
    <LockScreen
      focusHrs={focusHrs}
      tasksDone={tasksDone}
      habitScore={habitScore}
      habitPeak={habitPeak}
      promisesKept={promisesKept}
      deepWorkUnlocked={deepWorkUnlocked}
      promiseUnlocked={promiseUnlocked}
      strengthUnlocked={strengthUnlocked}
      onUnlock={onUnlock}
      onAwaken={onAwaken}
      theme={theme}
    />
  );
};

// ── DAY-2 TEASER ────────────────────────────────────────────────────────────
// The ONE sanctioned exception to "locked UI is completely absent": on day 2 the
// Challenges tab appears as a visible-but-locked teaser — a shimmering line (the
// "Line" motif) over a quiet countdown to the day-3 reveal. Calm + typographic,
// not gamified, no terminal chrome (per the Challenges redesign's locked
// aesthetic). The countdown is cosmetic — the real reveal is driven by the
// CHALLENGES_TAB trigger at daysSinceInstall>=3 (lib/unlockTriggers.ts). First
// pass on copy/visual — expect a taste tune.
// Day-2 teaser, pared down to ONE thing: a bare 24h countdown ticking down to
// the reveal. No title, no shimmer, no copy — just the timer. (revealAt =
// first-seen + 24h, stamped in app/_layout; null only in the beat before that.)
const ChallengeTeaser = ({ theme, revealAt, onReveal }: { theme: any; revealAt: number | null; onReveal?: () => void }) => {
  const [now, setNow] = useState(() => Date.now());
  const firedRef = useRef(false);
  useEffect(() => {
    const t = setInterval(() => {
      const n = Date.now();
      setNow(n);
      // The instant we cross the boundary, tell the parent to reveal — so the
      // countdown transitions live instead of freezing at 00:00:00.
      if (revealAt != null && n >= revealAt && !firedRef.current) {
        firedRef.current = true;
        onReveal?.();
      }
    }, 1000);
    return () => clearInterval(t);
  }, [revealAt, onReveal]);
  const msLeft = revealAt != null ? Math.max(0, revealAt - now) : null;
  const pad = (n: number) => String(n).padStart(2, '0');
  const text = msLeft == null ? '--:--:--'
    : num(`${pad(Math.floor(msLeft / 3_600_000))}:${pad(Math.floor((msLeft % 3_600_000) / 60_000))}:${pad(Math.floor((msLeft % 60_000) / 1000))}`);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40 }}>
        <Text style={{ fontSize: 10, fontWeight: '900', letterSpacing: 4, color: theme.textSub, marginBottom: 18 }}>{tr('UNLOCKS IN')}</Text>
        <Text style={{ fontSize: 52, fontWeight: '900', letterSpacing: 1, color: theme.textMain, fontVariant: ['tabular-nums'] }}>{text}</Text>
      </View>
    </SafeAreaView>
  );
};

const LINK_INCREMENT_MAX = 99;

const HabitLinkModal = ({ visible, challenge, habits, theme, insets, onSave, onClose }: { visible: boolean; challenge: Challenge | null; habits: Habit[]; theme: any; insets: { bottom: number }; onSave: (id: string, links: ChallengeLink[]) => void; onClose: () => void; }) => {
  // Full link config now, not just a set of ids: each linked habit carries
  // whether it auto-advances the challenge and by how much.
  const [links, setLinks] = useState<ChallengeLink[]>([]);
  useEffect(() => { if (challenge) setLinks((challenge.links || []).map(l => ({ ...l }))); }, [challenge?.id]);
  const active = habits.filter(h => h.status === 'active');
  const linkFor = (id: string) => links.find(l => l.habitId === id);
  const toggleLink = (id: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLinks(p => p.some(l => l.habitId === id)
      ? p.filter(l => l.habitId !== id)
      : [...p, { habitId: id, autoAdvance: true, increment: 1 }]);
  };
  const setAuto = (id: string, v: boolean) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLinks(p => p.map(l => l.habitId === id ? { ...l, autoAdvance: v } : l));
  };
  const bumpIncrement = (id: string, delta: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLinks(p => p.map(l => l.habitId === id
      ? { ...l, increment: Math.max(1, Math.min(LINK_INCREMENT_MAX, l.increment + delta)) }
      : l));
  };
  return (
    <Sheet visible={visible} onClose={onClose} theme={theme} gripGap={20} style={{ paddingHorizontal: 24, maxHeight: '100%', paddingBottom: Math.max(insets.bottom, 20) + 16 }}>
      <SheetPull>
        <Text style={[styles.modalSectionTitle, { color: theme.textMain }]}>{tr('Link Habits')}</Text>
        <Text style={{ color: theme.textSub, fontSize: 13, marginBottom: 20, lineHeight: 19 }}>{tr('Completing a linked habit can advance this challenge. Choose whether it does, and by how much.')}</Text>
      </SheetPull>
      <SheetScroll showsVerticalScrollIndicator={false} style={{ flexShrink: 1 }}>
        {active.length === 0 ? (
          <EmptyState compact scene="links" title={tr('No active habits yet.')} body={tr('Add a habit first, then link it here.')} theme={theme} />
        ) : active.map(h => {
          const link = linkFor(h.id);
          const isLinked = !!link;
          return (
            <View key={h.id} style={{ borderRadius: 12, borderWidth: 1, marginBottom: 8, backgroundColor: isLinked ? h.color + '18' : theme.bg, borderColor: isLinked ? h.color : theme.border, overflow: 'hidden' }}>
              {/* Header — tap to link / unlink the habit. */}
              <TouchableOpacity onPress={() => toggleLink(h.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}>
                <View style={{ width: 30, height: 30, borderRadius: 9, backgroundColor: h.color + '25', justifyContent: 'center', alignItems: 'center' }}>
                  <Feather name={h.icon as any} size={15} color={h.color} />
                </View>
                <Text style={{ color: isLinked ? theme.textMain : theme.textSub, fontWeight: '700', flex: 1, fontSize: 14 }}>{h.title}</Text>
                <View style={[styles.linkCheckbox, { borderColor: isLinked ? h.color : theme.border, backgroundColor: isLinked ? h.color : 'transparent' }]}>
                  {isLinked && <Feather name="check" size={10} color="#FFF" />}
                </View>
              </TouchableOpacity>
              {/* Config — only for linked habits. Auto-advance toggle, then an
                  increment stepper when auto-advance is on. */}
              {isLinked && link ? (
                <View style={{ paddingHorizontal: 12, paddingBottom: 12, gap: 10 }}>
                  <View style={{ height: 1, backgroundColor: theme.border, opacity: 0.6 }} />
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text style={{ color: theme.textMain, fontSize: 13, fontWeight: '600' }}>{tr('Auto-advance on completion')}</Text>
                    <Switch value={link.autoAdvance} onValueChange={(v) => setAuto(h.id, v)} trackColor={{ true: h.color }} thumbColor="#FFF" />
                  </View>
                  {link.autoAdvance ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '600' }}>{tr('Advances by')}</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                        <TouchableOpacity onPress={() => bumpIncrement(h.id, -1)} disabled={link.increment <= 1} style={{ width: 30, height: 30, borderRadius: 8, borderWidth: 1, borderColor: theme.border, justifyContent: 'center', alignItems: 'center', opacity: link.increment <= 1 ? 0.4 : 1 }}>
                          <Feather name="minus" size={14} color={theme.textMain} />
                        </TouchableOpacity>
                        <Text style={{ color: theme.textMain, fontSize: 16, fontWeight: '900', minWidth: 28, textAlign: 'center' }}>{num(link.increment)}</Text>
                        <TouchableOpacity onPress={() => bumpIncrement(h.id, 1)} disabled={link.increment >= LINK_INCREMENT_MAX} style={{ width: 30, height: 30, borderRadius: 8, borderWidth: 1, borderColor: theme.border, justifyContent: 'center', alignItems: 'center', opacity: link.increment >= LINK_INCREMENT_MAX ? 0.4 : 1 }}>
                          <Feather name="plus" size={14} color={theme.textMain} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  ) : (
                    <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '500', opacity: 0.8, fontStyle: 'italic' }}>{tr('Linked for reference — won’t move this challenge.')}</Text>
                  )}
                </View>
              ) : null}
            </View>
          );
        })}
        <View style={{ height: 20 }} />
      </SheetScroll>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10 }}>
        <TouchableOpacity onPress={onClose} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}><Text style={{ color: theme.textSub, fontWeight: '800' }}>{tr('Cancel')}</Text></TouchableOpacity>
        <TouchableOpacity onPress={() => { if (challenge) { onSave(challenge.id, links); onClose(); } }} style={[styles.saveBtn, { backgroundColor: theme.textMain }]}><Text style={[styles.saveBtnText, { color: theme.bg }]}>{tr('Save Links')}</Text></TouchableOpacity>
      </View>
    </Sheet>
  );
};

const SoftDeleteOverlay = ({ visible, title, subtitle, confirmLabel, cancelLabel, onConfirm, onCancel, theme }: { visible: boolean; title: string; subtitle?: string; confirmLabel: string; cancelLabel: string; onConfirm: () => void; onCancel: () => void; theme: any; }) => {
  const isDark = theme.isDark;
  // A transparent RN Modal — NOT a zIndex overlay. A plain absolute view rendered at the
  // screen root sat BENEATH the detail / edit / trash Modals (each presents in its own
  // native window, which no zIndex can beat), so the confirmation was invisible until you
  // backed out of those. As a Modal it always presents on top of whatever triggered it.
  // animationType="fade" keeps the soft fade the old Animated.View had.
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onCancel}>
      <View style={{ flex: 1, backgroundColor: isDark ? 'rgba(0,0,0,0.93)' : 'rgba(255,255,255,0.94)', justifyContent: 'center', alignItems: 'center', padding: 44 }}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <Text style={{ fontSize: 10, fontWeight: '900', letterSpacing: 2, color: theme.textSub, marginBottom: 22 }}>{tr('HOLD ON')}</Text>
      <Text
        style={{
          fontSize: 19, fontWeight: '800', color: theme.textMain,
          textAlign: 'center', letterSpacing: -0.3,
          marginBottom: subtitle ? 10 : 34,
          writingDirection: isRtl(title) ? 'rtl' : 'ltr',
        }}
      >
        {title}
      </Text>
      {subtitle && <Text style={{ fontSize: 13, color: theme.textSub, fontWeight: '500', textAlign: 'center', lineHeight: 20, marginBottom: 34 }}>{subtitle}</Text>}
      <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy); onConfirm(); }} style={{ marginBottom: 18, paddingHorizontal: 34, paddingVertical: 14, borderWidth: 1, borderColor: hexToRgba(L1_COLOR, 0.4), borderRadius: 12 }}><Text style={{ color: L1_COLOR, fontSize: 13, fontWeight: '800', letterSpacing: 1 }}>{confirmLabel}</Text></TouchableOpacity>
      <TouchableOpacity onPress={onCancel} hitSlop={{ top: 15, bottom: 15, left: 30, right: 30 }}><Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '700' }}>{cancelLabel}</Text></TouchableOpacity>
      </View>
    </Modal>
  );
};

// Drawn on the UI thread, so a busy JS thread can't hold the ring back.
const ReanimatedCircle = Reanimated.createAnimatedComponent(Circle);

// ── THE LEDGER ──────────────────────────────────────────────────────────────
// Rewards to claim, punishments to pay. Reads/writes the store; stakes are
// auto-collected from won/buried challenges (see ChallengesScreen) and added by
// hand. Empty sections hide; the header entry hides entirely when it's empty.
const LEDGER_REWARD = '#F59E0B';
const LEDGER_PUNISH = '#F43F5E';
const stakeColor = (kind: StakeKind) => (kind === 'reward' ? LEDGER_REWARD : LEDGER_PUNISH);
/** `color` at `share` over `ground`, solid: what is under a gliding pill must not show through it. */
const over = (ground: string, color: string, share: number) => {
  const part = (hex: string, at: number) => parseInt(hex.slice(at, at + 2), 16);
  return `rgb(${[1, 3, 5].map(at => Math.round(part(ground, at) * (1 - share) + part(color, at) * share)).join(',')})`;
};

const LEDGER_VOID = '#10B981';  // a punishment forgiven (came back and won)
const LedgerRow = ({ item, theme, note, voided, onToggle, onRemove }: { item: Stake; theme: any; note?: string; voided?: boolean; onToggle: () => void; onRemove: () => void }) => {
  const color = item.kind === 'reward' ? LEDGER_REWARD : LEDGER_PUNISH;
  const settled = item.done || !!voided;
  const mark = voided ? LEDGER_VOID : color;
  return (
    <Reanimated.View entering={FadeInDown.duration(220)} exiting={FadeOut.duration(150)} layout={LinearTransition.springify().damping(20)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 }}>
      <TouchableOpacity onPress={onToggle} disabled={!!voided} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} activeOpacity={0.7}
        style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: mark, backgroundColor: settled ? mark : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        {settled ? <Feather name="check" size={14} color="#FFFFFF" /> : null}
      </TouchableOpacity>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, fontWeight: '600', color: settled ? theme.textSub : theme.textMain, textDecorationLine: settled ? 'line-through' : 'none' }}>{item.text}</Text>
        {note ? <Text style={{ fontSize: 11, fontWeight: '600', fontStyle: 'italic', color: voided ? LEDGER_VOID : theme.textSub, marginTop: 2 }}>{note}</Text> : null}
      </View>
      {item.done && !voided ? <Text style={{ fontSize: 9, fontWeight: '900', letterSpacing: 1.5, color }}>{item.kind === 'reward' ? tr('CLAIMED') : tr('PAID')}</Text> : null}
      <TouchableOpacity onPress={onRemove} hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }} activeOpacity={0.6}>
        <Feather name="x" size={16} color={theme.textSub} />
      </TouchableOpacity>
    </Reanimated.View>
  );
};

const LedgerModal = ({ visible, theme, insets, onClose }: { visible: boolean; theme: any; insets: { bottom: number }; onClose: () => void }) => {
  const stakes = useAppStore(s => s.stakes);
  const addStake = useAppStore(s => s.addStake);
  const toggleStake = useAppStore(s => s.toggleStake);
  const removeStake = useAppStore(s => s.removeStake);
  const challenges = useAppStore(s => s.challenges) as Challenge[];
  const [kind, setKind] = useState<StakeKind>('reward');
  const [text, setText] = useState('');
  // The footer's safe-area paddingBottom (home-indicator clearance) would stack on
  // top of the keyboard lift, leaving the add-bar floating ~34px above the keyboard.
  // Collapse it toward a flush gap as the keyboard rises (progress 0→1), so the bar
  // sits right on the keyboard top. Same pattern as todo.tsx's sheetBottomPadStyle.
  const restPadBottom = Math.max(insets.bottom, 16);
  const kbAnim = useReanimatedKeyboardAnimation();
  const footerPadStyle = useAnimatedStyle(() => ({
    paddingBottom: restPadBottom - (restPadBottom - 10) * kbAnim.progress.value,
  }));
  const bySettled = (a: Stake, b: Stake) => (a.done ? 1 : 0) - (b.done ? 1 : 0);
  const rewards = stakes.filter(s => s.kind === 'reward').sort(bySettled);
  const punishments = stakes.filter(s => s.kind === 'punishment').sort(bySettled);
  const empty = stakes.length === 0;
  const allSettled = !empty && stakes.every(s => s.done);
  const add = () => { if (!text.trim()) return; Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); addStake(kind, text); setText(''); };
  const onToggle = (id: string) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); toggleStake(id); };

  // A punishment carries its source challenge's fate: resurrected & ongoing →
  // "on trial"; came back and won → voided (no punishment owed).
  const punishNote = (stake: Stake): { note: string; voided: boolean } | null => {
    if (!stake.sourceId) return null;
    const ch = challenges.find(c => c.id === stake.sourceId);
    if (!ch) return null;
    if (ch.deadState === 'achieved') return { note: tr('Came back — no punishment owed.'), voided: true };
    if (ch.deadState === 'active' && ch.resurrectedBefore) return { note: tr('On trial — resurrected, not yet settled.'), voided: false };
    return null;
  };

  const section = (kind: 'reward' | 'punishment', title: string, unsettled: (left: number) => string, color: string, items: Stake[]) => {
    if (!items.length) return null;
    const left = items.filter(i => !i.done).length;
    return (
      <Reanimated.View layout={LinearTransition.springify().damping(20)} style={{ marginBottom: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 14, marginBottom: 2 }}>
          <Feather name={kind === 'reward' ? 'gift' : 'alert-triangle'} size={12} color={color} />
          <Text style={{ fontSize: 10, fontWeight: '900', letterSpacing: 1.5, color: theme.textMain }}>{title}</Text>
          <Text style={{ fontSize: 10, fontWeight: '700', color: theme.textSub }}>· {left ? unsettled(left) : tr('all settled')}</Text>
        </View>
        {items.map(it => {
          const n = it.kind === 'punishment' ? punishNote(it) : null;
          return <LedgerRow key={it.id} item={it} theme={theme} note={n?.note} voided={n?.voided} onToggle={() => onToggle(it.id)} onRemove={() => removeStake(it.id)} />;
        })}
      </Reanimated.View>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top']}>
        <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} />
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <View style={{ paddingHorizontal: 24, paddingTop: 12, paddingBottom: 16, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={{ fontSize: 30, fontWeight: '900', letterSpacing: -1, color: theme.textMain }}>{tr('The Ledger')}</Text>
              <Text style={{ fontSize: 13, fontWeight: '500', color: theme.textSub, marginTop: 4 }}>{tr('Promises to keep, and debts to pay.')}</Text>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}>
              <Feather name="x" size={26} color={theme.textMain} />
            </TouchableOpacity>
          </View>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 16 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {empty ? (
              <EmptyState scene="scales" title={tr('The slate is clean.')} body={tr('Set a stake below.')} theme={theme} />
            ) : (
              <>
                {section('reward', tr('REWARDS'), (left) => tr('{left} to claim', { left }), LEDGER_REWARD, rewards)}
                {section('punishment', tr('PUNISHMENTS'), (left) => tr('{left} to pay', { left }), LEDGER_PUNISH, punishments)}
                {allSettled ? <Text style={{ fontSize: 12, fontWeight: '700', fontStyle: 'italic', color: theme.textSub, textAlign: 'center', marginTop: 20 }}>{tr('Every debt paid, every prize claimed.')}</Text> : null}
              </>
            )}
          </ScrollView>
          <Reanimated.View style={[{ paddingHorizontal: 24, paddingTop: 14, borderTopWidth: 1, borderColor: theme.border, gap: 10 }, footerPadStyle]}>
            <GlidePills
              ids={['reward', 'punishment'] as const} value={kind} onPress={setKind} style={{ gap: 8, alignSelf: 'flex-start' }}
              chip={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1.5 }}
              off={{ borderColor: theme.border }} on={k => over(theme.bg, stakeColor(k), 0.14)} edge={stakeColor}
            >
              {(k, on) => (
                <>
                  <Feather name={k === 'reward' ? 'gift' : 'alert-triangle'} size={13} color={on ? stakeColor(k) : theme.textSub} />
                  <Text style={{ fontSize: 12, fontWeight: '800', color: on ? stakeColor(k) : theme.textSub }}>{k === 'reward' ? tr('Reward') : tr('Punishment')}</Text>
                </>
              )}
            </GlidePills>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <TextInput value={text} onChangeText={setText} onSubmitEditing={add} returnKeyType="done"
                placeholder={kind === 'reward' ? tr('A reward worth earning…') : tr('A debt worth avoiding…')} placeholderTextColor={theme.textSub}
                style={{ flex: 1, fontSize: 15, fontWeight: '600', color: theme.textMain, backgroundColor: theme.surface, borderRadius: 12, borderWidth: 1, borderColor: theme.border, paddingHorizontal: 14, paddingVertical: 12 }} />
              <TouchableOpacity onPress={add} activeOpacity={0.85} disabled={!text.trim()}
                style={{ width: 46, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: text.trim() ? (kind === 'reward' ? LEDGER_REWARD : LEDGER_PUNISH) : theme.border }}>
                <Feather name="plus" size={22} color={text.trim() ? '#FFFFFF' : theme.textSub} />
              </TouchableOpacity>
            </View>
          </Reanimated.View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
};

// ─── MAIN SCREEN ───
const saveChallenges = (next: Challenge[], animate = false) => {
  // Animation is opt-in. The ease-in-out used to fire on every
  // progress tick, which queued LayoutAnimations for the entire
  // active list — rapid +1 taps would drop because each one was
  // waiting on the previous animation cycle. Now only structural
  // changes (add / remove / state transition) opt into the smooth
  // animation; field updates snap.
  if (animate) {
    try { LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); } catch (e) {}
  }
  useAppStore.getState().setChallenges(next);
};

export default function ChallengesScreen() {
  const insets = useSafeAreaInsets();

  // Clean store selectors — no more (s as any) casts
  const isDarkMode = useAppStore(s => s.isDarkMode);
  const themeMode = useAppStore(s => s.themeMode);
  const calSystem = useAppStore(s => s.calendarType) as CalendarSystem;
  const toggleCalendar = useAppStore(s => s.toggleCalendar);
  const allHabits = useAppStore(s => s.habits) as Habit[];
  const challenges = useAppStore(s => s.challenges) as Challenge[];
  const setChallenges = useAppStore(s => s.setChallenges);
  const achievements = useAppStore(s => s.achievements) as Achievement[];
  const setAchievements = useAppStore(s => s.setAchievements);

  // ── First-open seed control ──────────────────────────────────────────
  // We DON'T seed demo challenges anymore — the empty state below leads
  // the user to either Build their own or Start from a preset, which is
  // both more honest and avoids the old bug where deleting the seeded
  // trio just respawned them on next mount.
  //
  // The `challengesSeeded` flag still gets stamped here so any future
  // seed logic (e.g. one auto-suggested onboarding challenge) only fires
  // on a truly-fresh install, never on a user who has actively cleared
  // their list.
  const challengesSeeded = useAppStore(s => s.challengesSeeded);
  const setChallengesSeeded = useAppStore(s => s.setChallengesSeeded);
  useEffect(() => {
    if (!challengesSeeded) setChallengesSeeded(true);
  }, [challengesSeeded, setChallengesSeeded]);

  // (DEV usage-simulation seed removed for ship — the tab starts empty.)

  // ── Lock-screen gating ────────────────────────────────────────────────
  // Just the bool here. The actual metric computation lives inside
  // <LockGate/> (rendered only when !challengesUnlocked) so unlocked
  // users don't pay the cost of summing deep-work hours, filtering
  // tasks, and walking every habit's history on every mount.
  const challengesUnlocked = useAppStore(s => s.challengesUnlocked);
  const setChallengesUnlocked = useAppStore(s => s.setChallengesUnlocked);
  // Overlock: holding the vault open grants Sovereign and puts the tab on in it. The vault keeps
  // playing over the tab for its last second, wearing the page's old ground (hence the look).
  const setSovereignAwakened = useAppStore(s => s.setSovereignAwakened);
  const setThemeMode = useAppStore(s => s.setThemeMode);
  const [awakening, setAwakening] = useState<{ bg: string; dark: boolean } | null>(null);
  const awaken = useCallback((look: { bg: string; dark: boolean }) => {
    setSovereignAwakened(true);
    setThemeMode('sovereign');
    setAwakening(look);
    setChallengesUnlocked(true);
  }, [setSovereignAwakened, setThemeMode, setChallengesUnlocked]);
  // "Show me everything" returning users bypass the conditions gate — unlockAll
  // sets allFeaturesUnlocked but not the legacy challengesUnlocked flag.
  const allFeaturesUnlocked = useAppStore(s => s.allFeaturesUnlocked);
  // New progressive-unlock gate for the whole tab (day 3). Replaces the legacy
  // criteria LockGate below. markDotSeen clears the tab-icon dot once the user
  // opens the tab.
  const daysSinceInstall = useDaysSinceInstall();
  // Reveal is anchored to INSTALL, not to when the user first opens the tab: the
  // teaser runs day 2→3 and the conditions appear at the day-3 boundary (install
  // + 3 days), so someone who returns days later finds it already revealed instead
  // of a fresh 24h wait. revealReached flips live (via the teaser's onReveal) so
  // the countdown never just sits at 00:00:00 needing a tab reopen.
  const installDate = useAppStore(s => s.installDate);
  // Optional explicit reveal timestamp — set ONLY by the Lab → Dev "Preview
  // reveal (8s)" button so the countdown + reveal animation can be tested without
  // waiting days. null in normal use, so the reveal falls back to the
  // install-anchored day-3 boundary below.
  const revealOverride = useAppStore(s => s.challengesTeaserSeenAt);
  const revealAt = useMemo(() => {
    if (revealOverride != null) return revealOverride;
    if (!installDate) return null;
    const [iy, im, idy] = installDate.split('-').map(Number);
    return new Date(iy, im - 1, idy + 3).getTime(); // local midnight of install + 3 days
  }, [installDate, revealOverride]);
  const [revealReached, setRevealReached] = useState(() => revealAt != null && Date.now() >= revealAt);
  useEffect(() => {
    // Resync whenever revealAt changes (install load, or the dev override) so a
    // freshly-set future revealAt drops us back to the teaser. The live crossing
    // while the user is watching is handled by ChallengeTeaser.onReveal.
    if (revealAt != null) setRevealReached(Date.now() >= revealAt);
  }, [revealAt]);
  const markDotSeen = useAppStore(s => s.markDotSeen);
  const milestonesUnlocked = useIsUnlocked(FEATURE_IDS.MILESTONES);
  const linkedHabitsUnlocked = useIsUnlocked(FEATURE_IDS.LINKED_HABITS);
  const linkedHabitsIsNew = useIsNew(FEATURE_IDS.LINKED_HABITS);
  const capsuleLockUnlocked = useIsUnlocked(FEATURE_IDS.CAPSULE_LOCK);
  const stakes = useAppStore(s => s.stakes);
  const addStake = useAppStore(s => s.addStake);
  const ledgerUnlocked = useAppStore(s => s.ledgerUnlocked);
  const setLedgerUnlocked = useAppStore(s => s.setLedgerUnlocked);
  // Stakes still needing action (excludes settled + punishments voided by a comeback).
  const ledgerUnsettled = useMemo(() => stakes.filter(s => {
    if (s.done) return false;
    if (s.kind === 'punishment' && s.sourceId) { const ch = challenges.find(c => c.id === s.sourceId); if (ch?.deadState === 'achieved') return false; }
    return true;
  }).length, [stakes, challenges]);
  useFocusEffect(useCallback(() => { markDotSeen(FEATURE_IDS.CHALLENGES_TAB); }, [markDotSeen]));

  // The Ledger unlocks the first time any challenge ends (won or dead) and stays
  // unlocked. A won challenge drops its reward to claim; a dead one (deadline
  // passed) drops its punishment to pay — kept even if it's later resurrected.
  // Dedup'd by challenge id so each contributes at most one reward / punishment.
  useEffect(() => {
    if (!ledgerUnlocked && challenges.some(c => c.deadState === 'achieved' || c.deadState === 'dead' || c.deadState === 'buried')) setLedgerUnlocked(true);
    const seen = new Set(useAppStore.getState().stakes.filter(s => s.sourceId).map(s => `${s.sourceId}:${s.kind}`));
    challenges.forEach(c => {
      const reward = c.reward?.trim();
      const punishment = c.punishment?.trim();
      if (c.deadState === 'achieved' && reward && !seen.has(`${c.id}:reward`)) { byItself(() => addStake('reward', reward, c.id)); seen.add(`${c.id}:reward`); }
      if ((c.deadState === 'dead' || c.deadState === 'buried') && punishment && !seen.has(`${c.id}:punishment`)) { byItself(() => addStake('punishment', punishment, c.id)); seen.add(`${c.id}:punishment`); }
    });
  }, [challenges, addStake, ledgerUnlocked, setLedgerUnlocked]);

  // Roster load-sweep replay. The navigator caches this screen, so the cards'
  // mount animation only plays the first time. Bump a key on every focus so the
  // 0→value sweep replays each time the tab is opened — skipping the very first
  // focus (which coincides with mount, where the animation already runs) so it
  // doesn't double-fire.
  const [rosterAnimKey, setRosterAnimKey] = useState(0);
  const rosterFirstFocus = useRef(true);
  useFocusEffect(useCallback(() => {
    if (rosterFirstFocus.current) { rosterFirstFocus.current = false; return; }
    setRosterAnimKey(k => k + 1);
  }, []));

  // The challenge whose page is open.
  const [detailChallengeId, setDetailChallengeId] = useState<string | null>(null);
  // The card the page opened from, and goes back into; none when it opened from a reminder.
  const [openedFrom, setOpenedFrom] = useState<Place | null>(null);
  // While its page sinks away it still shows the challenge as it was.
  const [sinking, setSinking] = useState<Challenge | null>(null);
  // The menu of a card that is held.
  const [actionsFor, setActionsFor] = useState<Challenge | null>(null);
  // What can be taken back, until nothing covers the tab.
  const [offer, setOffer] = useState<{ message: string; undo: () => void } | null>(null);
  // A tapped deadline notice opens the challenge it is about.
  useTappedItem('/challenges', (id) => {
    if (useAppStore.getState().challenges.some(c => c.id === id)) { setOpenedFrom(null); setDetailChallengeId(id); }
  });
  const [editingChallenge, setEditingChallenge] = useState<Challenge | null>(null);
  // Habit-link target (was previously bound to selectedChallenge).
  // Set when the user taps "Link Habits" inside the edit sheet.
  const [habitLinkChallenge, setHabitLinkChallenge] = useState<Challenge | null>(null);
  // Modals & Bottom Sheets
  const [achievementsVisible, setAchievementsVisible] = useState(false);
  // Add/edit is now a full-screen Modal (matching the Notes/Tasks
  // editors), not a bottom sheet. Visibility is controlled by state
  // so it stacks correctly above the detail view modal — the previous
  // BottomSheetModal would render in a portal that ended up behind
  // the detail view.
  const [addEditOpen, setAddEditOpen] = useState(false);
  // The keyboard is measured against the window, the form against its sheet.
  const editorTop = useTallSheetTop();
  const detailPage = useRef<ExpandHandle>(null);
  const presetsSheetRef = useRef<BottomSheetModal>(null);
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [storageOpen, setStorageOpen] = useState(false);
  // True while the "one active preset at a time" rule blocks a new pick — raises the
  // warning overlay, from any entry point (add sheet, + long-press, empty-state CTA).
  const [presetLimitWarning, setPresetLimitWarning] = useState(false);
  const storageSheetRef = useRef<BottomSheetModal>(null);
  // Close the storage when leaving this tab — a sheet shouldn't linger open across
  // a tab switch. useFocusEffect's cleanup runs on blur.
  useFocusEffect(useCallback(() => () => storageSheetRef.current?.dismiss(), []));
  const [completionCeremony, setCompletionCeremony] = useState<{ challenge: Challenge; isFirst: boolean; wasResurrected: boolean } | null>(null);
  const [currentNarrator, setCurrentNarrator] = useState<NarratorMoment | null>(null);

  // Asked about before it is deleted from the trash for good.
  const [softDeleteTarget, setSoftDeleteTarget] = useState<Challenge | null>(null);
  const [purgeAllVisible, setPurgeAllVisible] = useState(false);
  const [ledgerOpen, setLedgerOpen] = useState(false);

  // Form State
  const [title, setTitle] = useState(''); const [targetV, setTargetV] = useState(''); const [unit, setUnit] = useState('');
  // Static "what is this challenge about" copy. Captured once near
  // the top of the form; doesn't grow over time.
  const [description, setDescription] = useState('');
  // Notes are date-stamped entries — a journal of context the user
  // added over time. Adding happens in the full-screen detail view;
  // the edit sheet only lets the user remove entries via the × icon.
  const [noteEntries, setNoteEntries] = useState<NoteEntry[]>([]);
  const [urgencyStyle, setUrgencyStyle] = useState<UrgencyStyle>('auto'); const [reward, setReward] = useState(''); const [punishment, setPunishment] = useState('');
  const [milestones, setMilestones] = useState<Milestone[]>([]); const [newMs, setNewMs] = useState(''); const [color, setColor] = useState(CHALLENGE_DEFAULT); const [icon, setIcon] = useState<keyof typeof Feather.glyphMap>('target');
  const [calOpen, setCalOpen] = useState(false);
  const [deadlineTs, setDeadlineTs] = useState<number | undefined>();
  // ── Capsule-locked finish ──
  // A sealed note that auto-unlocks when this challenge transitions to 'achieved'.
  // Empty content + capsuleEnabled=false means no capsule on this challenge.
  const [capsuleEnabled, setCapsuleEnabled] = useState(false);
  const [capsuleMessage, setCapsuleMessage] = useState('');

  const theme = useMemo(() => getTheme(themeMode), [themeMode]);
  const renderBackdrop = useCallback((props: any) => <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} opacity={0.6} />, []);

  useFocusEffect(useCallback(() => {
    const onBackPress = () => {
      if (habitLinkChallenge) { setHabitLinkChallenge(null); return true; }
      if (achievementsVisible) { setAchievementsVisible(false); return true; }
      if (detailChallengeId) { detailPage.current?.close(); return true; }
      if (presetsOpen) { presetsSheetRef.current?.dismiss(); return true; }
      if (storageOpen) { storageSheetRef.current?.dismiss(); return true; }
      return false; // nothing open here: back does what it does on the other tabs
    };
    const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => subscription.remove();
  }, [habitLinkChallenge, achievementsVisible, detailChallengeId, presetsOpen, storageOpen]));

  const isAchUnlocked = useCallback((id: AchievementId, achs: Achievement[]) => achs.some(a => a.id === id && a.unlockedAt), []);
  const queueNarrator = useCallback((ids: AchievementId[], currentAchs: Achievement[], firstTime = true) => {
    // Single-narration policy: when multiple achievements unlock —
    // either from one event or from two events arriving close in time
    // — show only ONE narration. The winner is decided by
    // ACHIEVEMENT_IMPORTANCE; the rest unlock silently and live in
    // the dossier.
    //
    // We set `currentNarrator` directly instead of pushing through
    // an intermediate queue + drain effect. The queue indirection
    // cost 2-3 extra render frames before the modal mounted and felt
    // like noticeable lag — the narration appeared a beat after the
    // action that triggered it.
    const toPlay = firstTime ? ids.filter(id => !isAchUnlocked(id, currentAchs)) : ids;
    if (!toPlay.length) return;
    const top = toPlay.reduce((best, id) =>
      (ACHIEVEMENT_IMPORTANCE[id] || 0) > (ACHIEVEMENT_IMPORTANCE[best] || 0) ? id : best
    , toPlay[0]);
    const newImp = ACHIEVEMENT_IMPORTANCE[top] || 0;
    const narr = ACHIEVEMENT_NARRATION[top];
    const item = { lines: narr.lines, dismissLabel: narr.dismiss, achievementId: top, tone: narr.tone, firstTime };
    setCurrentNarrator(prev => {
      // Already-playing narration wins by default — never interrupt
      // mid-typing. Only allow replacement if the new candidate is
      // strictly more important; otherwise drop it silently.
      if (!prev) return item;
      const prevImp = prev.achievementId ? (ACHIEVEMENT_IMPORTANCE[prev.achievementId] || 0) : -1;
      return newImp > prevImp ? item : prev;
    });
  }, [isAchUnlocked]);

  const handleAchievementQueue = useCallback((ids: AchievementId[]) => {
    // Use getState() — avoids stale closure on achievements
    const currentAchs = useAppStore.getState().achievements as Achievement[];
    let updated = [...currentAchs]; const newIds: AchievementId[] = [];
    for (const id of ids) {
      if (!updated.some(a => a.id === id && a.unlockedAt)) {
        const def = ACHIEVEMENT_DEFS.find(d => d.id === id);
        if (def) { updated.push({ ...def, unlockedAt: Date.now() }); newIds.push(id); }
      }
    }
    const unlocked = updated.filter(a => a.unlockedAt).length;
    if (unlocked >= 5 && !updated.some(a => a.id === 'you_were_watched' && a.unlockedAt)) {
      const def = ACHIEVEMENT_DEFS.find(d => d.id === 'you_were_watched');
      if (def) { updated.push({ ...def, unlockedAt: Date.now() }); newIds.push('you_were_watched'); }
    }
    if (!newIds.length) return;
    setAchievements(updated); queueNarrator(newIds, currentAchs, true);
  }, [setAchievements, queueNarrator]);

  // A challenge can fail while this tab is closed (lib/challengeActions.ts). One that was
  // brought back before and failed again is remembered here.
  const failedAgain = challenges.some(c => c.deadState === 'dead' && c.resurrectedBefore);
  useEffect(() => {
    if (failedAgain && !isAchUnlocked('recidivist', useAppStore.getState().achievements as Achievement[])) handleAchievementQueue(['recidivist']);
  }, [failedAgain, isAchUnlocked, handleAchievementQueue]);

  const openAddEditSheet = useCallback((task?: Challenge) => {
    if (task) {
      setEditingChallenge(task); setTitle(task.title); setTargetV(task.target.toString()); setUnit(task.unit);
      setDescription(task.description || '');
      setDeadlineTs(task.deadlineTs); setUrgencyStyle(task.urgencyStyle || 'auto'); setReward(task.reward || ''); setPunishment(task.punishment || ''); setMilestones(task.milestones || []); setColor(task.color); setIcon(task.icon); setCalOpen(false);
      // Hydrate notes — prefer the new dated entries; if the challenge
      // only has the legacy `note` string, migrate it to a single entry
      // stamped at the challenge's createdAt so the user sees it dated.
      if (task.noteEntries && task.noteEntries.length > 0) {
        setNoteEntries(task.noteEntries);
      } else if (task.note?.trim()) {
        setNoteEntries([{ id: 'legacy_' + task.id, text: task.note.trim(), createdAt: task.createdAt }]);
      } else {
        setNoteEntries([]);
      }
      // Capsule state is intentionally NOT rehydrated when one already
      // exists — the section is hidden in the edit sheet and the seal
      // is set-once. Reset the form fields to their defaults so any
      // stale state from a previous open doesn't accidentally bleed
      // into the save logic.
      setCapsuleEnabled(false);
      setCapsuleMessage('');
    } else {
      setEditingChallenge(null); setTitle(''); setTargetV(''); setUnit('');
      setDescription('');
      setNoteEntries([]);
      setDeadlineTs(undefined); setUrgencyStyle('auto'); setReward(''); setPunishment(''); setMilestones([]); setNewMs(''); setColor(CHALLENGE_DEFAULT); setIcon('target'); setCalOpen(false);
      setCapsuleEnabled(false); setCapsuleMessage('');
    }
    setAddEditOpen(true);
  }, []);

  // Pick a preset → create the challenge directly. No editor stop-over,
  // no second confirmation. The preset's explainer becomes the private
  // `note` so the user retains the context of why they took it. They
  // can still edit name, target, deadline, milestones from the active
  // card afterward — but the default flow is "tap, it's done".
  const openWithPreset = useCallback((preset: ChallengePreset) => {
    const now = Date.now();
    const newChallenge: Challenge = {
      id: 'c_' + now.toString(36),
      title: preset.name,
      icon: preset.icon,
      color: preset.color,
      current: 0,
      target: preset.target,
      unit: preset.unit,
      deadlineTs: now + preset.durationDays * 86400000,
      urgencyStyle: 'auto',
      createdAt: now,
      milestones: (preset.milestones || []).map(m => ({ ...m })),
      links: [],
      ledger: [],
      cadence: inferChallengeCadence(preset.target, preset.unit),
      deadState: 'active',
      // The preset's explainer becomes the static description — it's
      // a description of the rule, not a journal entry, so it belongs
      // in `description` rather than getting an artificial date stamp.
      description: preset.explainer,
      presetId: preset.id,
    };
    const next = [...(useAppStore.getState().challenges as Challenge[]), newChallenge];
    setChallenges(next);
    // Counts toward what a first challenge unlocks, like one written by hand.
    useAppStore.getState().incrementTotalChallengesCreated();
    presetsSheetRef.current?.dismiss();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }, [setChallenges]);

  // ── One-active-preset-at-a-time gate ─────────────────────────────────
  // The one-at-a-time rule applies to PRESETS specifically. A user can
  // have any number of custom challenges running in parallel — those
  // are their own ambitions and we don't gate them. But preset picks
  // are limited to one active at a time, both because the catalogue is
  // designed to thin out (each picked preset disappears) and because
  // running ten different cult challenges at once is exactly the
  // anti-pattern this app is built against.
  const hasActivePreset = useMemo(
    () => (challenges as Challenge[]).some(c => !!c.presetId && (c.deadState === 'active' || c.deadState === 'resurrected')),
    [challenges]
  );
  // One-at-a-time is enforced here: if a preset is already running, every entry point
  // (+ long-press, empty-state CTA, the "Start from a preset" row in the add sheet)
  // raises a warning overlay that names the rule, instead of silently no-opping.
  const handleOpenPresets = useCallback(() => {
    if (hasActivePreset) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setPresetLimitWarning(true);
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    presetsSheetRef.current?.present();
  }, [hasActivePreset]);
  // Invoked from inside the add sheet. The picker is a gorhom bottom sheet (it lives in
  // the JS-root portal), so it can't render above the fullScreen add Modal — dismiss that
  // first, then present once it's gone. When blocked we leave the add sheet open; the
  // warning overlay is a Modal, so it stacks above it.
  const openPresetsFromAdd = useCallback(() => {
    if (hasActivePreset) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setPresetLimitWarning(true);
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setAddEditOpen(false);
    setTimeout(() => presetsSheetRef.current?.present(), 320);
  }, [hasActivePreset]);
  const handleOpenAddSheet = useCallback(() => {
    openAddEditSheet();
  }, [openAddEditSheet]);

  // A draft becomes a real challenge that starts with its work already on the bar.
  const startDraft = useCallback((d: Draft) => {
    const now = Date.now();
    const end = new Date(now + d.days * 86_400_000); end.setHours(23, 59, 59, 999);
    const unit = draftUnit(d);
    const created: Challenge = {
      id: now.toString(), title: draftTitle(d), icon: DRAFT_ICON[d.kind], color: draftColor(d),
      current: d.current, target: d.target, unit, deadlineTs: end.getTime(), createdAt: now,
      links: [], ledger: d.current > 0 ? [makeLedgerEntry(d.current, 'manual')] : [], logDates: [],
      cadence: inferChallengeCadence(d.target, unit), deadState: 'active', presetId: draftPresetId(d.kind),
    } as Challenge;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    [130, 260].forEach(ms => setTimeout(() => Haptics.selectionAsync(), ms));
    const current = useAppStore.getState().challenges as Challenge[];
    saveChallenges([...current, created], true);
    useAppStore.getState().incrementTotalChallengesCreated();
    if (current.length + 1 >= 5) handleAchievementQueue(['architect']);
  }, [handleAchievementQueue]);

  const handleSaveChallenge = useCallback(async () => {
    if (!title.trim() || !targetV.trim()) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const data = { title, description, target: parseInt(targetV) || 100, unit: unit || tr('Units'), noteEntries, note: undefined, deadlineTs, urgencyStyle, reward, punishment, milestones, color, icon };
    const currentChallenges = useAppStore.getState().challenges as Challenge[];
    const wantsCapsule = capsuleEnabled && capsuleMessage.trim().length > 0;

    // Resolve the challenge ID up front so a fresh capsule note can reference it.
    const challengeId = editingChallenge ? editingChallenge.id : Date.now().toString();

    // ── Sync the capsule note (create / update / clear) ─────────────────────────
    const addOrUpdateNote = useAppStore.getState().addOrUpdateNote;
    const existingNoteId = editingChallenge?.linkedCapsuleNoteId;
    let linkedCapsuleNoteId: string | undefined = existingNoteId;

    if (existingNoteId) {
      // A capsule has already been sealed for this challenge. The UI
      // for it is hidden in the edit sheet (the user shouldn't be
      // reminded that a future-self message is waiting), and the seal
      // is set-once — no edit, no remove. Skip all capsule mutations.
    } else if (wantsCapsule) {
      const noteId = `cap_${challengeId}`;
      const existingNote = (useAppStore.getState().notes as Note[]).find(n => n.id === noteId);
      const capsuleNote: Note = {
        id: noteId,
        title: tr('Finish line — {title}', { title: title.trim() }),
        group: 'capsules',
        content: capsuleMessage.trim(),
        color,
        createdAt: existingNote?.createdAt ?? Date.now(),
        isPinned: false,
        isLocked: false,
        order: existingNote?.order ?? -Date.now(),
        status: 'active',
        isSealed: true,
        // No date — it unlocks on the challenge event, not the calendar.
        unlockOnChallengeId: challengeId,
      };
      addOrUpdateNote(capsuleNote);
      linkedCapsuleNoteId = noteId;
    }

    const enrichedData = { ...data, linkedCapsuleNoteId };

    if (editingChallenge) {
      saveChallenges(currentChallenges.map(c => c.id === editingChallenge.id ? settleChallenge({ ...c, ...enrichedData }, Date.now()) : c));
    } else {
      const newC: Challenge = { id: challengeId, current: 0, createdAt: Date.now(), links: [], ledger: [], cadence: inferChallengeCadence(data.target, data.unit), deadState: 'active', logDates: [], ...enrichedData } as any;
      saveChallenges([...currentChallenges, newC], true);
      // Monotonic unlock counter — first challenge unlocks MILESTONES.
      useAppStore.getState().incrementTotalChallengesCreated();
      if (currentChallenges.length + 1 >= 5) handleAchievementQueue(['architect']);
    }
    setEditingChallenge(null);
    setAddEditOpen(false);
  }, [title, description, targetV, unit, noteEntries, deadlineTs, urgencyStyle, reward, punishment, milestones, color, icon, editingChallenge, handleAchievementQueue, capsuleEnabled, capsuleMessage]);

  const updateProgress = useCallback((challengeId: string, amount: number, source: LedgerSource = 'manual') => {
    const currentChallenges = useAppStore.getState().challenges as Challenge[];
    const challenge = currentChallenges.find(c => c.id === challengeId);
    if (!challenge) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (amount > 0) {
      const today = todayDateStr();
      useAppStore.getState().autoCheckIntentsForChallenge(challengeId, today);
    }
    const was = challenge.current >= challenge.target;
    const next = Math.max(0, Math.min(challenge.target, challenge.current + amount));
    const now = Date.now();
    // What was really applied: at 0 or at the target it can be less than `amount`.
    const logged = logProgress(challenge, makeLedgerEntry(next - challenge.current, source));

    if (!was && next >= challenge.target) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (source === 'manual') playSfx('success');
      const currentAchs = useAppStore.getState().achievements as Achievement[];
      const isFirst = !currentAchs.some(a => a.id === 'first_blood' && a.unlockedAt);
      const wasRes = !!(challenge.wasResurrected || challenge.deadState === 'resurrected');
      const updated = settleChallenge({ ...logged, wasResurrected: wasRes || undefined }, now);
      saveChallenges(currentChallenges.map(c => c.id === (updated as any).id ? updated : c), true);
      setDetailChallengeId(prev => prev === challengeId ? null : prev);

      const achievementIds: AchievementId[] = isFirst ? ['first_blood', 'narrator_noticed'] : [];
      if (wasRes) achievementIds.push('risen');
      if (now - challenge.createdAt >= 90 * 24 * 60 * 60 * 1000) achievementIds.push('the_long_game');
      const recentlyCompleted = currentChallenges.filter(c => c.deadState === 'achieved' && c.achievedAt && now - c.achievedAt < SEVEN_DAYS_MS);
      if (recentlyCompleted.length >= 1) achievementIds.push('momentum');

      setCompletionCeremony({ challenge: { ...challenge, current: next }, isFirst, wasResurrected: wasRes });
      if (achievementIds.length > 0) handleAchievementQueue(achievementIds);
    } else {
      if (source === 'manual') playSfx('tap');
      const updated = settleChallenge(logged, now);
      saveChallenges(currentChallenges.map(c => c.id === (updated as any).id ? updated : c));

      const hr = new Date().getHours();
      const achievementIds: AchievementId[] = [];
      if (hr >= 0 && hr < 4) achievementIds.push('insomniac');
      const consecutiveDays = consecutiveDaysEndingToday(logged.logDates ?? []);
      if (consecutiveDays >= 7) achievementIds.push('obsessive');
      if (achievementIds.length > 0) handleAchievementQueue(achievementIds);
    }
  }, [handleAchievementQueue]);

  const addMs = () => { if (!newMs.trim()) return; Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setMilestones(p => [...p, { id: Date.now().toString(), text: newMs.trim(), completed: false }]); setNewMs(''); };

  // Going to the graveyard or the trash is not asked about: it can be taken back. A narration
  // or ceremony may start with it, and the offer waits until that is over.
  useEffect(() => {
    if (!offer || currentNarrator || completionCeremony) return;
    offerUndo('challenges', offer.message, offer.undo);
    setOffer(null);
  }, [offer, currentNarrator, completionCeremony]);
  const putAway = useCallback((id: string, to: 'buried' | 'trash') => {
    const all = useAppStore.getState().challenges as Challenge[];
    const was = all.find(c => c.id === id);
    if (!was) return;
    if (detailPage.current) { setSinking(was); detailPage.current.leave(); }
    const now = Date.now();
    saveChallenges(all.map(c => c.id === id ? { ...c, deadState: to, ...(to === 'buried' ? { buriedAt: now } : { deletedAt: now }) } : c), true);
    setOffer({ message: to === 'buried' ? TO_GRAVEYARD : TO_TRASH, undo: () => saveChallenges((useAppStore.getState().challenges as Challenge[]).map(c => c.id === id ? putBack(c, was) : c), true) });
  }, []);
  const requestDeleteForever = useCallback((c: Challenge) => setSoftDeleteTarget(c), []);
  const confirmDeleteForever = useCallback(() => {
    if (!softDeleteTarget) return;
    saveChallenges((useAppStore.getState().challenges as Challenge[]).filter(c => c.id !== softDeleteTarget.id), true);
    setSoftDeleteTarget(null);
  }, [softDeleteTarget]);
  const restoreFromTrash = useCallback((id: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    saveChallenges((useAppStore.getState().challenges as Challenge[]).map(c => c.id === id ? { ...c, deadState: 'active' as DeadState, deletedAt: undefined } : c), true);
    handleAchievementQueue(['archaeologist']);
  }, [handleAchievementQueue]);
  // Bulk-purge the whole trash — the "Purge all" counterpart to per-item
  // Delete Forever. Confirmed through the same SoftDeleteOverlay.
  const confirmPurgeAll = useCallback(() => {
    saveChallenges((useAppStore.getState().challenges as Challenge[]).filter(c => c.deadState !== 'trash'), true);
    setPurgeAllVisible(false);
  }, []);

  const bury = useCallback((c: Challenge) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    putAway(c.id, 'buried');
    const buriedCount = (useAppStore.getState().challenges as Challenge[]).filter(x => x.deadState === 'buried').length;
    const currentAchs = useAppStore.getState().achievements as Achievement[];
    const ids: AchievementId[] = [];
    if (buriedCount === 1 && !isAchUnlocked('initiation', currentAchs)) ids.push('initiation');
    if (buriedCount >= 3 && !isAchUnlocked('graveyard_grows', currentAchs)) ids.push('graveyard_grows');
    if (buriedCount >= 5 && !isAchUnlocked('ghost', currentAchs)) ids.push('ghost');
    if (ids.length > 0) handleAchievementQueue(ids);
  }, [putAway, isAchUnlocked, handleAchievementQueue]);

  const handleBringBack = useCallback((id: string, deadline: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    saveChallenges((useAppStore.getState().challenges as Challenge[]).map(c => c.id === id ? bringBack(c, deadline, Date.now()) : c), true);
    handleAchievementQueue(['second_chance', 'narrator_noticed']);
  }, [handleAchievementQueue]);

  const saveHabitLinks = useCallback((challengeId: string, links: ChallengeLink[]) => {
    // The modal already owns the full per-link config (which habits, whether
    // each auto-advances, and by how much), so we write it straight through.
    const updated = (useAppStore.getState().challenges as Challenge[]).map(c =>
      c.id === challengeId ? { ...c, links } : c
    );
    saveChallenges(updated);
  }, []);
  const handleMarkIncomplete = useCallback((c: Challenge) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    saveChallenges((useAppStore.getState().challenges as Challenge[]).map(x => x.id === c.id ? { ...logProgress(x, makeLedgerEntry(-Math.min(1, x.current), 'manual')), deadState: 'active' as DeadState, achievedAt: undefined } : x), true);
  }, []);

  // ─── DATA PREP ───
  const trashChallenges = useMemo(() => challenges.filter(c => c.deadState === 'trash'), [challenges]);
  // Preset IDs that the picker should HIDE — currently active states
  // (active / dead / resurrected) and 'achieved' (already won). We
  // intentionally do NOT include 'buried' or 'trash' here, so failed
  // or removed preset challenges return to the catalogue and can be
  // taken again.
  const takenPresetIds = useMemo(() => {
    const out = new Set<string>();
    for (const c of challenges) {
      if (!c.presetId) continue;
      if (c.deadState === 'active' || c.deadState === 'dead' || c.deadState === 'resurrected' || c.deadState === 'achieved') {
        out.add(c.presetId);
      }
    }
    return out;
  }, [challenges]);

  const today = useToday();
  // Challenges drafted from what he has already done (lib/challengeDrafts.ts).
  const draftSessions = useAppStore(st => st.deepWorkSessions);
  const draftTasks = useAppStore(st => st.tasks);
  const draftHabits = useAppStore(st => st.habits);
  const drafts = useMemo(
    () => makeDrafts({ sessions: draftSessions, tasks: draftTasks as any, habits: draftHabits as Habit[], challenges: challenges as Challenge[], today }),
    [draftSessions, draftTasks, draftHabits, challenges, today],
  );
  const todayLabel = useMemo(() => {
    // 3-letter month abbreviations to match Tasks/Notes/Habits/Timeline
    // headers. The full names live in SHAMSI_MONTHS / GREG_MONTHS for
    // calendar use and other surfaces; the tab header is the only
    // place we want them shortened.
    const d = dayToDate(today);
    if (calSystem === 'shamsi') { const s = getShamsiDateParts(d); return withWeekday(WEEKDAYS[d.getDay()], monthDay(SHAMSI_MONTHS_SHORT[s.month - 1], s.day)); }
    return withWeekday(WEEKDAYS[d.getDay()], gregorianDate(d));
  }, [calSystem, today]);

  // Stable, so the memoized parts of the page rest while something is logged.
  const detailOnToggleMilestone = useCallback((mid: string) => {
    if (!detailChallengeId) return;
    const cur = useAppStore.getState().challenges as Challenge[];
    saveChallenges(cur.map(x => x.id === detailChallengeId
      ? { ...x, milestones: (x.milestones || []).map(m => m.id === mid ? { ...m, completed: !m.completed } : m) }
      : x));
  }, [detailChallengeId]);
  const detailOnAddNote = useCallback((text: string) => {
    if (!detailChallengeId) return;
    const cur = useAppStore.getState().challenges as Challenge[];
    const entry: NoteEntry = { id: `n_${Date.now().toString(36)}`, text, createdAt: Date.now() };
    saveChallenges(cur.map(x => x.id === detailChallengeId
      ? { ...x, noteEntries: [entry, ...(x.noteEntries || [])] }
      : x));
  }, [detailChallengeId]);
  const detailOnEditNote = useCallback((noteId: string, newText: string) => {
    if (!detailChallengeId) return;
    const cur = useAppStore.getState().challenges as Challenge[];
    saveChallenges(cur.map(x => x.id === detailChallengeId
      ? { ...x, noteEntries: (x.noteEntries || []).map(e => e.id === noteId ? { ...e, text: newText } : e) }
      : x));
  }, [detailChallengeId]);
  const detailOnRemoveNote = useCallback((noteId: string) => {
    if (!detailChallengeId) return;
    const cur = useAppStore.getState().challenges as Challenge[];
    saveChallenges(cur.map(x => x.id === detailChallengeId
      ? { ...x, noteEntries: (x.noteEntries || []).filter(e => e.id !== noteId) }
      : x));
  }, [detailChallengeId]);
  const detailOnClosed = useCallback(() => { setDetailChallengeId(null); setSinking(null); }, []);

  const openChallenge = useCallback((c: Challenge, place: Place | null) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSinking(null);
    setOpenedFrom(place);
    setDetailChallengeId(c.id);
  }, []);
  const earned = achievements.filter(a => a.unlockedAt).length;
  const openLedger = () => setLedgerOpen(true);
  const openAchievements = () => setAchievementsVisible(true);
  const openTrash = () => storageSheetRef.current?.present();
  const seeWon = () => { if (challenges.filter(c => c.deadState === 'achieved').length >= 5) handleAchievementQueue(['witness']); };
  const holdChallenge = useCallback((c: Challenge) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); setActionsFor(c); }, []);
  /** The + on a card. Taken back, neither the challenge nor today's plan remembers it. */
  const logFromCard = useCallback((c: Challenge) => {
    const planned = new Set(useAppStore.getState().intents.filter(i => !i.completed && i.sourceType === 'challenge' && i.sourceId === c.id).map(i => i.id));
    updateProgress(c.id, 1);
    const { challenges: all, intents } = useAppStore.getState();
    const now = (all as Challenge[]).find(x => x.id === c.id);
    // The last one has its own ceremony.
    if (!now || now.deadState !== 'active' || now.current === c.current) return;
    const ticked = new Set(intents.filter(i => i.completed && planned.has(i.id)).map(i => i.id));
    setOffer({
      message: tr('Logged: {count} {unit}', { count: ratio(now.current, now.target), unit: now.unit }),
      undo: () => {
        saveChallenges((useAppStore.getState().challenges as Challenge[]).map(x => x.id === c.id ? logProgress(x, makeLedgerEntry(-Math.min(1, x.current), 'manual')) : x));
        if (ticked.size) useAppStore.setState(st => ({ intents: st.intents.map(i => ticked.has(i.id) ? { ...i, completed: false } : i) }));
      },
    });
  }, [updateProgress]);
  const actionHandlers = useMemo(() => ({
    onEdit: (c: Challenge) => openAddEditSheet(c),
    onLinkHabits: linkedHabitsUnlocked ? (c: Challenge) => { markDotSeen(FEATURE_IDS.LINKED_HABITS); setHabitLinkChallenge(c); } : undefined,
    onReopen: (c: Challenge) => { if (detailPage.current) { setSinking(c); detailPage.current.leave(); } handleMarkIncomplete(c); },
    onTrash: (c: Challenge) => putAway(c.id, 'trash'),
  }), [openAddEditSheet, linkedHabitsUnlocked, markDotSeen, handleMarkIncomplete, putAway]);

  // ── Unlock arc gate ──────────────────────────────────────────────────────
  // Hidden before day 2. On day 2 the tab appears as a teaser — a shimmer + a
  // literal 24h countdown stamped at first appearance (challengesTeaserSeenAt,
  // set in app/_layout). After that 24h the four conditions show — their data
  // has been accruing silently since install, so an active user can land here
  // already met. Meeting all four + tapping UNLOCK flips challengesUnlocked for
  // good. "Show me everything" users skip the whole arc via allFeaturesUnlocked.
  if (!allFeaturesUnlocked && !challengesUnlocked) {
    if (daysSinceInstall < 2) return <Redirect href={'/(tabs)' as any} />;
    if (!revealReached) {
      // onReveal fires the instant the countdown hits zero, so we flip to the
      // conditions live — never sitting at 00:00:00, never needing a tab reopen.
      return <ChallengeTeaser theme={theme} revealAt={revealAt} onReveal={() => setRevealReached(true)} />;
    }
    // Fade the gate in so the reveal animates instead of hard-cutting — the
    // LockScreen's own ring sweep + staggered rows then play as the reveal.
    // The redesigned LockScreen owns the final unlock moment (haptic + burst +
    // ring pulse), then calls onUnlock ~1s later — so that's just the gate flip.
    return (
      <Reanimated.View style={{ flex: 1 }} entering={FadeIn.duration(450)}>
        <LockGate onUnlock={() => setChallengesUnlocked(true)} onAwaken={awaken} theme={theme} />
      </Reanimated.View>
    );
  }

  const screen = (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <BottomSheetModalProvider>
        <View style={[styles.container, { backgroundColor: theme.bg, paddingTop: insets.top }]}>
          <StatusBar barStyle={isDarkMode ? 'light-content' : 'dark-content'} />

          {/* ── HEADER ── */}
          <View style={{ paddingHorizontal: 24, paddingTop: 30, paddingBottom: 15, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View>
              <Text style={{ fontSize: 36, fontWeight: '900', color: theme.textMain, letterSpacing: -1 }}>{tr('Challenges.')}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 3 }}>
                <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '700' }}>{todayLabel}</Text>
                <TouchableOpacity onPress={toggleCalendar} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}>
                  <Text style={{ fontSize: 9, color: theme.textSub, opacity: 0.5, fontWeight: '900', letterSpacing: 0.5 }}>• {calSystem === 'shamsi' ? tr('SHAMSI') : tr('GREGORIAN')}</Text>
                </TouchableOpacity>
              </View>
            </View>
            {/* Creates one; held, it opens the ready-made ones. */}
            <TouchableOpacity
              onPress={handleOpenAddSheet}
              onLongPress={handleOpenPresets}
              delayLongPress={350}
              hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
              accessibilityRole="button" accessibilityLabel={tr('New challenge')}
            >
              <Feather name="plus-circle" size={22} color={theme.textMain} />
            </TouchableOpacity>
          </View>

          <ChallengeLists
            challenges={challenges} theme={theme} calSystem={calSystem} sweep={rosterAnimKey}
            achievements={earned}
            ledger={!(ledgerUnlocked || stakes.length) ? null : !stakes.length ? tr('Tap to set a stake') : ledgerUnsettled ? tr('{ledgerUnsettled} to settle', { ledgerUnsettled }) : tr('All settled')}
            unsettled={ledgerUnsettled > 0}
            onOpen={openChallenge} onHold={holdChallenge} onLog={logFromCard}
            onLedger={openLedger} onAchievements={openAchievements} onTrash={openTrash} onSeeWon={seeWon}
            onPresets={handleOpenPresets} onAdd={handleOpenAddSheet}
            drafts={drafts} onStartDraft={startDraft}
          />

          {/* ── ADD/EDIT ── the same tall sheet as for tasks and habits. A window of its
              own, so it stacks above an open challenge. */}
          <Sheet
            visible={addEditOpen} onClose={() => setAddEditOpen(false)} theme={theme} tall
            header={
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: theme.border }}>
                <Pressable onPress={() => setAddEditOpen(false)} hitSlop={15}>
                  <Text style={{ color: theme.textSub, fontSize: 14, fontWeight: '700' }}>{tr('Cancel')}</Text>
                </Pressable>
                <Pressable
                  onPress={handleSaveChallenge}
                  disabled={!(title.trim() && targetV.trim())}
                  style={{ paddingHorizontal: 16, paddingVertical: 8, borderRadius: 100, backgroundColor: title.trim() && targetV.trim() ? theme.textMain : theme.border }}
                >
                  <Text style={{ color: title.trim() && targetV.trim() ? theme.bg : theme.textSub, fontWeight: '800', fontSize: 13 }}>
                    {editingChallenge ? tr('Save') : tr('Create')}
                  </Text>
                </Pressable>
              </View>
            }
          >
                <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={editorTop} style={{ flex: 1 }}>
                  <ScrollView
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 20, paddingBottom: 80 }}
                    keyboardShouldPersistTaps="handled"
                    keyboardDismissMode="on-drag"
                  >
              {/* Start-from-a-preset — only when creating. Closes this sheet and opens
                  the picker (or warns if a preset is already running). Editing an
                  existing challenge has no use for it. */}
              {!editingChallenge ? (
                <TouchableOpacity
                  onPress={openPresetsFromAdd}
                  activeOpacity={0.85}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.bg, marginBottom: 24 }}
                >
                  <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: hexToRgba(theme.textMain, 0.06), alignItems: 'center', justifyContent: 'center' }}>
                    <Feather name="grid" size={16} color={theme.textMain} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: '800' }}>{tr('Start from a preset')}</Text>
                    <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '500', marginTop: 2 }}>{tr('Curated and ready — one preset at a time.')}</Text>
                  </View>
                  <Feather name={dirIcon('chevron-right')} size={18} color={theme.textSub} />
                </TouchableOpacity>
              ) : null}
              <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 12 }}>{tr('WHAT IS IT')}</Text>
              <TextInput
                style={[
                  styles.inputTitle,
                  {
                    color: theme.textMain,
                    textAlign: inputAlignFor(inputIsRtl(title)),
                    writingDirection: isRtl(title) ? 'rtl' : 'ltr',
                  },
                ]}
                placeholder={tr('Name your challenge')}
                placeholderTextColor={theme.isDark ? theme.textSub : theme.border}
                value={title}
                onChangeText={setTitle}
              />

              <View style={{ flexDirection: 'row', gap: 12, marginBottom: 24 }}>
                <TextInput style={[styles.inputSub, { color: theme.textMain, flex: 1 }]} placeholder={tr('Target (e.g. 100)')} placeholderTextColor={theme.isDark ? theme.textSub : theme.border} value={num(targetV)} onChangeText={(v) => setTargetV(toLatinDigits(v))} keyboardType="numeric" />
                <TextInput
                  style={[styles.inputSub, { color: theme.textMain, flex: 1, textAlign: inputAlignFor(inputIsRtl(unit)), writingDirection: isRtl(unit) ? 'rtl' : 'ltr' }]}
                  placeholder={tr('Unit (e.g. Hours)')}
                  placeholderTextColor={theme.isDark ? theme.textSub : theme.border}
                  value={unit}
                  onChangeText={setUnit}
                />
              </View>

              {/* Description — static "what is this challenge about"
                  copy. Notes (the dated journal entries) are intentionally
                  NOT in this sheet anymore — they live in the detail view
                  where the user does the actual writing/reading. */}
              <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 10 }}>{tr('DESCRIPTION')}</Text>
              <TextInput
                style={{
                  color: theme.textMain,
                  fontSize: 15,
                  fontWeight: '500',
                  lineHeight: 22,
                  paddingVertical: 12,
                  paddingHorizontal: 0,
                  minHeight: 60,
                  textAlignVertical: 'top',
                  marginBottom: 24,
                  borderBottomWidth: 1,
                  borderBottomColor: theme.border,
                  textAlign: inputAlignFor(inputIsRtl(description)),
                  writingDirection: isRtl(description) ? 'rtl' : 'ltr',
                }}
                placeholder={tr('What is this challenge about?')}
                placeholderTextColor={theme.isDark ? theme.textSub : theme.border}
                value={description}
                onChangeText={setDescription}
                multiline
              />

              <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 12 }}>{tr('SCHEDULE')}</Text>

              {/* Selected deadline — prominent header. The previous
                  toggle ("Set Deadline & Reminders") gated all this
                  behind one click; making the picker live by default
                  removes that step and lets the user see the answer
                  to "when is this due?" the moment the sheet opens. */}
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 14 }}>
                <View>
                  <Text style={{ color: theme.textMain, fontSize: 22, fontWeight: '700', letterSpacing: -0.5 }}>
                    {deadlineTs ? formatDeadlineFull(deadlineTs, calSystem) : tr('No deadline')}
                  </Text>
                  {deadlineTs ? (
                    <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', marginTop: 2 }}>
                      {(() => {
                        const days = Math.ceil((deadlineTs - Date.now()) / 86400000);
                        if (days < 0) return tr('{days} days overdue', { days: Math.abs(days) });
                        if (days === 0) return tr('Today');
                        if (days === 1) return tr('Tomorrow');
                        return tr('In {days} days', { days });
                      })()}
                    </Text>
                  ) : null}
                </View>
                {deadlineTs ? (
                  <TouchableOpacity
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setDeadlineTs(undefined);
                    }}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <Text style={{ color: theme.danger, fontSize: 12, fontWeight: '700' }}>{tr('Clear')}</Text>
                  </TouchableOpacity>
                ) : null}
              </View>

              {/* Quick-pick chips — the common case for a 30/60/90-day
                  challenge. Tapping a chip stamps the deadline at end-
                  of-day so the calendar/time inputs are optional unless
                  the user wants to fine-tune. Horizontal scroll uses the
                  gesture-handler ScrollView so the bottom sheet's
                  vertical pan handler doesn't intercept side swipes. */}
              <GHScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingVertical: 2, marginBottom: 16 }}
              >
                <GlidePills
                  ids={DEADLINE_QUICK_PICKS.map(({ days }) => String(days))}
                  // Compared by day, so a quick-pick stays selected even after the user tweaks the time on top of it.
                  value={DEADLINE_QUICK_PICKS.map(({ days }) => String(days)).find(days => !!deadlineTs && Math.abs(deadlineTs - endOfDayIn(Number(days))) < 86400000 / 2)}
                  onPress={days => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setDeadlineTs(endOfDayIn(Number(days))); }}
                  style={{ gap: 8 }} chip={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, borderWidth: 1 }} off={{ borderColor: theme.border }} on={theme.textMain}
                >
                  {(id, on) => <Text style={{ color: on ? theme.bg : theme.textMain, fontSize: 12, fontWeight: '700' }}>{DEADLINE_QUICK_PICKS.find(({ days }) => String(days) === id)?.label}</Text>}
                </GlidePills>
              </GHScrollView>

              {/* Calendar — collapsed by default. Tapping "Pick exact
                  date" reveals the month grid for fine-grained control. */}
              <TouchableOpacity
                onPress={() => { LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); setCalOpen(!calOpen); }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: calOpen ? 12 : 20 }}
              >
                <Feather name={calOpen ? 'chevron-down' : 'chevron-right'} size={14} color={theme.textSub} />
                <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '700' }}>
                  {calOpen ? tr('Hide calendar') : tr('Pick exact date')}
                </Text>
              </TouchableOpacity>

              {calOpen ? (
                <View style={{ backgroundColor: theme.bg, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: theme.border, marginBottom: 20 }}>
                  <CalendarPicker value={deadlineTs} onChange={setDeadlineTs} theme={theme} calSystem={calSystem} />
                </View>
              ) : null}

              {/* No time-of-day input — challenges are date-bound. The
                  deadline is "by the end of this day" implicitly. If
                  reminders need to fire at a specific moment later,
                  that's a separate notification setting, not part of
                  the deadline definition itself. */}
              <View style={{ marginBottom: 4 }} />

              {/* Urgency style is always 'auto' — calculated from the
                  deadline distance. The manual picker was removed; the
                  data field on Challenge stays so getUrgencyLevel can
                  still consult it if a future surface needs to override. */}

              <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 10, marginTop: 20 }}>{tr('STAKES')}</Text>
              <View style={{ flexDirection: 'row', gap: 12, marginBottom: 24 }}>
                <TextInput
                  style={[styles.inputSub, { color: theme.textMain, flex: 1, textAlign: inputAlignFor(inputIsRtl(reward)), writingDirection: isRtl(reward) ? 'rtl' : 'ltr' }]}
                  placeholder={tr('Reward')} placeholderTextColor={theme.isDark ? theme.textSub : theme.border} value={reward} onChangeText={setReward}
                />
                <TextInput
                  style={[styles.inputSub, { color: theme.textMain, flex: 1, textAlign: inputAlignFor(inputIsRtl(punishment)), writingDirection: isRtl(punishment) ? 'rtl' : 'ltr' }]}
                  placeholder={tr('Consequence')} placeholderTextColor={theme.isDark ? theme.textSub : theme.border} value={punishment} onChangeText={setPunishment}
                />
              </View>

              {/* MILESTONES — gated on the first-challenge unlock. Absent when
                  locked (i.e. while creating the very first challenge); appears
                  for every challenge created after one exists. */}
              {milestonesUnlocked ? (
              <Reanimated.View entering={FadeIn.duration(300)}>
              <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 12 }}>{tr('MILESTONES')}</Text>
              {milestones.map((m, i) => {
                const mRtl = isRtl(m.text);
                return (
                <View key={m.id} style={{ flexDirection: rowFor(mRtl), alignItems: 'center', paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: theme.border }}>
                  {/* Tap the row body to toggle completion. The X
                      stays as a separate hit target for removal so a
                      user can't accidentally trash a milestone while
                      ticking it. */}
                  <TouchableOpacity
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setMilestones(p => p.map((x, j) => j === i ? { ...x, completed: !x.completed } : x));
                    }}
                    style={{ flexDirection: rowFor(mRtl), alignItems: 'center', flex: 1, paddingVertical: 4 }}
                  >
                    <View style={{ width: 18, height: 18, borderRadius: 5, borderWidth: 2, justifyContent: 'center', alignItems: 'center', borderColor: m.completed ? color : theme.border, backgroundColor: m.completed ? color : 'transparent', marginRight: mRtl !== IS_RTL ? 0 : 12, marginLeft: mRtl !== IS_RTL ? 12 : 0 }}>
                      {m.completed && <Feather name="check" size={10} color="#FFF" />}
                    </View>
                    <Text
                      style={{
                        color: m.completed ? theme.textSub : theme.textMain,
                        fontWeight: '700', flex: 1, fontSize: 13,
                        textDecorationLine: m.completed ? 'line-through' : 'none',
                        textAlign: textAlignFor(mRtl),
                        writingDirection: mRtl ? 'rtl' : 'ltr',
                      }}
                    >
                      {m.text}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => setMilestones(p => p.filter((_, j) => j !== i))} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                    <Feather name="x" size={13} color={theme.textSub} />
                  </TouchableOpacity>
                </View>
                );
              })}
              {milestones.length > 0 && <View style={{ height: 14 }} />}
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 24 }}>
                <TextInput
                  style={[styles.inputSub, { color: theme.textMain, flex: 1, textAlign: inputAlignFor(inputIsRtl(newMs)), writingDirection: isRtl(newMs) ? 'rtl' : 'ltr' }]}
                  placeholder={tr('Add milestone...')} placeholderTextColor={theme.isDark ? theme.textSub : theme.border}
                  value={newMs} onChangeText={setNewMs} onSubmitEditing={addMs} returnKeyType="done"
                />
                <TouchableOpacity onPress={addMs} style={{ backgroundColor: theme.textMain, borderRadius: 10, paddingHorizontal: 14, justifyContent: 'center' }}><Feather name="plus" size={16} color={theme.bg} /></TouchableOpacity>
              </View>
              </Reanimated.View>
              ) : null}

              {/* ── CAPSULE-LOCKED FINISH ──
                  Seal a message for the moment this challenge is achieved. The note
                  lives in Notes (capsules group) and unlocks automatically on completion.
                  Once a capsule HAS been sealed, the entire section is hidden — the
                  user shouldn't be reminded that a future-self message is waiting,
                  which is part of the surprise. They can't edit or remove it from
                  here either; the seal is set-once. */}
              {/* Capsule-locked finish — gated on CAPSULE_LOCK, which only
                  unlocks for users who discovered Sealing in Notes first
                  (day 10+). Absent otherwise. Also hidden once a capsule is
                  already sealed on this challenge (preserve the surprise). */}
              {(editingChallenge?.linkedCapsuleNoteId || !capsuleLockUnlocked) ? null : (
                <Reanimated.View entering={FadeIn.duration(300)}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, marginTop: 8 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5 }}>{tr('SEAL A MESSAGE FOR THE FINISH LINE')}</Text>
                    </View>
                    <Switch value={capsuleEnabled} onValueChange={(v) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setCapsuleEnabled(v); }} trackColor={{ true: theme.textMain }} thumbColor="#FFF" />
                  </View>
                  {capsuleEnabled && (
                    <View style={{ marginBottom: 24 }}>
                      <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '600', lineHeight: 16, marginBottom: 10, fontStyle: 'italic' }}>{tr('From past you to future you. Opens the moment you cross the line.')}</Text>
                      <TextInput
                        style={[styles.inputSub, { color: theme.textMain, minHeight: 96, textAlignVertical: 'top', fontStyle: 'normal' }]}
                        placeholder={tr('A letter to yourself, for the finish line')}
                        placeholderTextColor={theme.isDark ? theme.textSub : theme.border}
                        value={capsuleMessage}
                        onChangeText={setCapsuleMessage}
                        multiline
                      />
                    </View>
                  )}
                </Reanimated.View>
              )}

              <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 12, marginTop: 8 }}>{tr('AESTHETICS')}</Text>
              {/* Color picker — shared component (components/ColorPicker), premium palette. */}
              <ColorPicker colors={CHALLENGE_PALETTE} value={color} onChange={setColor} ringColor={theme.textMain} borderColor={theme.border} style={{ marginBottom: 16 }} />
              {/* Icon picker — horizontal scroll. Uses the gesture-handler-
                  aware ScrollView so the inner horizontal pan doesn't
                  fight the bottom sheet's vertical pan handler. */}
              <GHScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 10, paddingVertical: 2, marginBottom: 32 }}
              >
                {ICONS.map(ic => (
                  <TouchableOpacity
                    key={ic}
                    onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setIcon(ic); }}
                    style={{
                      width: 44, height: 44,
                      justifyContent: 'center', alignItems: 'center',
                      backgroundColor: icon === ic ? theme.textMain : theme.bg,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: icon === ic ? theme.textMain : theme.border,
                    }}
                  >
                    <Feather name={ic as any} size={18} color={icon === ic ? theme.bg : theme.textSub} />
                  </TouchableOpacity>
                ))}
              </GHScrollView>

              {/* Manage row — only for existing challenges. Link Habits
                  and Move to Trash were previously their own surfaces;
                  they live here now that the inline-expand pattern
                  replaced the full-screen detail modal. */}
              {editingChallenge ? (
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 8, marginBottom: 4 }}>
                  {/* Link Habits gated on LINKED_HABITS (2+ active challenges).
                      Absent before unlock; the dot sits on it until tapped.
                      Move to Trash stays regardless and takes the row when
                      Link Habits is hidden. */}
                  {linkedHabitsUnlocked ? (
                  <Reanimated.View entering={FadeIn.duration(300)} style={{ flex: 1 }}>
                  <TouchableOpacity
                    onPress={() => {
                      // Open habit-link modal ON TOP of the edit sheet
                      // — don't dismiss the sheet first. RN Modal stacks
                      // above the gorhom bottom sheet, so the user can
                      // close the link modal and land back in the same
                      // edit context with their form state intact.
                      markDotSeen(FEATURE_IDS.LINKED_HABITS);
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setHabitLinkChallenge(editingChallenge);
                    }}
                    style={{ paddingVertical: 13, borderRadius: 12, borderWidth: 1, borderColor: linkedHabitsIsNew ? '#3B82F6' : theme.border, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 }}
                  >
                    <Feather name="link-2" size={14} color={theme.textSub} />
                    <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '700' }}>{tr('Link Habits')}</Text>
                    {linkedHabitsIsNew ? (
                      <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: '#3B82F6' }} />
                    ) : null}
                  </TouchableOpacity>
                  </Reanimated.View>
                  ) : null}
                  <TouchableOpacity
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
                      setAddEditOpen(false);
                      putAway(editingChallenge.id, 'trash');
                    }}
                    style={{ flex: 1, paddingVertical: 13, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(244,63,94,0.3)', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 }}
                  >
                    <Feather name="trash-2" size={14} color={L1_COLOR} />
                    <Text style={{ color: L1_COLOR, fontSize: 12, fontWeight: '700' }}>{tr('Move to Trash')}</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
                  </ScrollView>
                </KeyboardAvoidingView>
          </Sheet>

          {/* ── PRESET PICKER ── opens via long-press on + or via the
              empty-state CTA. Single-pick by design: tap a preset card,
              the sheet dismisses and the editor opens with the preset's
              values pre-filled. */}
          <PresetPickerSheet ref={presetsSheetRef} theme={theme} takenPresetIds={takenPresetIds} onPick={openWithPreset} onOpenChange={setPresetsOpen} />

          {/* ── TRASH ── restore, or delete for good. Its link is at the end of the graveyard. */}
          <BottomSheetModal ref={storageSheetRef} animationConfigs={SHEET} onChange={index => setStorageOpen(index >= 0)} snapPoints={['85%']} backdropComponent={renderBackdrop} backgroundStyle={{ backgroundColor: theme.bg, borderRadius: 32 }} handleIndicatorStyle={{ backgroundColor: theme.border, width: 40, height: 5 }}>
            <View style={{ paddingHorizontal: 24, paddingTop: 10, paddingBottom: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View>
                <Text style={{ fontSize: 28, fontWeight: '900', color: theme.textMain, letterSpacing: -1 }}>{tr('Trash.')}</Text>
                <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '700', letterSpacing: 0.5, marginTop: 4, opacity: 0.8 }}>
                  {tr('AUTO-PURGE AFTER 30 DAYS')}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
                {trashChallenges.length > 0 && (
                  <TouchableOpacity onPress={() => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning); setPurgeAllVisible(true); }} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}><Text style={{ color: L1_COLOR, fontWeight: '800', fontSize: 14 }}>{tr('Purge all')}</Text></TouchableOpacity>
                )}
                <TouchableOpacity onPress={() => storageSheetRef.current?.dismiss()} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}><Feather name="x" size={24} color={theme.textMain} /></TouchableOpacity>
              </View>
            </View>
            <BottomSheetScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
              {trashChallenges.length === 0 ? (
                <EmptyState scene="bin" title={tr('Trash is empty.')} body={tr('A challenge you remove waits here for 30 days.')} theme={theme} />
              ) : trashChallenges.map(c => {
                const dl = trashDaysLeft(c, Date.now());
                return (
                  <View key={c.id} style={{ padding: 16, borderRadius: 14, borderWidth: 1, borderColor: hexToRgba('#F59E0B', 0.15), backgroundColor: theme.surface, marginBottom: 10 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                      <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: c.color }} />
                      <Text
                        style={{
                          color: theme.textSub, fontSize: 13, fontWeight: '800', flex: 1,
                          textAlign: textAlignFor(isRtl(c.title)),
                          writingDirection: isRtl(c.title) ? 'rtl' : 'ltr',
                        }}
                        numberOfLines={1}
                      >
                        {c.title}
                      </Text>
                      <Text style={{ color: '#F59E0B', fontSize: 9, fontWeight: '900', letterSpacing: 1 }}>{IS_FA ? tr('{sealingDaysLeft}d', { sealingDaysLeft: dl }) : dl + 'D'}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <TouchableOpacity onPress={() => restoreFromTrash(c.id)} style={{ flex: 1, paddingVertical: 9, borderRadius: 9, borderWidth: 1, borderColor: theme.border, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 5 }}><Feather name="corner-up-left" size={12} color={theme.textSub} /><Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '800' }}>{tr('Restore')}</Text></TouchableOpacity>
                      <TouchableOpacity onPress={() => requestDeleteForever(c)} style={{ flex: 1, paddingVertical: 9, borderRadius: 9, borderWidth: 1, borderColor: 'rgba(244,63,94,0.25)', backgroundColor: 'rgba(244,63,94,0.05)', alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 5 }}><Feather name="x" size={12} color={L1_COLOR} /><Text style={{ color: L1_COLOR, fontSize: 11, fontWeight: '800' }}>{tr('Delete Forever')}</Text></TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </BottomSheetScrollView>
          </BottomSheetModal>

          {/* Read from the store by id, so logging and notes show at once. */}
          {(() => {
            const shown = sinking ?? challenges.find(c => c.id === detailChallengeId);
            return detailChallengeId && shown ? (
              <ChallengePage
                key={shown.id} page={detailPage} from={openedFrom}
                challenge={shown} habits={allHabits} theme={theme} calSystem={calSystem} bottom={insets.bottom}
                onClosed={detailOnClosed} onProgress={(delta, source) => updateProgress(shown.id, delta, source)}
                onToggleMilestone={detailOnToggleMilestone} onAddNote={detailOnAddNote} onEditNote={detailOnEditNote} onRemoveNote={detailOnRemoveNote}
                onBringBack={handleBringBack} onBury={bury} {...actionHandlers}
              />
            ) : null;
          })()}
          <ChallengeActions challenge={actionsFor} theme={theme} bottom={insets.bottom} onClose={() => setActionsFor(null)} {...actionHandlers} />

          <HabitLinkModal visible={!!habitLinkChallenge} challenge={habitLinkChallenge} habits={allHabits} theme={theme} insets={insets} onSave={saveHabitLinks} onClose={() => setHabitLinkChallenge(null)} />
          <LedgerModal visible={ledgerOpen} theme={theme} insets={insets} onClose={() => setLedgerOpen(false)} />
          <AchievementsScreen visible={achievementsVisible} achievements={achievements} theme={theme} onClose={() => setAchievementsVisible(false)} onTrigger={(id, ft) => { const narr = ACHIEVEMENT_NARRATION[id]; setCurrentNarrator({ lines: narr.lines, dismissLabel: narr.dismiss, achievementId: id, tone: narr.tone, firstTime: ft }); }} />

          {completionCeremony && <CompletionCeremony visible challenge={completionCeremony.challenge} isFirst={completionCeremony.isFirst} wasResurrected={completionCeremony.wasResurrected} theme={theme} onDone={() => setCompletionCeremony(null)} onAchievementQueue={handleAchievementQueue} />}
          {currentNarrator && <Modal visible animationType="fade" transparent={false}><NarratorCeremony moment={currentNarrator} theme={theme} onDone={() => setCurrentNarrator(null)} /></Modal>}
          <SoftDeleteOverlay visible={!!softDeleteTarget} title={softDeleteTarget?.title || ''} subtitle={tr('This cannot be undone.\nThis challenge will not be remembered.')} confirmLabel={tr('ERASE IT.')} cancelLabel={tr('KEEP IT.')} onConfirm={confirmDeleteForever} onCancel={() => setSoftDeleteTarget(null)} theme={theme} />
          <SoftDeleteOverlay visible={purgeAllVisible} title={tr('Purge all trash')} subtitle={tr('Every challenge in the trash will be erased.\nThis cannot be undone.')} confirmLabel={tr('PURGE ALL.')} cancelLabel={tr('KEEP THEM.')} onConfirm={confirmPurgeAll} onCancel={() => setPurgeAllVisible(false)} theme={theme} />
          {/* One-preset-at-a-time warning — raised from any entry point that tries to open
              the picker while a preset is already running. A Modal (not a zIndex overlay)
              so it stacks above the add sheet, which the gorhom picker itself can't. */}
          <Modal visible={presetLimitWarning} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setPresetLimitWarning(false)}>
            <View style={{ flex: 1, backgroundColor: theme.isDark ? 'rgba(0,0,0,0.93)' : 'rgba(255,255,255,0.94)', justifyContent: 'center', alignItems: 'center', padding: 44 }}>
              <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} />
              <Text style={{ fontSize: 10, fontWeight: '900', letterSpacing: 2, color: theme.textSub, marginBottom: 22 }}>{tr('ONE AT A TIME')}</Text>
              <Text style={{ fontSize: 19, fontWeight: '800', color: theme.textMain, textAlign: 'center', letterSpacing: -0.3, marginBottom: 10 }}>{tr('You already have a preset going.')}</Text>
              <Text style={{ fontSize: 13, color: theme.textSub, fontWeight: '500', textAlign: 'center', lineHeight: 20, marginBottom: 34 }}>{tr('Finish it or drop it before taking another. Your own challenges have no limit.')}</Text>
              <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setPresetLimitWarning(false); }} style={{ paddingHorizontal: 34, paddingVertical: 14, borderWidth: 1, borderColor: theme.border, borderRadius: 12 }}>
                <Text style={{ color: theme.textMain, fontSize: 13, fontWeight: '800', letterSpacing: 1 }}>{tr('GOT IT')}</Text>
              </TouchableOpacity>
            </View>
          </Modal>

          <UndoToast tab="challenges" theme={theme} bottom={16} />
        </View>
      </BottomSheetModalProvider>
    </GestureHandlerRootView>
  );
  // The vault, still opening, over the tab it has just let in. The wrapper is always there, so
  // the tab is not mounted again when the vault ends.
  return (
    <View style={{ flex: 1 }}>
      {screen}
      {awakening ? <VaultGate startOpen bg={awakening.bg} dark={awakening.dark} onDone={() => setAwakening(null)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  modalSectionTitle: { fontSize: 22, fontWeight: '900', marginBottom: 8 },
  inputTitle: { fontSize: 24, fontWeight: '900', marginBottom: 15 },
  inputSub: { fontSize: 15, fontWeight: '700', paddingVertical: 12, paddingHorizontal: 14, borderRadius: 12, backgroundColor: 'rgba(150,150,150,0.1)' },
  saveBtn: { paddingHorizontal: 28, paddingVertical: 13, borderRadius: 100 },
  saveBtnText: { fontWeight: '900', fontSize: 15 },
  linkCheckbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, justifyContent: 'center', alignItems: 'center' },
});