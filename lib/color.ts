/** Colour math for the colour mixer. Pure, so scripts/verify-challenges.mjs can load it. */
export type Hsv = { h: number; s: number; v: number }; // 0-360, 0-1, 0-1

const HEX = /^#[0-9A-F]{6}$/;
export const isHexColor = (c: unknown): c is string => typeof c === 'string' && HEX.test(c.toUpperCase());

/** "0af", "#00AAFF" or "00aaff" as "#00AAFF"; null when it isn't a colour. */
export function parseHex(text: string): string | null {
  const digits = text.trim().replace(/^#/, '').toUpperCase();
  const full = digits.length === 3 ? [...digits].map(d => d + d).join('') : digits;
  return HEX.test(`#${full}`) ? `#${full}` : null;
}

export function hsvToHex({ h, s, v }: Hsv): string {
  const channel = (n: number) => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))).toString(16).padStart(2, '0');
  };
  return `#${channel(5)}${channel(3)}${channel(1)}`.toUpperCase();
}

export function hexToHsv(hex: string): Hsv {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const v = Math.max(r, g, b);
  const range = v - Math.min(r, g, b);
  const h = range === 0 ? 0 : v === r ? ((g - b) / range + 6) % 6 : v === g ? (b - r) / range + 2 : (r - g) / range + 4;
  return { h: h * 60, s: v === 0 ? 0 : range / v, v };
}

/** `color` laid over `base` at strength `a`, as one solid colour. */
export function tintOver(base: string, color: string, a: number): string {
  const channel = (i: number) => {
    const [under, over] = [base, color].map(hex => parseInt(hex.slice(i, i + 2), 16));
    return Math.round(under + (over - under) * a).toString(16).padStart(2, '0');
  };
  return `#${channel(1)}${channel(3)}${channel(5)}`.toUpperCase();
}

/** Black or white, whichever is easier to see on `hex`. */
export function inkOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#000000' : '#FFFFFF';
}
