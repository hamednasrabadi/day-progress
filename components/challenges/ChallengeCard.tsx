/**
 * A challenge in the list. The whole card opens it; the button on its edge logs one.
 * The colour fills as far as the challenge has come. In the graveyard, one that can still
 * come back says so.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { Easing, FadeOut, LinearTransition, useAnimatedProps, useAnimatedReaction, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { useAppStore, type CalendarSystem, type Challenge } from '../../store/useAppStore';
import { computeChain } from '../../lib/challengeChain';
import { paceBehind } from '../../lib/challengePace';
import { canComeBack } from '../../lib/challengeState';
import { inkOn } from '../../lib/color';
import { getFormatDateStr } from '../../lib/days';
import { DOT, IS_RTL, percentText, ratio, tr } from '../../lib/i18n';
import { isRtl, textAlignFor } from '../../lib/rtl';
import { hexToRgba, type Theme } from '../../lib/timelineTheme';
import { NativeTextInput, Text, uiFont } from '../../lib/typography';
import { placeOf, type Place } from '../motion/Expand';
import { dateOf, rosterDeadline, rosterStatus } from './text';

const AnimatedInput = Animated.createAnimatedComponent(NativeTextInput);

export const isRunning = (c: Challenge) => c.deadState === 'active';
/** Its deadline passed, and what happens next is not decided yet. */
export const isWaiting = (c: Challenge) => c.deadState === 'dead' || c.deadState === 'resurrected';

/** The line under the name. */
function metaOf(c: Challenge, calSystem: CalendarSystem): string {
  const count = `${ratio(c.current, c.target)} ${c.unit}`;
  if (c.deadState === 'achieved') return c.achievedAt ? `${count}${DOT}${dateOf(c.achievedAt, calSystem)}` : count;
  if (c.deadState === 'buried') return c.buriedAt ? `${count}${DOT}${dateOf(c.buriedAt, calSystem)}` : count;
  if (isWaiting(c)) return `${count}${DOT}${rosterDeadline(c, calSystem)}`;
  return `${rosterStatus(c, computeChain(c))}${DOT}${rosterDeadline(c, calSystem)}`;
}

export const ChallengeCard = React.memo(function ChallengeCard({ challenge: c, theme, calSystem, index, still, sweep, metaOverride, titleDim, onOpen, onHold, onLog }: {
  challenge: Challenge; theme: Theme; calSystem: CalendarSystem; index: number;
  /** Drawn as it stands: the face of the page that opens from it. */
  still?: boolean;
  /** Counts the openings of the tab: at each one the colour runs in again. */
  sweep?: SharedValue<number>;
  /** The line under the name, when the card is a preview of something not made yet. */
  metaOverride?: string;
  /** The name is only a placeholder. */
  titleDim?: boolean;
  onOpen: (c: Challenge, place: Place | null) => void; onHold: (c: Challenge) => void; onLog: (c: Challenge) => void;
}) {
  const running = isRunning(c);
  const over = isWaiting(c) || c.deadState === 'buried';
  const pct = Math.min(1, c.current / c.target);
  const color = over ? theme.textSub : c.color;
  const rtl = isRtl(c.title);
  const meta = useMemo(() => metaOverride ?? metaOf(c, calSystem), [c, calSystem, metaOverride]);
  const daysLeft = c.deadlineTs ? Math.ceil((c.deadlineTs - Date.now()) / 86400000) : null;
  const pressing = running && daysLeft !== null && daysLeft <= 3;
  const loggedToday = !!c.logDates?.includes(getFormatDateStr());

  // Behind its own schedule: a faint patch of its colour from the end of the bar to where it should be.
  const paceOn = useAppStore(st => st.challengePace);
  const gap = running && paceOn ? paceBehind(c) : 0;
  const want = gap > 0 ? Math.min(1, (c.current + gap) / c.target) : 0;
  const [barW, setBarW] = useState(0);

  const card = useRef<View>(null);
  const fill = useSharedValue(still ? pct : 0);
  const press = useSharedValue(0);
  const mounted = useRef(false);
  const wait = Math.min(index, 8) * 50 + 80;
  useEffect(() => {
    if (mounted.current) { fill.value = withSpring(pct, { damping: 15, stiffness: 150 }); return; }
    mounted.current = true;
    if (still) return;
    fill.value = withDelay(wait, withTiming(pct, { duration: 700, easing: Easing.out(Easing.cubic) }));
  }, [pct, fill, wait, still]);
  useAnimatedReaction(() => sweep?.value ?? 0, (now, before) => {
    if (before === null || now === before) return;
    fill.value = 0;
    fill.value = withDelay(wait, withTiming(pct, { duration: 700, easing: Easing.out(Easing.cubic) }));
  }, [sweep, pct, wait]);
  const cardStyle = useAnimatedStyle(() => ({ transform: [{ scale: 1 - press.value * 0.02 }] }));
  const fillStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: fill.value }] }));
  // A row, so it starts at the bar's own end in either direction: left and right are swapped by the
  // platform in Persian, and a physical offset would end up on the wrong side.
  const gapStyle = useAnimatedStyle(() => ({ width: fill.value * barW }), [barW]);
  const ghostStyle = useAnimatedStyle(() => ({ width: Math.max(0, want - fill.value) * barW }), [want, barW]);
  const pctProps = useAnimatedProps(() => { const text = percentText(Math.round(fill.value * 100)); return { text, defaultValue: text } as any; });

  return (
    <Animated.View exiting={still ? undefined : FadeOut.duration(200)} layout={still ? undefined : LinearTransition.duration(220)} style={[{ marginBottom: 10 }, cardStyle]}>
      <Pressable
        ref={card} onLayout={e => setBarW(e.nativeEvent.layout.width)} onPress={() => placeOf(card, place => onOpen(c, place))} onLongPress={() => onHold(c)} delayLongPress={350}
        onPressIn={() => { press.value = withTiming(1, { duration: 90 }); }}
        onPressOut={() => { press.value = withTiming(0, { duration: 160 }); }}
        accessibilityRole="button" accessibilityLabel={`${c.title}. ${meta}`}
        style={{ minHeight: running ? 88 : 72, borderRadius: 16, overflow: 'hidden', backgroundColor: hexToRgba(color, theme.isDark ? 0.1 : 0.08), flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingLeft: 18, paddingRight: running ? 14 : 18, gap: 12 }}
      >
        {/* Transforms and gradients are physical, so both flip by hand in RTL. */}
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '100%', transformOrigin: IS_RTL ? 'right' : 'left' }, fillStyle]}>
          <LinearGradient colors={[hexToRgba(color, 0.06), hexToRgba(color, over ? 0.16 : theme.isDark ? 0.42 : 0.34)] as [string, string]} start={{ x: IS_RTL ? 1 : 0, y: 0 }} end={{ x: IS_RTL ? 0 : 1, y: 0 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
        {want > 0 ? (
          <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, flexDirection: 'row' }}>
            <Animated.View style={gapStyle} />
            <Animated.View style={[{ backgroundColor: hexToRgba(color, 0.15) }, ghostStyle]} />
          </View>
        ) : null}

        <View style={{ flex: 1 }}>
          <Text numberOfLines={2} style={{ color: theme.textMain, fontSize: 16, fontWeight: '800', letterSpacing: -0.2, opacity: titleDim ? 0.35 : over ? 0.75 : 1, textAlign: textAlignFor(rtl), writingDirection: rtl ? 'rtl' : 'ltr' }}>{c.title}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
            {c.resurrectedBefore && !over ? <Feather name="rotate-ccw" size={11} color={theme.textMain} style={{ opacity: 0.6 }} accessibilityLabel={tr('RISEN')} /> : null}
            <Text numberOfLines={1} style={{ flexShrink: 1, color: pressing ? theme.danger : hexToRgba(theme.textMain, 0.7), fontSize: 12, fontWeight: '600' }}>{meta}</Text>
          </View>
        </View>

        {c.deadState === 'achieved' ? <Feather name="check" size={22} color={theme.isDark ? theme.textMain : c.color} /> : c.deadState === 'buried' && canComeBack(c) ? (
          // The page that opens from the card has «Bring it back»; this one says it can.
          <View accessibilityLabel={tr('Bring it back')} style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.isDark ? hexToRgba(theme.textMain, 0.1) : hexToRgba(theme.surface, 0.8) }}>
            <Feather name="rotate-ccw" size={19} color={theme.textMain} />
          </View>
        ) : (
          <AnimatedInput
            editable={false} pointerEvents="none" underlineColorAndroid="transparent" animatedProps={pctProps} accessibilityElementsHidden importantForAccessibility="no"
            style={{ ...uiFont, color: over ? theme.textSub : theme.textMain, fontSize: running ? 20 : 15, fontWeight: '800', letterSpacing: -0.6, padding: 0, margin: 0, minWidth: running ? 52 : 40, textAlign: IS_RTL ? 'left' : 'right' }}
          />
        )}
        {running ? (
          // Filled once something is logged today.
          <TouchableOpacity
            onPress={() => onLog(c)} hitSlop={{ top: 14, bottom: 14, left: 6, right: 14 }} activeOpacity={0.7}
            accessibilityRole="button" accessibilityLabel={`${tr('LOG ONE')}: ${c.title}`}
            style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: loggedToday ? c.color : theme.isDark ? hexToRgba(theme.textMain, 0.1) : hexToRgba(theme.surface, 0.8) }}
          >
            <Feather name="plus" size={20} color={loggedToday ? inkOn(c.color) : theme.textMain} />
          </TouchableOpacity>
        ) : null}
      </Pressable>
    </Animated.View>
  );
});
