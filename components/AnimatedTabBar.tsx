/**
 * Custom animated tab bar — the "calm-pivot" footer (art-tab variant 5: "None").
 *
 * The active tab LIGHTS UP — icon crossfades grey→accent, scales up + lifts, label reveals.
 * Inactive = icon-only. Soft spring; Light haptic on change. A faint pill stands behind the
 * active icon and glides to the next one: its front edge leaves first, the back one follows.
 * Under the finger the icon gives a little; when its tab opens (or turns to its other side) it hops.
 *
 * SMOOTHNESS: the highlight is driven by an OPTIMISTIC shared value (`active`) that we
 * set synchronously in onPress — so the footer animates on the UI thread the instant
 * you tap, instead of waiting for React Navigation's `state.index` to commit (that
 * round-trip is what made the footer trail the screen, worst on the heavy Challenges
 * screen). We re-sync `active` to `state.index` for external nav (back gesture, deep
 * links). The spring runs in a worklet, so a busy JS thread can't stall it.
 *
 * Challenges gating (single source of truth — the screen also guards deep links):
 *   • days 0–1            → absent from the bar
 *   • day 2 (24h teaser)  → icon only, NO label (even when focused)
 *   • day 3+ (CHALLENGES_TAB unlocked, time-based) → normal, with label
 * A small "new" dot sits on the Challenges icon until first opened (isNew).
 *
 * Notes and Diary share a tab: a tap on it while it is open goes to the other one (so a
 * double tap from another tab does too). The Notes screen listens for that tap and asks for
 * the diary's lock; the tab only shows which of the two it holds.
 *
 * To switch the active colour to white, change ACCENT below.
 */

import React, { useCallback, useEffect } from 'react';
import { StyleSheet, View, Pressable, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import Animated, { useSharedValue, useDerivedValue, useAnimatedStyle, useAnimatedReaction, withSequence, withSpring, withTiming, interpolate, type SharedValue } from 'react-native-reanimated';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { FEATURE_IDS, useIsUnlocked, useIsNew, useDaysSinceInstall } from '../lib/unlocks';
import { useAppStore } from '../store/useAppStore';
import { useNotesMode } from '../lib/notesMode';
import { useTabBarMetrics } from '../lib/tabBarMetrics';
import { getTheme, hexToRgba } from '../lib/timelineTheme';
import { tr } from '../lib/i18n';
import { uiFont } from '../lib/typography';
import { DeepWorkStrip } from './deepwork/DeepWorkStrip';

const ACCENT = '#3B82F6';     // active icon + label — a blue that reads on every theme
const SOFT = { damping: 20, stiffness: 150, mass: 1 };
const BOUNCE = { damping: 8, stiffness: 240, mass: 0.7 };
const PILL_WIDTH = 58;
const PILL_HEIGHT = 32;
const FRONT_EDGE = { damping: 30, stiffness: 420, mass: 0.8 };
const BACK_EDGE = { damping: 26, stiffness: 210, mass: 0.9 };
// bg / border / inactive now come from the active theme (light / graphite / navy),
// computed per-render in AnimatedTabBar and passed down so the footer matches.

type FeatherName = React.ComponentProps<typeof Feather>['name'];
type Face = { icon: FeatherName; label: string };
const META: Record<string, Face> = {
  habits: { icon: 'repeat', label: tr('Habits') },
  todo: { icon: 'check-square', label: tr('Tasks') },
  notes: { icon: 'file-text', label: tr('Notes') },
  challenges: { icon: 'award', label: tr('Challenges') },
};
/** What a tab shows while it holds its other side. */
const OTHER_FACE: Record<string, Face | undefined> = { notes: { icon: 'book-open', label: tr('Diary') } };

const TabButton = React.memo(function TabButton({ index, active, name, showLabel, isNew, focused, turned, onPress, onPlace, inactive, bg, accent }: { index: number; active: SharedValue<number>; onPlace: (index: number, middle: number) => void; name: string; showLabel: boolean; isNew: boolean; focused: boolean; turned: boolean; onPress: () => void; inactive: string; bg: string; accent: string }) {
  const other = OTHER_FACE[name];
  const faces = other ? [META[name], other] : [META[name]];
  // Driven off `active` (optimistic), NOT a `focused` prop — so it starts on tap.
  const progress = useDerivedValue(() => withSpring(active.value === index ? 1 : 0, SOFT));
  const held = useSharedValue(0);
  const hop = useSharedValue(0);
  // On the UI thread with the highlight, so a screen that is slow to open doesn't hold it back.
  useAnimatedReaction(() => (active.value === index ? (turned ? 2 : 1) : 0), (now, before) => {
    if (now && before !== null && now !== before) hop.value = withSequence(withTiming(1, { duration: 110 }), withSpring(0, BOUNCE));
  }, [index, turned]);
  const iconWrap = useAnimatedStyle(() => ({ transform: [{ scale: interpolate(progress.value, [0, 1], [1, 1.1]) + hop.value * 0.12 - held.value * 0.12 }, { translateY: interpolate(progress.value, [0, 1], [0, -2]) - hop.value * 5 }] }));
  const grey = useAnimatedStyle(() => ({ opacity: 1 - progress.value }));
  const on = useAnimatedStyle(() => ({ opacity: progress.value }));
  const labelS = useAnimatedStyle(() => ({ opacity: showLabel ? progress.value : 0 }));
  const turn = useDerivedValue(() => withTiming(turned ? 1 : 0, { duration: 200 }));
  const front = useAnimatedStyle(() => ({ opacity: 1 - turn.value }));
  const back = useAnimatedStyle(() => ({ opacity: turn.value }));
  return (
    <Pressable onPress={onPress} onLayout={({ nativeEvent: { layout } }) => onPlace(index, layout.x + layout.width / 2)} onPressIn={() => { held.value = withTiming(1, { duration: 80 }); }} onPressOut={() => { held.value = withSpring(0, BOUNCE); }} style={styles.tab} accessibilityRole="button" accessibilityState={{ selected: focused }} accessibilityLabel={faces[turned ? 1 : 0].label}>
      <Animated.View style={[{ width: 28, height: 28, alignItems: 'center', justifyContent: 'center' }, iconWrap]}>
        {faces.map(({ icon }, i) => (
          <Animated.View key={icon} style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }, i ? back : front]}>
            <Animated.View style={[{ position: 'absolute' }, grey]}><Feather name={icon} size={24} color={inactive} /></Animated.View>
            <Animated.View style={[{ position: 'absolute' }, on]}><Feather name={icon} size={24} color={accent} /></Animated.View>
          </Animated.View>
        ))}
        {isNew ? <View style={{ position: 'absolute', top: -2, right: -4, width: 8, height: 8, borderRadius: 4, backgroundColor: accent, borderWidth: 1.5, borderColor: bg }} /> : null}
      </Animated.View>
      <Animated.View style={[{ alignSelf: 'stretch', height: 14, marginTop: 3 }, labelS]}>
        {faces.map(({ label }, i) => <Animated.Text key={label} numberOfLines={1} style={[uiFont, { position: 'absolute', left: 0, right: 0, textAlign: 'center', fontSize: 11, fontWeight: '800', color: accent, height: 14 }, i ? back : front]}>{label}</Animated.Text>)}
      </Animated.View>
    </Pressable>
  );
});

/** The faint pill behind the active icon. Each edge has its own spring, so it stretches on the way and is itself again when it arrives. */
function GlidingPill({ active, places, color }: { active: SharedValue<number>; places: SharedValue<Record<number, number>>; color: string }) {
  const left = useSharedValue(0);
  const right = useSharedValue(0);
  const stands = useSharedValue(false);
  useAnimatedReaction(() => places.value[active.value], (middle, before) => {
    if (middle === undefined) { stands.value = false; return; }
    const from = middle - PILL_WIDTH / 2;
    const to = middle + PILL_WIDTH / 2;
    // The first place, and a bar that was laid out again: it simply stands there.
    if (before === undefined || before === null || !stands.value) { left.value = from; right.value = to; stands.value = true; return; }
    if (middle === before) return;
    left.value = withSpring(from, middle < before ? FRONT_EDGE : BACK_EDGE);
    right.value = withSpring(to, middle < before ? BACK_EDGE : FRONT_EDGE);
  });
  const style = useAnimatedStyle(() => ({ opacity: stands.value ? 1 : 0, width: Math.max(0, right.value - left.value), transform: [{ translateX: left.value }] }));
  return (
    // Measured places count from the left in both languages, so this layer does too.
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { direction: 'ltr' }]}>
      <Animated.View style={[{ position: 'absolute', top: 8, height: PILL_HEIGHT, borderRadius: PILL_HEIGHT / 2, backgroundColor: hexToRgba(color, 0.13) }, style]} />
    </View>
  );
}

const styles = StyleSheet.create({ tab: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 2 } });

export default function AnimatedTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const themeMode = useAppStore(s => s.themeMode);
  const theme = getTheme(themeMode);
  // Amethyst for the Sovereign easter-egg theme; the usual blue otherwise.
  const accent = themeMode === 'sovereign' ? theme.accent : ACCENT;
  const challengesUnlocked = useIsUnlocked(FEATURE_IDS.CHALLENGES_TAB);
  const challengesIsNew = useIsNew(FEATURE_IDS.CHALLENGES_TAB);
  const days = useDaysSinceInstall();
  const diary = useNotesMode(s => s.diary);

  // The highlight's source of truth. Set instantly on tap; re-synced to the real
  // navigation index for external changes (back gesture, deep links).
  const active = useSharedValue(state.index);
  useEffect(() => { active.value = state.index; }, [state.index]);
  const places = useSharedValue<Record<number, number>>({});
  const onPlace = useCallback((index: number, middle: number) => { places.value = { ...places.value, [index]: middle }; }, [places]);

  // Publish the bar's REAL rendered height so keyboard-anchored bars (Tasks
  // quick-add) can sit flush on the keyboard. See lib/tabBarMetrics.
  const setTabBarHeight = useTabBarMetrics(s => s.setHeight);

  return (
    <View
      onLayout={e => setTabBarHeight(e.nativeEvent.layout.height)}
      style={{ backgroundColor: theme.bg, borderTopWidth: 1, borderTopColor: theme.border }}
    >
      <DeepWorkStrip theme={theme} />
      <View style={{ flexDirection: 'row', paddingTop: 10, paddingBottom: Math.max(insets.bottom, 10) + 6 }}>
      <GlidingPill active={active} places={places} color={accent} />
      {state.routes.map((route, index) => {
        if (route.name === 'index') return null;            // hidden redirect
        if (!META[route.name]) return null;                 // unknown route guard

        let showLabel = true;
        let isNew = false;
        if (route.name === 'challenges') {
          if (!challengesUnlocked && days < 2) return null; // phase 1: absent days 0–1
          showLabel = challengesUnlocked;                   // phase 2: nameless teaser
          isNew = challengesIsNew;
        }

        const focused = state.index === index;
        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (focused || event.defaultPrevented) return;
          active.value = index;                                                 // ← optimistic: footer moves NOW
          if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          navigation.navigate(route.name);
        };

        return <TabButton key={route.key} index={index} active={active} name={route.name} showLabel={showLabel} isNew={isNew} focused={focused} onPlace={onPlace} turned={route.name === 'notes' && diary} onPress={onPress} inactive={theme.textSub} bg={theme.bg} accent={accent} />;
      })}
      </View>
    </View>
  );
}
