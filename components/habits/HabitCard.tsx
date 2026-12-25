/**
 * One habit on the Habits tab: hold (or tap the circle) to complete, tap to open,
 * swipe right to archive, swipe left to rest or skip.
 */
import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Animated as RNAnimated, Pressable, TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Feather } from '@expo/vector-icons';
import { Swipeable } from 'react-native-gesture-handler';
import Animated, { Easing, cancelAnimation, runOnJS, useAnimatedStyle, useSharedValue, useReducedMotion, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { Text } from '../../lib/typography';
import { getFormatDateStr, isEditableDay } from '../../lib/days';
import { percentText, ratio, tr } from '../../lib/i18n';
import { PHYSICAL_LEFT } from '../../lib/rtl';
import { playSfx } from '../../lib/sounds';
import { hexToRgba, strengthColor } from '../../lib/timelineTheme';
import { CompletionSpark } from './CompletionSpark';

// ─── SWIPE ACTION RENDERERS (stable — defined outside component, never recreated) ───
// These receive theme/color via closure-safe props through the Swipeable API.
// eslint-disable-next-line react/display-name -- Swipeable render callback, not a component
const makeLeftActions = (theme: any) => (p: any, d: RNAnimated.AnimatedInterpolation<any>) => {
  const s = d.interpolate({ inputRange: [0, 100], outputRange: [0.5, 1], extrapolate: 'clamp' });
  return (
    <View style={{ justifyContent: 'center', width: '100%', borderRadius: 16, backgroundColor: theme.textMain, paddingHorizontal: 24, alignItems: PHYSICAL_LEFT, marginBottom: 12 }}>
      <RNAnimated.View style={{ transform: [{ scale: s }] }}><Feather name="archive" size={20} color={theme.bg} /></RNAnimated.View>
    </View>
  );
};

// eslint-disable-next-line react/display-name -- Swipeable render callback, not a component
const makeRightActions = (theme: any, habitId: string, selectedDateStr: string, onAction: any, locked: boolean) => () => (
  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', paddingRight: 10, gap: 10, width: 140, marginBottom: 12, opacity: locked ? 0.3 : 1 }}>
    <Pressable onPress={() => { if (locked) return; Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); onAction(habitId, 'rest', selectedDateStr); }} style={{ backgroundColor: theme.freeze, padding: 12, borderRadius: 12 }}><Feather name="coffee" size={18} color="#FFF" /></Pressable>
    <Pressable onPress={() => { if (locked) return; Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error); onAction(habitId, 'skipped', selectedDateStr); }} style={{ backgroundColor: theme.danger, padding: 12, borderRadius: 12 }}><Feather name="x" size={18} color="#FFF" /></Pressable>
  </View>
);

// ─── MEMOIZED HABIT CARD ───
export const HabitCard = React.memo(function HabitCard({ habit, selectedDateStr, todayCount, currentStatus, currentStreak, strengthScore, theme, onAction, onOpen, onLocked, onArchive, onNotePress, notesUnlocked }: any) {
  const progress = useSharedValue(0);
  const scale = useSharedValue(1);
  const shake = useSharedValue(0);
  const pop = useSharedValue(1);
  const spark = useSharedValue(0);
  const reducedMotion = useReducedMotion();
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const sweepTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isSweeping = useRef(false);
  const hasJustSwept = useRef(false);

  // Stable refs so inner callbacks don't need these in deps
  const statusRef = useRef(currentStatus);
  const habitIdRef = useRef(habit.id);
  const selectedDateRef = useRef(selectedDateStr);
  useEffect(() => { statusRef.current = currentStatus; }, [currentStatus]);
  useEffect(() => { selectedDateRef.current = selectedDateStr; }, [selectedDateStr]);
  useEffect(() => { habitIdRef.current = habit.id; }, [habit.id]);
  // Whether one more completion finishes the day: 3 of 3, not 1 of 3.
  const finishesRef = useRef(false);
  useEffect(() => { finishesRef.current = todayCount + 1 >= habit.targetCount; }, [todayCount, habit.targetCount]);

  // Days ahead, and days too far back, can be looked at but not changed.
  const locked = !isEditableDay(selectedDateStr, getFormatDateStr());
  const lockedRef = useRef(locked);
  useEffect(() => { lockedRef.current = locked; }, [locked]);

  // Rows are recycled while scrolling: an effect still running must not carry over
  // to the next habit or day shown in this one.
  useEffect(() => {
    for (const v of [shake, spark]) { cancelAnimation(v); v.value = 0; }
    cancelAnimation(pop); pop.value = 1;
  }, [habit.id, selectedDateStr, shake, pop, spark]);

  // Both ways of completing (hold the card, tap the circle) end here. It runs from
  // the touch, never from a status change, so scrolling or changing day can't set it off.
  const complete = useCallback(() => {
    const finishesDay = finishesRef.current;
    onAction(habitIdRef.current, 'done', selectedDateRef.current);
    playSfx('check');
    if (!finishesDay) { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); return; }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (reducedMotion) return;
    const step = { duration: 45, easing: Easing.inOut(Easing.quad) };
    shake.value = withSequence(withTiming(-3, step), withTiming(3, step), withTiming(-2.5, step), withTiming(1.5, step), withTiming(0, step));
    pop.value = withSequence(withTiming(1.22, { duration: 110, easing: Easing.out(Easing.quad) }), withTiming(1, { duration: 190, easing: Easing.out(Easing.quad) }));
    spark.value = 0;
    spark.value = withDelay(70, withTiming(1, { duration: 440, easing: Easing.out(Easing.quad) }));
  }, [onAction, reducedMotion, shake, pop, spark]);

  const triggerComplete = useCallback(() => {
    hasJustSwept.current = true;
    if (intervalRef.current) clearInterval(intervalRef.current);
    scale.value = withSpring(1);
    complete();
    progress.value = 0;
    // Flag stays true until next handlePressIn resets it — blocks tap-through
  }, [complete, progress, scale]);

  const triggerUndo = useCallback(() => {
    hasJustSwept.current = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    scale.value = withSequence(withSpring(0.95), withSpring(1));
    onAction(habitIdRef.current, 'pending', selectedDateRef.current);
    // Flag stays true until next handlePressIn resets it
  }, [onAction, scale]);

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
    onOpen(habit);
  }, [habit, onOpen]);

  const handleToggle = useCallback(() => {
    if (lockedRef.current) { onLocked(selectedDateRef.current); return; }
    if (statusRef.current !== 'done') { complete(); return; }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Rigid);
    playSfx('undo');
    onAction(habitIdRef.current, 'pending', selectedDateRef.current);
  }, [complete, onAction, onLocked]);

  const handleArchive = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onArchive(habit.id, 'archived');
  }, [habit.id, onArchive]);

  const sweepStyle = useAnimatedStyle(() => ({ width: `${progress.value * 100}%`, backgroundColor: habit.color }));
  const cardStyle = useAnimatedStyle(() => ({ 
    transform: [{ translateX: shake.value }, { scale: scale.value }],
    borderColor: currentStatus === 'done' ? habit.color : currentStatus === 'skipped' ? theme.danger : currentStatus === 'rest' ? theme.freeze : theme.border 
  }));

  const circleStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));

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
        <Animated.View style={[{ backgroundColor: theme.surface, borderWidth: 1, borderRadius: 16, marginBottom: 12, padding: 0, overflow: 'hidden', borderLeftWidth: 4, borderLeftColor: currentStatus === 'rest' ? theme.freeze : currentStatus === 'skipped' ? theme.danger : habit.color }, cardStyle, currentStatus !== 'pending' && { opacity: 0.5 }]}>
          {currentStatus === 'pending' && <Animated.View style={[{ position: 'absolute', bottom: 0, left: 0, height: 4 }, sweepStyle]} />}
          
          <View style={{ flexDirection: 'row', alignItems: 'center', padding: 20, flex: 1 }}>
            <TouchableOpacity 
              hitSlop={15}
              onPress={handleToggle}
              style={{ marginRight: 16 }}
            >
              <Animated.View style={[{ width: 28, height: 28, borderRadius: 14, borderWidth: 1, justifyContent: 'center', alignItems: 'center', borderColor: currentStatus === 'done' ? habit.color : currentStatus === 'skipped' ? theme.danger : currentStatus === 'rest' ? theme.freeze : theme.border, backgroundColor: currentStatus === 'done' ? habit.color : 'transparent' }, circleStyle]}>
                {currentStatus === 'rest' ? <Feather name="coffee" size={12} color={theme.freeze} /> :
                 currentStatus === 'skipped' ? <Feather name="x" size={12} color={theme.danger} /> :
                 <Feather name={currentStatus === 'done' ? "check" : habit.icon} size={12} color={currentStatus === 'done' ? theme.bg : theme.textSub} />}
              </Animated.View>
            </TouchableOpacity>

            <Pressable onPressIn={handlePressIn} onPressOut={handlePressOut} onPress={handlePress} style={{ flex: 1 }}>
              <Text style={[{ fontSize: 16, fontWeight: '800' }, currentStatus !== 'pending' ? { textDecorationLine: 'line-through', color: theme.textSub } : { color: theme.textMain }]}>{habit.title}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                {currentStatus === 'rest' && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: theme.freeze + '20' }}><Text style={{ fontSize: 10, fontWeight: '800', color: theme.freeze }}>{tr('REST DAY')}</Text></View>}
                {currentStatus === 'pending' && habit.targetCount > 1 && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: '#222' }}><Text style={{ fontSize: 10, fontWeight: '800', color: theme.textSub }}>{ratio(todayCount, habit.targetCount, ' / ')} {habit.unit}</Text></View>}
                {strengthScore > 0 && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: hexToRgba(strengthColor(strengthScore, theme.isDark, habit.color), 0.15) }}><Text style={{ fontSize: 10, fontWeight: '900', color: strengthColor(strengthScore, theme.isDark, habit.color) }}>{percentText(strengthScore)}</Text></View>}
                {habit.hasReminder && currentStatus === 'pending' && <Feather name="bell" size={10} color={theme.textSub} style={{ opacity: 0.4 }} />}
                {currentStatus === 'done' && notesUnlocked && onNotePress && (!locked || !!habit.completionNotes?.[selectedDateStr]) && (
                  <Pressable onPress={() => onNotePress(habit.id, selectedDateStr)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: habit.completionNotes?.[selectedDateStr] ? hexToRgba(habit.color, 0.15) : hexToRgba(theme.textSub, 0.15) }}>
                    <Feather name={habit.completionNotes?.[selectedDateStr] ? 'file-text' : 'plus'} size={10} color={habit.completionNotes?.[selectedDateStr] ? habit.color : theme.textMain} />
                    <Text style={{ fontSize: 10, fontWeight: '800', color: habit.completionNotes?.[selectedDateStr] ? habit.color : theme.textMain }}>{tr('Note')}</Text>
                  </Pressable>
                )}
              </View>
              {/* 30-day dot strip */}
              <View style={{ flexDirection: 'row', gap: 2, marginTop: 10, flexWrap: 'nowrap' }}>
                {Array.from({ length: 30 }).map((_, i) => {
                  const d = new Date(); d.setDate(d.getDate() - (29 - i));
                  const dStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                  const count = habit.history.filter((h: string) => h === dStr).length;
                  const isDone = count >= habit.targetCount;
                  const isRest = habit.restDays?.includes(dStr);
                  const isSkip = habit.skippedDays?.includes(dStr);
                  const isFut = dStr > getFormatDateStr();
                  const color = isFut ? theme.border + '30' : isDone ? habit.color : isRest ? theme.freeze + '60' : isSkip ? theme.danger + '60' : theme.border + '40';
                  return <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: color }} />;
                })}
              </View>
            </Pressable>
          </View>
        </Animated.View>
        {/* Above the card, which clips its content and fades once done. 38 = border 4 + padding 20 + half the circle. */}
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 12, left: 38, justifyContent: 'center' }}>
          <CompletionSpark color={habit.color} progress={spark} />
        </View>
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
    prev.selectedDateStr === next.selectedDateStr &&
    prev.notesUnlocked === next.notesUnlocked &&
    prev.theme === next.theme
  );
});
