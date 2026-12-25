/**
 * A camera between two arrows: turn to the other camera. Feather has no icon for it.
 * Shape: "switch-camera" from Lucide, the maintained Feather fork (ISC licence).
 */
import React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

export function FlipCameraIcon({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M11 19H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5M13 5h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-5M18 22l-3-3 3-3M6 2l3 3-3 3" />
      <Circle cx={12} cy={12} r={3} />
    </Svg>
  );
}
