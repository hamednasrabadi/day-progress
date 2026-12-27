/**
 * The sky of a mood, as numbers. Pure, so a script can load it from plain Node.
 *
 * A day is a tiny Dawn icon: the sky colour is the mood, the sun is a white half-disc on a navy
 * sea. Only a little of the sun's height and size follows the mood (a heavy day sits low, a loved
 * one a bit higher), so the colour does the telling and the height is a backup for anyone who
 * cannot tell the colours apart. The tile is 40 by 40 units, the horizon at y 26.
 */
export type SkySpec = {
  /** Top, middle and bottom of the sky. */
  sky: [string, string, string];
  /** Top and bottom of the sun. */
  sun: [string, string];
  /** The sun's radius and the height of its centre. */
  radius: number;
  cy: number;
  /** Light around the sun: radius in suns, colour as "r,g,b", opacity at the centre. */
  glow?: { size: number; rgb: string; alpha: number };
  /** Flat rings of light around the sun, outer to inner: radius in suns, opacity. */
  bands?: [number, number][];
  /** One four-point star, still out at dawn. */
  star?: boolean;
};

export const HORIZON = 26;
export const SEA = '#0B1A2B';

const hex = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
/** The colour halfway between two. */
export const mixColors = (a: string, b: string): string => {
  const x = hex(a), y = hex(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) / 2).toString(16).padStart(2, '0')).join('');
};
const two = (top: string, bottom: string): [string, string, string] => [top, mixColors(top, bottom), bottom];

export const SKY: Record<string, SkySpec> = {
  // heavy: slate
  moon:         { sky: two('#465467', '#97A4B5'), sun: ['#FFFFFF', '#E4EDFB'], radius: 9, cy: 28.2 },
  // rough: indigo
  'cloud-rain': { sky: two('#35397F', '#7E73C8'), sun: ['#FFFFFF', '#E4EDFB'], radius: 9.5, cy: 27.2 },
  // calm: blue, the ordinary day
  cloud:        { sky: two('#2F6FDE', '#9CC4FF'), sun: ['#FFFFFF', '#E4EDFB'], radius: 10, cy: 26 },
  // bright: gold, three bands of light
  sun:          { sky: two('#E8A838', '#F6CC78'), sun: ['#FFFFFF', '#FFF1D2'], radius: 10.5, cy: 23.9, bands: [[1.95, 0.12], [1.6, 0.17], [1.28, 0.26]] },
  // loved: the rose dawn, a soft glow and the morning star
  heart:        { sky: ['#A9558A', '#D88AA6', '#F7CBCF'], sun: ['#FFFFFF', '#FFE4E8'], radius: 11, cy: 21.7, glow: { size: 2.3, rgb: '255,214,224', alpha: 0.55 }, star: true },
};

/** The accent of each mood, for lines and washes that are not the tile. */
export const MOOD_ACCENT: Record<string, string> = {
  heart: '#D58BB0', sun: '#E8B24A', cloud: '#5B93EA', 'cloud-rain': '#6B62BF', moon: '#7A8798',
};

/** A day with no mood: pale sky and sea, the sun only drawn in dashes. */
export const EMPTY = {
  light: { sky: '#E6EBF1', sea: '#D3DBE5', sun: '#8E9BAB' },
  dark: { sky: '#14314B', sea: '#0D2036', sun: '#5F7C98' },
};
