/**
 * The bottom sheet: it springs up, the list behind it dims, and it follows the finger down.
 * Its content stays as it was while it leaves. Whoever shows it only when needed
 * (`{open && <Sheet visible … />}`) closes it with `ref.current.close()`, or it would be gone
 * before it could move; `onClose` comes when it is out of sight.
 */
import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Keyboard, Modal, Pressable, StyleSheet, View, useWindowDimensions, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming, type AnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LEAVE, SHEET } from '../../lib/springs';

export type SheetHandle = { close: () => void };

/** Room left above a tall sheet, under the status bar. */
const PEEK = 10;
/** More of the sheet below the screen, seen only while it overshoots. */
const TAIL = 60;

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

  const drag = useMemo(() => Gesture.Pan().enabled(!fixed).activeOffsetY([-10, 10])
    .onUpdate((e) => { pulled.value = Math.max(0, e.translationY); })
    .onEnd((e) => {
      if (pulled.value > height.value * 0.33 || (pulled.value > 12 && e.velocityY > 800)) runOnJS(leave)(true, Math.max(900, e.velocityY));
      else pulled.value = withSpring(0, SHEET);
    }), [fixed, height, leave, pulled]);

  const place = useAnimatedStyle(() => ({ transform: [{ translateY: pulled.value + (1 - shown.value) * (height.value - pulled.value) }] }));
  const shade = useAnimatedStyle(() => ({ opacity: Math.min(1, shown.value) * (1 - (0.7 * pulled.value) / height.value) }));

  const color = ground ?? theme.surface;
  const now = (
    <>
      <GestureDetector gesture={drag}>
        <View collapsable={false}>
          <View style={{ paddingTop: tall ? 10 : 16, paddingBottom: tall ? 2 : gripGap }}><View style={[styles.grip, { backgroundColor: theme.border }]} /></View>
          {header}
        </View>
      </GestureDetector>
      {children}
    </>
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

const styles = StyleSheet.create({
  room: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 32, borderTopRightRadius: 32 },
  grip: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center' },
  tail: { position: 'absolute', left: 0, right: 0, bottom: -TAIL + 1, height: TAIL },
});
