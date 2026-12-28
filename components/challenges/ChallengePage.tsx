/**
 * One page for a challenge, whatever became of it. It is the challenge's card at the size of the
 * screen: the colour rises from the bottom as far as the challenge has come, one band to a unit,
 * and the count stands on its surface. Its milestones are on the page. The rest (what it is for,
 * its stakes, its days and notes) is one tap away under "Details". What to do next is always in the
 * bar at the bottom: log it while it runs, decide once its deadline has passed, bring it back from
 * the graveyard. It opens out of the challenge's card.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Modal, Platform, StatusBar, StyleSheet, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GestureDetector, GestureHandlerRootView, ScrollView } from 'react-native-gesture-handler';
import Animated, { FadeIn, FadeOut, useAnimatedProps, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring } from 'react-native-reanimated';
import Svg, { Line } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { useAppStore, type CalendarSystem, type Challenge, type Habit } from '../../store/useAppStore';
import { paceBehind } from '../../lib/challengePace';
import { canComeBack } from '../../lib/challengeState';
import { inkOn } from '../../lib/color';
import { addDays, dayToDate, getFormatDateStr } from '../../lib/days';
import { DOT, LIST_SEPARATOR, num, ratio, toLatinDigits, tr } from '../../lib/i18n';
import { dayLabel } from '../../lib/i18n/dates';
import { dirIcon, isRtl, rowFor, textAlignFor } from '../../lib/rtl';
import { hexToRgba, type Theme } from '../../lib/timelineTheme';
import { NativeTextInput, Text, TextInput, uiFont } from '../../lib/typography';
import { CalendarPicker } from '../CalendarPicker';
import { Expand, PagePart, type ExpandHandle, type Place } from '../motion/Expand';
import { Sheet } from '../motion/Sheet';
import { ChallengeActions, type ChallengeActionHandlers } from './ChallengeActions';
import { ChallengeCard, isRunning, isWaiting } from './ChallengeCard';
import { ChallengeDays } from './ChallengeDays';
import { dateOf, getDeadMessage } from './text';
import { useLogTaps } from './useLogTaps';
import { HoldButton } from './HoldButton';

const AnimatedInput = Animated.createAnimatedComponent(NativeTextInput);

const NEW_DEADLINES = [{ days: 7, label: tr('1 week') }, { days: 14, label: tr('2 weeks') }, { days: 30, label: tr('30 days') }];
const endOf = (day: string) => dayToDate(day).setHours(23, 59, 59, 999);
const nothing = () => {};
/** More milestones than this go to Details. */
const SHOWN = 4;
const LEVEL = { damping: 15, stiffness: 150 };

/** "Mar 22 · 88d left": the date and what is left of the way to it. */
function deadlineLine(c: Challenge, calSystem: CalendarSystem): string {
  if (!c.deadlineTs) return tr('No deadline');
  const d = Math.ceil((c.deadlineTs - Date.now()) / 86400000);
  const left = d < 0 ? tr('{d}d over', { d: Math.abs(d) }) : d === 0 ? tr('Today') : d === 1 ? tr('Tomorrow') : tr('{d}d left', { d });
  return `${dateOf(c.deadlineTs, calSystem)}${DOT}${left}`;
}

export function ChallengePage({ page, from, challenge: c, habits, theme, calSystem, bottom, onClosed, onProgress, onToggleMilestone, onAddNote, onEditNote, onRemoveNote, onBringBack, onBury, ...actions }: ChallengeActionHandlers & {
  page: React.RefObject<ExpandHandle | null>;
  /** Where its card stands; null when it was not opened from one. */
  from: Place | null;
  challenge: Challenge; habits: Habit[]; theme: Theme; calSystem: CalendarSystem; bottom: number;
  /** Once the page is out of sight. */
  onClosed: () => void;
  onProgress: (delta: number, source?: 'manual' | 'bulk') => void;
  onToggleMilestone: (id: string) => void;
  onAddNote: (text: string) => void; onEditNote: (id: string, text: string) => void; onRemoveNote: (id: string) => void;
  onBringBack: (id: string, deadline: number) => void;
  onBury: (c: Challenge) => void;
}) {
  const running = isRunning(c);
  const waiting = isWaiting(c);
  const buried = c.deadState === 'buried';
  const achieved = c.deadState === 'achieved';
  const canReturn = canComeBack(c);
  const over = waiting || buried;
  const color = over ? theme.textSub : c.color;
  // One that moved to another list meanwhile has no card to go back into.
  const [opened] = useState(c.deadState);
  const close = () => { Keyboard.dismiss(); if (c.deadState === opened) page.current?.close(); else page.current?.leave(); };
  const rtl = isRtl(c.title);
  const once = c.target === 1;

  const [menu, setMenu] = useState(false);
  const [details, setDetails] = useState(false);
  const [amount, setAmount] = useState<string | null>(null);
  const [until, setUntil] = useState(() => addDays(getFormatDateStr(), 14));
  const [calendar, setCalendar] = useState(false);

  // A Modal is a window of its own and does not shrink for the keyboard. On Android it goes on
  // behind the navigation bar, which the keyboard's height leaves out.
  const [keyboard, setKeyboard] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', e => setKeyboard(e.endCoordinates.height + (Platform.OS === 'android' ? bottom : 0)));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(0));
    return () => { show.remove(); hide.remove(); };
  }, [bottom]);

  const openAmount = useCallback(() => setAmount(''), []);

  // What was just logged, for one tap back. A pause forgets it.
  const [recent, setRecent] = useState(0);
  const recentTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const progress = useCallback((delta: number) => {
    onProgress(delta);
    if (delta > 0) {
      setRecent(n => n + delta);
      if (recentTimer.current) clearTimeout(recentTimer.current);
      recentTimer.current = setTimeout(() => setRecent(0), 4500);
    }
  }, [onProgress]);
  useEffect(() => () => { if (recentTimer.current) clearTimeout(recentTimer.current); }, []);
  const { count, minus, plus } = useLogTaps({ current: c.current, target: c.target, onProgress: progress, onHold: openAmount });
  const undo = () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); for (let i = 0; i < recent; i++) minus(); setRecent(0); };

  const { target } = c;
  const countProps = useAnimatedProps(() => { const text = num(Math.round(count.value)); return { text, defaultValue: text } as any; });

  // The level: the whole page is the bar, colour from the bottom as far as the count has come.
  const [area, setArea] = useState(0);
  const areaH = useSharedValue(0);
  const topH = useSharedValue(0);
  const barH = useSharedValue(0);
  const level = useDerivedValue(() => withSpring(Math.min(1, Math.max(0, count.value / target)), LEVEL), [target]);
  const paceOn = useAppStore(st => st.challengePace);
  const gap = running && paceOn ? paceBehind(c) : 0;
  const want = gap > 0 ? Math.min(1, (c.current + gap) / c.target) : 0;
  const fillStyle = useAnimatedStyle(() => ({ transform: [{ scaleY: level.value }] }));
  const ghostStyle = useAnimatedStyle(() => ({ bottom: level.value * areaH.value, height: Math.max(0, want - level.value) * areaH.value }), [want]);
  const bigSize = target >= 1000 ? 72 : target >= 100 ? 96 : 112;
  // The count stands on the surface and climbs with it, until it meets the title.
  const bigStyle = useAnimatedStyle(() => {
    const floor = barH.value + 22;
    const ceiling = Math.max(floor, areaH.value - topH.value - bigSize * 0.95 - 14);
    return { bottom: Math.min(ceiling, Math.max(floor, level.value * areaH.value + 10)) };
  }, [bigSize]);
  // One band to a unit while that is a few; ten of them beyond that. A challenge that ended has none.
  const bands = useMemo(() => {
    const n = c.target > 24 ? 10 : c.target;
    return area && n > 1 && (running || achieved) ? Array.from({ length: n - 1 }, (_, i) => ((i + 1) / n) * area) : [];
  }, [c.target, area, running, achieved]);
  const showBig = running || achieved;

  const milestones = c.milestones ?? [];
  const linked = (c.links ?? []).map(l => habits.find(h => h.id === l.habitId)?.title).filter((x): x is string => !!x);
  const n = parseInt(amount ?? '', 10) || 0;
  const logAmount = (sign: 1 | -1) => { if (!n) return; Keyboard.dismiss(); setAmount(null); onProgress(sign * n, 'bulk'); };

  const facts = [
    c.reward?.trim() ? { icon: 'gift' as const, name: tr('Reward'), value: c.reward, act: actions.onEdit } : null,
    c.punishment?.trim() ? { icon: 'alert-triangle' as const, name: tr('Punishment'), value: c.punishment, act: actions.onEdit } : null,
    linked.length ? { icon: 'link-2' as const, name: tr('Habit'), value: linked.join(LIST_SEPARATOR), act: actions.onLinkHabits } : null,
  ].filter(x => x !== null);
  const fact = (f: NonNullable<typeof facts[number]>, last: boolean) => (
    <TouchableOpacity key={f.name} disabled={!running || !f.act} onPress={() => { setDetails(false); setTimeout(() => f.act?.(c), 320); }} activeOpacity={0.7} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, borderBottomWidth: last ? 0 : 1, borderBottomColor: theme.border }}>
      <Feather name={f.icon} size={15} color={theme.textSub} />
      <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '600' }}>{f.name}</Text>
      <Text numberOfLines={1} style={{ flex: 1, color: theme.textMain, fontSize: 14, fontWeight: '600', textAlign: 'right' }}>{f.value}</Text>
      {running && f.act ? <Feather name={dirIcon('chevron-right')} size={15} color={theme.textSub} /> : null}
    </TouchableOpacity>
  );

  const card = { backgroundColor: theme.surface, borderRadius: 18, borderWidth: 1, borderColor: theme.border, padding: 20, marginBottom: 12 };
  const big = { height: 52, borderRadius: 26, alignItems: 'center' as const, justifyContent: 'center' as const, flexDirection: 'row' as const, gap: 9 };
  const side = { ...big, width: 54, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface };
  const chip = (label: string, on: boolean, onPress: () => void) => (
    <TouchableOpacity key={label} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onPress(); }} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={{ paddingHorizontal: 13, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: on ? theme.textMain : theme.border, backgroundColor: on ? theme.textMain : 'transparent' }}>
      <Text style={{ color: on ? theme.bg : theme.textSub, fontSize: 12, fontWeight: '700' }}>{label}</Text>
    </TouchableOpacity>
  );

  // The line under the title: the way to the deadline while it runs, what became of it otherwise.
  const status = achieved && c.achievedAt ? tr('Reached on {date}', { date: dateOf(c.achievedAt, calSystem) })
    : buried && c.buriedAt ? tr('Here since {date}', { date: dateOf(c.buriedAt, calSystem) })
      : waiting && c.deadlineTs ? tr('Its deadline was {date}', { date: dateOf(c.deadlineTs, calSystem) })
        : deadlineLine(c, calSystem);

  const bar = running ? (amount === null ? (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <GestureDetector gesture={plus}>
        <View accessibilityRole="button" accessibilityLabel={once ? tr('Done it') : tr('LOG ONE')} accessibilityHint={once ? undefined : tr('LOG CUSTOM AMOUNT')} style={[big, { flex: 1, backgroundColor: theme.textMain }]}>
          <Feather name={once ? 'check' : 'plus'} size={19} color={theme.bg} />
          <Text style={{ color: theme.bg, fontSize: 15, fontWeight: '800' }}>{once ? tr('Done it') : tr('LOG ONE')}</Text>
        </View>
      </GestureDetector>
    </View>
  ) : (
    <Animated.View entering={FadeIn.duration(140)} style={{ flexDirection: 'row', gap: 10 }}>
      <TouchableOpacity onPress={() => { Keyboard.dismiss(); setAmount(null); }} accessibilityRole="button" accessibilityLabel={tr('Cancel')} style={side}><Feather name="x" size={19} color={theme.textMain} /></TouchableOpacity>
      <TextInput
        autoFocus value={num(amount)} onChangeText={v => setAmount(toLatinDigits(v).replace(/[^0-9]/g, '').slice(0, 5))} keyboardType="numeric" onSubmitEditing={() => logAmount(1)}
        placeholder={tr('How many?')} placeholderTextColor={theme.textSub}
        style={{ flex: 1, minWidth: 0, height: 52, borderRadius: 26, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface, color: theme.textMain, fontSize: 17, fontWeight: '700', textAlign: 'center' }}
      />
      <TouchableOpacity onPress={() => logAmount(-1)} disabled={!n || !c.current} accessibilityRole="button" accessibilityLabel={tr('SUBTRACT')} style={[side, { opacity: n && c.current ? 1 : 0.4 }]}><Feather name="minus" size={19} color={theme.textMain} /></TouchableOpacity>
      <TouchableOpacity onPress={() => logAmount(1)} disabled={!n} accessibilityRole="button" accessibilityLabel={tr('ADD')} style={[side, { width: 84, borderWidth: 0, backgroundColor: theme.textMain, opacity: n ? 1 : 0.4 }]}><Feather name="plus" size={19} color={theme.bg} /></TouchableOpacity>
    </Animated.View>
  )) : waiting || canReturn ? (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {waiting ? (
        <HoldButton theme={theme} label={tr('Hold to bury it')} hint={tr('Bury it')} onDone={() => onBury(c)} style={[big, { flex: 1, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface }]} />
      ) : null}
      {canReturn ? (
        <TouchableOpacity onPress={() => onBringBack(c.id, endOf(until))} accessibilityRole="button" style={[big, { flex: 1, backgroundColor: theme.textMain }]}>
          <Text style={{ color: theme.bg, fontSize: 14, fontWeight: '800' }}>{tr('Bring it back')}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  ) : null;

  const shownMs = milestones.slice(0, SHOWN);
  const iconBtn = { width: 36, height: 36, alignItems: 'center' as const, justifyContent: 'center' as const };

  return (
    // Transparent, so the list is still there while the page grows out of its card.
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={close}>
      {/* A Modal needs a gesture root of its own. */}
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Expand
          ref={page} from={from} ground={theme.bg} onClosed={onClosed}
          face={<ChallengeCard still challenge={c} theme={theme} calSystem={calSystem} index={0} onOpen={nothing} onHold={nothing} onLog={nothing} />}
        >
        <PagePart style={{ flex: 1 }}>
          <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} />

          {/* The level: the card's bar, turned upright and made as large as the page. */}
          <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={e => { areaH.value = e.nativeEvent.layout.height; setArea(e.nativeEvent.layout.height); }}>
            <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, transformOrigin: 'bottom' }, fillStyle]}>
              <LinearGradient colors={[hexToRgba(color, 0.05), hexToRgba(color, over ? 0.16 : theme.isDark ? 0.42 : 0.34)] as [string, string]} start={{ x: 0, y: 1 }} end={{ x: 0, y: 0 }} style={StyleSheet.absoluteFill} />
            </Animated.View>
            {want > 0 ? (
              <Animated.View style={[{ position: 'absolute', left: 0, right: 0, backgroundColor: hexToRgba(color, 0.1) }, ghostStyle]}>
                <Svg height={3} width="100%" style={{ position: 'absolute', top: -1 }}>
                  <Line x1={0} y1={1.5} x2="100%" y2={1.5} stroke={hexToRgba(color, 0.7)} strokeWidth={1.5} strokeDasharray="6 5" />
                </Svg>
                <View style={{ position: 'absolute', top: -10, left: 0, right: 0, paddingHorizontal: 14, flexDirection: 'row', justifyContent: 'flex-end' }}>
                  <View style={{ paddingHorizontal: 8, paddingVertical: 1, borderRadius: 7, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.bg }}>
                    <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '800' }}>{tr('Today')}</Text>
                  </View>
                </View>
              </Animated.View>
            ) : null}
            {bands.map((y, i) => <View key={i} style={{ position: 'absolute', left: 0, right: 0, bottom: y, height: StyleSheet.hairlineWidth * 1.5, backgroundColor: hexToRgba(theme.textMain, 0.07) }} />)}
          </View>

          <SafeAreaView style={{ flex: 1 }} edges={['top']}>
            <View onLayout={e => { topH.value = e.nativeEvent.layout.y + e.nativeEvent.layout.height; }} style={{ paddingHorizontal: 20 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', height: 56, marginHorizontal: -8 }}>
                <TouchableOpacity onPress={close} hitSlop={12} accessibilityRole="button" accessibilityLabel={tr('Challenges')} style={iconBtn}>
                  <Feather name={dirIcon('chevron-left')} size={24} color={theme.textMain} />
                </TouchableOpacity>
                <View style={{ flexDirection: 'row' }}>
                  <TouchableOpacity onPress={() => setDetails(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr('Details')} style={iconBtn}>
                    <Feather name="list" size={21} color={theme.textMain} />
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => setMenu(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr('More')} style={iconBtn}>
                    <Feather name="more-horizontal" size={22} color={theme.textMain} />
                  </TouchableOpacity>
                </View>
              </View>

              <Text numberOfLines={3} style={{ color: theme.textMain, fontSize: 28, fontWeight: '900', letterSpacing: -1, lineHeight: 36, textAlign: textAlignFor(rtl), writingDirection: rtl ? 'rtl' : 'ltr' }}>{c.title}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '700' }}>{over ? `${ratio(c.current, c.target)} ${c.unit}${DOT}${status}` : status}</Text>
                {gap >= 0.5 ? (
                  <View style={{ paddingHorizontal: 9, paddingVertical: 3, borderRadius: 8, backgroundColor: hexToRgba(theme.danger, 0.16) }}>
                    <Text style={{ color: theme.danger, fontSize: 11.5, fontWeight: '800' }}>{tr('{n} behind', { n: num(Math.round(gap)) })}</Text>
                  </View>
                ) : null}
              </View>

              {milestones.length ? (
                <View style={{ marginTop: 22 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 }}>
                    <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 }}>{tr('Milestones')}</Text>
                    <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '800' }}>{ratio(milestones.filter(m => m.completed).length, milestones.length)}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 12 }}>
                    {shownMs.map(m => {
                      const mRtl = isRtl(m.text);
                      return (
                        <TouchableOpacity
                          key={m.id} disabled={!running} activeOpacity={0.7} hitSlop={{ top: 6, bottom: 6 }}
                          onPress={() => { Haptics.impactAsync(m.completed ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium); onToggleMilestone(m.id); }}
                          accessibilityRole="checkbox" accessibilityState={{ checked: m.completed }}
                          style={{ width: '47%', flexDirection: rowFor(mRtl), alignItems: 'center', gap: 10 }}
                        >
                          <View style={{ width: 20, height: 20, borderRadius: 6, borderWidth: m.completed ? 0 : 2, borderColor: hexToRgba(theme.textMain, 0.5), backgroundColor: m.completed ? color : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                            {m.completed ? <Feather name="check" size={12} color={inkOn(color)} /> : null}
                          </View>
                          <Text numberOfLines={1} style={{ flex: 1, color: m.completed ? theme.textSub : theme.textMain, fontSize: 13.5, fontWeight: '700', textDecorationLine: m.completed ? 'line-through' : 'none', textAlign: textAlignFor(mRtl), writingDirection: mRtl ? 'rtl' : 'ltr' }}>{m.text}</Text>
                        </TouchableOpacity>
                      );
                    })}
                    {milestones.length > SHOWN ? (
                      <TouchableOpacity onPress={() => setDetails(true)} hitSlop={8} accessibilityRole="button" style={{ width: '47%', justifyContent: 'center' }}>
                        <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '800' }}>{`+${num(milestones.length - SHOWN)}`}</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>
              ) : null}
            </View>

            {over ? (
              <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 22, paddingBottom: 24 + keyboard }}>
                <View style={card}>
                  <Text style={{ color: theme.textMain, fontSize: 15, fontWeight: '800', marginBottom: 6 }}>{!canReturn ? tr('This one didn’t make it.') : buried ? tr('Bring it back') : tr('Your call')}</Text>
                  <Text style={{ color: theme.textSub, fontSize: 14, fontWeight: '500', lineHeight: 22 }}>{getDeadMessage(c).text}</Text>
                  {canReturn ? (
                    <>
                      <Text style={{ color: theme.textMain, fontSize: 13, fontWeight: '700', marginTop: 18, marginBottom: 10 }}>{tr('New deadline: {date}', { date: dayLabel(until, calSystem, { weekday: true }) })}</Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                        {NEW_DEADLINES.map(({ days, label }) => { const day = addDays(getFormatDateStr(), days); return chip(label, !calendar && until === day, () => { setCalendar(false); setUntil(day); }); })}
                        {chip(tr('Another date'), calendar, () => setCalendar(!calendar))}
                      </View>
                      {calendar ? <View style={{ marginTop: 12 }}><CalendarPicker value={until} onChange={setUntil} theme={theme} calSystem={calSystem} minDate={addDays(getFormatDateStr(), 1)} required /></View> : null}
                      <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '500', marginTop: 14 }}>{tr('One more attempt.')}</Text>
                    </>
                  ) : <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '500', marginTop: 14 }}>{tr('A challenge comes back only once.')}</Text>}
                </View>
              </ScrollView>
            ) : <View style={{ flex: 1 }} pointerEvents="none" />}

            {bar ? (
              <View onLayout={e => { barH.value = e.nativeEvent.layout.height; }} style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: amount !== null && keyboard ? keyboard + 12 : Math.max(bottom, 12) + 4 }}>
                {bar}
              </View>
            ) : null}
          </SafeAreaView>

          {/* The count, on the surface. A tap on it asks for a number. */}
          {showBig ? (
            <Animated.View pointerEvents="box-none" style={[{ position: 'absolute', left: 20, right: 20 }, bigStyle]}>
              <TouchableOpacity disabled={!running || once} onPress={openAmount} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={tr('LOG CUSTOM AMOUNT')} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
                <AnimatedInput
                  editable={false} pointerEvents="none" underlineColorAndroid="transparent" animatedProps={countProps}
                  style={{ ...uiFont, color: theme.textMain, fontSize: bigSize, lineHeight: bigSize * 1.02, fontWeight: '900', letterSpacing: -bigSize * 0.055, padding: 0, margin: 0, minWidth: bigSize * 0.5 }}
                />
                <Text numberOfLines={1} style={{ flexShrink: 1, color: hexToRgba(theme.textMain, 0.72), fontSize: 15, fontWeight: '800', paddingBottom: bigSize * 0.12 }}>{`${tr('of')} ${num(c.target)} ${c.unit}`}</Text>
              </TouchableOpacity>
            </Animated.View>
          ) : null}

          {/* What was just logged can be taken back. */}
          {running && recent > 0 && amount === null ? (
            <Animated.View entering={FadeIn.duration(140)} exiting={FadeOut.duration(140)} pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: Math.max(bottom, 12) + 4 + 52 + 12 + 14, alignItems: 'center' }}>
              <TouchableOpacity onPress={undo} accessibilityRole="button" activeOpacity={0.8} style={{ flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 20, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border }}>
                <Feather name="rotate-ccw" size={13} color={theme.textMain} />
                <Text style={{ color: theme.textMain, fontSize: 13, fontWeight: '800' }}>{tr('Undo')}</Text>
              </TouchableOpacity>
            </Animated.View>
          ) : null}
        </PagePart>
        </Expand>

        <ChallengeActions challenge={menu ? c : null} theme={theme} bottom={bottom} onClose={() => setMenu(false)} {...actions} />

        {/* What it is for, what is at stake, its days and notes. */}
        <Sheet
          visible={details} onClose={() => setDetails(false)} theme={theme} tall avoidKeyboard
          header={<View style={{ paddingHorizontal: 24, paddingTop: 6, paddingBottom: 10 }}><Text style={{ color: theme.textMain, fontSize: 28, fontWeight: '900', letterSpacing: -1 }}>{tr('Details.')}</Text></View>}
        >
          <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 6, paddingBottom: 40 }}>
            {c.description?.trim() ? (
              <Text style={{ color: theme.textMain, fontSize: 14.5, fontWeight: '500', lineHeight: 24, marginBottom: 14, textAlign: textAlignFor(isRtl(c.description)), writingDirection: isRtl(c.description) ? 'rtl' : 'ltr' }}>{c.description}</Text>
            ) : null}
            {milestones.length > SHOWN ? (
              <View style={{ marginBottom: 6 }}>
                <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '800', letterSpacing: 0.6, marginBottom: 4 }}>{tr('Milestones')}</Text>
                {milestones.map(m => {
                  const mRtl = isRtl(m.text);
                  return (
                    <TouchableOpacity key={m.id} disabled={!running} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onToggleMilestone(m.id); }} activeOpacity={0.7} accessibilityRole="checkbox" accessibilityState={{ checked: m.completed }} style={{ flexDirection: rowFor(mRtl), alignItems: 'center', gap: 13, paddingVertical: 9 }}>
                      <View style={{ width: 20, height: 20, borderRadius: 6, borderWidth: m.completed ? 0 : 2, borderColor: theme.border, backgroundColor: m.completed ? color : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                        {m.completed ? <Feather name="check" size={12} color={inkOn(color)} /> : null}
                      </View>
                      <Text style={{ flex: 1, color: m.completed ? theme.textSub : theme.textMain, fontSize: 15, fontWeight: '500', textAlign: textAlignFor(mRtl), writingDirection: mRtl ? 'rtl' : 'ltr' }}>{m.text}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}
            {facts.length ? <View style={{ marginBottom: 8 }}>{facts.map((f, i) => fact(f, i === facts.length - 1))}</View> : null}
            <ChallengeDays logDates={c.logDates} ledger={c.ledger} noteEntries={c.noteEntries} color={color} theme={theme} calSystem={calSystem} writable={c.deadState !== 'buried'} onAddNote={onAddNote} onEditNote={onEditNote} onRemoveNote={onRemoveNote} onFocusNote={() => {}} />
          </ScrollView>
        </Sheet>
      </GestureHandlerRootView>
    </Modal>
  );
}
