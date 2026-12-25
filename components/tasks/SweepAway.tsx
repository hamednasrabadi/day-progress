/** A finished task leaving the list: the cards slide off one after another. */
import React, { useEffect } from 'react';
import { useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { IS_RTL } from '../../lib/i18n';

const STEP = 45;
const SLIDE = 280;
/** Cards after this one leave together with it, so a long list doesn't take longer. */
const LAST_STEP = 6;

/** How long a sweep of `count` cards takes, in ms. */
export const sweepTime = (count: number) => Math.min(count - 1, LAST_STEP) * STEP + SLIDE;
export const sweepSteps = (count: number) => Array.from({ length: Math.min(count, LAST_STEP + 1) }, (_, i) => i * STEP);

export function SweepAway({ index, active, children }: { index: number; active: boolean; children: React.ReactNode }) {
  const { width } = useWindowDimensions();
  const gone = useSharedValue(0);
  // Rows are recycled: one that is no longer being swept starts back in place.
  useEffect(() => {
    gone.value = active ? withDelay(Math.min(index, LAST_STEP) * STEP, withTiming(1, { duration: SLIDE, easing: Easing.in(Easing.cubic) })) : 0;
  }, [active, index, gone]);
  const style = useAnimatedStyle(() => ({
    opacity: 1 - gone.value * 0.7,
    transform: [{ translateX: gone.value * width * (IS_RTL ? -1 : 1) }, { rotate: `${gone.value * (IS_RTL ? -3 : 3)}deg` }],
  }));
  return <Animated.View style={style}>{children}</Animated.View>;
}
