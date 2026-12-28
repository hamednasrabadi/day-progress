/**
 * The sky of a mood as a wide card: the same sky, sun and light as the SkyTile, drawn to the
 * width and height it is given. The horizon is the bottom edge; the sea is the parent's.
 */
import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { EMPTY, HORIZON, SKY } from './skyTile';

export const SkyCard = React.memo(function SkyCard({ mood, width, height, dark }: { mood: string | null; width: number; height: number; dark?: boolean }) {
  const u = height / HORIZON;           // pixels per tile unit
  const w = width / u;                  // the width in tile units
  const spec = mood ? SKY[mood] : undefined;
  const id = mood ? String(mood).replace(/[^a-z]/g, '') : 'none';
  if (!spec) {
    const e = dark ? EMPTY.dark : EMPTY.light;
    return (
      <View style={{ width, height }} pointerEvents="none">
        <Svg width={width} height={height} viewBox={`0 0 ${w} ${HORIZON}`}>
          <Rect width={w} height={HORIZON} fill={e.sky} />
          <Circle cx={w / 2} cy={HORIZON} r={10} fill="none" stroke={e.sun} strokeWidth={0.8} strokeDasharray="2.2 2.2" />
        </Svg>
      </View>
    );
  }
  const { radius: r, cy, glow, bands, star } = spec;
  const cx = w / 2;
  return (
    <View style={{ width, height }} pointerEvents="none">
      <Svg width={width} height={height} viewBox={`0 0 ${w} ${HORIZON}`}>
        <Defs>
          <LinearGradient id={`cs${id}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={spec.sky[0]} /><Stop offset="0.5" stopColor={spec.sky[1]} /><Stop offset="1" stopColor={spec.sky[2]} />
          </LinearGradient>
          <LinearGradient id={`cu${id}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={spec.sun[0]} /><Stop offset="1" stopColor={spec.sun[1]} />
          </LinearGradient>
          {glow ? (
            <RadialGradient id={`cg${id}`}>
              <Stop offset="0" stopColor={`rgb(${glow.rgb})`} stopOpacity={glow.alpha} /><Stop offset="1" stopColor={`rgb(${glow.rgb})`} stopOpacity={0} />
            </RadialGradient>
          ) : null}
          <ClipPath id={`ca${id}`}><Rect width={w} height={HORIZON} /></ClipPath>
        </Defs>
        <Rect width={w} height={HORIZON} fill={`url(#cs${id})`} />
        <G clipPath={`url(#ca${id})`}>
          {glow ? <Circle cx={cx} cy={cy} r={r * glow.size} fill={`url(#cg${id})`} /> : null}
          {bands?.map(([k, a]) => <Circle key={k} cx={cx} cy={cy} r={r * k} fill="#FFFFFF" fillOpacity={a} />)}
          {star ? <Path transform={`translate(${cx - 20} 0)`} d="M7 5.2Q7 8 9.8 8Q7 8 7 10.8Q7 8 4.2 8Q7 8 7 5.2Z" fill="#FFFFFF" fillOpacity={0.95} /> : null}
          <Circle cx={cx} cy={cy} r={r} fill={`url(#cu${id})`} />
        </G>
      </Svg>
    </View>
  );
});
