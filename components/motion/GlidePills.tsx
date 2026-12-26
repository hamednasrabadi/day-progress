/**
 * A row of chips where one is chosen: its pill glides to the next one. The pill is a window
 * onto a second copy of the row in the chosen colours, so a word turns exactly where the
 * edge of the pill passes over it.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, TouchableOpacity, View, type LayoutRectangle, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { IS_RTL } from '../../lib/i18n';
import { PILL } from '../../lib/springs';

type Props<T extends string> = {
  /** In order; null is where `divider` stands. */
  ids: readonly (T | null)[];
  /** None of them: the pill fades away. */
  value: T | null | undefined;
  onPress: (id: T) => void;
  onLongPress?: (id: T) => void;
  divider?: React.ReactNode;
  /** The row: its gap and margins. */
  style?: StyleProp<ViewStyle>;
  /** Every chip: its paddings, radius and border width. */
  chip: ViewStyle & { borderRadius: number };
  /** Colours of a chip that is not chosen. */
  off: { backgroundColor?: string; borderColor?: string };
  /** The pill's colour, or each chip's own. */
  on: string | ((id: T) => string);
  /** An outline around the pill, for rows that mark the chosen one by its edge. */
  edge?: string | ((id: T) => string);
  label?: (id: T) => string;
  children: (id: T, chosen: boolean) => React.ReactNode;
};

export function GlidePills<T extends string>({ ids, value, onPress, onLongPress, divider, style, chip, off, on, edge, label, children }: Props<T>) {
  const spots = useRef<Partial<Record<string, LayoutRectangle>>>({});
  const [size, setSize] = useState({ width: 0, height: 0 });
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const width = useSharedValue(0);
  const height = useSharedValue(0);
  const seen = useSharedValue(0);
  // The chip the pill stands on; only from one chip to another does it glide.
  const at = useRef<string | null>(null);

  const go = useCallback((id: string) => {
    const spot = spots.current[id];
    if (!spot) return;
    const glide = at.current !== null && at.current !== id;
    for (const [shared, to] of [[x, spot.x], [y, spot.y], [width, spot.width], [height, spot.height]] as const) shared.value = glide ? withSpring(to, PILL) : to;
    if (at.current === null) seen.value = 1;
    at.current = id;
  }, [x, y, width, height, seen]);

  const chosen = value && ids.includes(value) ? value : null;
  useEffect(() => {
    if (chosen) { go(chosen); return; }
    at.current = null;
    seen.value = withTiming(0, { duration: 140 });
  }, [chosen, go, seen]);

  const pill = useAnimatedStyle(() => ({ opacity: seen.value, width: Math.max(0, width.value), height: Math.max(0, height.value), transform: [{ translateX: x.value }, { translateY: y.value }] }));
  const copy = useAnimatedStyle(() => ({ transform: [{ translateX: -x.value }, { translateY: -y.value }] }));

  // Its colour turns on the way when the chips have different ones.
  const last = useRef<T | null>(chosen);
  useEffect(() => { if (chosen) last.current = chosen; }, [chosen]);
  const shown = chosen ?? last.current;
  const pick = (color: Props<T>['on'] | undefined) => (typeof color === 'function' ? (shown ? color(shown) : 'transparent') : color ?? 'transparent');
  const fill = pick(on);
  const line = pick(edge);
  const turning = useAnimatedStyle(() => ({ backgroundColor: withTiming(fill, { duration: 180 }) }), [fill]);
  const outline = useAnimatedStyle(() => ({ borderColor: withTiming(line, { duration: 180 }) }), [line]);

  const row: StyleProp<ViewStyle> = [{ flexDirection: 'row', alignItems: 'center' }, style];
  return (
    <View style={row} accessibilityRole="tablist" onLayout={({ nativeEvent: { layout } }) => setSize({ width: layout.width, height: layout.height })}>
      {ids.map((id, i) => (id === null ? <React.Fragment key={`divider ${i}`}>{divider}</React.Fragment> : (
        <TouchableOpacity
          key={id} onPress={() => onPress(id)} onLongPress={onLongPress && (() => onLongPress(id))} delayLongPress={500}
          accessibilityRole="tab" accessibilityState={{ selected: id === chosen }} accessibilityLabel={label?.(id)}
          onLayout={({ nativeEvent: { layout } }) => { spots.current[id] = layout; if (id === chosen) go(id); }}
          style={[chip, off]}
        >{children(id, false)}</TouchableOpacity>
      )))}
      {/* Measured places count from the left in both languages, so this layer starts there too (`left` would turn into the leading side). */}
      <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, direction: 'ltr' }}>
        <Animated.View style={[{ position: 'absolute', top: 0, overflow: 'hidden', borderRadius: chip.borderRadius }, typeof on === 'function' ? turning : { backgroundColor: on }, pill]}>
          <Animated.View style={[{ position: 'absolute', top: 0, ...size, direction: IS_RTL ? 'rtl' : 'ltr' }, copy]}>
            <View style={[row, { margin: 0, marginBottom: 0, marginHorizontal: 0, marginVertical: 0, width: size.width, height: size.height }]}>
              {ids.map((id, i) => (id === null ? <View key={`divider ${i}`} style={{ opacity: 0 }}>{divider}</View> : <View key={id} style={[chip, { borderColor: 'transparent' }]}>{children(id, true)}</View>))}
            </View>
          </Animated.View>
          {edge ? <Animated.View style={[StyleSheet.absoluteFill, { borderWidth: chip.borderWidth, borderRadius: chip.borderRadius }, outline]} /> : null}
        </Animated.View>
      </View>
    </View>
  );
}
