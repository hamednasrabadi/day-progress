/**
 * One habit on the Habits tab: hold (or tap the circle) to complete, tap to open,
 * swipe right to archive, swipe left to rest or skip. Done, the circle fills from its
 * middle and the check is written in it; a habit of several times fills a part each time.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated as RNAnimated, Pressable, TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import Feather from '@expo/vector-icons/Feather';
import { Swipeable } from 'react-native-gesture-handler';
import Animated, { Easing, cancelAnimation, interpolate, runOnJS, useAnimatedStyle, useDerivedValue, useSharedValue, useReducedMotion, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { Text } from '../../lib/typography';
import { addDays, getFormatDateStr, isEditableDay } from '../../lib/days';
import { percentText, ratio, tr } from '../../lib/i18n';
import { PHYSICAL_LEFT } from '../../lib/rtl';
import { playSfx } from '../../lib/sounds';
import { hexToRgba, strengthColor, type Theme } from '../../lib/timelineTheme';
import { DrawnTick } from '../DrawnTick';
import { placeOf } from '../motion/Expand';
import { CompletionSpark } from './CompletionSpark';

// ─── SWIPE ACTION RENDERERS (stable — defined outside component, never recreated) ───
// These receive theme/color via closure-safe props through the Swipeable API.
// eslint-disable-next-line react/display-name -- Swipeable render callback, not a component
const makeLeftActions = (theme: any) => (p: any, d: RNAnimated.AnimatedInterpolation<any>) => {
  const s = d.interpolate({ inputRange: [0, 100], outputRange: [0.5, 1], extrapolate: 'clamp' });
  return (
    <View style={{ justifyContent: 'center', width: '100%', borderRadius: 16, backgroundColor: theme.textMain, paddingHorizontal: 24, alignItems: PHYSICAL_LEFT, marginBottom: 8 }}>
      <RNAnimated.View style={{ transform: [{ scale: s }] }}><Feather name="archive" size={20} color={theme.bg} /></RNAnimated.View>
    </View>
  );
};

// eslint-disable-next-line react/display-name -- Swipeable render callback, not a component
const makeRightActions = (theme: any, habitId: string, selectedDateStr: string, onAction: any, locked: boolean) => () => (
  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', paddingRight: 10, gap: 10, width: 140, marginBottom: 8, opacity: locked ? 0.3 : 1 }}>
    <Pressable onPress={() => { if (locked) return; Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); onAction(habitId, 'rest', selectedDateStr); }} style={{ backgroundColor: theme.freeze, padding: 12, borderRadius: 12 }}><Feather name="coffee" size={18} color="#FFF" /></Pressable>
    <Pressable onPress={() => { if (locked) return; Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error); onAction(habitId, 'skipped', selectedDateStr); }} style={{ backgroundColor: theme.danger, padding: 12, borderRadius: 12 }}><Feather name="x" size={18} color="#FFF" /></Pressable>
  </View>
);

/** The last 30 days, one dot each. Its own component, so a tick doesn't draw it twice. */
const MonthDots = React.memo(function MonthDots({ history, restDays, skippedDays, target, color, theme, today }: {
  history: string[]; restDays?: string[]; skippedDays?: string[]; target: number; color: string; theme: Theme; today: string;
}) {
  const first = addDays(today, -29);
  const counts = new Map<string, number>();
  for (const day of history) if (day >= first) counts.set(day, (counts.get(day) ?? 0) + 1);
  return (
    <View style={{ flexDirection: 'row', gap: 2, marginTop: 10, flexWrap: 'nowrap' }}>
      {Array.from({ length: 30 }, (_, i) => {
        const day = addDays(first, i);
        const backgroundColor = (counts.get(day) ?? 0) >= target ? color : restDays?.includes(day) ? theme.freeze + '60' : skippedDays?.includes(day) ? theme.danger + '60' : theme.border + '40';
        return <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor }} />;
      })}
    </View>
  );
});

/** Where the title and the icon stand in the card, for the page it opens into: 4 edge + 20 padding (15 above), then a 28 circle and 16 of room. */
export const CARD_SPOTS = { icon: { start: 24, size: 28 }, title: { start: 68, top: 16, fontSize: 16 } };

// ─── MEMOIZED HABIT CARD ───
// `chain`: its place among the linked habits of the day, "2/3"; `isNext`: the one before it is done, so it
// is this one's turn; `joinsNext`: the card below is the next step. `untitled`: the face of the page it opens
// into, whose own title stands in for this one.
export const HabitCard = React.memo(function HabitCard({ habit, selectedDateStr, todayCount: savedCount, currentStatus: savedStatus, currentStreak, strengthScore, theme, chain, isNext, joinsNext, onAction, onOpen, onLocked, onArchive, onNotePress, notesUnlocked, untitled }: any) {
  const progress = useSharedValue(0);
  const scale = useSharedValue(1);
  const shake = useSharedValue(0);
  const pop = useSharedValue(1);
  const spark = useSharedValue(0);
  // Both rest where nothing is left to play: the last tick is in (1), the last undo is out (0).
  const fill = useSharedValue(1);
  const drain = useSharedValue(0);
  const reducedMotion = useReducedMotion();
  const cardRef = useRef<View>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const sweepTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isSweeping = useRef(false);
  const hasJustSwept = useRef(false);
  useEffect(() => () => {
    if (sweepTimeout.current) clearTimeout(sweepTimeout.current);
    if (intervalRef.current) clearInterval(intervalRef.current);
    cancelAnimation(progress);
    progress.value = 0;
    isSweeping.current = false;
    hasJustSwept.current = false;
  }, [habit.id, selectedDateStr, progress]);

  // A tick shows on the card at once; the store and all that follows from it (score, intents,
  // goals, reminders, saving) come right after the card is drawn. It names its habit and day,
  // because the row may show another one by then.
  const [ahead, setAhead] = useState<{ id: string; day: string; count: number; status: string } | null>(null);
  const shown = ahead?.id === habit.id && ahead?.day === selectedDateStr ? ahead : null;
  const currentStatus = shown ? shown.status : savedStatus;
  const todayCount = shown ? shown.count : savedCount;

  // Stable refs so inner callbacks don't need these in deps
  const statusRef = useRef(currentStatus);
  const habitIdRef = useRef(habit.id);
  const selectedDateRef = useRef(selectedDateStr);
  useEffect(() => { statusRef.current = currentStatus; }, [currentStatus]);
  useEffect(() => { selectedDateRef.current = selectedDateStr; }, [selectedDateStr]);
  useEffect(() => { habitIdRef.current = habit.id; }, [habit.id]);
  const countRef = useRef(todayCount);
  const targetRef = useRef(habit.targetCount);
  useEffect(() => { countRef.current = todayCount; targetRef.current = habit.targetCount; }, [todayCount, habit.targetCount]);

  // Days ahead, and days too far back, can be looked at but not changed.
  const today = getFormatDateStr();
  const locked = !isEditableDay(selectedDateStr, today);
  const lockedRef = useRef(locked);
  useEffect(() => { lockedRef.current = locked; }, [locked]);

  // Rows are recycled while scrolling: an effect still running must not carry over
  // to the next habit or day shown in this one.
  useEffect(() => {
    for (const v of [shake, spark]) { cancelAnimation(v); v.value = 0; }
    cancelAnimation(pop); pop.value = 1;
    cancelAnimation(fill); fill.value = 1;
    cancelAnimation(drain); drain.value = 0;
  }, [habit.id, selectedDateStr, shake, pop, spark, fill, drain]);

  const underWay = useRef(0);
  const act = useCallback((action: 'done' | 'pending') => {
    const id = habitIdRef.current;
    const day = selectedDateRef.current;
    const count = action === 'done' ? Math.min(targetRef.current, countRef.current + 1) : 0;
    const status = count >= targetRef.current ? 'done' : 'pending';
    // For a second tap that comes before the card is drawn.
    countRef.current = count;
    statusRef.current = status;
    setAhead({ id, day, count, status });
    underWay.current++;
    requestAnimationFrame(() => setTimeout(() => {
      onAction(id, action, day);
      if (--underWay.current === 0) setAhead(null);
    }, 0));
  }, [onAction]);

  // Both ways of completing (hold the card, tap the circle) end here. It runs from
  // the touch, never from a status change, so scrolling or changing day can't set it off.
  const complete = useCallback(() => {
    // 3 of 3, not 1 of 3.
    const finishesDay = countRef.current + 1 >= targetRef.current;
    drain.value = 0;
    fill.value = 0;
    fill.value = withTiming(1, { duration: finishesDay ? 340 : 220, easing: Easing.out(Easing.cubic) });
    act('done');
    playSfx('check');
    if (!finishesDay) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      pop.value = withSequence(withTiming(1.1, { duration: 90 }), withTiming(1, { duration: 160 }));
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (reducedMotion) return;
    const step = { duration: 45, easing: Easing.inOut(Easing.quad) };
    shake.value = withSequence(withTiming(-3, step), withTiming(3, step), withTiming(-2.5, step), withTiming(1.5, step), withTiming(0, step));
    pop.value = withSequence(withTiming(1.22, { duration: 110, easing: Easing.out(Easing.quad) }), withTiming(1, { duration: 190, easing: Easing.out(Easing.quad) }));
    spark.value = 0;
    spark.value = withDelay(70, withTiming(1, { duration: 440, easing: Easing.out(Easing.quad) }));
  }, [act, reducedMotion, shake, pop, spark, fill, drain]);

  const triggerComplete = useCallback(() => {
    hasJustSwept.current = true;
    if (intervalRef.current) clearInterval(intervalRef.current);
    scale.value = withSpring(1);
    complete();
    progress.value = 0;
    // Flag stays true until next handlePressIn resets it — blocks tap-through
  }, [complete, progress, scale]);

  // The colour runs back out of the circle.
  const empty = useCallback(() => {
    if (statusRef.current === 'done') { drain.value = 1; drain.value = withTiming(0, { duration: 180, easing: Easing.in(Easing.quad) }); }
    act('pending');
  }, [act, drain]);

  const triggerUndo = useCallback(() => {
    hasJustSwept.current = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    scale.value = withSequence(withSpring(0.95), withSpring(1));
    empty();
    // Flag stays true until next handlePressIn resets it
  }, [empty, scale]);

  const handlePressIn = useCallback(() => {
    // Reset the "held long enough to block tap" flag each press
    hasJustSwept.current = false;
    if (lockedRef.current) return;
    if (statusRef.current === 'pending') {
      sweepTimeout.current = setTimeout(() => {
        isSweeping.current = true;
        hasJustSwept.current = true; // Any sweep action blocks tap-through
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        scale.value = withSpring(0.98);
        progress.value = withTiming(1, { duration: 600, easing: Easing.linear }, (isFinished) => {
          if (isFinished) runOnJS(triggerComplete)();
        });
        let ticks = 0;
        intervalRef.current = setInterval(() => { ticks++; if (ticks < 3) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft); }, 200);
      }, 200);
    } else {
      sweepTimeout.current = setTimeout(() => {
        isSweeping.current = true;
        hasJustSwept.current = true;
        runOnJS(triggerUndo)();
      }, 500);
    }
  }, [progress, scale, triggerComplete, triggerUndo]);

  const handlePressOut = useCallback(() => {
    if (sweepTimeout.current) clearTimeout(sweepTimeout.current);
    scale.value = withSpring(1);
    if (intervalRef.current) clearInterval(intervalRef.current);
    if (progress.value < 1 && statusRef.current === 'pending') {
      cancelAnimation(progress);
      progress.value = withTiming(0, { duration: 200 });
    }
    // Always release the sweep lock shortly after a gesture ends, for ANY
    // status. Previously this only happened in the 'pending' branch, so a
    // hold-to-undo on a completed/rest/skipped card left isSweeping stuck true
    // and the NEXT tap couldn't open the detail view ("can't open a completed
    // habit by tap"). The 50ms delay lets onPress still see the lock for the
    // gesture that just ended (so an undo-hold doesn't also open the detail).
    setTimeout(() => { isSweeping.current = false; }, 50);
  }, [progress, scale]);

  const handlePress = useCallback(() => {
    if (hasJustSwept.current || isSweeping.current) return;
    // The page opens out of this card, with the card as it is now.
    const face = { habit, selectedDateStr, todayCount: savedCount, currentStatus: savedStatus, currentStreak, strengthScore, chain, isNext, notesUnlocked };
    placeOf(cardRef, (place) => onOpen(habit, place, face));
  }, [habit, onOpen, selectedDateStr, savedCount, savedStatus, currentStreak, strengthScore, chain, isNext, notesUnlocked]);

  const handleToggle = useCallback(() => {
    if (lockedRef.current) { onLocked(selectedDateRef.current); return; }
    if (statusRef.current !== 'done') { complete(); return; }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Rigid);
    playSfx('undo');
    empty();
  }, [complete, empty, onLocked]);

  const handleArchive = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onArchive(habit.id, 'archived');
  }, [habit.id, onArchive]);

  const lit = isNext && currentStatus === 'pending';
  const isDone = currentStatus === 'done';
  const isPending = currentStatus === 'pending';
  const step = 1 / Math.max(1, habit.targetCount);
  const part = isDone ? 1 : isPending ? Math.min(1, todayCount * step) : 0;
  const sweepStyle = useAnimatedStyle(() => ({ width: `${progress.value * 100}%`, backgroundColor: habit.color }));
  const cardStyle = useAnimatedStyle(() => ({ 
    transform: [{ translateX: shake.value }, { scale: scale.value }],
    borderColor: currentStatus === 'done' ? habit.color : currentStatus === 'skipped' ? theme.danger : currentStatus === 'rest' ? theme.freeze : lit ? habit.color : theme.border,
    opacity: isDone ? interpolate(fill.value, [0.4, 1], [1, 0.5], 'clamp') : isPending ? 1 - drain.value * 0.5 : 0.5,
  }), [currentStatus, habit.color, theme, lit, isDone, isPending]);

  const circleStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  // From where the last tick left it to where this one takes it.
  const discStyle = useAnimatedStyle(() => ({
    opacity: isDone || drain.value > 0 ? 1 : 0.28,
    transform: [{ scale: part > 0 ? part - step * (1 - fill.value) : drain.value }],
  }), [part, step, isDone]);
  const written = useDerivedValue(() => interpolate(fill.value, [0.45, 1], [0, 1], 'clamp'));

  // Memoize the swipe renderers so Swipeable doesn't recreate them each render
  const renderLeft = useMemo(() => makeLeftActions(theme), [theme]);
  const renderRight = useMemo(() => makeRightActions(theme, habit.id, selectedDateStr, onAction, locked), [theme, habit.id, selectedDateStr, onAction, locked]);

  return (
    // No layout-spring here: this is a recycled FlashList row, and Reanimated
    // layout animations re-fire on every recycle/reposition as you scroll —
    // that's the "rows springing up and down" jank. FlashList owns positioning.
    <Animated.View>
      <Swipeable
        renderLeftActions={renderLeft}
        renderRightActions={renderRight}
        onSwipeableOpen={(direction) => { if (direction === 'left') handleArchive(); }}
        containerStyle={{ overflow: 'visible' }} childrenContainerStyle={{ overflow: 'visible' }}
      >
        <Animated.View ref={cardRef} style={[{ backgroundColor: theme.surface, borderWidth: 1, borderRadius: 16, marginBottom: 8, padding: 0, overflow: 'hidden', borderLeftWidth: 4, borderLeftColor: currentStatus === 'rest' ? theme.freeze : currentStatus === 'skipped' ? theme.danger : habit.color }, cardStyle]}>
          {currentStatus === 'pending' && <Animated.View style={[{ position: 'absolute', bottom: 0, left: 0, height: 4 }, sweepStyle]} />}
          
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 15, paddingHorizontal: 20, flex: 1 }}>
            <TouchableOpacity 
              hitSlop={15}
              onPress={handleToggle}
              style={{ marginRight: 16 }}
            >
              <Animated.View style={[{ width: 28, height: 28, borderRadius: 14, borderWidth: 1, justifyContent: 'center', alignItems: 'center', borderColor: currentStatus === 'done' ? habit.color : currentStatus === 'skipped' ? theme.danger : currentStatus === 'rest' ? theme.freeze : theme.border}, circleStyle]}>
                <Animated.View style={[{ position: 'absolute', width: 28, height: 28, borderRadius: 14, backgroundColor: habit.color }, discStyle]} />
                {currentStatus === 'rest' ? <Feather name="coffee" size={12} color={theme.freeze} /> :
                 currentStatus === 'skipped' ? <Feather name="x" size={12} color={theme.danger} /> :
                 currentStatus === 'done' ? <DrawnTick shape="check" size={14} color={theme.bg} progress={written} /> :
                 <Feather name={habit.icon} size={12} color={theme.textSub} />}
              </Animated.View>
            </TouchableOpacity>

            <Pressable onPressIn={handlePressIn} onPressOut={handlePressOut} onPress={handlePress} style={{ flex: 1 }}>
              <Text style={[{ fontSize: 16, fontWeight: '800', opacity: untitled ? 0 : 1 }, currentStatus !== 'pending' ? { textDecorationLine: 'line-through', color: theme.textSub } : { color: theme.textMain }]}>{habit.title}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                {currentStatus === 'rest' && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: theme.freeze + '20' }}><Text style={{ fontSize: 10, fontWeight: '800', color: theme.freeze }}>{tr('REST DAY')}</Text></View>}
                {currentStatus === 'pending' && habit.targetCount > 1 && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: hexToRgba(theme.textSub, 0.15) }}><Text style={{ fontSize: 10, fontWeight: '800', color: theme.textSub }}>{ratio(todayCount, habit.targetCount, ' / ')} {habit.unit}</Text></View>}
                {strengthScore > 0 && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: hexToRgba(strengthColor(strengthScore, theme, habit.color), 0.15) }}><Text style={{ fontSize: 10, fontWeight: '900', color: strengthColor(strengthScore, theme, habit.color) }}>{percentText(strengthScore)}</Text></View>}
                {chain && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: hexToRgba(lit ? habit.color : theme.textSub, 0.15) }}>
                    <Feather name="link" size={10} color={lit ? habit.color : theme.textSub} />
                    <Text style={{ fontSize: 10, fontWeight: '800', color: lit ? habit.color : theme.textSub }}>{lit ? tr('Next up') : chain}</Text>
                  </View>
                )}
                {habit.hasReminder && currentStatus === 'pending' && <Feather name="bell" size={10} color={theme.textSub} style={{ opacity: 0.4 }} />}
                {currentStatus === 'done' && notesUnlocked && onNotePress && (!locked || !!habit.completionNotes?.[selectedDateStr]) && (
                  <Pressable onPress={() => onNotePress(habit.id, selectedDateStr)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: habit.completionNotes?.[selectedDateStr] ? hexToRgba(habit.color, 0.15) : hexToRgba(theme.textSub, 0.15) }}>
                    <Feather name={habit.completionNotes?.[selectedDateStr] ? 'file-text' : 'plus'} size={10} color={habit.completionNotes?.[selectedDateStr] ? habit.color : theme.textMain} />
                    <Text style={{ fontSize: 10, fontWeight: '800', color: habit.completionNotes?.[selectedDateStr] ? habit.color : theme.textMain }}>{tr('Note')}</Text>
                  </Pressable>
                )}
              </View>
              <MonthDots history={habit.history} restDays={habit.restDays} skippedDays={habit.skippedDays} target={habit.targetCount} color={habit.color} theme={theme} today={today} />
            </Pressable>
          </View>
        </Animated.View>
        {/* Above the card, which clips its content and fades once done. 38 = border 4 + padding 20 + half the circle. */}
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 8, left: 38, justifyContent: 'center' }}>
          <CompletionSpark color={habit.color} progress={spark} />
        </View>
        {/* The link to the next step, in the space between the two cards. */}
        {joinsNext && <View pointerEvents="none" style={{ position: 'absolute', bottom: 0, left: 36.5, width: 3, height: 8, backgroundColor: currentStatus === 'pending' ? theme.border : habit.color }} />}
      </Swipeable>
    </Animated.View>
  );
}, (prev, next) => {
  // Precise equality check — only re-render when data actually changes
  return (
    prev.habit.id === next.habit.id &&
    prev.habit.color === next.habit.color &&
    prev.habit.icon === next.habit.icon &&
    prev.habit.title === next.habit.title &&
    prev.habit.targetCount === next.habit.targetCount &&
    prev.habit.unit === next.habit.unit &&
    prev.habit.hasReminder === next.habit.hasReminder &&
    prev.habit.reminderTime === next.habit.reminderTime &&
    prev.habit.status === next.habit.status &&
    // The 30-day dot strip reads these arrays directly (not via the derived
    // todayCount/status/streak props, which can all stay equal when a PAST
    // day is edited). Store updates are immutable — a change always swaps the
    // array — so reference equality is an exact, O(1) check.
    prev.habit.history === next.habit.history &&
    prev.habit.restDays === next.habit.restDays &&
    prev.habit.skippedDays === next.habit.skippedDays &&
    prev.habit.completionNotes?.[prev.selectedDateStr] === next.habit.completionNotes?.[next.selectedDateStr] &&
    prev.currentStatus === next.currentStatus &&
    prev.todayCount === next.todayCount &&
    prev.currentStreak === next.currentStreak &&
    prev.strengthScore === next.strengthScore &&
    prev.chain === next.chain &&
    prev.isNext === next.isNext &&
    prev.joinsNext === next.joinsNext &&
    prev.selectedDateStr === next.selectedDateStr &&
    prev.notesUnlocked === next.notesUnlocked &&
    prev.theme === next.theme
  );
});
