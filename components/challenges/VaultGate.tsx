/**
 * Overlock's gate: a mechanical vault you hold open.
 *
 * Closed, it is six plates folded over the page like a camera iris, held by a toothed ring
 * and six bolts. Nothing moves until it is touched. While held (2.5 s) the ring turns one
 * tooth with each of 12 clicks that come closer together, every second one draws a bolt, the
 * folds sharpen into violet lines and the middle opens a little. Letting go early runs it
 * all back. At the end: a 60 ms stop, a snap, and the plates part to the page behind.
 *
 * All motion is a function of two clocks (see lib/vaultGate.ts) that run on the UI thread, so
 * a busy JS thread cannot stutter it. `startOpen` mounts the vault already at the snap, so the
 * screen behind can be swapped in the same commit.
 */
import React, { useCallback, useRef, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import Animated, { runOnJS, useAnimatedProps, useAnimatedStyle, useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import { Text } from '../../lib/typography';
import { tr } from '../../lib/i18n';
import { AMETHYST, DONE, HOLD, LOOKS, VaultFrame, gear, shadeAnchor, vaultFrame } from '../../lib/vaultGate';

const APath = Animated.createAnimatedComponent(Path);
const ACircle = Animated.createAnimatedComponent(Circle);

type Pick = (f: VaultFrame) => any;
function FPath({ fr, pick, ...rest }: { fr: { value: VaultFrame }; pick: Pick } & Record<string, any>) {
  const ap = useAnimatedProps(() => {
    'worklet';
    return pick(fr.value);
  });
  return <APath animatedProps={ap} {...rest} />;
}
function FCircle({ fr, pick, ...rest }: { fr: { value: VaultFrame }; pick: Pick } & Record<string, any>) {
  const ap = useAnimatedProps(() => {
    'worklet';
    return pick(fr.value);
  });
  return <ACircle animatedProps={ap} {...rest} />;
}

export function VaultGate({ bg, dark, startOpen = false, onSnap, onDone }: {
  /** The page's ground. The plates wear it, so closed the vault is the page itself. */
  bg: string;
  dark: boolean;
  startOpen?: boolean;
  onSnap?: () => void;
  onDone?: () => void;
}) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((s) => (s && s.w === width && s.h === height ? s : { w: width, h: height }));
  }, []);
  const w = size?.w ?? 0;
  const h = size?.h ?? 0;
  const look = dark ? LOOKS.dark : LOOKS.light;

  // the two clocks, and what the finger is doing: 0 idle, 1 holding, 2 running back, 3 open, 4 finished
  const tau = useSharedValue(startOpen ? HOLD : 0);
  const u = useSharedValue(startOpen ? 0 : -1);
  const mode = useSharedValue(startOpen ? 3 : 0);
  const from = useSharedValue(0);
  const back = useSharedValue(90);

  const lastSlip = useRef(0);
  const clickJS = useCallback((k: number) => {
    if (k <= 3) Haptics.selectionAsync().catch(() => {});
    else Haptics.impactAsync(k <= 8 ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  }, []);
  const touchJS = useCallback(() => { Haptics.selectionAsync().catch(() => {}); }, []);
  const slipJS = useCallback(() => {
    const now = Date.now();
    if (now - lastSlip.current < 70) return;
    lastSlip.current = now;
    Haptics.selectionAsync().catch(() => {});
  }, []);
  const snapJS = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    onSnap?.();
  }, [onSnap]);
  const doneJS = useCallback(() => { onDone?.(); }, [onDone]);

  useFrameCallback((info) => {
    'worklet';
    const dt = Math.min(50, info.timeSincePreviousFrame ?? 16);
    const m = mode.value;
    if (m === 1) {
      const k0 = gear(tau.value).k;
      tau.value = Math.min(HOLD, tau.value + dt);
      const k1 = gear(tau.value).k;
      if (tau.value >= HOLD) {
        mode.value = 3;
        u.value = 0;
        runOnJS(snapJS)();
      } else if (k1 > k0) {
        runOnJS(clickJS)(k1);
      }
    } else if (m === 2) {
      const k0 = gear(tau.value).k;
      tau.value = Math.max(0, tau.value - (dt * from.value) / back.value);
      if (gear(tau.value).k < k0) runOnJS(slipJS)();
      if (tau.value <= 0) { tau.value = 0; mode.value = 0; }
    } else if (m === 3) {
      u.value += dt;
      if (u.value > DONE) { mode.value = 4; runOnJS(doneJS)(); }
    }
  });

  const hold = Gesture.Tap()
    .maxDuration(1000000)
    .maxDistance(600)
    .onBegin(() => {
      'worklet';
      if (mode.value >= 3) return;
      mode.value = 1;
      runOnJS(touchJS)();
    })
    .onFinalize(() => {
      'worklet';
      if (mode.value === 1) {
        mode.value = 2;
        from.value = tau.value;
        back.value = Math.max(90, tau.value * 0.13);
      }
    });

  const fr = useDerivedValue(() => {
    'worklet';
    return vaultFrame(tau.value, u.value, w, h, dark);
  });
  const hintStyle = useAnimatedStyle(() => {
    'worklet';
    return { opacity: fr.value.hintOp };
  });

  const cx = w / 2;
  const cy = h / 2 - 16;

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: size ? 'transparent' : bg }]} onLayout={onLayout} pointerEvents="auto">
      {size ? (
        <>
          <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
            <Defs>
              {[0, 1, 2, 3, 4, 5].map((j) => {
                const a = shadeAnchor(j);
                return (
                  <React.Fragment key={j}>
                    <LinearGradient id={'vs' + j} gradientUnits="userSpaceOnUse" x1={cx + a.x} y1={cy + a.y} x2={cx + a.x - 54 * a.nx} y2={cy + a.y - 54 * a.ny}>
                      <Stop offset="0" stopColor="#000" stopOpacity="1" />
                      <Stop offset="0.3" stopColor="#000" stopOpacity="0.42" />
                      <Stop offset="1" stopColor="#000" stopOpacity="0" />
                    </LinearGradient>
                    <LinearGradient id={'vg' + j} gradientUnits="userSpaceOnUse" x1={cx + a.x} y1={cy + a.y} x2={cx + a.x - 20 * a.nx} y2={cy + a.y - 20 * a.ny}>
                      <Stop offset="0" stopColor="#000" stopOpacity={String(look.shade2)} />
                      <Stop offset="1" stopColor="#000" stopOpacity="0" />
                    </LinearGradient>
                  </React.Fragment>
                );
              })}
            </Defs>
            <FPath fr={fr} fill={bg} pick={(f: VaultFrame) => { 'worklet'; return { d: f.plates, opacity: f.platesOp }; }} />
            {[0, 1, 2, 3, 4, 5].map((j) => (
              <FPath key={'q' + j} fr={fr} fill={'url(#vs' + j + ')'} pick={(f: VaultFrame) => { 'worklet'; return { d: f.quads[j], opacity: f.shade1Op }; }} />
            ))}
            <FPath fr={fr} fill={look.metal} pick={(f: VaultFrame) => { 'worklet'; return { d: f.pieces }; }} />
            <FCircle fr={fr} cx={cx} cy={cy} r={74} fill="none" stroke={look.lineColor} strokeOpacity={look.lineOp} pick={(f: VaultFrame) => { 'worklet'; return { opacity: f.rings }; }} />
            <FCircle fr={fr} cx={cx} cy={cy} r={46} fill="none" stroke={look.lineColor} strokeOpacity={look.lineOp} pick={(f: VaultFrame) => { 'worklet'; return { opacity: f.rings }; }} />
            {[0, 1, 2, 3, 4, 5].map((j) => (
              <FPath key={'g' + j} fr={fr} fill={'url(#vg' + j + ')'} pick={(f: VaultFrame) => { 'worklet'; return { d: f.g2[j], opacity: f.g2Op }; }} />
            ))}
            <FPath fr={fr} fill="none" stroke={look.ink} strokeWidth={1} pick={(f: VaultFrame) => { 'worklet'; return { d: f.seamBase, strokeOpacity: f.seamBaseOp }; }} />
            <FPath fr={fr} fill="none" stroke={look.lineColor} strokeWidth={1} pick={(f: VaultFrame) => { 'worklet'; return { d: f.seamRest, strokeOpacity: f.seamRestOp }; }} />
            {[0, 1, 2, 3, 4].map((i) => (
              <FPath key={'v' + i} fr={fr} fill="none" stroke={AMETHYST} pick={(f: VaultFrame) => { 'worklet'; return { d: f.seamV[i], strokeOpacity: f.seamVOp[i], strokeWidth: f.seamVw }; }} />
            ))}
            <FPath fr={fr} fill={look.slotColor} fillOpacity={look.slotOp} pick={(f: VaultFrame) => { 'worklet'; return { d: f.slots, opacity: f.boltOp }; }} />
            <FPath fr={fr} fill={look.metal} pick={(f: VaultFrame) => { 'worklet'; return { d: f.bars, opacity: f.boltOp }; }} />
            <FPath fr={fr} fill={look.lineColor} fillOpacity={look.lineOp} pick={(f: VaultFrame) => { 'worklet'; return { d: f.ticks, opacity: f.boltOp }; }} />
            <FPath fr={fr} pick={(f: VaultFrame) => { 'worklet'; return { d: f.eye, fill: f.eyeFill, opacity: f.eyeOp }; }} />
            <FPath fr={fr} fill={look.metal2} fillRule="evenodd" pick={(f: VaultFrame) => { 'worklet'; return { d: f.ring, opacity: f.ringOp }; }} />
            <FPath fr={fr} pick={(f: VaultFrame) => { 'worklet'; return { d: f.pointer, fill: f.pointerFill, opacity: f.ringOp }; }} />
            <FPath fr={fr} pick={(f: VaultFrame) => { 'worklet'; return { d: f.pawl, fill: f.pawlFill, opacity: f.ringOp }; }} />
            <FCircle fr={fr} cx={cx} cy={cy} fill="none" stroke="#C084FC" pick={(f: VaultFrame) => { 'worklet'; return { r: f.waveTailR, strokeWidth: f.waveTailW, strokeOpacity: f.waveOn ? f.waveTailOp : 0 }; }} />
            <FCircle fr={fr} cx={cx} cy={cy} fill="none" stroke="#E9D5FF" pick={(f: VaultFrame) => { 'worklet'; return { r: f.waveR, strokeWidth: 14, strokeOpacity: f.waveOn ? f.waveFrontOp : 0 }; }} />
          </Svg>
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: cy + 194 }, hintStyle]}>
            <Text style={{ textAlign: 'center', fontSize: 15, fontWeight: '700', color: dark ? '#9A9AA2' : '#6E6E73' }}>{tr('Hold down')}</Text>
          </Animated.View>
          {!startOpen ? (
            <GestureDetector gesture={hold}>
              <View
                accessible
                accessibilityRole="button"
                accessibilityLabel={tr('Hold down')}
                style={{ position: 'absolute', left: cx - 120, top: cy - 120, width: 240, height: 240, borderRadius: 120 }}
              />
            </GestureDetector>
          ) : null}
        </>
      ) : null}
    </View>
  );
}
