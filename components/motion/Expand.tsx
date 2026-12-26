/**
 * A card that opens into its page: the page starts as the card, at the card's place and
 * size, grows to fill the screen and goes back the same way. Only transforms and opacity
 * move (two nested windows slide against each other to uncover the page), so nothing is
 * laid out again on the way.
 */
import React, { createContext, use, useCallback, useImperativeHandle, useRef, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import Animated, { Easing, interpolate, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { LEAVE, PAGE } from '../../lib/springs';

/** Where a card stands in the window. */
export type Place = { x: number; y: number; width: number; height: number };
/** `close` goes back into the card; `leave` sinks away, for a card that won't be there any more. */
export type ExpandHandle = { close: () => void; leave: () => void };

/** Asks a card where it is, then goes on; null if it can't tell. */
export function placeOf(card: React.RefObject<View | null>, then: (place: Place | null) => void) {
  if (!card.current) { then(null); return; }
  card.current.measureInWindow((x, y, width, height) => then(width && height ? { x, y, width, height } : null));
}

/** 0 the card, 1 the page; and how much smaller the page starts. */
const Opening = createContext<{ open: SharedValue<number>; shrink: number; fromCard: boolean; page: React.RefObject<View | null>; settled: boolean } | null>(null);

export function Expand({ ref, from, face, ground, radius = 16, onClosed, children }: {
  ref?: React.Ref<ExpandHandle>;
  /** Without a place the page rises a little and fades in. */
  from: Place | null;
  /** The card itself, drawn over the page's top until the page takes over. */
  face?: React.ReactNode;
  ground: string;
  radius?: number;
  onClosed: () => void;
  children: React.ReactNode;
}) {
  const box = useRef<View>(null);
  const page = useRef<View>(null);
  const [room, setRoom] = useState<Place | null>(null);
  const open = useSharedValue(0);
  const closing = useRef(false);
  const [settled, setSettled] = useState(false);

  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    setSettled(false);
    open.value = withTiming(0, { duration: from ? LEAVE + 40 : LEAVE, easing: Easing.bezier(0.4, 0, 0.2, 1) }, (finished) => { if (finished) runOnJS(onClosed)(); });
  }, [from, onClosed, open]);
  const sunk = useSharedValue(0);
  const leave = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    sunk.value = withTiming(1, { duration: LEAVE, easing: Easing.in(Easing.quad) }, (finished) => { if (finished) runOnJS(onClosed)(); });
  }, [onClosed, sunk]);
  useImperativeHandle(ref, () => ({ close, leave }), [close, leave]);

  const start = () => box.current?.measureInWindow((x, y, width, height) => {
    if (!width || !height) return;
    setRoom({ x, y, width, height });
    if (!closing.current && open.value === 0) open.value = withSpring(1, PAGE, (finished) => { if (finished) runOnJS(setSettled)(true); });
  });

  const W = room?.width ?? 1;
  const H = room?.height ?? 1;
  const shrink = from ? Math.min(1, from.width / W) : 1;
  const dx = from && room ? from.x - room.x + from.width / 2 - W / 2 : 0;
  const dy = from && room ? from.y - room.y : 26;
  const band = from ? Math.min(H, from.height / shrink) : H;
  const fromCard = !!from;
  const ready = !!room;

  const veil = useAnimatedStyle(() => ({ opacity: interpolate(open.value, [0, 1], [0, 0.7]) * (1 - sunk.value) }));
  const outer = useAnimatedStyle(() => ({
    // Nothing shows until its place is known.
    opacity: (!ready ? 0 : fromCard ? 1 : open.value) * (1 - sunk.value),
    transform: [{ translateX: dx * (1 - open.value) }, { translateY: dy * (1 - open.value) + sunk.value * 44 }, { scale: interpolate(open.value, [0, 1], [shrink, 1]) }],
  }), [ready, dx, dy, shrink, fromCard]);
  // How much of the page is still covered.
  const hidden = H - band;
  const corner = fromCard ? radius : 0;
  const low = useAnimatedStyle(() => ({ borderBottomLeftRadius: corner * (1 - open.value), borderBottomRightRadius: corner * (1 - open.value), transform: [{ translateY: -hidden * (1 - open.value) }] }), [hidden, corner]);
  const high = useAnimatedStyle(() => ({ borderTopLeftRadius: corner * (1 - open.value), borderTopRightRadius: corner * (1 - open.value), transform: [{ translateY: hidden * (1 - open.value) }] }), [hidden, corner]);
  const faceOut = useAnimatedStyle(() => ({ opacity: interpolate(open.value, [0, 0.08, 0.38], [1, 1, 0], 'clamp') }));

  return (
    <View ref={box} collapsable={false} onLayout={start} style={StyleSheet.absoluteFill}>
      {fromCard ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: ground }, veil]} /> : null}
      <Animated.View style={[StyleSheet.absoluteFill, styles.fromTop, outer]}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.window, low]}>
          <Animated.View style={[StyleSheet.absoluteFill, styles.window, { backgroundColor: ground }, high]}>
            {from && face ? (
              <Animated.View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[{ position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center' }, faceOut]}>
                <View style={{ width: from.width, height: from.height, transformOrigin: 'top', transform: [{ scale: 1 / shrink }] }}>{face}</View>
              </Animated.View>
            ) : null}
            <View ref={page} collapsable={false} style={{ flex: 1 }}><Opening value={{ open, shrink, fromCard, page, settled }}>{children}</Opening></View>
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

/** A part of the page that the card doesn't have: it comes once the card has begun to open. */
export function PagePart({ style, children }: { style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const { open, fromCard } = use(Opening)!;
  const look = useAnimatedStyle(() => ({ opacity: fromCard ? interpolate(open.value, [0.1, 0.55], [0, 1], 'clamp') : 1 }), [fromCard]);
  return <Animated.View style={[style, look]}>{children}</Animated.View>;
}

/** The page's scroll view. While the page is on its way, what travels to the card may leave it: the card's title stands higher than where the scrolling part begins. */
export function PageScroll({ children, ...props }: React.ComponentProps<typeof ScrollView>) {
  const { settled } = use(Opening)!;
  const [scrolled, setScrolled] = useState(false);
  return (
    <ScrollView {...props} style={{ flex: 1, overflow: settled || scrolled ? 'hidden' : 'visible' }} scrollEventThrottle={64} onScroll={({ nativeEvent }) => setScrolled(nativeEvent.contentOffset.y > 1)}>
      {children}
    </ScrollView>
  );
}

/**
 * A part the card has too, like its title: it travels from its place in the card. `spot` is
 * that place, the middle of its leading edge counted from the card's leading top corner;
 * `size` how large it is there compared with the page. `seen`: how strongly it shows there, for
 * a part the card's face leaves out; without it, it takes over from the face's own.
 */
export function Travels({ spot, size, seen, rtl, style, children }: { spot: { start: number; middle: number }; size: number; seen?: number; rtl: boolean; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const { open, shrink, fromCard, page } = use(Opening)!;
  const [mine, setMine] = useState<{ start: number; middle: number } | null>(null);
  const view = useRef<View>(null);
  const measure = () => {
    if (!page.current || !view.current) return;
    view.current.measureLayout(page.current, (x, y, width, height) => page.current?.measure((_x, _y, pageWidth) => setMine({ start: rtl ? pageWidth - x - width : x, middle: y + height / 2 })), () => {});
  };
  const side = rtl ? -1 : 1;
  const dx = mine ? side * (spot.start / shrink - mine.start) : 0;
  const dy = mine ? spot.middle / shrink - mine.middle : 0;
  const from = size / shrink;
  const look = useAnimatedStyle(() => (fromCard
    ? { opacity: seen === undefined ? interpolate(open.value, [0, 0.12], [0, 1], 'clamp') : interpolate(open.value, [0, 0.4], [seen, 1], 'clamp'), transform: [{ translateX: dx * (1 - open.value) }, { translateY: dy * (1 - open.value) }, { scale: interpolate(open.value, [0, 1], [from, 1]) }] }
    : { opacity: 1, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] }), [fromCard, dx, dy, from, seen]);
  return <Animated.View ref={view} onLayout={measure} style={[{ transformOrigin: rtl ? 'right' : 'left' }, style, look]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  fromTop: { transformOrigin: 'top' },
  window: { overflow: 'hidden' },
});
