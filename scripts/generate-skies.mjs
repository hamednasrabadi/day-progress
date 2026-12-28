/**
 * Draws the tiny skies of the diary (components/notes/SkyTile.tsx) from the numbers in
 * components/notes/skyTile.ts. A diary shows up to a year of them at once, and as a picture each is one
 * view on the phone; drawn as shapes it was ten or more.
 *
 * Run: node scripts/generate-skies.mjs           after a change to a sky
 *      node scripts/generate-skies.mjs --check   part of `npm run verify`: fails when they differ
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { EMPTY, HORIZON, SEA, SKY } from '../components/notes/skyTile.ts';

const folder = fileURLToPath(new URL('../assets/sky/', import.meta.url));
/** Pixels: the largest tile is 64 dp, three to a dp. */
const SIDE = 192;

const gradient = (id, stops) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.map((color, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${color}"/>`).join('')}</linearGradient>`;

function drawMood({ sky, sun, radius: r, cy, glow, bands = [], star }) {
  const defs = [gradient('sky', sky), gradient('sun', sun), `<clipPath id="above"><rect width="40" height="${HORIZON}"/></clipPath>`];
  if (glow) defs.push(`<radialGradient id="glow"><stop offset="0" stop-color="rgb(${glow.rgb})" stop-opacity="${glow.alpha}"/><stop offset="1" stop-color="rgb(${glow.rgb})" stop-opacity="0"/></radialGradient>`);
  return `<defs>${defs.join('')}</defs><rect width="40" height="40" fill="url(#sky)"/><g clip-path="url(#above)">${[
    glow ? `<circle cx="20" cy="${cy}" r="${r * glow.size}" fill="url(#glow)"/>` : '',
    ...bands.map(([k, alpha]) => `<circle cx="20" cy="${cy}" r="${r * k}" fill="#FFFFFF" fill-opacity="${alpha}"/>`),
    star ? '<path d="M7 5.2Q7 8 9.8 8Q7 8 7 10.8Q7 8 4.2 8Q7 8 7 5.2Z" fill="#FFFFFF" fill-opacity="0.95"/>' : '',
    `<circle cx="20" cy="${cy}" r="${r}" fill="url(#sun)"/>`,
  ].join('')}</g><rect y="${HORIZON}" width="40" height="14" fill="${SEA}"/>`;
}
const drawEmpty = ({ sky, sea, sun }) => `<rect width="40" height="40" fill="${sky}"/><rect y="${HORIZON}" width="40" height="14" fill="${sea}"/><circle cx="20" cy="${HORIZON}" r="10" fill="none" stroke="${sun}" stroke-width="1.4" stroke-dasharray="2.6 2.4"/>`;
/** The small white dot of a day that has words. */
const DOT = '<circle cx="33.5" cy="6.5" r="3" fill="#FFFFFF" stroke="rgb(11,26,43)" stroke-opacity="0.45" stroke-width="0.8"/>';

const drawings = {};
for (const [name, body] of [...Object.entries(SKY).map(([mood, spec]) => [mood, drawMood(spec)]), ['empty-light', drawEmpty(EMPTY.light)], ['empty-dark', drawEmpty(EMPTY.dark)]]) {
  for (const [end, dot] of [['', ''], ['-words', DOT]]) drawings[`${name}${end}`] = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">${body}${dot}</svg>`;
}
const kept = `${JSON.stringify(drawings, null, 1)}\n`;

if (process.argv.includes('--check')) {
  let now = '';
  try { now = readFileSync(`${folder}drawings.json`, 'utf8').replace(/\r\n/g, '\n'); } catch {}
  console.log(now === kept ? 'PASS — skies: the pictures are of the skies in skyTile.ts.' : 'FAIL — skies: skyTile.ts has changed since the pictures were drawn. Run node scripts/generate-skies.mjs.');
  process.exit(now === kept ? 0 : 1);
}

const { Resvg } = await import('@resvg/resvg-js');
mkdirSync(folder, { recursive: true });
for (const [name, svg] of Object.entries(drawings)) writeFileSync(`${folder}${name}.png`, new Resvg(svg, { fitTo: { mode: 'width', value: SIDE } }).render().asPng());
writeFileSync(`${folder}drawings.json`, kept);
console.log(`Drew ${Object.keys(drawings).length} skies.`);
