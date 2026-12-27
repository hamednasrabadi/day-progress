/**
 * One page for a challenge, whatever became of it. What to do next is always in the bar
 * at the bottom: log it while it runs, decide once its deadline has passed, bring it back
 * from the graveyard. It opens out of the challenge's card.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, Modal, Platform, StatusBar, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GestureDetector, GestureHandlerRootView, ScrollView } from 'react-native-gesture-handler';
import Animated, { FadeIn, useAnimatedProps } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import type { CalendarSystem, Challenge, Habit } from '../../store/useAppStore';
import { canComeBack } from '../../lib/challengeState';
import { inkOn } from '../../lib/color';
import { addDays, dayToDate, getFormatDateStr } from '../../lib/days';
import { IS_FA, LIST_SEPARATOR, num, percentText, ratio, toLatinDigits, tr } from '../../lib/i18n';
import { dayLabel } from '../../lib/i18n/dates';
import { dirIcon, isRtl, rowFor, textAlignFor } from '../../lib/rtl';
import type { Theme } from '../../lib/timelineTheme';
import { NativeTextInput, Text, TextInput, uiFont } from '../../lib/typography';
import { CalendarPicker } from '../CalendarPicker';
import { Expand, PagePart, type ExpandHandle, type Place } from '../motion/Expand';
import { ChallengeActions, type ChallengeActionHandlers } from './ChallengeActions';
import { ChallengeCard, isRunning, isWaiting } from './ChallengeCard';
import { ChallengeDays } from './ChallengeDays';
import { computePace, dateOf, getDeadMessage, rosterDeadline } from './text';
import { useLogTaps } from './useLogTaps';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedInput = Animated.createAnimatedComponent(NativeTextInput);

const RING = 104, STROKE = 9, RADIUS = (RING - STROKE) / 2, AROUND = 2 * Math.PI * RADIUS;
const NEW_DEADLINES = [{ days: 7, label: tr('1 week') }, { days: 14, label: tr('2 weeks') }, { days: 30, label: tr('30 days') }];
const endOf = (day: string) => dayToDate(day).setHours(23, 59, 59, 999);
const nothing = () => {};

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
  const canReturn = canComeBack(c);
  const color = waiting || buried ? theme.textSub : c.color;
  // One that moved to another list meanwhile has no card to go back into.
  const [opened] = useState(c.deadState);
  const close = () => { Keyboard.dismiss(); if (c.deadState === opened) page.current?.close(); else page.current?.leave(); };
  const rtl = isRtl(c.title);
  const once = c.target === 1;

  const [menu, setMenu] = useState(false);
  const [amount, setAmount] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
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
  const scroll = useRef<any>(null);
  const daysY = useRef(0);
  const focusNote = useCallback((focused: boolean) => {
    setWriting(focused);
    if (focused) setTimeout(() => scroll.current?.scrollTo?.({ y: daysY.current, animated: true }), 80);
  }, []);

  const openAmount = useCallback(() => setAmount(''), []);
  const { count, minus, plus } = useLogTaps({ current: c.current, target: c.target, onProgress, onHold: openAmount });
  const { target } = c;
  const ringProps = useAnimatedProps(() => ({ strokeDashoffset: AROUND * (1 - Math.min(1, Math.max(0, count.value / target))) }) as any, [target]);
  const pctProps = useAnimatedProps(() => { const text = percentText(Math.round((count.value / target) * 100)); return { text, defaultValue: text } as any; }, [target]);
  const countProps = useAnimatedProps(() => { const text = num(Math.round(count.value)); return { text, defaultValue: text } as any; });

  const card = { backgroundColor: theme.surface, borderRadius: 18, borderWidth: 1, borderColor: theme.border, padding: 20, marginBottom: 12 };
  const pace = computePace(c, theme);
  const linked = (c.links ?? []).map(l => habits.find(h => h.id === l.habitId)?.title).filter((x): x is string => !!x);
  const milestones = c.milestones ?? [];
  const n = parseInt(amount ?? '', 10) || 0;
  const logAmount = (sign: 1 | -1) => { if (!n) return; Keyboard.dismiss(); setAmount(null); onProgress(sign * n, 'bulk'); };

  const fact = (icon: React.ComponentProps<typeof Feather>['name'], name: string, value: string, onPress: ((c: Challenge) => void) | undefined, last: boolean) => (
    <TouchableOpacity key={name} disabled={!running || !onPress} onPress={() => onPress?.(c)} activeOpacity={0.7} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, borderBottomWidth: last ? 0 : 1, borderBottomColor: theme.border }}>
      <Feather name={icon} size={15} color={theme.textSub} />
      <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '600' }}>{name}</Text>
      <Text numberOfLines={1} style={{ flex: 1, color: theme.textMain, fontSize: 14, fontWeight: '600', textAlign: 'right' }}>{value}</Text>
      {running && onPress ? <Feather name={dirIcon('chevron-right')} size={15} color={theme.textSub} /> : null}
    </TouchableOpacity>
  );
  const facts = [
    c.reward?.trim() ? { icon: 'gift' as const, name: tr('Reward'), value: c.reward, act: actions.onEdit } : null,
    c.punishment?.trim() ? { icon: 'alert-triangle' as const, name: tr('Punishment'), value: c.punishment, act: actions.onEdit } : null,
    linked.length ? { icon: 'link-2' as const, name: tr('Habit'), value: linked.join(LIST_SEPARATOR), act: actions.onLinkHabits } : null,
  ].filter(x => x !== null);

  const big = { height: 52, borderRadius: 14, alignItems: 'center' as const, justifyContent: 'center' as const, flexDirection: 'row' as const, gap: 9 };
  const side = { ...big, width: 54, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface };
  const chip = (label: string, on: boolean, onPress: () => void) => (
    <TouchableOpacity key={label} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onPress(); }} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={{ paddingHorizontal: 13, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: on ? theme.textMain : theme.border, backgroundColor: on ? theme.textMain : 'transparent' }}>
      <Text style={{ color: on ? theme.bg : theme.textSub, fontSize: 12, fontWeight: '700' }}>{label}</Text>
    </TouchableOpacity>
  );

  const bar = running ? (amount === null ? (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {once ? null : (
        <TouchableOpacity onPress={minus} disabled={c.current === 0} accessibilityRole="button" accessibilityLabel={tr('SUBTRACT')} style={[side, { opacity: c.current === 0 ? 0.4 : 1 }]}>
          <Feather name="minus" size={19} color={theme.textMain} />
        </TouchableOpacity>
      )}
      <GestureDetector gesture={plus}>
        <View accessibilityRole="button" accessibilityLabel={once ? tr('Done it') : tr('LOG ONE')} style={[big, { flex: 1, backgroundColor: c.color }]}>
          <Feather name={once ? 'check' : 'plus'} size={19} color={inkOn(c.color)} />
          <Text style={{ color: inkOn(c.color), fontSize: 15, fontWeight: '800' }}>{once ? tr('Done it') : tr('LOG ONE')}</Text>
        </View>
      </GestureDetector>
      {once ? null : (
        <TouchableOpacity onPress={openAmount} accessibilityRole="button" accessibilityLabel={tr('LOG CUSTOM AMOUNT')} style={side}>
          <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: '700' }}>{num('123')}</Text>
        </TouchableOpacity>
      )}
    </View>
  ) : (
    <Animated.View entering={FadeIn.duration(140)} style={{ flexDirection: 'row', gap: 10 }}>
      <TouchableOpacity onPress={() => { Keyboard.dismiss(); setAmount(null); }} accessibilityRole="button" accessibilityLabel={tr('Cancel')} style={side}><Feather name="x" size={19} color={theme.textMain} /></TouchableOpacity>
      <TextInput
        autoFocus value={num(amount)} onChangeText={v => setAmount(toLatinDigits(v).replace(/[^0-9]/g, '').slice(0, 5))} keyboardType="numeric" onSubmitEditing={() => logAmount(1)}
        placeholder={tr('How many?')} placeholderTextColor={theme.textSub}
        style={{ flex: 1, minWidth: 0, height: 52, borderRadius: 14, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface, color: theme.textMain, fontSize: 17, fontWeight: '700', textAlign: 'center' }}
      />
      <TouchableOpacity onPress={() => logAmount(-1)} disabled={!n || !c.current} accessibilityRole="button" accessibilityLabel={tr('SUBTRACT')} style={[side, { opacity: n && c.current ? 1 : 0.4 }]}><Feather name="minus" size={19} color={theme.textMain} /></TouchableOpacity>
      <TouchableOpacity onPress={() => logAmount(1)} disabled={!n} accessibilityRole="button" accessibilityLabel={tr('ADD')} style={[side, { width: 84, borderWidth: 0, backgroundColor: c.color, opacity: n ? 1 : 0.4 }]}><Feather name="plus" size={19} color={inkOn(c.color)} /></TouchableOpacity>
    </Animated.View>
  )) : waiting || canReturn ? (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {waiting ? (
        <TouchableOpacity onPress={() => onBury(c)} accessibilityRole="button" style={[big, { flex: 1, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface }]}>
          <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: '700' }}>{tr('Bury it')}</Text>
        </TouchableOpacity>
      ) : null}
      {canReturn ? (
        <TouchableOpacity onPress={() => onBringBack(c.id, endOf(until))} accessibilityRole="button" style={[big, { flex: 1, backgroundColor: theme.textMain }]}>
          <Text style={{ color: theme.bg, fontSize: 14, fontWeight: '800' }}>{tr('Bring it back')}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  ) : null;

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
        <SafeAreaView style={{ flex: 1 }} edges={['top']}>
          <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, height: 56 }}>
            <TouchableOpacity onPress={close} hitSlop={15} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Feather name={dirIcon('chevron-left')} size={22} color={theme.textMain} />
              <Text style={{ color: theme.textSub, fontSize: 14, fontWeight: '700' }}>{tr('Challenges')}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setMenu(true)} hitSlop={12} accessibilityRole="button" accessibilityLabel={tr('More')} style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>
              <Feather name="more-horizontal" size={22} color={theme.textMain} />
            </TouchableOpacity>
          </View>

          <ScrollView ref={scroll} style={{ flex: 1 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 24 + keyboard }}>
            <View style={card}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
                <View style={{ width: RING, height: RING, alignItems: 'center', justifyContent: 'center' }}>
                  <Svg width={RING} height={RING} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
                    <Circle cx={RING / 2} cy={RING / 2} r={RADIUS} stroke={theme.border} strokeWidth={STROKE} fill="none" />
                    <AnimatedCircle cx={RING / 2} cy={RING / 2} r={RADIUS} stroke={color} strokeWidth={STROKE} fill="none" strokeDasharray={`${AROUND}`} strokeLinecap={c.current ? 'round' : 'butt'} animatedProps={ringProps} />
                  </Svg>
                  <AnimatedInput editable={false} pointerEvents="none" underlineColorAndroid="transparent" animatedProps={pctProps} style={{ ...uiFont, color: theme.textMain, fontSize: 24, fontWeight: '800', letterSpacing: -0.8, padding: 0, minWidth: 64, textAlign: 'center' }} />
                  <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
                    <AnimatedInput editable={false} pointerEvents="none" underlineColorAndroid="transparent" animatedProps={countProps} style={{ ...uiFont, color: theme.textSub, fontSize: 11, fontWeight: '600', padding: 0, textAlign: 'center' }} />
                    <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '600' }}>{IS_FA ? ` از ${num(c.target)}` : ` / ${c.target}`}</Text>
                  </View>
                </View>
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={3} style={{ color: theme.textMain, fontSize: 20, fontWeight: '800', letterSpacing: -0.4, lineHeight: 28, textAlign: textAlignFor(rtl), writingDirection: rtl ? 'rtl' : 'ltr' }}>{c.title}</Text>
                  <View style={{ height: 3, width: 28, borderRadius: 2, backgroundColor: color, marginTop: 8, marginBottom: 9, alignSelf: rtl === IS_FA ? 'flex-start' : 'flex-end' }} />
                  <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '600' }}>
                    {c.deadState === 'achieved' && c.achievedAt ? tr('Reached on {date}', { date: dateOf(c.achievedAt, calSystem) })
                      : c.deadState === 'buried' && c.buriedAt ? tr('Here since {date}', { date: dateOf(c.buriedAt, calSystem) })
                        : waiting && c.deadlineTs ? tr('Its deadline was {date}', { date: dateOf(c.deadlineTs, calSystem) })
                          : rosterDeadline(c, calSystem)}
                  </Text>
                  {running ? <Text style={{ color: pace.color === theme.success ? theme.textSub : pace.color, fontSize: 13, fontWeight: '500', lineHeight: 20, marginTop: 2 }}>{pace.text}</Text> : null}
                </View>
              </View>
              {c.description?.trim() ? (
                <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: '500', lineHeight: 23, marginTop: 18, textAlign: textAlignFor(isRtl(c.description)), writingDirection: isRtl(c.description) ? 'rtl' : 'ltr' }}>{c.description}</Text>
              ) : null}
            </View>

            {waiting || buried ? (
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
            ) : null}

            {milestones.length ? (
              <View style={[card, { paddingBottom: 10 }]}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 6 }}>
                  <Text style={{ color: theme.textMain, fontSize: 15, fontWeight: '800' }}>{tr('Milestones')}</Text>
                  <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600' }}>{ratio(milestones.filter(m => m.completed).length, milestones.length)}</Text>
                </View>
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

            {facts.length ? (
              <View style={[card, { paddingVertical: 5 }]}>
                {facts.map((f, i) => fact(f.icon, f.name, f.value, f.act, i === facts.length - 1))}
              </View>
            ) : null}

            <View style={card} onLayout={e => { daysY.current = e.nativeEvent.layout.y; }}>
              <ChallengeDays logDates={c.logDates} ledger={c.ledger} noteEntries={c.noteEntries} color={color} theme={theme} calSystem={calSystem} writable={c.deadState !== 'buried'} onAddNote={onAddNote} onEditNote={onEditNote} onRemoveNote={onRemoveNote} onFocusNote={focusNote} />
            </View>
          </ScrollView>

          {bar && !writing ? (
            <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: amount !== null && keyboard ? keyboard + 12 : Math.max(bottom, 12) + 4, borderTopWidth: 1, borderTopColor: theme.border, backgroundColor: theme.bg }}>
              {bar}
            </View>
          ) : null}
        </SafeAreaView>
        </PagePart>
        </Expand>
        <ChallengeActions challenge={menu ? c : null} theme={theme} bottom={bottom} onClose={() => setMenu(false)} {...actions} />
      </GestureHandlerRootView>
    </Modal>
  );
}
