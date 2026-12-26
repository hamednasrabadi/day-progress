/**
 * The day's last open task is ticked: once its card is gone, a soft light spreads over the
 * list from where it stood, and every row lifts a little as the front passes under it.
 * No words, and nothing in the app points to it. When it counts: `clearsTheDay` in
 * lib/taskRules.ts. With reduced motion only the vibration is left.
 */
import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, { Easing, interpolate, makeMutable, measure, useAnimatedReaction, useAnimatedRef, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { create } from 'zustand';
import { LEAVE_MS } from '../../lib/rowMotion';
import type { Theme } from './shared';

export type Touch = { x: number; y: number };

/** The front, in points from where the card stood; `run` counts the waves, 0 between them. */
const wave = { run: makeMutable(0), front: makeMutable(0), y: makeMutable(0) };
const useSpark = create<{ count: number; from?: Touch }>(() => ({ count: 0 }));

const SPREAD_MS = 1300;
/** How wide the front is for a row, and how far it lifts it. */
const REACH = 64;
const LIFT = 7;

/** Call it at the tick; the light waits for the card to leave. */
export function cleanSlate(from?: Touch) {
  setTimeout(() => {
    useSpark.setState(({ count }) => ({ count: count + 1, from }));
    // One soft push, then two lighter ones as the light runs out.
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft);
    setTimeout(() => Haptics.selectionAsync(), 190);
    setTimeout(() => Haptics.selectionAsync(), 420);
  }, LEAVE_MS.done + 60);
}

/** The picture is small and only stretched: it is all soft edges. Its front stands at 0.9 of the radius. */
const SIZE = 320;
const FRONT = (SIZE / 2) * 0.9;
const SUNLIGHT = '#FFC247';

export function CleanSlateLight({ theme }: { theme: Theme }) {
  const box = useRef<View>(null);
  const still = useReducedMotion();
  const { count, from } = useSpark();
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const far = useSharedValue(1);

  const last = useRef(count);
  useEffect(() => {
    if (count === last.current) return;
    last.current = count;
    if (still) return;
    box.current?.measureInWindow((left, top, width, height) => {
      const at = { x: (from?.x ?? left + width / 2) - left, y: Math.min(height, Math.max(0, (from?.y ?? top + height / 2) - top)) };
      x.value = at.x;
      y.value = at.y;
      far.value = Math.hypot(Math.max(at.x, width - at.x), Math.max(at.y, height - at.y)) + REACH;
      wave.y.value = at.y + top;
      wave.front.value = 0;
      wave.run.value = count;
      wave.front.value = withTiming(far.value, { duration: SPREAD_MS, easing: Easing.bezier(0.3, 0.5, 0.45, 1) }, (finished) => { if (finished) wave.run.value = 0; });
    });
  }, [count, from, still, x, y, far]);

  const light = useAnimatedStyle(() => ({
    opacity: wave.run.value ? interpolate(wave.front.value / far.value, [0, 0.08, 0.55, 1], [0, 1, 0.9, 0], 'clamp') : 0,
    transform: [{ translateX: x.value - SIZE / 2 }, { translateY: y.value - SIZE / 2 }, { scale: Math.max(0.01, wave.front.value / FRONT) }],
  }));
  const strong = theme.isDark ? 0.8 : 1;
  return (
    // Touches count from the left in both languages, so this layer does too.
    <View ref={box} collapsable={false} pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden', direction: 'ltr' }]}>
      {count ? <Animated.View style={[{ position: 'absolute', top: 0, width: SIZE, height: SIZE }, light]}>
        <Svg width={SIZE} height={SIZE}>
          <Defs>
            <RadialGradient id="slate" cx="50%" cy="50%" r="50%">
              {[[0.45, 0], [0.7, 0.07], [0.84, 0.17], [0.9, 0.34], [0.94, 0.13], [1, 0]].map(([at, opacity]) => <Stop key={at} offset={at} stopColor={SUNLIGHT} stopOpacity={opacity * strong} />)}
            </RadialGradient>
          </Defs>
          <Rect width={SIZE} height={SIZE} fill="url(#slate)" />
        </Svg>
      </Animated.View> : null}
    </View>
  );
}

/** Around every row of the list. It looks up its own place once, as a wave starts. */
export function Ripples({ children }: { children: React.ReactNode }) {
  const row = useAnimatedRef<Animated.View>();
  const middle = useSharedValue(-9999);
  useAnimatedReaction(() => wave.run.value, (now, before) => {
    if (!now || now === before) return;
    const place = measure(row);
    middle.value = place ? place.pageY + place.height / 2 : -9999;
  });
  const lift = useAnimatedStyle(() => {
    if (!wave.run.value) return { transform: [{ translateY: 0 }, { scale: 1 }] };
    const away = (Math.abs(middle.value - wave.y.value) - wave.front.value) / REACH;
    const bump = Math.exp(-away * away);
    return { transform: [{ translateY: -LIFT * bump }, { scale: 1 + 0.012 * bump }] };
  });
  return <Animated.View ref={row} style={lift}>{children}</Animated.View>;
}
