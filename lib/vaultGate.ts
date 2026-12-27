/**
 * The vault: the geometry of Overlock's gate as a pure function of two clocks.
 *
 *   tau  how long the finger has been down, 0..HOLD (ms)
 *   u    ms since the snap, or -1 before it
 *
 * Ported from the approved prototype (its canvas drawing), with no masks: six plates
 * that slide and turn, the disc pieces that ride on them, a toothed ring that turns one
 * tooth per click, six bolts and the eye in the middle. Everything is returned as plain
 * strings and numbers, so the screen can feed each one to an animated SVG prop.
 * Every function is a worklet so it can run on the UI thread, every frame.
 */

export const HOLD = 2500;          // ms of holding that opens it
export const CLICKS = 12;          // teeth the ring turns on the way
export const OPEN = 640;           // ms the plates take to part
export const DONE = 1300;          // ms after the snap when the vault is finished
const N = 6;
const L = 1500;                    // plates are cut this long, past every screen
// the clicks come closer: 388 ms to the first, 158 ms to the last
export const TK: number[] = Array.from({ length: CLICKS }, (_, i) => HOLD * Math.pow((i + 1) / CLICKS, 0.75));

export const AMETHYST = '#A855F7';
const SOV = [18, 10, 34];          // the eye's ground, #120A22
const AM = [168, 85, 247];
const PALE = [233, 213, 255];

export type Look = { ink: string; shade: number; shade2: number; metal: string; metal2: string; lineColor: string; lineOp: number; mark: string; slotColor: string; slotOp: number };
export const LOOKS: { light: Look; dark: Look } = {
  light: { ink: '#111111', shade: 0.055, shade2: 0.5, metal: '#1B1B20', metal2: '#2C2C33', lineColor: '#FFFFFF', lineOp: 0.17, mark: '#F4F4F5', slotColor: '#111111', slotOp: 0.09 },
  dark: { ink: '#F4F4F5', shade: 0.42, shade2: 0.22, metal: '#D4D4DA', metal2: '#B4B4BC', lineColor: '#000000', lineOp: 0.2, mark: '#121214', slotColor: '#000000', slotOp: 0.5 },
};

type Pt = [number, number];
const cl = (x: number, a = 0, b = 1) => { 'worklet'; return Math.max(a, Math.min(b, x)); };
const out = (x: number, n = 4) => { 'worklet'; return 1 - Math.pow(1 - cl(x), n); };
const rad = (d: number) => { 'worklet'; return (d * Math.PI) / 180; };
const f1 = (x: number) => { 'worklet'; return Math.round(x * 10) / 10; };
const rgb = (c: number[]) => { 'worklet'; return 'rgb(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ')'; };
const mix = (a: number[], b: number[], t: number) => { 'worklet'; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };

/** Which tooth the ring is on, where its pointer is (it winds back before every tooth and rings after it) and the kick. */
export function gear(tau: number) {
  'worklet';
  let k = 0;
  while (k < CLICKS && tau >= TK[k]) k++;
  const t0 = k ? TK[k - 1] : 0;
  const t1 = k < CLICKS ? TK[k] : HOLD + 400;
  const f = cl((tau - t0) / (t1 - t0));
  const since = tau - t0;
  const ring = k ? Math.exp(-since / 34) * Math.cos(since / 11) : 0;
  const wind = tau > 0 ? -0.17 * f * f * f : 0;
  return { k, pos: k + wind - ring * 0.55, kick: k ? Math.exp(-since / 70) : 0 };
}

/** The distance a finger-down plate has risen to, to place the wave: used by the screen too. */
export const front = (u: number) => { 'worklet'; return 70 + 760 * out(cl((u - 60) / (OPEN + 140)), 2.6); };

/** Plate j lies between seam j and seam j+1. Sliding it by d keeps every seam closed while the middle opens. */
function plate(j: number, r: number, rot: number) {
  'worklet';
  const a = rad(60 * j + 90 + rot);
  const b = a + Math.PI / 3;
  const V = r / Math.cos(Math.PI / 6);
  const m = (a + b) / 2;
  const v: Pt = [V * Math.cos(m), V * Math.sin(m)];
  const ta: Pt = [-Math.sin(a), Math.cos(a)];
  const tb: Pt = [-Math.sin(b), Math.cos(b)];
  const na: Pt = [Math.cos(a), Math.sin(a)];
  const nb: Pt = [Math.cos(b), Math.sin(b)];
  const pts: Pt[] = [v, [v[0] - L * ta[0], v[1] - L * ta[1]], [v[0] - L * (ta[0] + tb[0]), v[1] - L * (ta[1] + tb[1])], [v[0] - L * tb[0], v[1] - L * tb[1]]];
  return { v, ta, tb, na, nb, m, pts };
}

/** Keep the part of a polygon whose points p have (p - p0) . n >= 0. */
function clip(poly: Pt[], nx: number, ny: number, px: number, py: number): Pt[] {
  'worklet';
  const res: Pt[] = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const A = poly[i];
    const B = poly[(i + 1) % n];
    const da = (A[0] - px) * nx + (A[1] - py) * ny;
    const db = (B[0] - px) * nx + (B[1] - py) * ny;
    if (da >= 0) res.push(A);
    if (da >= 0 !== db >= 0) {
      const t = da / (da - db);
      res.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]);
    }
  }
  return res;
}

/** A rounded rectangle given in a frame at (ox, oy) turned so its x axis is (ax, ay). */
function rrect(map: (x: number, y: number) => Pt, ox: number, oy: number, ax: number, ay: number, x0: number, x1: number, y0: number, y1: number, rr: number) {
  'worklet';
  const w = (x: number, y: number): Pt => map(ox + x * ax - y * ay, oy + x * ay + y * ax);
  const A = w(x0 + rr, y0), B = w(x1 - rr, y0), C = w(x1, y0 + rr), D = w(x1, y1 - rr), E = w(x1 - rr, y1), F = w(x0 + rr, y1), G = w(x0, y1 - rr), H = w(x0, y0 + rr);
  const arc = (p: Pt) => 'A' + rr + ' ' + rr + ' 0 0 1 ' + f1(p[0]) + ' ' + f1(p[1]);
  return 'M' + f1(A[0]) + ' ' + f1(A[1]) + 'L' + f1(B[0]) + ' ' + f1(B[1]) + arc(C) + 'L' + f1(D[0]) + ' ' + f1(D[1]) + arc(E) + 'L' + f1(F[0]) + ' ' + f1(F[1]) + arc(G) + 'L' + f1(H[0]) + ' ' + f1(H[1]) + arc(A) + 'Z';
}

/** Where the soft fold shading of plate j starts and which way it fades (a fixed anchor: the plate moves only a little while held). */
export function shadeAnchor(j: number) {
  'worklet';
  const q = plate(j, 25, 0);
  return { x: q.v[0], y: q.v[1], nx: q.nb[0], ny: q.nb[1] };
}

export type VaultFrame = {
  plates: string; platesOp: number;
  quads: string[]; shade1Op: number;
  pieces: string; rings: number;
  g2: string[]; g2Op: number;
  seamBase: string; seamBaseOp: number;
  seamRest: string; seamRestOp: number;
  seamV: string[]; seamVOp: number[]; seamVw: number;
  slots: string; bars: string; ticks: string; boltOp: number;
  eye: string; eyeFill: string; eyeOp: number;
  ring: string; ringOp: number; pointer: string; pointerFill: string; pawl: string; pawlFill: string;
  waveOn: number; waveR: number; waveTailR: number; waveTailW: number; waveTailOp: number; waveFrontOp: number;
  hintOp: number;
};

const TIERS = 5;

export function vaultFrame(tau: number, u: number, width: number, height: number, dark: boolean): VaultFrame {
  'worklet';
  const t = dark ? LOOKS.dark : LOOKS.light;
  const cx = width / 2;
  const cy = height / 2 - 16;
  const open = u >= 0;
  const o = open ? cl((u - 60) / (OPEN - 60)) : 0;
  const g = gear(tau);
  const p = cl(g.pos / CLICKS);
  const kick = open ? 0 : g.kick;
  const gone = open && u >= OPEN + 260 ? 0 : 1;
  const near = cl((tau / HOLD - 0.84) / 0.16);
  const tr = open ? 0 : near * 0.75;
  const shx = Math.sin(tau * 0.21) * tr;
  const shy = Math.cos(tau * 0.27) * tr;
  const press = open ? (u < 60 ? 0.988 : 1) : 1 - 0.004 * kick * (0.4 + p);
  const ox = cx + shx;
  const oy = cy + shy;
  const map = (x: number, y: number): Pt => [ox + press * x, oy + press * y];
  const poly = (pts: Pt[]) => {
    let s = '';
    for (let i = 0; i < pts.length; i++) {
      const q = map(pts[i][0], pts[i][1]);
      s += (i ? 'L' : 'M') + f1(q[0]) + ' ' + f1(q[1]);
    }
    return s + 'Z';
  };
  const e = out(o, 3.4);
  const r = 15 + 10 * p + (open ? e * 545 : 0);
  const rot = open ? -34 * e : -1.1 * p;
  const P = [0, 1, 2, 3, 4, 5].map((j) => plate(j, r, rot));

  // the plates and the folds that sharpen on them
  let plates = '';
  const quads: string[] = [];
  for (let j = 0; j < N; j++) { const s = poly(P[j].pts); plates += s; quads.push(s); }
  const sd = t.shade * (0.45 + 0.75 * p + 0.2 * kick);

  // the metal disc, cut into the six pieces that ride on their plates
  const disc: Pt[] = [];
  for (let i = 0; i < 48; i++) disc.push([85 * Math.cos((2 * Math.PI * i) / 48), 85 * Math.sin((2 * Math.PI * i) / 48)]);
  let pieces = '';
  const g2: string[] = [];
  for (let j = 0; j < N; j++) {
    const q = P[j];
    const home = open ? plate(j, 25, rot).v : q.v;
    const dx = q.v[0] - home[0];
    const dy = q.v[1] - home[1];
    let pc: Pt[] = disc.map((d) => [d[0] + dx, d[1] + dy] as Pt);
    pc = clip(pc, q.na[0], q.na[1], q.v[0], q.v[1]);
    if (pc.length) pc = clip(pc, -q.nb[0], -q.nb[1], q.v[0], q.v[1]);
    const s = pc.length > 2 ? poly(pc) : '';
    pieces += s;
    g2.push(s);
  }

  // seams: a faint fold at rest, a hard violet edge under load
  const seg = (d0: number, d1: number) => {
    let s = '';
    for (let j = 0; j < N; j++) {
      const q = P[j];
      const a = map(q.v[0] - d0 * q.ta[0], q.v[1] - d0 * q.ta[1]);
      const b = map(q.v[0] - d1 * q.ta[0], q.v[1] - d1 * q.ta[1]);
      s += 'M' + f1(a[0]) + ' ' + f1(a[1]) + 'L' + f1(b[0]) + ' ' + f1(b[1]);
    }
    return s;
  };
  const fr = 100 + 560 * p;
  const al = cl((tau > 0 ? 0.2 : 0) + 0.8 * p + 0.25 * kick) * (open ? 1 - out(o, 2) * 0.4 : 1);
  const loaded = tau > 0 || open;
  const seamV: string[] = [];
  const seamVOp: number[] = [];
  const tail = p > 0.97 ? 0.7 : 0;
  for (let i = 0; i < TIERS; i++) {
    seamV.push(seg((fr * i) / TIERS, (fr * (i + 1)) / TIERS));
    const s = (i + 0.5) / TIERS;
    const k = s <= 0.62 ? 1 - (0.15 * s) / 0.62 : 0.85 + ((tail - 0.85) * (s - 0.62)) / 0.38;
    seamVOp.push(loaded ? al * k : 0);
  }

  // the bolts that pin each plate to the next one
  let slots = '';
  let bars = '';
  let ticks = '';
  for (let j = 0; j < N; j++) {
    const q = P[j];
    const bx = q.v[0] - 142 * q.ta[0];
    const by = q.v[1] - 142 * q.ta[1];
    const ax = q.na[0];
    const ay = q.na[1];
    const bk = open ? 1 : cl(g.pos - (2 * j + 1), 0, 1);
    const sl = 26 * bk;
    slots += rrect(map, bx, by, ax, ay, -22, 48, -8.5, 8.5, 3.2);
    bars += rrect(map, bx, by, ax, ay, -19 + sl, 19 + sl, -5.5, 5.5, 3.2);
    ticks += rrect(map, bx, by, ax, ay, -13 + sl, -11.6 + sl, -2.5, 2.5, 0.2) + rrect(map, bx, by, ax, ay, 11.6 + sl, 13 + sl, -2.5, 2.5, 0.2);
  }

  // the eye
  const hex = poly(P.map((q) => q.v));
  let eyeFill = rgb(SOV);
  let eyeOp = 1;
  if (!open || u < 60) {
    const a1 = cl(0.1 + 0.9 * p * p + 0.15 * kick);
    let c = mix(SOV, AM, a1);
    if (p > 0.75 || open) c = mix(c, PALE, open ? 1 : (p - 0.75) * 2.4);
    eyeFill = rgb(c);
  } else {
    const f = 1 - cl((u - 60) / 130);
    eyeFill = rgb([205, 155, 255]);
    eyeOp = f > 0 ? 0.9 * f * f : 0;
  }

  // the toothed ring, its pointer, and the pawl it has to reach
  const gx = open ? cl((u - 60) / 130) : 0;
  const ga = 1 - gx;
  const sc = 1 + gx * 0.85;
  const th = rad(180 + 15 * (open ? CLICKS : g.pos) + (open ? 55 * out(gx, 2) : 0));
  let ring = '';
  const T = 24;
  const hh = (2 * Math.PI) / T;
  const tp: number[][] = [[92, -0.5], [92, -0.27], [100, -0.16], [100, 0.16], [92, 0.27]];
  for (let i = 0; i < T; i++) {
    const a = (2 * Math.PI * i) / T - Math.PI / 2;
    for (let k = 0; k < 5; k++) {
      const ang = a + tp[k][1] * hh + th;
      ring += (i === 0 && k === 0 ? 'M' : 'L') + f1(cx + sc * tp[k][0] * Math.cos(ang)) + ' ' + f1(cy + sc * tp[k][0] * Math.sin(ang));
    }
  }
  const R84 = 84 * sc;
  ring += 'ZM' + f1(cx + R84) + ' ' + f1(cy) + 'A' + f1(R84) + ' ' + f1(R84) + ' 0 1 0 ' + f1(cx - R84) + ' ' + f1(cy) + 'A' + f1(R84) + ' ' + f1(R84) + ' 0 1 0 ' + f1(cx + R84) + ' ' + f1(cy) + 'Z';
  const pc: Pt[] = [[-1.6, -97.5], [1.6, -97.5], [1.6, -86.5], [-1.6, -86.5]];
  let pointer = '';
  for (let i = 0; i < 4; i++) {
    const rx = pc[i][0] * Math.cos(th) - pc[i][1] * Math.sin(th);
    const ry = pc[i][0] * Math.sin(th) + pc[i][1] * Math.cos(th);
    pointer += (i ? 'L' : 'M') + f1(cx + sc * rx) + ' ' + f1(cy + sc * ry);
  }
  pointer += 'Z';
  const lift = 3.4 * kick;
  const pawl = 'M' + f1(cx - 6.5 * sc) + ' ' + f1(cy + sc * (-116 - lift)) + 'L' + f1(cx + 6.5 * sc) + ' ' + f1(cy + sc * (-116 - lift)) + 'L' + f1(cx) + ' ' + f1(cy + sc * (-104.5 - lift)) + 'Z';

  // the wave: one soft front, no afterglow
  const w = open && u > 60 ? cl((u - 60) / (OPEN + 200 - 60)) : 0;
  const R = 70 + 760 * out(w, 2.6);
  const wa = Math.pow(1 - w, 1.7);
  const wb = 70 + 40 * w;

  return {
    plates, platesOp: o < 1 ? gone : 0,
    quads, shade1Op: (o < 1 ? sd * (1 - cl(o * 3)) : 0) * gone,
    pieces, rings: open ? 0 : 1,
    g2, g2Op: (o < 1 ? 1 - cl(o * 4) : 0) * gone,
    seamBase: seg(66, 900), seamBaseOp: (0.09 + 0.1 * p) * (o < 1 ? gone : 0),
    seamRest: seg(0, 80), seamRestOp: loaded ? 0 : 0.17,
    seamV, seamVOp: seamVOp.map((x) => x * (o < 1 ? gone : 0)), seamVw: 0.8 + 1.1 * p + 0.7 * kick * p + (open ? 1.2 * (1 - o) : 0),
    slots, bars, ticks, boltOp: o < 1 ? gone : 0,
    eye: hex, eyeFill, eyeOp: (o < 1 ? eyeOp : 0) * gone,
    ring, ringOp: ga * ga * gone, pointer, pointerFill: open || p > 0.02 ? AMETHYST : t.mark, pawl, pawlFill: open ? AMETHYST : t.metal,
    waveOn: open && u > 60 ? 1 : 0, waveR: R, waveTailR: R - wb / 2, waveTailW: wb, waveTailOp: 0.2 * wa, waveFrontOp: 0.55 * wa,
    hintOp: open ? 0 : 1 - cl(tau / 160),
  };
}
