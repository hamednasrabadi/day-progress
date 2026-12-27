/**
 * One day as a tiny Dawn icon: sky colour = mood, a white sun, a navy sea. No mood is a pale
 * tile with the sun only drawn in dashes, so a day nobody has filled in never looks like a
 * chosen one. `words` is the small white dot of a day that has words.
 */
import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { EMPTY, HORIZON, SEA, SKY } from './skyTile';

export function SkyTile({ mood, size, radius, words, dark, style }: {
  mood?: string | null;
  /** Pixels; without it the tile fills its parent. */
  size?: number; radius?: number; words?: boolean; dark?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const spec = mood ? SKY[mood] : undefined;
  const box = { width: size ?? ('100%' as const), height: size ?? ('100%' as const), borderRadius: radius ?? (size ? size * 0.24 : 9), overflow: 'hidden' as const };
  const side = size ?? '100%';
  const dot = words ? <Circle cx={33.5} cy={6.5} r={3} fill="#FFFFFF" stroke="rgba(11,26,43,0.45)" strokeWidth={0.8} /> : null;
  if (!spec) {
    const e = dark ? EMPTY.dark : EMPTY.light;
    return (
      <View style={[box, style]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Svg width={side} height={side} viewBox="0 0 40 40">
          <Rect width={40} height={40} fill={e.sky} />
          <Rect y={HORIZON} width={40} height={14} fill={e.sea} />
          <Circle cx={20} cy={HORIZON} r={10} fill="none" stroke={e.sun} strokeWidth={1.4} strokeDasharray="2.6 2.4" />
          {dot}
        </Svg>
      </View>
    );
  }
  const id = String(mood).replace(/[^a-z]/g, '');
  const { radius: r, cy, glow, bands, star } = spec;
  return (
    <View style={[box, style]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Svg width={side} height={side} viewBox="0 0 40 40">
        <Defs>
          <LinearGradient id={`sk${id}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={spec.sky[0]} />
            <Stop offset="0.5" stopColor={spec.sky[1]} />
            <Stop offset="1" stopColor={spec.sky[2]} />
          </LinearGradient>
          <LinearGradient id={`su${id}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={spec.sun[0]} />
            <Stop offset="1" stopColor={spec.sun[1]} />
          </LinearGradient>
          {glow ? (
            <RadialGradient id={`gl${id}`}>
              <Stop offset="0" stopColor={`rgb(${glow.rgb})`} stopOpacity={glow.alpha} />
              <Stop offset="1" stopColor={`rgb(${glow.rgb})`} stopOpacity={0} />
            </RadialGradient>
          ) : null}
          <ClipPath id={`ab${id}`}><Rect width={40} height={HORIZON} /></ClipPath>
        </Defs>
        <Rect width={40} height={40} fill={`url(#sk${id})`} />
        <G clipPath={`url(#ab${id})`}>
          {glow ? <Circle cx={20} cy={cy} r={r * glow.size} fill={`url(#gl${id})`} /> : null}
          {bands?.map(([k, a]) => <Circle key={k} cx={20} cy={cy} r={r * k} fill="#FFFFFF" fillOpacity={a} />)}
          {star ? <Path d="M7 5.2Q7 8 9.8 8Q7 8 7 10.8Q7 8 4.2 8Q7 8 7 5.2Z" fill="#FFFFFF" fillOpacity={0.95} /> : null}
          <Circle cx={20} cy={cy} r={r} fill={`url(#su${id})`} />
        </G>
        <Rect y={HORIZON} width={40} height={14} fill={SEA} />
        {dot}
      </Svg>
    </View>
  );
}
