/**
 * The two moving parts of the Tasks list (the plan is in lib/rowMotion.ts): `RowMotion`
 * around a card fades it out or in, `GlideCell` around every row slides it to its new
 * place. Only transforms and opacity move, all of it on the UI thread.
 */
import React, { useEffect, useState } from 'react';
import { useWindowDimensions, type View, type ViewProps } from 'react-native';
import Animated, { Easing, LinearTransition, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Ripples } from './CleanSlate';
import { ARRIVE_AFTER, ARRIVE_MS, GLIDE_MS, LEAVE_MS, useRowMotion } from '../../lib/rowMotion';

const FADE = 170;
const GLIDE = LinearTransition.duration(GLIDE_MS).easing(Easing.out(Easing.cubic));

export function RowMotion({ taskId, children }: { taskId: string; children: React.ReactNode }) {
  const { width } = useWindowDimensions();
  const leaving = useRowMotion(s => s.leaving[taskId]);
  const arriving = useRowMotion(s => !!s.arriving[taskId]);
  // Rests at 0 and counts only while the card is on its way, so a recycled row never starts half gone.
  const run = useSharedValue(0);
  useEffect(() => {
    if (leaving) run.value = leaving === 'removed'
      ? withTiming(1, { duration: LEAVE_MS.removed, easing: Easing.in(Easing.quad) })
      : withDelay(LEAVE_MS[leaving] - FADE, withTiming(1, { duration: FADE, easing: Easing.in(Easing.quad) }));
    else if (arriving) run.value = withDelay(ARRIVE_AFTER, withTiming(1, { duration: ARRIVE_MS, easing: Easing.out(Easing.cubic) }));
    else run.value = withDelay(60, withTiming(0, { duration: 0 }));
  }, [taskId, leaving, arriving, run]);
  const style = useAnimatedStyle(() => {
    // The swipe that opens the buttons goes to the left in both languages, and so does the card.
    if (leaving === 'removed') return { opacity: 1 - run.value * 0.6, transform: [{ translateX: -run.value * width }, { translateY: 0 }, { scale: 1 }] };
    if (leaving) return { opacity: 1 - run.value, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 - run.value * 0.04 }] };
    if (arriving) return { opacity: run.value, transform: [{ translateX: 0 }, { translateY: (1 - run.value) * 14 }, { scale: 0.97 + run.value * 0.03 }] };
    return { opacity: 1, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] };
  }, [leaving, arriving, width]);
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** Tells the cell around it which row it holds. */
export function Row({ children }: { rowId: string; taskId?: string; children: React.ReactNode }) {
  return <Ripples>{children}</Ripples>;
}

/**
 * FlashList's cell. It glides only while a change plays, never while scrolling, where cells
 * jump from one end of the list to the other. A cell handed to another row during that
 * moment, or one whose card fades in at a new place, starts fresh instead of flying there.
 */
export const GlideCell = React.forwardRef<View, ViewProps & { index: number }>(function GlideCell({ index, children, ...cell }, ref) {
  const gliding = useRowMotion(s => s.gliding);
  const row = (React.Children.toArray(children)[0] as React.ReactElement<React.ComponentProps<typeof Row>> | undefined)?.props;
  const id = row?.rowId;
  const arriving = useRowMotion(s => !!row?.taskId && !!s.arriving[row.taskId]);
  const [holds, setHolds] = useState({ id, arriving, fresh: 0 });
  if (holds.id !== id || holds.arriving !== arriving) setHolds({ id, arriving, fresh: holds.fresh + ((gliding && holds.id !== id) || (arriving && !holds.arriving) ? 1 : 0) });
  return <Animated.View key={holds.fresh} ref={ref} layout={gliding ? GLIDE : undefined} {...cell}>{children}</Animated.View>;
});
