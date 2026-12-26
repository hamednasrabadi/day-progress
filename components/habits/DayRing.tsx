/** How much of today's habits is done, as a ring beside the title. */
import React, { useEffect, useRef } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { percentText, tr } from '../../lib/i18n';
import type { Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';

const SIZE = 36;
const STROKE = 3;
const RADIUS = (SIZE - STROKE) / 2;
const LENGTH = 2 * Math.PI * RADIUS;
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export function DayRing({ done, total, theme }: { done: number; total: number; theme: Theme }) {
  const share = total > 0 ? done / total : 0;
  const filled = useSharedValue(share);
  const size = useSharedValue(1);

  const before = useRef(share);
  useEffect(() => {
    filled.value = withTiming(share, { duration: 480, easing: Easing.out(Easing.cubic) });
    if (share > before.current) size.value = withDelay(120, withSequence(withTiming(1.12, { duration: 130 }), withSpring(1, { damping: 11, stiffness: 320, mass: 0.6 })));
    before.current = share;
  }, [share, filled, size]);

  const arc = useAnimatedProps(() => ({ strokeDashoffset: LENGTH * (1 - filled.value), strokeOpacity: filled.value > 0.005 ? 1 : 0 }));
  const body = useAnimatedStyle(() => ({ transform: [{ scale: size.value }] }));

  return (
    <Animated.View style={[styles.body, body]} accessible accessibilityRole="progressbar" accessibilityLabel={tr('{done} of {total} habits done today', { done, total })} accessibilityValue={{ min: 0, max: 100, now: Math.round(share * 100) }}>
      <Svg width={SIZE} height={SIZE} style={[StyleSheet.absoluteFill, styles.fromTop]}>
        <Circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} stroke={theme.border} strokeWidth={STROKE} fill="none" />
        <AnimatedCircle animatedProps={arc} cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} stroke={share >= 1 ? theme.success : theme.accent} strokeWidth={STROKE} strokeLinecap="round" strokeDasharray={[LENGTH, LENGTH]} fill="none" />
      </Svg>
      <Text maxFontSizeMultiplier={1} style={{ fontSize: share >= 1 ? 9 : 10, fontWeight: '800', color: theme.textMain, fontVariant: ['tabular-nums'] }}>{percentText(Math.round(share * 100))}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  body: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  fromTop: { transform: [{ rotate: '-90deg' }] },
});
