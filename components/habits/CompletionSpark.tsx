/**
 * Six short rays leaving the habit's circle when the day is finished. `progress`
 * runs 0 → 1 once per completion; at 0 and 1 nothing is drawn.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

const RAYS = [0, 1, 2, 3, 4, 5];
const START = 18; // just outside the 28 px circle, which swells for a moment

function Ray({ index, color, progress }: { index: number; color: string; progress: SharedValue<number> }) {
  // Alternating long and short, so it reads as a spark and not a loading wheel.
  const long = index % 2 === 0;
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.08, 0.6, 1], [0, 1, 1, 0]),
    transform: [
      { rotate: `${index * 60 + 30}deg` },
      { translateY: -interpolate(progress.value, [0, 1], [START, START + (long ? 14 : 10)]) },
      { scaleY: interpolate(progress.value, [0, 0.3, 0.6, 1], [0.3, 1, 0.8, 0.2]) },
    ],
  }));
  return <Animated.View style={[styles.ray, { height: long ? 11 : 7, marginTop: long ? -5.5 : -3.5, backgroundColor: color }, style]} />;
}

/** Place it on the centre of the circle: it takes no space and no touches. */
export function CompletionSpark({ color, progress }: { color: string; progress: SharedValue<number> }) {
  return (
    <View pointerEvents="none" style={styles.centre}>
      {RAYS.map(i => <Ray key={i} index={i} color={color} progress={progress} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  centre: { width: 0, height: 0 },
  ray: { position: 'absolute', left: -1.5, width: 3, borderRadius: 1.5 },
});
