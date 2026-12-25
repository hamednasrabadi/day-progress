/**
 * The stickers of the weekly review: flat shapes with a white cut edge, on a 64 x 64 field.
 * A review stores their ids, so an id must never change what it shows.
 */
import React from 'react';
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
