/**
 * Drag to reorder, for habits, intents and tasks. A sheet of its own, because on the cards a
 * hold already completes and a swipe archives: here nothing else competes for the
 * finger. The handle lifts a row at once; the rest of the row after a short hold, so
 * the list still scrolls. Each drop is saved.
 */
import React, { useCallback, useState } from 'react';
import { Modal, Platform, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  runOnJS, scrollTo, useAnimatedReaction, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useDerivedValue,
  useFrameCallback, useSharedValue, withSpring, withTiming, type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tr } from '../lib/i18n';
import { rtlTextStyle } from '../lib/rtl';
import { hexToRgba, type Theme } from '../lib/timelineTheme';
import { Text } from '../lib/typography';

export type ReorderItem = { id: string; label: string; icon?: keyof typeof Feather.glyphMap; color?: string; /** A line between groups. It is dragged like any row. */ separator?: boolean };
/** A small button under the title, such as going back to the automatic order. */
export type ReorderAction = { icon: keyof typeof Feather.glyphMap; label: string; onPress: () => void };

const ROW = 58;
/** The list runs to the sheet's edges, so a lifted row's edges and shadow aren't cut off. */
const SIDE = 20;
const SETTLE = { damping: 26, stiffness: 320, mass: 0.7 };
/** Dragging this close to an end of the list scrolls it. */
const EDGE = 44;
const EDGE_SPEED = 7;

/** One drag at a time, shared by every row. `top` is the lifted row's place in the list. */
type Drag = {
  id: SharedValue<string | null>; top: SharedValue<number>;
  startTop: SharedValue<number>; startScroll: SharedValue<number>; moved: SharedValue<number>;
};

function Row({ item, index, theme, order, drag, scroll, onLift, onDrop, onStep }: {
  item: ReorderItem; index: number; theme: Theme; order: SharedValue<string[]>; drag: Drag; scroll: SharedValue<number>;
  onLift: () => void; onDrop: (ids: string[], moved: string) => void; onStep: (id: string, by: number) => void;
}) {
  const { id } = item;
  const lifted = useDerivedValue(() => drag.id.value === id);
  const rest = useSharedValue(index * ROW);
  useAnimatedReaction(() => order.value.indexOf(id), (now, before) => {
    if (before !== null && now !== before && drag.id.value !== id) rest.value = withSpring(now * ROW, SETTLE);
  });

  // Measured from the first touch, not from when the gesture was recognised, so the
  // row stays under the finger.
  const grabbedAt = useSharedValue(0);
  const pan = () => Gesture.Pan()
    .maxPointers(1)
    .onBegin((e) => { if (drag.id.value !== id) grabbedAt.value = e.absoluteY; })
    .onStart(() => {
      if (drag.id.value !== null) return;
      drag.startTop.value = order.value.indexOf(id) * ROW;
      drag.top.value = drag.startTop.value;
      drag.startScroll.value = scroll.value;
      drag.moved.value = 0;
      drag.id.value = id;
      runOnJS(onLift)();
    })
    .onUpdate((e) => { if (drag.id.value === id) drag.moved.value = e.absoluteY - grabbedAt.value; })
    // onEnd, not onFinalize: that one also runs for the row's own gesture when the handle's wins.
    .onEnd(() => {
      if (drag.id.value !== id) return;
      rest.value = drag.top.value;
      rest.value = withSpring(order.value.indexOf(id) * ROW, SETTLE);
      drag.id.value = null;
      runOnJS(onDrop)(order.value, id);
    });

  const place = useAnimatedStyle(() => {
    const up = lifted.value;
    return {
      transform: [{ translateY: up ? drag.top.value : rest.value }, { scale: withTiming(up ? 1.03 : 1, { duration: 140 }) }],
      // On Android zIndex reorders native views, which can drop the touch in progress;
      // elevation only changes what is drawn on top.
      ...(Platform.OS === 'android' ? { elevation: up ? 8 : 0 } : { zIndex: up ? 1 : 0, shadowOpacity: withTiming(up ? 0.18 : 0, { duration: 140 }) }),
    };
  });

  return (
    <Animated.View style={[{ position: 'absolute', top: 0, left: SIDE, right: SIDE, height: ROW, paddingVertical: 4, shadowColor: '#000', shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, borderRadius: 14 }, place]}>
      <GestureDetector gesture={pan().activateAfterLongPress(180)}>
        <View
          accessible
          accessibilityLabel={item.label}
          accessibilityActions={[{ name: 'up', label: tr('Move up') }, { name: 'down', label: tr('Move down') }]}
          onAccessibilityAction={({ nativeEvent }) => onStep(id, nativeEvent.actionName === 'up' ? -1 : 1)}
          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14, borderRadius: 14, borderWidth: 1, borderColor: item.separator ? theme.bg : theme.border, backgroundColor: item.separator ? theme.bg : theme.surface }}
        >
          {item.icon && (
            <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: hexToRgba(item.color ?? '#888888', 0.15) }}>
              <Feather name={item.icon} size={13} color={item.color ?? theme.textSub} />
            </View>
          )}
          <Text numberOfLines={1} style={[{ color: theme.textMain, fontSize: item.separator ? 13 : 14.5, fontWeight: item.separator ? '900' : '700' }, item.separator ? { flexShrink: 1 } : { flex: 1 }, rtlTextStyle(item.label)]}>{item.label}</Text>
          {item.separator ? <View style={{ flex: 1, height: 1, backgroundColor: theme.border }} /> : null}
          <GestureDetector gesture={pan().minDistance(1)}>
            <View style={{ alignSelf: 'stretch', paddingHorizontal: 18, justifyContent: 'center' }}>
              <Feather name="menu" size={17} color={theme.textSub} />
            </View>
          </GestureDetector>
        </View>
      </GestureDetector>
    </Animated.View>
  );
}

export function ReorderSheet({ title, items, theme, actions = [], onReorder, onClose }: {
  title: string; items: ReorderItem[]; theme: Theme; actions?: ReorderAction[];
  /** Saves the new order. It may return another one, and the rows move into that. */
  onReorder: (ids: string[], moved: string) => string[] | void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const windowHeight = useWindowDimensions().height;
  // The rows as they were on opening: from here on `order` decides where each one sits.
  const [rows] = useState(items);
  const height = Math.min(rows.length * ROW, Math.round(windowHeight * 0.6));
  const maxScroll = rows.length * ROW - height;

  const order = useSharedValue(rows.map(r => r.id));
  const drag: Drag = { id: useSharedValue<string | null>(null), top: useSharedValue(0), startTop: useSharedValue(0), startScroll: useSharedValue(0), moved: useSharedValue(0) };
  const list = useAnimatedRef<Animated.ScrollView>();
  const scroll = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => { scroll.value = e.contentOffset.y; });

  const step = useCallback(() => { Haptics.selectionAsync(); }, []);
  const lift = useCallback(() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); }, []);
  const drop = useCallback((ids: string[], moved: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const settled = onReorder(ids, moved);
    if (settled) order.value = settled;
  }, [onReorder, order]);
  const stepBy = useCallback((id: string, by: number) => {
    const ids = [...order.value];
    const at = ids.indexOf(id);
    if (at + by < 0 || at + by >= ids.length) return;
    ids.splice(at, 1);
    ids.splice(at + by, 0, id);
    order.value = ids;
    drop(ids, id);
  }, [drop, order]);

  // Every frame of a drag: scroll near the ends, follow the finger, make room.
  useFrameCallback(() => {
    const id = drag.id.value;
    if (id === null) return;
    const inView = drag.top.value - scroll.value;
    const push = inView < EDGE - ROW / 2 ? -EDGE_SPEED : inView > height - EDGE - ROW / 2 ? EDGE_SPEED : 0;
    const nextScroll = Math.min(maxScroll, Math.max(0, scroll.value + push));
    if (push !== 0 && nextScroll !== scroll.value) { scroll.value = nextScroll; scrollTo(list, 0, nextScroll, false); }

    const last = order.value.length - 1;
    drag.top.value = Math.min(last * ROW, Math.max(0, drag.startTop.value + drag.moved.value + scroll.value - drag.startScroll.value));
    const from = order.value.indexOf(id);
    const to = Math.round(drag.top.value / ROW);
    if (to === from) return;
    const ids = order.value.filter(other => other !== id);
    ids.splice(to, 0, id);
    order.value = ids;
    runOnJS(step)();
  });

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      {/* A Modal is its own window on Android: gestures need a root inside it. */}
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' }}>
        <TouchableOpacity style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} activeOpacity={1} onPress={onClose} />
        <View style={{ backgroundColor: theme.bg, borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: SIDE, paddingBottom: Math.max(insets.bottom, 16) + 16 }}>
          <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: theme.border, alignSelf: 'center', marginBottom: 16 }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <Text style={{ color: theme.textMain, fontSize: 20, fontWeight: '900', letterSpacing: -0.4 }}>{title}</Text>
            <TouchableOpacity onPress={onClose} hitSlop={12} accessibilityRole="button">
              <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: '800' }}>{tr('Done')}</Text>
            </TouchableOpacity>
          </View>
          {actions.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 20, rowGap: 10, marginBottom: 14 }}>
              {actions.map(({ icon, label, onPress }) => (
                <TouchableOpacity key={label} onPress={onPress} hitSlop={8} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                  <Feather name={icon} size={13} color={theme.textSub} />
                  <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '700' }}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}
          <Animated.ScrollView ref={list} onScroll={onScroll} scrollEventThrottle={16} showsVerticalScrollIndicator={false} style={{ height, flexGrow: 0, marginHorizontal: -SIDE }} contentContainerStyle={{ height: rows.length * ROW }}>
            {rows.map((item, index) => (
              <Row key={item.id} item={item} index={index} theme={theme} order={order} drag={drag} scroll={scroll} onLift={lift} onDrop={drop} onStep={stepBy} />
            ))}
          </Animated.ScrollView>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

/** The small icon that opens the sheet, at the end of a section's header line. */
export function ReorderButton({ theme, onPress }: { theme: Theme; onPress: () => void }) {
  return (
    <TouchableOpacity
      onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onPress(); }}
      hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
      accessibilityRole="button"
      accessibilityLabel={tr('Change order')}
    >
      <Feather name="menu" size={14} color={theme.textSub} />
    </TouchableOpacity>
  );
}
