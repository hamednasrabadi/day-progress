/**
 * One day as a tiny Dawn icon: sky colour = mood, a white sun, a navy sea. No mood is a pale
 * tile with the sun only drawn in dashes, so a day nobody has filled in never looks like a
 * chosen one. `words` is the small white dot of a day that has words.
 *
 * It is a picture, drawn by scripts/generate-skies.mjs from the numbers in skyTile.ts: a year is
 * 365 of these at once.
 */
import React from 'react';
import { Image, type ImageStyle } from 'expo-image';
import type { StyleProp } from 'react-native';
import { EMPTY, SKY } from './skyTile';

type Sky = { plain: number; words: number };
const PICTURES: Record<string, Sky> = {
  moon: { plain: require('../../assets/sky/moon.png'), words: require('../../assets/sky/moon-words.png') },
  'cloud-rain': { plain: require('../../assets/sky/cloud-rain.png'), words: require('../../assets/sky/cloud-rain-words.png') },
  cloud: { plain: require('../../assets/sky/cloud.png'), words: require('../../assets/sky/cloud-words.png') },
  sun: { plain: require('../../assets/sky/sun.png'), words: require('../../assets/sky/sun-words.png') },
  heart: { plain: require('../../assets/sky/heart.png'), words: require('../../assets/sky/heart-words.png') },
};
const NONE = {
  light: { plain: require('../../assets/sky/empty-light.png'), words: require('../../assets/sky/empty-light-words.png') } as Sky,
  dark: { plain: require('../../assets/sky/empty-dark.png'), words: require('../../assets/sky/empty-dark-words.png') } as Sky,
};

export const SkyTile = React.memo(function SkyTile({ mood, size, radius, words, dark, style }: {
  mood?: string | null;
  /** Pixels; without it the tile fills its parent. */
  size?: number; radius?: number; words?: boolean; dark?: boolean; style?: StyleProp<ImageStyle>;
}) {
  const known = mood && PICTURES[mood] ? mood : null;
  const picture = known ? PICTURES[known] : dark ? NONE.dark : NONE.light;
  return (
    <Image
      source={words ? picture.words : picture.plain} accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden
      style={[{
        width: size ?? '100%', height: size ?? '100%', borderRadius: radius ?? (size ? size * 0.24 : 9),
        // The sky's own colour, for the moment before the picture is there.
        backgroundColor: known ? SKY[known].sky[1] : (dark ? EMPTY.dark : EMPTY.light).sky,
      }, style]}
    />
  );
});
