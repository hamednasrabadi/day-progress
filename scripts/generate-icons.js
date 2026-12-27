// Generates the Dawn app-icon asset set from a single vector source.
// Run:  node scripts/generate-icons.js
//
// The icon is "Soft depth": a white half-sun on a navy sea under the app's own blue, with quiet
// shading and nothing else. Everything below is authored in a 0..100 viewBox, where 0..100 is what
// people see, and rendered to PNG at the size each asset needs.

const fs = require('fs');
const path = require('path');
const { Resvg } = require('@resvg/resvg-js');

const OUT = path.join(__dirname, '..', 'assets', 'images');

const HORIZON = 67;
const RADIUS = 29;

// [top, bottom] of each gradient.
const DAY = { sky: ['#2A6BE6', '#6BA3FF'], sun: ['#FFFFFF', '#D3E2FF'], sea: ['#17375A', '#07111D'], skyTop: -5 };
const NIGHT = { sky: ['#07111D', '#16406F'], sun: ['#FFFFFF', '#C9DAF7'], sea: ['#0C1E33', '#04080D'], skyTop: 0 };
// iOS lays the person's own tint over this one, so it is all greys.
const TINTED = { sky: ['#1A1A1A', '#4A4A4A'], sun: ['#FFFFFF', '#DEDEDE'], sea: ['#161616', '#050505'], skyTop: 0 };

const gradient = (id, y1, y2, [from, to]) =>
  `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${y1}" x2="0" y2="${y2}"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`;
const dome = (y, r, fill) => `<path d="M${50 - r} ${y} A${r} ${r} 0 0 1 ${50 + r} ${y} Z" fill="${fill}"/>`;

// Sky and sea run past the 0..100 frame, for the wider Android canvas.
const sky = `<rect x="-30" y="-30" width="160" height="160" fill="url(#sky)"/>`;
const sunAndSea = `${dome(HORIZON, RADIUS, 'url(#sun)')}<rect x="-30" y="${HORIZON}" width="160" height="80" fill="url(#sea)"/>`;

const svg = (look, inner, viewBox = '0 0 100 100') =>
  `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg"><defs>${gradient('sky', look.skyTop, HORIZON, look.sky)}${gradient('sun', HORIZON - RADIUS, HORIZON, look.sun)}${gradient('sea', HORIZON, 100, look.sea)}</defs>${inner}</svg>`;

// Android draws a 108 dp canvas and shows the middle 72 dp of it, so the frame is widened by half:
// the launcher's crop is then the same picture as on iOS. The sun stays inside the safe circle.
const ADAPTIVE = '-25 -25 150 150';

// One color for themed icons: a solid sun, and a lighter sea so the two stay apart.
const monochrome = `${dome(HORIZON - 3, RADIUS, '#FFFFFF')}<rect x="-30" y="${HORIZON + 2}" width="160" height="80" fill="#FFFFFF" fill-opacity="0.45"/>`;
// The status bar reads only the shape, at 24 dp: a solid sea turns it into a hat, so here it is lines.
const line = (y, half) => `<rect x="${50 - half}" y="${y}" width="${half * 2}" height="8" rx="4" fill="#FFFFFF"/>`;
const notification = `${dome(54, 33, '#FFFFFF')}${line(61, 46)}${line(76, 24)}`;

function render(source, size, file) {
  const png = new Resvg(source, { fitTo: { mode: 'width', value: size } }).render().asPng();
  fs.writeFileSync(path.join(OUT, file), png);
  console.log(`  ${file.padEnd(34)} ${size}x${size}  ${(png.length / 1024).toFixed(1)} KB`);
}

console.log('Generating Dawn icon assets ->', OUT);
render(svg(DAY, sky + sunAndSea), 1024, 'icon.png');
render(svg(NIGHT, sky + sunAndSea), 1024, 'ios-icon-dark.png');
render(svg(TINTED, sky + sunAndSea), 1024, 'ios-icon-tinted.png');
render(svg(DAY, sunAndSea, ADAPTIVE), 1024, 'android-icon-foreground.png');
render(svg(DAY, sky, ADAPTIVE), 1024, 'android-icon-background.png');
render(svg(DAY, monochrome, ADAPTIVE), 1024, 'android-icon-monochrome.png');
render(svg(DAY, notification), 96, 'notification-icon.png');
render(svg(DAY, sky + sunAndSea), 64, 'favicon.png');
console.log('Done.');
