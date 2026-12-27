/**
 * A button you hold. The colour drains across it while you press; six haptic beats, closer
 * together as it goes, and the last one is the snap that runs the action. Let go early and it
 * refills at once. A screen reader activates it directly, since holding is not possible there.
 */
import React, { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { IS_RTL } from '../../lib/i18n';
import { hexToRgba, type Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';

const HOLD_MS = 1300;
const BEATS = 6;

export function HoldButton({ theme, label, hint, style, onDone }: {
  theme: Theme; label: string; hint: string; style?: StyleProp<ViewStyle>; onDone: () => void;
}) {
  const p = useSharedValue(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const done = useRef(false);
  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  useEffect(() => clear, []);

  const finish = () => { if (done.current) return; done.current = true; clear(); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy); onDone(); };
  const start = () => {
    if (done.current) return;
    clear(); p.value = 0; Haptics.selectionAsync();
    p.value = withTiming(1, { duration: HOLD_MS, easing: Easing.linear });
    for (let k = 1; k < BEATS; k++) {
      timers.current.push(setTimeout(() => Haptics.impactAsync(k < 4 ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium), (k / BEATS) * HOLD_MS));
    }
    timers.current.push(setTimeout(finish, HOLD_MS));
  };
  const end = () => { if (done.current) return; clear(); p.value = withTiming(0, { duration: 140 }); };

  const fill = useAnimatedStyle(() => ({ transform: [{ scaleX: p.value }] }));
  return (
    <Pressable
      onPressIn={start} onPressOut={end}
      accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint}
      accessibilityActions={[{ name: 'activate', label }]} onAccessibilityAction={finish}
      style={[style, { overflow: 'hidden' }]}
    >
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: hexToRgba(theme.textMain, 0.14), transformOrigin: IS_RTL ? 'right' : 'left' }, fill]} />
      <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}
