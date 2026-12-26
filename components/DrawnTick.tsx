/**
 * A check mark that is written with one stroke. `progress` runs 0 (nothing) to 1 (the whole
 * mark), on the UI thread. The shapes are Feather's "check" and the tick of "check-circle".
 */
import React from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedProps, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const SHAPES = {
  check: { d: 'M4 12L9 17L20 6', length: 22.7 },
  inCircle: { d: 'M9 11.01L12 14.01L22 4', length: 18.5 },
};

export function DrawnTick({ shape, size, color, progress }: { shape: keyof typeof SHAPES; size: number; color: string; progress: SharedValue<number> }) {
  const { d, length } = SHAPES[shape];
  // Hidden at 0, where the round end of the stroke would still leave a dot.
  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: length * (1 - progress.value), strokeOpacity: progress.value > 0.01 ? 1 : 0 }));
  return (
    <View>
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <AnimatedPath animatedProps={animatedProps} d={d} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={[length, length]} fill="none" />
      </Svg>
    </View>
  );
}
