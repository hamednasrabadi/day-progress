/**
 * Draws the launch screen's mark from lib/launchMark.json, the numbers components/LaunchScreen.tsx
 * uses too: the last picture of the system's launch screen and the first of ours must be the same.
 *
 * Writes the Android drawables, colors and styles (modules/dawn-launch) and the picture for iOS.
 *
 * Run: node scripts/generate-launch.mjs           after a change to the mark or a theme's ground
 *      node scripts/generate-launch.mjs --check   part of `npm run verify`: fails when they differ
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getTheme } from '../lib/timelineTheme.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const mark = JSON.parse(readFileSync(`${root}lib/launchMark.json`, 'utf8'));
const { size, horizon, sun, water, waterWidth, looks, grounds } = mark;
const mid = size / 2;

const LINE_MS = 420;
const RISE_AT = 60;
const RISE_MS = 720;
const WATER_AT = 420;
const WATER_MS = 360;
/**
 * Then it stands still. The water used to go on swelling until the app was there, but the app's own
 * picture takes over from this one, and a picture still in motion cannot be matched: the handover
 * was a small jump. Both now rest at the same one.
 */
const SETTLE_MS = 20;

const NOTE = '<!-- Written by scripts/generate-launch.mjs. -->';
const sunPath = `M${mid - sun},${horizon.y}a${sun},${sun} 0 0,1 ${sun * 2},0z`;
const across = (y, half) => `M${mid - half},${y}h${half * 2}`;

/** The mark as a vector; `hidden` is how the animation begins. */
function vector(look, hidden, head = '') {
  const trim = hidden ? ' android:trimPathStart="0.5" android:trimPathEnd="0.5"' : '';
  return `<vector${head} android:width="${size}dp" android:height="${size}dp" android:viewportWidth="${size}" android:viewportHeight="${size}">
  <group>
    <clip-path android:pathData="M0,0h${size}v${horizon.y}h-${size}z" />
    <group android:name="sun" android:translateY="${hidden ? sun + 2 : 0}">
      <path android:pathData="${sunPath}">
        <aapt:attr name="android:fillColor">
          <gradient android:type="linear" android:startX="${mid}" android:startY="${horizon.y - sun}" android:endX="${mid}" android:endY="${horizon.y}" android:startColor="${look.sun[0]}" android:endColor="${look.sun[1]}" />
        </aapt:attr>
      </path>
    </group>
  </group>
  <path android:name="line" android:pathData="${across(horizon.y, horizon.half)}" android:strokeColor="${look.line}" android:strokeWidth="${horizon.width}"${trim} />
${water.map((bar, i) => `  <path android:name="water${i}" android:pathData="${across(bar.y, bar.half)}" android:strokeColor="${look.water}" android:strokeAlpha="${bar.alpha}" android:strokeWidth="${waterWidth}" android:strokeLineCap="round"${trim} />`).join('\n')}
</vector>`;
}

const SPACES = 'xmlns:android="http://schemas.android.com/apk/res/android" xmlns:aapt="http://schemas.android.com/aapt"';
const ease = (curve) => `<aapt:attr name="android:interpolator"><pathInterpolator android:controlX1="${curve[0]}" android:controlY1="${curve[1]}" android:controlX2="${curve[2]}" android:controlY2="${curve[3]}" /></aapt:attr>`;
const OUT = [0.2, 0.7, 0.2, 1];
const move = (property, from, to, at, ms, curve, more = '') =>
  `<objectAnimator android:propertyName="${property}" android:valueType="floatType" android:valueFrom="${from}" android:valueTo="${to}" android:startOffset="${at}" android:duration="${ms}"${more}>${ease(curve)}</objectAnimator>`;
const target = (name, animators) => `  <target android:name="${name}"><aapt:attr name="android:animation"><set>
    ${animators.join('\n    ')}
  </set></aapt:attr></target>`;

function animated(look) {
  return `<?xml version="1.0" encoding="utf-8"?>
${NOTE}
<animated-vector ${SPACES}>
  <aapt:attr name="android:drawable">
${vector(look, true)}
  </aapt:attr>
${target('line', [move('trimPathStart', 0.5, 0, 0, LINE_MS, OUT), move('trimPathEnd', 0.5, 1, 0, LINE_MS, OUT)])}
${target('sun', [move('translateY', sun + 2, 0, RISE_AT, RISE_MS, OUT)])}
${water.map((_, i) => {
    const at = WATER_AT + i * 80;
    return target(`water${i}`, [move('trimPathStart', 0.5, 0, at, WATER_MS, OUT), move('trimPathEnd', 0.5, 1, at, WATER_MS, OUT)]);
  }).join('\n')}
</animated-vector>
`;
}

const resources = (body) => `<?xml version="1.0" encoding="utf-8"?>
${NOTE}
<resources>
${body}
</resources>
`;
/** What the launch screen looks like before the app has said which theme it is in (plugin: launch-plugin.js). */
const firstLook = (mode) => resources(`  <color name="dawn_launch">${grounds[mode]}</color>
  <drawable name="dawn_launch">@drawable/dawn_launch_${mode}</drawable>
  <bool name="dawn_launch_light">${mode === 'light'}</bool>`);

/** When the drawing has come to rest. The system's screen is not taken away before: see DawnLaunchModule. */
const ANIMATION_MS = Math.max(LINE_MS, RISE_AT + RISE_MS, WATER_AT + (water.length - 1) * 80 + WATER_MS) + SETTLE_MS;

const res = 'modules/dawn-launch/android/src/main/res/';
const files = {
  [`${res}values/dawn_launch_timing.xml`]: resources(`  <integer name="dawn_launch_animation_ms">${ANIMATION_MS}</integer>`),
  // Below Android 12 the picture stands still and the theme can't be told apart in time: dark, as before.
  [`${res}values/dawn_launch.xml`]: firstLook('dark'),
  // From 12 on the first launch follows the phone; after it, the app's own theme.
  [`${res}values-v31/dawn_launch.xml`]: firstLook('light'),
  [`${res}values-night-v31/dawn_launch.xml`]: firstLook('dark'),
  [`${res}values-v31/dawn_launch_themes.xml`]: resources(Object.entries(grounds).map(([mode, ground]) => {
    const light = mode === 'light';
    return `  <style name="DawnLaunch.${mode}" parent="android:Theme.DeviceDefault.NoActionBar">
    <item name="android:windowSplashScreenBackground">${ground}</item>
    <item name="android:windowSplashScreenAnimatedIcon">@drawable/dawn_launch_${light ? 'light' : 'dark'}</item>
    <item name="android:windowSplashScreenAnimationDuration">1000</item>
    <item name="android:windowSplashScreenBehavior" tools:targetApi="33">icon_preferred</item>
    <item name="android:windowLightStatusBar">${light}</item>
    <item name="android:windowLightNavigationBar">${light}</item>
  </style>`;
  }).join('\n')).replace('<resources>', '<resources xmlns:tools="http://schemas.android.com/tools">\n  <style name="DawnLaunch" />'),
};
for (const [name, look] of Object.entries(looks)) {
  files[`${res}drawable/dawn_launch_${name}.xml`] = `<?xml version="1.0" encoding="utf-8"?>\n${NOTE}\n${vector(look, false, ` ${SPACES}`)}\n`;
  files[`${res}drawable-v31/dawn_launch_${name}.xml`] = animated(look);
}

const wrong = [];
for (const [mode, ground] of Object.entries(grounds)) if (getTheme(mode).bg !== ground) wrong.push(`the ground of "${mode}" is ${ground}, the theme's is ${getTheme(mode).bg}`);

if (process.argv.includes('--check')) {
  for (const [path, text] of Object.entries(files)) {
    let now = '';
    try { now = readFileSync(root + path, 'utf8').replace(/\r\n/g, '\n'); } catch {}
    if (now !== text) wrong.push(`${path} is not what the generator writes`);
  }
  console.log(wrong.length ? `FAIL — launch screen: ${wrong.join('; ')}. Run node scripts/generate-launch.mjs.` : 'PASS — launch screen: the mark and the grounds are the same everywhere.');
  process.exit(wrong.length ? 1 : 0);
}
if (wrong.length) { console.error(wrong.join('\n')); process.exit(1); }

for (const [path, text] of Object.entries(files)) {
  mkdirSync(dirname(root + path), { recursive: true });
  writeFileSync(root + path, text);
}
const { Resvg } = await import('@resvg/resvg-js');
const ios = looks.dark;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${ios.sun[0]}"/><stop offset="1" stop-color="${ios.sun[1]}"/></linearGradient></defs><path d="${sunPath}" fill="url(#s)"/><path d="${across(horizon.y, horizon.half)}" stroke="${ios.line}" stroke-width="${horizon.width}"/>${water.map((bar) => `<path d="${across(bar.y, bar.half)}" stroke="${ios.water}" stroke-opacity="${bar.alpha}" stroke-width="${waterWidth}" stroke-linecap="round"/>`).join('')}</svg>`;
writeFileSync(`${root}assets/images/splash-icon.png`, new Resvg(svg, { fitTo: { mode: 'width', value: size * 4 } }).render().asPng());
console.log(`Wrote ${Object.keys(files).length} Android files and the iOS picture.`);
