/**
 * The end of the launch screen. Android draws the sunrise while the app loads
 * (modules/dawn-launch); this is its last picture, laid over the first screen, and it opens:
 * the horizon runs out to both edges, the sun comes up a little further and the ground clears.
 * It holds nothing up: the app is already drawn below and takes touches.
 *
 * The mark's numbers are in lib/launchMark.json, for the drawables too (scripts/generate-launch.mjs).
 */
import { useEffect, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, interpolate, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { requireOptionalNativeModule } from 'expo';
import * as SplashScreen from 'expo-splash-screen';
import mark from '../lib/launchMark.json';
import type { Theme, ThemeMode } from '../lib/timelineTheme';

/** With the handover before it, what the plain fade took: 400 ms. */
const OPEN_MS = 320;
/** For the still picture of iOS and older Androids, which may be of another theme. */
const HANDOVER_MS = 120;
/** Only for when the first screen never reports: the app must not stay covered. */
const LATEST_MS = 5000;
/**
 * The same for the system's screen, which Android may have left out: a start from another app, or a locked phone.
 * Longer than the time that screen waits for its drawing to come to rest (about 1 s, DawnLaunchModule).
 */
const COVERED_MS = 1500;
/** How much further the sun comes up, in dp. */
const RISE = 18;

type Look = (typeof mark.looks)['dark'];
const { size, horizon: HORIZON, sun: RADIUS, water: WATER, waterWidth } = mark;
const MID = size / 2;

type NativeLaunch = {
  setTheme(mode: ThemeMode): Promise<void>;
  cut(): boolean;
  addListener(event: 'left', run: () => void): { remove(): void };
};
const native = requireOptionalNativeModule<NativeLaunch>('DawnLaunch');

SplashScreen.setOptions({ duration: HANDOVER_MS, fade: true });
/**
 * The system's screen still lies over ours, and an opening now would go unseen. `cut` comes after the line
 * above, which sets a fade: from Android 12 on the system's screen ends in this very picture.
 */
let covered = native?.cut() ?? false;
native?.addListener('left', () => { covered = false; });

/** Once per start: a screen that Android makes anew in a running app has nothing to wait for. */
let opened = false;

export function LaunchScreen({ ready, mode, theme }: { ready: boolean; mode: ThemeMode; theme: Theme }) {
  const [gone, setGone] = useState(opened);
  const [clear, setClear] = useState(!covered);
  const { width } = useWindowDimensions();
  const open = useSharedValue(0);

  // For the next start.
  useEffect(() => { native?.setTheme(mode).catch(() => {}); }, [mode]);

  useEffect(() => {
    if (clear) return;
    if (!covered) { setClear(true); return; }
    const left = native?.addListener('left', () => setClear(true));
    const late = ready ? setTimeout(() => setClear(true), COVERED_MS) : undefined;
    return () => { left?.remove(); clearTimeout(late); };
  }, [clear, ready]);

  useEffect(() => {
    if (opened) return;
    const start = () => {
      if (opened) return;
      opened = true;
      open.value = withTiming(1, { duration: OPEN_MS, easing: Easing.linear }, () => { runOnJS(setGone)(true); });
    };
    if (!ready) {
      const late = setTimeout(start, LATEST_MS);
      return () => clearTimeout(late);
    }
    if (!clear) return;
    // One frame for the screen below to be drawn, one to show it.
    let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(start); });
    return () => cancelAnimationFrame(frame);
  }, [ready, clear, open]);

  const wide = width / (HORIZON.half * 2);
  const ground = useAnimatedStyle(() => ({ opacity: interpolate(open.value, [0.2, 0.9], [1, 0], 'clamp') }));
  const fade = useAnimatedStyle(() => ({ opacity: interpolate(open.value, [0.1, 0.55], [1, 0], 'clamp') }));
  const rise = useAnimatedStyle(() => ({ transform: [{ translateY: -RISE * Easing.out(Easing.quad)(open.value) }] }));
  const horizon = useAnimatedStyle(() => ({
    opacity: interpolate(open.value, [0.55, 1], [1, 0], 'clamp'),
    transform: [{ scaleX: 1 + (wide - 1) * Easing.out(Easing.cubic)(Math.min(1, open.value / 0.7)) }],
  }));

  if (gone) return null;
  const look = mark.looks[theme.isDark ? 'dark' : 'light'];
  return (
    <View style={[StyleSheet.absoluteFill, styles.over]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: theme.bg }, ground]} />
      <Animated.View style={[styles.mark, fade]}>
        <View style={styles.sky}><Animated.View style={rise}><Sun look={look} /></Animated.View></View>
        <Water look={look} />
      </Animated.View>
      <Animated.View style={[styles.horizon, { backgroundColor: look.line }, horizon]} />
    </View>
  );
}

/** The whole disc; the sky it stands in ends at the horizon, so half of it shows. */
function Sun({ look }: { look: Look }) {
  return (
    <Svg width={size} height={HORIZON.y + RADIUS} viewBox={`0 0 ${size} ${HORIZON.y + RADIUS}`}>
      <Defs>
        <LinearGradient id="dawnLaunchSun" x1={MID} y1={HORIZON.y - RADIUS} x2={MID} y2={HORIZON.y} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={look.sun[0]} />
          <Stop offset="1" stopColor={look.sun[1]} />
        </LinearGradient>
      </Defs>
      <Circle cx={MID} cy={HORIZON.y} r={RADIUS} fill="url(#dawnLaunchSun)" />
    </Svg>
  );
}

function Water({ look }: { look: Look }) {
  return (
    <Svg style={StyleSheet.absoluteFill} width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      {WATER.map((bar) => (
        <Path key={bar.y} d={`M${MID - bar.half},${bar.y}h${bar.half * 2}`} stroke={look.water} strokeOpacity={bar.alpha} strokeWidth={waterWidth} strokeLinecap="round" />
      ))}
    </Svg>
  );
}

const styles = StyleSheet.create({
  // Above everything the root layout draws; on Android only elevation decides that.
  over: { alignItems: 'center', justifyContent: 'center', zIndex: 1000, elevation: 1000 },
  mark: { width: size, height: size },
  sky: { height: HORIZON.y, overflow: 'hidden' },
  horizon: {
    position: 'absolute', width: HORIZON.half * 2, height: HORIZON.width,
    top: '50%', marginTop: HORIZON.y - MID - HORIZON.width / 2,
  },
});
