/**
 * How much of today's habits is done, as a ring beside the title. Five quick taps draw a
 * sun around it, one ray each, and the fifth lets it go.
 */
import React, { useEffect, useRef } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, { Easing, interpolate, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { ringLine } from '../../lib/easterEggs';
import { percentText, tr } from '../../lib/i18n';
import { playSfx } from '../../lib/sounds';
import type { Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import { whisper } from '../../lib/whisper';

const SIZE = 36;
const STROKE = 3;
const RADIUS = (SIZE - STROKE) / 2;
const LENGTH = 2 * Math.PI * RADIUS;
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const TAPS = 5;
/** Longer than this between two taps and it starts over. */
const PAUSE = 550;
const CLICKS = [
  () => Haptics.selectionAsync(),
  () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft),
  () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
  () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy),
];
const SNAP = { damping: 11, stiffness: 320, mass: 0.6 };

/** Even rays come with the taps, the short ones between them only with the sun. `sun`: 0 not yet, 1 up, 2 gone. */
function Ray({ index, color, lit, sun }: { index: number; color: string; lit: SharedValue<number>; sun: SharedValue<number> }) {
  const long = index % 2 === 0;
  const style = useAnimatedStyle(() => {
    const own = long ? Math.min(1, Math.max(0, lit.value - index / 2)) : 0;
    const shown = Math.max(own, Math.min(1, sun.value));
    return {
      opacity: shown * interpolate(sun.value, [1, 2], [1, 0], 'clamp'),
      transform: [
        { rotate: `${index * (180 / TAPS) + sun.value * 18}deg` },
        { translateY: -(SIZE / 2 + 2 + shown * 5 + interpolate(sun.value, [1, 2], [0, 20], 'clamp')) },
        { scaleY: shown * interpolate(sun.value, [0, 1, 2], [0.7, 1, 0.5], 'clamp') },
      ],
    };
  });
  return <Animated.View style={[styles.ray, long ? styles.long : styles.short, { backgroundColor: color }, style]} />;
}

export function DayRing({ done, total, theme }: { done: number; total: number; theme: Theme }) {
  const share = total > 0 ? done / total : 0;
  const filled = useSharedValue(share);
  const size = useSharedValue(1);
  const lit = useSharedValue(0);
  const sun = useSharedValue(0);

  const before = useRef(share);
  useEffect(() => {
    filled.value = withTiming(share, { duration: 480, easing: Easing.out(Easing.cubic) });
    if (share > before.current) size.value = withDelay(120, withSequence(withTiming(1.12, { duration: 130 }), withSpring(1, SNAP)));
    before.current = share;
  }, [share, filled, size]);

  const taps = useRef(0);
  const forget = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(forget.current), []);
  const tap = () => {
    clearTimeout(forget.current);
    taps.current += 1;
    CLICKS[taps.current - 1]();
    if (taps.current < TAPS) {
      size.value = withSequence(withTiming(1 - taps.current * 0.025, { duration: 50 }), withSpring(1, SNAP));
      lit.value = withSpring(taps.current, SNAP);
      forget.current = setTimeout(() => { taps.current = 0; lit.value = withTiming(0, { duration: 260 }); }, PAUSE);
      return;
    }
    taps.current = 0;
    setTimeout(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success), 110);
    playSfx('success');
    size.value = withSequence(withTiming(0.82, { duration: 90, easing: Easing.out(Easing.quad) }), withSpring(1, { damping: 7, stiffness: 260, mass: 0.6 }));
    // Up with a snap, still for a moment, then the rays fly off.
    sun.value = 0;
    sun.value = withSequence(withDelay(90, withSpring(1, SNAP)), withDelay(650, withTiming(2, { duration: 420, easing: Easing.out(Easing.quad) })), withTiming(0, { duration: 0 }));
    lit.value = withDelay(400, withTiming(0, { duration: 0 }));
    whisper(ringLine(share), { now: true, mark: 'sun' });
  };

  const arc = useAnimatedProps(() => ({ strokeDashoffset: LENGTH * (1 - filled.value), strokeOpacity: filled.value > 0.005 ? 1 : 0 }));
  const body = useAnimatedStyle(() => ({ transform: [{ scale: size.value }] }));
  // The whole ring turns gold with the sun and back.
  const gold = useAnimatedStyle(() => ({ opacity: interpolate(sun.value, [0, 1, 1.6, 2], [0, 1, 1, 0], 'clamp') }));
  const color = share >= 1 ? theme.success : theme.accent;

  return (
    <Pressable onPress={tap} hitSlop={8} accessibilityRole="progressbar" accessibilityLabel={tr('{done} of {total} habits done today', { done, total })} accessibilityValue={{ min: 0, max: 100, now: Math.round(share * 100) }}>
      <Animated.View style={[styles.body, body]}>
        {Array.from({ length: TAPS * 2 }, (_, i) => <Ray key={i} index={i} color={theme.freeze} lit={lit} sun={sun} />)}
        <Svg width={SIZE} height={SIZE} style={[StyleSheet.absoluteFill, styles.fromTop]}>
          <Circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} stroke={theme.border} strokeWidth={STROKE} fill="none" />
          <AnimatedCircle animatedProps={arc} cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} stroke={color} strokeWidth={STROKE} strokeLinecap="round" strokeDasharray={[LENGTH, LENGTH]} fill="none" />
        </Svg>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: SIZE / 2, borderWidth: STROKE, borderColor: theme.freeze }, gold]} />
        <Text maxFontSizeMultiplier={1} style={{ fontSize: share >= 1 ? 9 : 10, fontWeight: '800', color: theme.textMain, fontVariant: ['tabular-nums'] }}>{percentText(Math.round(share * 100))}</Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  body: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  fromTop: { transform: [{ rotate: '-90deg' }] },
  ray: { position: 'absolute', left: SIZE / 2 - 1.25, width: 2.5, borderRadius: 1.25 },
  long: { height: 7, top: SIZE / 2 - 3.5 },
  short: { height: 4, top: SIZE / 2 - 2 },
});
