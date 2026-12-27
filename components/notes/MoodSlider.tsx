/**
 * The sun, moved to say how the day was. Dragging moves the sun along five stops (heavy to
 * loved); the sky of the card follows it, and letting go keeps the nearest one. A tap on a stop
 * or its name does the same.
 */
import React, { useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, withSpring, type SharedValue } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Text } from '../../lib/typography';
import { IS_RTL } from '../../lib/i18n';
import { MOOD_OPTIONS, type Paper } from './shared';

const SLOT = 0.2;   // each stop takes a fifth of the rail, the first one starting half a slot in
export const STOPS = MOOD_OPTIONS.length;

export function MoodSlider({ value, chosen, paper: C, onTouch, onKeep }: {
  /** Where the sun is, 0 to 4, between stops while a finger moves it. */
  value: SharedValue<number>;
  /** The stop that is kept, or null. */
  chosen: number | null;
  paper: Paper;
  /** A finger is down: whatever was waiting to close the slider should not. */
  onTouch: () => void;
  /** Let go on this stop. */
  onKeep: (index: number) => void;
}) {
  const [width, setWidth] = useState(0);
  const at = (x: number) => {
    'worklet';
    const along = width ? (IS_RTL ? 1 - x / width : x / width) : 0;
    return Math.max(0, Math.min(STOPS - 1, (along - SLOT / 2) / SLOT));
  };
  const tick = (i: number) => Haptics.selectionAsync();
  const pan = Gesture.Pan().minDistance(0)
    .onBegin((e) => { runOnJS(onTouch)(); value.value = at(e.x); })
    .onUpdate((e) => {
      const before = Math.round(value.value);
      value.value = at(e.x);
      if (Math.round(value.value) !== before) runOnJS(tick)(Math.round(value.value));
    })
    .onFinalize(() => {
      const i = Math.round(value.value);
      value.value = withSpring(i, { damping: 16, stiffness: 220 });
      runOnJS(onKeep)(i);
    });
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: (IS_RTL ? -1 : 1) * (width * (SLOT / 2 + SLOT * value.value) - 14) }] }));
  const fill = useAnimatedStyle(() => ({ width: width * (SLOT / 2 + SLOT * value.value) }));
  const idle = chosen === null;
  return (
    <View>
      <GestureDetector gesture={pan}>
        <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: 44, justifyContent: 'center' }} accessibilityRole="adjustable" accessibilityLabel={MOOD_OPTIONS[chosen ?? 2].label}>
          <View style={{ height: 4, borderRadius: 2, backgroundColor: C.line }} />
          <Animated.View style={[{ position: 'absolute', start: 0, height: 4, borderRadius: 2, backgroundColor: idle ? 'transparent' : C.accent, opacity: 0.35 }, fill]} />
          {MOOD_OPTIONS.map((m, j) => (
            <View key={m.id} style={{ position: 'absolute', start: `${(SLOT / 2 + SLOT * j) * 100 - 1}%`, width: 8, height: 8, borderRadius: 4, borderWidth: 1.5, borderColor: C.faint, backgroundColor: C.bg }} />
          ))}
          {/* With nothing kept yet there is no knob: a knob resting on one stop would look chosen. */}
          <Animated.View style={[{ position: 'absolute', start: 0, width: 28, height: 28, borderRadius: 14, backgroundColor: '#FFFFFF', borderWidth: 3, borderColor: C.accent, shadowColor: '#0B1A2B', shadowOpacity: 0.25, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 3, opacity: idle ? 0 : 1 }, knob]} />
        </View>
      </GestureDetector>
      <View style={{ flexDirection: 'row' }}>
        {MOOD_OPTIONS.map((m, j) => (
          <TouchableOpacity key={m.id} onPress={() => { onTouch(); value.value = withSpring(j, { damping: 16, stiffness: 220 }); onKeep(j); }} accessibilityRole="radio" accessibilityState={{ checked: chosen === j }} accessibilityLabel={m.label} style={{ flex: 1, paddingVertical: 6, alignItems: 'center' }}>
            <Text numberOfLines={1} style={{ color: chosen === j ? C.ink : C.sub, fontSize: 12, fontWeight: chosen === j ? '800' : '600' }}>{m.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}
