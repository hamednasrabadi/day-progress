/**
 * Pushpin in the same line style as Feather, which only has a map marker.
 * Shape: "pin" from Lucide, the maintained Feather fork (ISC licence), tilted.
 * Pinned is filled, unpinned is an outline.
 */
import React from 'react';
import Svg, { G, Path } from 'react-native-svg';

export function PinIcon({ size, color, filled = false }: { size: number; color: string; filled?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <G rotation={45} origin="12, 12">
        <Path d="M12 17v5" />
        <Path fill={filled ? color : 'none'} d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
      </G>
    </Svg>
  );
}
