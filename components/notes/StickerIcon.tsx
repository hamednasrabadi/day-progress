/**
 * A sticker with its corner lifting, in the same line style as Feather, which has none.
 * Shape: "sticker" from Lucide, the maintained Feather fork (ISC licence).
 */
import React from 'react';
import Svg, { Path } from 'react-native-svg';

export function StickerIcon({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M15.5 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.5z" />
      <Path d="M14 3v4a2 2 0 0 0 2 2h4M8 13h.01M16 13h.01M10 16s.8 1 2 1c1.3 0 2-1 2-1" />
    </Svg>
  );
}
