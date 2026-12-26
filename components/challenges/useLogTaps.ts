/**
 * Logging by tapping fast. The number on screen moves on the UI thread with every tap;
 * the store, which is slow, hears about a burst once, 60 ms later.
 */
import { useCallback, useEffect, useMemo, useRef } from 'react';
import * as Haptics from 'expo-haptics';
import { Gesture } from 'react-native-gesture-handler';
import { runOnJS, useSharedValue } from 'react-native-reanimated';

export function useLogTaps({ current, target, onProgress, onHold }: {
  current: number; target: number; onProgress: (delta: number) => void; onHold: () => void;
}) {
  const count = useSharedValue(current);
  // What the store will say once every tap so far has reached it. Anything else came from outside.
  const expected = useRef(current);
  useEffect(() => {
    if (current === expected.current) return;
    expected.current = current;
    count.value = current;
  }, [current, count]);

  const pending = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const delta = pending.current;
    pending.current = 0;
    if (delta) onProgress(delta);
  }, [onProgress]);
  const add = useCallback((delta: 1 | -1) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    pending.current += delta;
    expected.current += delta;
    timer.current ??= setTimeout(flush, 60);
  }, [flush]);
  // Closing the page right after a tap must not lose it.
  const latest = useRef(flush);
  useEffect(() => { latest.current = flush; }, [flush]);
  useEffect(() => () => latest.current(), []);

  const minus = useCallback(() => {
    if (count.value <= 0) return;
    count.value -= 1;
    add(-1);
  }, [add, count]);
  const plusOne = useCallback(() => add(1), [add]);
  const hold = useCallback(() => { flush(); onHold(); }, [flush, onHold]);
  // Native recognition: JS touchables lose about half the taps of a fast burst inside a scroll view.
  const plus = useMemo(() => Gesture.Exclusive(
    Gesture.LongPress().minDuration(350).maxDistance(10).onStart(() => { 'worklet'; runOnJS(hold)(); }),
    Gesture.Tap().maxDuration(350).maxDistance(10).onEnd((_e, ok) => {
      'worklet';
      if (!ok || count.value >= target) return;
      count.value += 1;
      runOnJS(plusOne)();
    }),
  ), [count, target, plusOne, hold]);

  return { count, minus, plus };
}
