/**
 * The bottom sheet: it springs up, the list behind it dims, and it follows the finger down:
 * by its grip and header, by whatever stands in a `SheetPull`, and by a `SheetScroll` that is at its top.
 * A form is pulled only by its header, so a scroll can't throw away what was written.
 * Its content stays as it was while it leaves. Whoever shows it only when needed
 * (`{open && <Sheet visible … />}`) closes it with `ref.current.close()`, or it would be gone
 * before it could move; `onClose` comes when it is out of sight.
 */
import React, { createContext, use, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Keyboard, Modal, Pressable, StyleSheet, View, useWindowDimensions, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import Animated, { Easing, runOnJS, scrollTo, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withSpring, withTiming, type AnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LEAVE, SHEET } from '../../lib/springs';

export type SheetHandle = { close: () => void };

/** Room left above a tall sheet, under the status bar. */
const PEEK = 10;
/** More of the sheet below the screen, seen only while it overshoots. */
const TAIL = 60;

/** What a list inside the sheet needs to pull it down. */
type Pulled = { pulled: SharedValue<number>; height: SharedValue<number>; leave: (tell: boolean, speed?: number) => void; fixed?: boolean };
const Pull = createContext<Pulled | null>(null);

/** Down with the finger; let go far enough or fast enough, it leaves. */
const dragOf = ({ pulled, height, leave, fixed }: Pulled) => Gesture.Pan().enabled(!fixed).activeOffsetY([-10, 10]).failOffsetX([-24, 24])
  .onUpdate((e) => { pulled.value = Math.max(0, e.translationY); })
  .onEnd((e) => {
    if (pulled.value > height.value * 0.33 || (pulled.value > 12 && e.velocityY > 800)) runOnJS(leave)(true, Math.max(900, e.velocityY));
    else pulled.value = withSpring(0, SHEET);
  });

/** How far a tall sheet's top is from the top of the window. */
export const useTallSheetTop = () => useSafeAreaInsets().top + PEEK;

export function Sheet({ ref, visible, onClose, onBack, theme, ground, dim = 0.7, fixed, tall, avoidKeyboard, gripGap = 16, header, over, style, children }: {
  ref?: React.Ref<SheetHandle>;
  visible: boolean;
  onClose: () => void;
  /** Android's back button and a tap outside go here first: a step back inside the sheet. */
  onBack?: () => void;
  theme: { surface: string; border: string };
  ground?: string;
  dim?: number;
  /** Closes only by its own buttons and Android's back button. */
  fixed?: boolean;
  /** Almost the whole screen, for a form. */
  tall?: boolean;
  /** Lifts the sheet with the keyboard. */
  avoidKeyboard?: boolean;
  gripGap?: number;
  /** Stands under the grip and drags the sheet too. */
  header?: React.ReactNode;
  /** Drawn over the sheet, in the same window. */
  over?: React.ReactNode;
  style?: StyleProp<AnimatedStyle<ViewStyle>>;
  children: React.ReactNode;
}) {
  const top = useTallSheetTop();
  const { height: windowHeight } = useWindowDimensions();
  // In the window from the moment it is asked for until it is out of sight.
  const [here, setHere] = useState(visible);
  if (visible && !here) setHere(true);
  const [leaving, setLeaving] = useState(false);

  const shown = useSharedValue(0);
  const pulled = useSharedValue(0);
  const height = useSharedValue(windowHeight);
  const phase = useRef<'out' | 'in' | 'leaving'>('out');
  const tellOwner = useRef(false);
  const closed = useRef(onClose);
  useEffect(() => { closed.current = onClose; }, [onClose]);

  const gone = useCallback(() => {
    phase.current = 'out';
    pulled.value = 0;
    setLeaving(false);
    setHere(false);
    if (tellOwner.current) closed.current();
    tellOwner.current = false;
  }, [pulled]);

  const leave = useCallback((tell: boolean, speed = 0) => {
    tellOwner.current ||= tell;
    if (phase.current === 'leaving') return;
    if (phase.current === 'out') { gone(); return; }
    phase.current = 'leaving';
    setLeaving(true);
    Keyboard.dismiss();
    // Thrown down, it goes on at the speed of the finger.
    const left = height.value - pulled.value;
    const duration = speed > 0 ? Math.max(90, Math.min(LEAVE, (left / speed) * 1000)) : LEAVE;
    shown.value = withTiming(0, { duration, easing: speed > 0 ? Easing.out(Easing.quad) : Easing.in(Easing.quad) }, (finished) => { if (finished) runOnJS(gone)(); });
  }, [gone, height, pulled, shown]);

  const close = useCallback(() => leave(true), [leave]);
  useImperativeHandle(ref, () => ({ close }), [close]);

  useEffect(() => {
    if (!visible) { if (here) leave(false); return; }
    // Asked for again while it was leaving.
    if (phase.current === 'leaving' && !tellOwner.current) { phase.current = 'in'; setLeaving(false); shown.value = withSpring(1, SHEET); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // It starts to move once its height is known, so the work of drawing it is behind it.
  const onLayout = ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    if (!layout.height) return;
    height.value = layout.height;
    if (phase.current !== 'out' || !visible) return;
    phase.current = 'in';
    shown.value = withSpring(1, SHEET);
  };

  const pull = useMemo(() => ({ pulled, height, leave, fixed }), [pulled, height, leave, fixed]);

  const place = useAnimatedStyle(() => ({ transform: [{ translateY: pulled.value + (1 - shown.value) * (height.value - pulled.value) }] }));
  const shade = useAnimatedStyle(() => ({ opacity: Math.min(1, shown.value) * (1 - (0.7 * pulled.value) / height.value) }));

  const color = ground ?? theme.surface;
  const now = (
    <Pull value={pull}>
      <SheetPull>
        <View style={{ paddingTop: tall ? 10 : 16, paddingBottom: tall ? 2 : gripGap }}><View style={[styles.grip, { backgroundColor: theme.border }]} /></View>
        {header}
      </SheetPull>
      {children}
    </Pull>
  );
  const last = useRef<React.ReactNode>(null);
  useEffect(() => { if (visible && !leaving) last.current = now; });
  const outside = onBack ?? close;

  const body = (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(0,0,0,${dim})` }, shade]}>
        <Pressable style={{ flex: 1 }} onPress={fixed ? undefined : outside} accessible={false} />
      </Animated.View>
      <Animated.View onLayout={onLayout} style={[styles.sheet, { backgroundColor: color }, tall ? { flex: 1, marginTop: top } : { maxHeight: '80%' }, style, place]}>
        {visible && !leaving ? now : last.current}
        <View pointerEvents="none" style={[styles.tail, { backgroundColor: color }]} />
      </Animated.View>
      {over}
    </>
  );
  return (
    <Modal visible={here} transparent animationType="none" statusBarTranslucent={tall} navigationBarTranslucent={tall} onRequestClose={outside}>
      {/* A Modal is its own window on Android: gestures need a root inside it. */}
      <GestureHandlerRootView style={{ flex: 1 }}>
        {avoidKeyboard ? <KeyboardAvoidingView behavior="padding" style={styles.room}>{body}</KeyboardAvoidingView> : <View style={styles.room}>{body}</View>}
      </GestureHandlerRootView>
    </Modal>
  );
}

/** A part of the sheet that nothing scrolls or is written in: it pulls the sheet down too. */
export function SheetPull({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const sheet = use(Pull)!;
  const drag = useMemo(() => dragOf(sheet), [sheet]);
  return <GestureDetector gesture={drag}><View collapsable={false} style={style}>{children}</View></GestureDetector>;
}

/** Rows drawn at first and with every step further down: more than a tall screen holds, so nobody sees the end of them. */
const ROWS = 40;
/** This far from the end, in dp, the next ones are added. */
const NEAR_END = 1500;

/** For a list that can be long: draws its first rows, and more as `onNearEnd` of the SheetScroll asks for them. */
export function useRowsAsNeeded<T>(rows: T[]): [T[], () => void] {
  const [count, setCount] = useState(ROWS);
  const more = useCallback(() => setCount(n => n + ROWS), []);
  return [rows.length > count ? rows.slice(0, count) : rows, more];
}

/** The sheet's list. It scrolls as usual; pulled down from its top, the sheet comes along. */
export function SheetScroll({ children, onNearEnd, ...props }: React.ComponentProps<typeof Animated.ScrollView> & { /** Once for every length of the list. */ onNearEnd?: () => void }) {
  const { pulled, height, leave, fixed } = use(Pull)!;
  const list = useAnimatedRef<Animated.ScrollView>();
  const y = useSharedValue(0);
  // Where the finger was when the list reached its top, -1 before that.
  const from = useSharedValue(-1);
  const atTop = useSharedValue(false);
  const askedAt = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    y.value = e.contentOffset.y;
    const length = e.contentSize.height;
    if (!onNearEnd || askedAt.value === length || length - e.contentOffset.y - e.layoutMeasurement.height > NEAR_END) return;
    askedAt.value = length;
    runOnJS(onNearEnd)();
  }, [onNearEnd]);
  const gesture = useMemo(() => Gesture.Simultaneous(Gesture.Native(), Gesture.Pan().enabled(!fixed).activeOffsetY(10).failOffsetX([-16, 16])
    .onStart((e) => { atTop.value = y.value <= 1; from.value = atTop.value ? e.translationY : -1; })
    .onUpdate((e) => {
      if (from.value < 0) { if (y.value > 1) return; from.value = e.translationY; }
      pulled.value = Math.max(0, e.translationY - from.value);
      if (pulled.value > 0) scrollTo(list, 0, 0, false);
    })
    .onEnd((e) => {
      // A quick scroll that only ends at the top is not a throw.
      if (pulled.value > height.value * 0.33 || (atTop.value && pulled.value > 12 && e.velocityY > 800)) runOnJS(leave)(true, Math.max(900, e.velocityY));
      else pulled.value = withSpring(0, SHEET);
    })), [fixed, atTop, from, height, leave, list, pulled, y]);
  return (
    <GestureDetector gesture={gesture}>
      <Animated.ScrollView {...props} ref={list} onScroll={onScroll} scrollEventThrottle={16} bounces={false} overScrollMode="never">{children}</Animated.ScrollView>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  room: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 32, borderTopRightRadius: 32 },
  grip: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center' },
  tail: { position: 'absolute', left: 0, right: 0, bottom: -TAIL + 1, height: TAIL },
});
