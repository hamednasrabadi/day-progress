/**
 * The stickers of the weekly review and the diary: flat shapes with a white cut edge, on a
 * 64 x 64 field. Their ids are stored, so an id must never change what it shows.
 */
import React from 'react';
import { ScrollView, TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, { ZoomIn } from 'react-native-reanimated';
import Svg, { G, Path } from 'react-native-svg';
import { tr } from '../../lib/i18n';

type Shape = { d: string; fill?: string; stroke?: string; w?: number };

const INK = '#3A2F2A';
/** Two eyes and a mouth around a centre point. */
const face = (x: number, y: number, mouth: 'smile' | 'flat' | 'sad' = 'smile'): Shape => ({
  d: `M${x - 4.5} ${y - 1}v1.200M${x + 4.5} ${y - 1}v1.200M${x - 2.5} ${y + 4.5}${mouth === 'smile' ? 'q2.500 2.400 5 0' : mouth === 'sad' ? 'q2.500 -2.400 5 0' : 'h5'}`,
  stroke: INK, w: 2.2,
});

const STICKERS: { id: string; label: string; shapes: Shape[] }[] = [
  { id: 'sun', label: tr('sticker|Sun'), shapes: [
    { d: 'M49.5 32.0L54.5 32.0M44.4 44.4L47.9 47.9M32.0 49.5L32.0 54.5M19.6 44.4L16.1 47.9M14.5 32.0L9.5 32.0M19.6 19.6L16.1 16.1M32.0 14.5L32.0 9.5M44.4 19.6L47.9 16.1', stroke: '#F9A825', w: 4 }, { d: 'M18.500 32a13.500 13.500 0 1 0 27 0a13.500 13.500 0 1 0-27 0', fill: '#FFC83D' }, face(32, 31)] },
  { id: 'heart', label: tr('sticker|Heart'), shapes: [
    { d: 'M32 51C13 38 10 29 13 22c4-8 15-7 19 1 4-8 15-9 19-1 3 7 0 16-19 29z', fill: '#EF6A83' }, { d: 'M18.500 26c.500-3 2.500-4.500 5-4.500', stroke: '#FBC4CF', w: 3 }] },
  { id: 'star', label: tr('sticker|Star'), shapes: [
    { d: 'M32.0 12.0L38.2 24.5L52.0 26.5L42.0 36.2L44.3 50.0L32.0 43.5L19.7 50.0L22.0 36.2L12.0 26.5L25.8 24.5Z', fill: '#FFB938', stroke: '#FFB938', w: 4 }, face(32, 33)] },
  { id: 'sprout', label: tr('sticker|Sprout'), shapes: [
    { d: 'M32 42V27', stroke: '#3F9A5B', w: 3.500 }, { d: 'M32 30c-1-9-8-12-16-11 0 9 7 13 16 11z', fill: '#5DBB75' }, { d: 'M32 26c1-8 7-12 16-11 0 9-7 13-16 11z', fill: '#7CCF8B' },
    { d: 'M21 40h22l-3 13H24z', fill: '#C9764A' }] },
  { id: 'flame', label: tr('sticker|Flame'), shapes: [
    { d: 'M33 9c2 9 14 14 14 27a15 15 0 0 1-30 0c0-6 3-10 5-14 2 3 3 5 6 6 0-8 1-14 5-19z', fill: '#FF7A45' }, { d: 'M32 31c4 4 7 7 7 11.500a7 7 0 0 1-14 0c0-4.500 5-7 7-11.500z', fill: '#FFD166' }] },
  { id: 'mountain', label: tr('sticker|Mountain'), shapes: [
    { d: 'M27 22V9', stroke: INK, w: 2.500 }, { d: 'M27 9l11 3.500-11 4z', fill: '#EF5B4C' }, { d: 'M7 51l20-29 10 14 5-6 15 21z', fill: '#6C93A6' }, { d: 'M27 22l-6.500 9.500 4.500-1.500 3 3.500 4.500-4z', fill: '#F4FAFC' }] },
  { id: 'book', label: tr('sticker|Book'), shapes: [
    { d: 'M10 18c8-2.500 16-2 22 2.500 6-4.500 14-5 22-2.500v29c-8-2.500-16-2-22 2.500-6-4.500-14-5-22-2.500z', fill: '#5B7FDB' }, { d: 'M32 20.500v29', stroke: '#3F61BB', w: 2 },
    { d: 'M16 26c4-.800 7-.300 10 1.200M16 33c4-.800 7-.300 10 1.200M48 26c-4-.800-7-.300-10 1.200M48 33c-4-.800-7-.300-10 1.200', stroke: '#DCE6FF', w: 2 }] },
  { id: 'coffee', label: tr('sticker|Coffee'), shapes: [
    { d: 'M26 21c-3-3.500 2-5 0-9M35 21c-3-3.500 2-5 0-9', stroke: '#C2B5A8', w: 2.800 }, { d: 'M44 31h3.500a5 5 0 0 1 0 10.500H43', stroke: '#2E9C94', w: 3.500 },
    { d: 'M16 27h29v12a13 13 0 0 1-13 13h-3a13 13 0 0 1-13-13z', fill: '#43B8AF' }, face(30.5, 37)] },
  { id: 'moon', label: tr('sticker|Moon'), shapes: [
    { d: 'M45 41A19 19 0 1 1 28 11.500 16 16 0 0 0 45 41z', fill: '#F2CB61' }, { d: 'M14.500 31q2 2 4 0M21 38.500q2.300 1.800 4.500 .600', stroke: INK, w: 2.2 }, { d: 'M42 13h8l-8 9h8', stroke: '#8290D6', w: 3 }] },
  { id: 'rain', label: tr('sticker|Rain'), shapes: [
    { d: 'M23 45l-2 6M33 45l-2 6M43 45l-2 6', stroke: '#5B8FE8', w: 3.500 }, { d: 'M19 40a10 10 0 0 1 0-20 13.500 13.500 0 0 1 26-1 10.500 10.500 0 0 1 0 21z', fill: '#A8BBCE' }, face(32, 29, 'sad')] },
  { id: 'battery', label: tr('sticker|Low battery'), shapes: [
    { d: 'M54 28v9', stroke: '#8A97A3', w: 4 }, { d: 'M13 20h33a4 4 0 0 1 4 4v17a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4V24a4 4 0 0 1 4-4z', fill: '#D5DDE4' }, { d: 'M13 24h8v17h-8z', fill: '#EF5B4C' }, face(35, 31, 'flat')] },
  { id: 'snail', label: tr('sticker|Snail'), shapes: [
    { d: 'M13 27l-3-8M18 27l1-8', stroke: '#C7A36A', w: 2.500 }, { d: 'M9 31a6.500 6.500 0 0 1 13 0c0 6 2 9 6 9h22c5 0 6 9-1 9H22C13 49 9 42 9 31z', fill: '#E3C189' },
    { d: 'M23 29a14 14 0 1 0 28 0a14 14 0 1 0-28 0', fill: '#D6824F' }, { d: 'M37 29a3.500 3.500 0 1 1 3.500 3.500a7.500 7.500 0 1 1 5.500-9.500', stroke: '#A95B30', w: 2.600 }, { d: 'M13 31v1.200M18 31v1.200', stroke: INK, w: 2.2 }] },
  { id: 'tea', label: tr('sticker|Tea'), shapes: [
    { d: 'M26 16c-3-3 2-4.5 0-8M36 16c-3-3 2-4.5 0-8', stroke: '#C2B5A8', w: 2.8 }, { d: 'M46 28h2.5a6 6 0 0 1 0 13H46', stroke: '#C9543F', w: 3.8 }, { d: 'M15 21h31v25a7 7 0 0 1-7 7H22a7 7 0 0 1-7-7z', fill: '#EC7F62' },
    { d: 'M24 21v11', stroke: '#FFE9C9', w: 2 }, { d: 'M19.5 32h9v10.5h-9z', fill: '#FFE1A8', stroke: '#FFE1A8', w: 1.5 }, { d: 'M24 40c-3.5-2.3-3.3-4.8-1.7-5 .9-.1 1.4.5 1.7 1.1.3-.6.8-1.2 1.7-1.1 1.6.2 1.8 2.7-1.7 5z', fill: '#E0604A' }] },
  { id: 'bicycle', label: tr('sticker|Bicycle'), shapes: [
    { d: 'M7 41a10 10 0 1 0 20 0a10 10 0 1 0-20 0M37 41a10 10 0 1 0 20 0a10 10 0 1 0-20 0', fill: '#EAF0F2', stroke: '#4A5560', w: 3 }, { d: 'M17 41l7.5-15H41L30 41zM24.5 26L30 41M39.5 20L47 41', stroke: '#EF5B4C', w: 3.4 },
    { d: 'M19.5 22.5h9M24.5 26l-1-3.5M39.5 20h6.5', stroke: INK, w: 3 }, { d: 'M28.5 41a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0', stroke: INK, w: 2.5 }] },
  { id: 'plant', label: tr('sticker|Plant'), shapes: [
    { d: 'M31 38C19 37 11 30 10 18c12 0 20 8 21 20z', fill: '#7CCF8B' }, { d: 'M33 38c12-1 20-8 21-20-12 0-20 8-21 20z', fill: '#5DBB75' }, { d: 'M32 38c-8-9-8-22 0-31 8 9 8 22 0 31z', fill: '#3F9A5B' }, { d: 'M32 17v17', stroke: '#7CCF8B', w: 2 },
    { d: 'M19 38h26l-3 14a3 3 0 0 1-3 2.5H25A3 3 0 0 1 22 52z', fill: '#F2C48D' }, { d: 'M18 36h28v5H18z', fill: '#E3A766', stroke: '#E3A766', w: 1.5 }, face(32, 47)] },
  { id: 'shoes', label: tr('sticker|Walking shoes'), shapes: [
    { d: 'M9 44V23c0-2 2-3 4-2 4 2 8 1.5 11-1.5 1.2-1.2 3-1 4 .5l7 10c2 2.8 5 3.8 9 4.5 7 1.2 11 4 11 9.5z', fill: '#4FA3C7' }, { d: 'M44 34.5c7 1.2 11 4 11 9.5H41c0-4 .5-7.5 3-9.5z', fill: '#A9D8EA' },
    { d: 'M27.5 29l5-4M31.5 34l5-4', stroke: '#F4FAFC', w: 2.6 }, { d: 'M14 28v9', stroke: '#2F7F9F', w: 2.6 }, { d: 'M9 46h46v2a3.5 3.5 0 0 1-3.5 3.5h-39A3.5 3.5 0 0 1 9 48z', fill: '#EBCB9B', stroke: '#EBCB9B', w: 1.5 }] },
  { id: 'lamp', label: tr('sticker|Lamp'), shapes: [
    { d: 'M32 32v17', stroke: '#B9774B', w: 4.5 }, { d: 'M21 53c0-4 5-6.5 11-6.5S43 49 43 53z', fill: '#B9774B' }, { d: 'M42 33v7', stroke: '#8A7A6C', w: 2 }, { d: 'M42 42.5v.1', stroke: '#EF5B4C', w: 4.5 },
    { d: 'M23.5 11h17L50 33H14z', fill: '#FFC83D', stroke: '#FFC83D', w: 2 }, { d: 'M26 22q2 2 4 0M34 22q2 2 4 0M30 27q2 1.8 4 0', stroke: INK, w: 2.2 }] },
  { id: 'key', label: tr('sticker|Key'), shapes: [
    { d: 'M29 29l22 22M43.5 43.5l5.5-5.5M50 50l4.5-4.5', stroke: '#DB9A2B', w: 5.5 }, { d: 'M9 22a13 13 0 1 0 26 0a13 13 0 1 0-26 0', fill: '#F5BE41' }, { d: 'M18.5 27C11 22 12 16 16 15.5c1.3-.1 2.1.8 2.5 1.7.4-.9 1.2-1.8 2.5-1.7 4 .5 5 6.5-2.5 11.5z', fill: '#FFF3D6' }] },
  { id: 'headphones', label: tr('sticker|Headphones'), shapes: [
    { d: 'M14 38v-7a18 18 0 0 1 36 0v7', stroke: '#7566C2', w: 5 }, { d: 'M12 35h4a4 4 0 0 1 4 4v9a4 4 0 0 1-4 4h-1a6 6 0 0 1-6-6v-8a3 3 0 0 1 3-3zM52 35h-4a4 4 0 0 0-4 4v9a4 4 0 0 0 4 4h1a6 6 0 0 0 6-6v-8a3 3 0 0 0-3-3z', fill: '#F2809A' },
    { d: 'M29.5 43V32.5l7-1.7v10.5', stroke: INK, w: 2.4 }, { d: 'M27.5 43.5v.1M34.5 41.8v.1', stroke: INK, w: 5 }] },
  { id: 'hug', label: tr('sticker|Hug'), shapes: [
    { d: 'M29 54V26a12.5 12.5 0 0 1 25 0v25a3 3 0 0 1-3 3z', fill: '#5FA8C9' }, { d: 'M13 54a3 3 0 0 1-3-3V33a12 12 0 0 1 24 0v21z', fill: '#F2936B' }, { d: 'M50 40c-6 6.5-17 8-28 5.5', stroke: '#7DBFDC', w: 6 },
    { d: 'M17 33q2 2 4 0M26 33q2 2 4 0M21.5 37.5q2 1.8 4 0M37 26q2 2 4 0M45.5 26q2 2 4 0M41.5 31q2 1.8 4 0', stroke: INK, w: 2.2 }] },
  { id: 'plane', label: tr('sticker|Paper plane'), shapes: [
    { d: 'M8 53c5 .5 8-1.5 9.5-5M22 44l1.5-2.5', stroke: '#A8BBCE', w: 2.8 }, { d: 'M56 11L27 36l1 14 7.5-8.5z', fill: '#5B93C4' }, { d: 'M56 11L33.5 40 45 49z', fill: '#8CC4E8' }, { d: 'M56 11L8 28l19 8.5z', fill: '#B5DCF3' }] },
  { id: 'night', label: tr('sticker|Starry night'), shapes: [
    { d: 'M11 32a21 21 0 1 0 42 0a21 21 0 1 0-42 0', fill: '#46539B' }, { d: 'M39 42.5A13.5 13.5 0 1 1 27 21.5 11.4 11.4 0 0 0 39 42.5z', fill: '#F8D978' },
    { d: 'M41 18.5l1.6 3.9 3.9 1.6-3.9 1.6L41 29.5l-1.6-3.9-3.9-1.6 3.9-1.6z', fill: '#FFF0BF' }, { d: 'M46.5 35v.1M37.5 33v.1M33.5 16.5v.1', stroke: '#FFF0BF', w: 2.8 }] },
  { id: 'clock', label: tr('sticker|Clock'), shapes: [
    { d: 'M21 48l-4 5.5M43 48l4 5.5', stroke: '#4A5560', w: 4 }, { d: 'M12 23a9 9 0 0 1 12-11zM52 23a9 9 0 0 0-12-11z', fill: '#FFB938', stroke: '#FFB938', w: 2 }, { d: 'M14 34a18 18 0 1 0 36 0a18 18 0 1 0-36 0', fill: '#43B8AF' },
    { d: 'M19 34a13 13 0 1 0 26 0a13 13 0 1 0-26 0', fill: '#FFF6E3' }, { d: 'M32 26v8.5l5.5 3', stroke: INK, w: 2.8 }] },
  { id: 'home', label: tr('sticker|Home'), shapes: [
    { d: 'M41 12h6v12h-6z', fill: '#A9714B' }, { d: 'M15 28h34v22a3 3 0 0 1-3 3H18a3 3 0 0 1-3-3z', fill: '#F7DDAE' }, { d: 'M32 11L54 30H10z', fill: '#E0604A', stroke: '#E0604A', w: 3 }, { d: 'M34 53V43a5 5 0 0 1 10 0v10z', fill: '#8A5A3C' }, { d: 'M20 37h8v8h-8z', fill: '#FFC83D', stroke: '#B9774B', w: 2 }] },
];

export const STICKER_IDS = STICKERS.map(s => s.id);
export const stickerLabel = (id: string) => STICKERS.find(s => s.id === id)?.label ?? '';

/** How far each place on the page leans: put on by hand, not lined up. */
const LEAN = [-9, 6, -4, 10, -7];
export const leanAt = (place: number) => LEAN[place % LEAN.length];

const EDGE = 6.5;
export const Sticker = React.memo(function Sticker({ id, size, lean = 0 }: { id: string; size: number; lean?: number }) {
  const sticker = STICKERS.find(s => s.id === id);
  if (!sticker) return null;
  const cut = (color: string) => sticker.shapes.map(({ d, fill, w = 0 }, i) => (
    <Path key={i} d={d} fill={fill ? color : 'none'} stroke={color} strokeWidth={w + EDGE} strokeLinejoin="round" strokeLinecap="round" />
  ));
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" style={lean ? { transform: [{ rotate: `${lean}deg` }] } : undefined}>
      <G transform="translate(0 1.4)" opacity={0.16}>{cut('#000000')}</G>
      {cut('#FFFFFF')}
      {sticker.shapes.map(({ d, fill, stroke, w }, i) => (
        <Path key={`s${i}`} d={d} fill={fill ?? 'none'} stroke={stroke} strokeWidth={w} strokeLinejoin="round" strokeLinecap="round" />
      ))}
    </Svg>
  );
});

/** Stickers on a page, each a little over the one before it. With `onRemove` a tap takes one off. */
export function StickerRow({ ids, size = 52, onRemove }: { ids: string[]; size?: number; onRemove?: (place: number) => void }) {
  return (
    <View style={{ flexDirection: 'row' }}>
      {ids.map((id, i) => {
        const place = { marginEnd: -size * 0.12, marginTop: i % 2 ? size * 0.1 : 0 };
        const sticker = <Sticker id={id} size={size} lean={leanAt(i)} />;
        return onRemove ? (
          <TouchableOpacity key={`${id}-${i}`} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onRemove(i); }} accessibilityRole="button" accessibilityLabel={tr('Take off: {name}', { name: stickerLabel(id) })} style={place}>
            <Animated.View entering={ZoomIn.duration(160)}>{sticker}</Animated.View>
          </TouchableOpacity>
        ) : <View key={`${id}-${i}`} style={place}>{sticker}</View>;
      })}
    </View>
  );
}

const HALF = STICKERS.length / 2;
/** All of them in two rows to scroll through. Once the page is `full` the rest step back. */
export function StickerTray({ full, chosen, onPick }: {
  full: boolean;
  /** Marked as being on the page, and still open to a tap there. */
  chosen?: string[];
  onPick: (id: string) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 20 }}>
      <View>
        {[STICKER_IDS.slice(0, HALF), STICKER_IDS.slice(HALF)].map((row, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 4 }}>
            {row.map(id => {
              const on = !!chosen?.includes(id);
              return (
                <TouchableOpacity key={id} disabled={full && !on} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); onPick(id); }}
                  accessibilityRole="button" accessibilityLabel={tr(on ? 'Take off: {name}' : 'Stick on: {name}', { name: stickerLabel(id) })}
                  style={{ padding: 5, borderRadius: 14, backgroundColor: on ? 'rgba(150,150,150,0.22)' : 'transparent', opacity: full && !on ? 0.35 : 1 }}>
                  <Sticker id={id} size={46} />
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
