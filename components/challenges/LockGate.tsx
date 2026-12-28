/**
 * What stands in front of the Challenges tab until it is earned: on day 2 a countdown
 * (ChallengeTeaser), from day 3 the four conditions (LockGate) and the ceremony that opens it.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Modal, ScrollView, StatusBar, StyleSheet, TouchableOpacity, View } from 'react-native';
import Reanimated, { cancelAnimation, Easing as ReEasing, FadeIn, interpolate, runOnJS, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { calculateGlobalStrength } from '../../lib/habitScore';
import { IS_FA, num, ratio, tr } from '../../lib/i18n';
import { hexToRgba, type Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import { FEATURE_IDS, useIsUnlocked } from '../../lib/unlocks';
import { useToday } from '../../lib/useMinute';
import { useAppStore } from '../../store/useAppStore';
import { CompletionBurst } from './Ceremonies';
import { VaultGate } from './VaultGate';

// Drawn on the UI thread, so a busy JS thread can't hold the ring back.
const ReanimatedCircle = Reanimated.createAnimatedComponent(Circle);

// ── LOCK THRESHOLDS ──────────────────────────────────────────────────────
// Top-level constants so they're shared between the gate's "is unlocked"
// check and the LockScreen's progress bars — single source of truth.
// Tweak these if the unlock pace needs adjusting; nothing else changes.
const LOCK_FOCUS_HOURS = 6;
const LOCK_TASKS = 10;
const LOCK_HABIT_SCORE = 30;
const LOCK_PROMISES_KEPT = 1;
// Sovereign easter egg — extra needed PAST each requirement to awaken the hidden theme
// (~double the unlock bar). Strength uses peak-ever so an off day can't melt the progress.
const OVER_FOCUS = 4;     // 6 → 10 hrs
const OVER_TASKS = 10;    // 10 → 20
const OVER_HABIT = 20;    // 30 → 50 (peak strength)
const OVER_PROMISE = 2;   // 1 → 3
const SOVEREIGN_ACCENT = '#A855F7';
const SOVEREIGN_ACCENT_SOFT = '#C9A8FF';
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

// Earned action — filled & lifted when all four conditions are met, ghosted
// while locked, and confirmed (green, "UNLOCKED") the moment it's tapped.
const EarnedButton = ({ theme, allMet, unlocked, onPress }: { theme: Theme; allMet: boolean; unlocked: boolean; onPress: () => void }) => {
  const scale = useRef(new Animated.Value(1)).current;
  const press = (to: number) => Animated.spring(scale, { toValue: to, friction: 6, tension: 220, useNativeDriver: true }).start();
  const lifted = allMet || unlocked;
  const bg = unlocked ? '#10B981' : allMet ? theme.textMain : 'transparent';
  const fg = unlocked ? '#FFFFFF' : allMet ? theme.bg : theme.textSub;
  const icon = unlocked ? 'check' : allMet ? 'unlock' : 'lock';
  return (
    <Animated.View style={{
      marginTop: 30, alignSelf: 'stretch', transform: [{ scale }],
      shadowColor: lifted ? bg : 'transparent', shadowOpacity: lifted ? 0.35 : 0,
      shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: lifted ? 5 : 0,
    }}>
      <TouchableOpacity
        disabled={!allMet || unlocked} activeOpacity={0.9} onPress={onPress}
        onPressIn={() => { if (allMet && !unlocked) press(0.96); }} onPressOut={() => press(1)}
        style={{
          flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9,
          paddingVertical: 17, borderRadius: 14, backgroundColor: bg,
          borderWidth: lifted ? 0 : 1.5, borderColor: theme.border,
        }}
      >
        <Feather name={icon} size={15} color={fg} />
        <Text style={{ fontSize: 13, fontWeight: '900', letterSpacing: 3, color: fg }}>{unlocked ? tr('UNLOCKED') : tr('UNLOCK')}</Text>
      </TouchableOpacity>
    </Animated.View>
  );
};

// LockScreen — the day-3 "Earn access" gate, reskinned to the Ring treatment:
// one aggregate focal (n/4) over per-condition rows, each with a progress bar
// and (while its feature is still locked) a hint on how to unlock it. On mount
// the ring arc and rows fill in a staggered sweep; tapping the earned button
// hands off to a full-screen unlock ceremony, which opens the gate when done.

// Full-screen unlock ceremony — the "Fuse". A spark races around the ring,
// drawing it to full, then a soft green pop + the earned statement, and the
// gate opens. The ring draw + orbiting spark run on reanimated's UI thread
// (the same ReanimatedCircle / useAnimatedProps path the challenge-detail ring
// uses) so the sweep stays smooth even while the gate flip is prepared. The
// backdrop holds on theme.bg and only the content fades at the end — since the
// unlocked tab shares theme.bg, that hand-off reads as one continuous surface.
// No flash. Self-timed (~3.3s); plays once.
const UnlockCeremony = ({ theme, onDone }: { theme: Theme; onDone: () => void }) => {
  const GREEN = '#10B981';
  const size = 124, stroke = 7, r = (size - stroke) / 2, circ = 2 * Math.PI * r;
  const backdrop = useSharedValue(0);   // screen fade-in (held up)
  const sealIn = useSharedValue(0);     // ring entrance
  const fuse = useSharedValue(0);       // 0→1 ring draw + spark orbit
  const pop = useSharedValue(0);        // soft green shockwave on ignite
  const pulse = useSharedValue(0);      // ring pulse on ignite
  const reveal = useSharedValue(0);     // statement
  const content = useSharedValue(1);    // whole-group fade-out at the end
  const [burst, setBurst] = useState(false);

  // Fired (on the JS thread) the instant the fuse closes the loop.
  const ignite = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setBurst(true);
    pop.value = withTiming(1, { duration: 620, easing: ReEasing.out(ReEasing.cubic) });
    pulse.value = withSequence(withSpring(1, { damping: 5, stiffness: 240 }), withSpring(0, { damping: 10, stiffness: 150 }));
    reveal.value = withDelay(140, withTiming(1, { duration: 600, easing: ReEasing.out(ReEasing.cubic) }));
  };

  useEffect(() => {
    backdrop.value = withTiming(1, { duration: 450, easing: ReEasing.out(ReEasing.cubic) });
    sealIn.value = withDelay(150, withSpring(1, { damping: 13, stiffness: 130 }));
    fuse.value = withDelay(450, withTiming(1, { duration: 1450, easing: ReEasing.inOut(ReEasing.cubic) }, (finished) => {
      'worklet';
      if (finished) runOnJS(ignite)();
    }));
    const tickA = setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}), 950);
    const tickB = setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}), 1450);
    // Hold long enough to actually read all three lines (ACCESS EARNED ·
    // Challenges. · earned, not given.) before the content fades and the gate
    // opens. The text lands ~2.6s in, so end ~5s ≈ 2.4s of comfortable reading.
    const end = setTimeout(() => {
      content.value = withTiming(0, { duration: 600, easing: ReEasing.in(ReEasing.cubic) }, (finished) => {
        'worklet';
        if (finished) runOnJS(onDone)();
      });
    }, 5000);
    return () => {
      clearTimeout(tickA); clearTimeout(tickB); clearTimeout(end);
      cancelAnimation(backdrop); cancelAnimation(sealIn); cancelAnimation(fuse);
      cancelAnimation(pop); cancelAnimation(pulse); cancelAnimation(reveal); cancelAnimation(content);
    };
  }, []);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: backdrop.value }));
  const contentStyle = useAnimatedStyle(() => ({ opacity: content.value }));
  const ringBoxStyle = useAnimatedStyle(() => ({ opacity: sealIn.value, transform: [{ scale: interpolate(sealIn.value, [0, 1], [0.6, 1]) + pulse.value * 0.07 }] }));
  const popStyle = useAnimatedStyle(() => ({ opacity: interpolate(pop.value, [0, 0.1, 1], [0, 0.5, 0]), transform: [{ scale: interpolate(pop.value, [0, 1], [1, 2.5]) }] }));
  const ringProps = useAnimatedProps(() => ({ strokeDashoffset: circ * (1 - fuse.value) } as any));
  const sparkContainerStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${fuse.value * 360}deg` }] }));
  const sparkStyle = useAnimatedStyle(() => ({ opacity: interpolate(fuse.value, [0, 0.05, 0.95, 1], [0, 1, 1, 0]) }));
  const revealStyle = useAnimatedStyle(() => ({ opacity: reveal.value, transform: [{ translateY: interpolate(reveal.value, [0, 1], [14, 0]) }] }));

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={() => {}}>
      <Reanimated.View style={[{ flex: 1, backgroundColor: theme.bg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40 }, backdropStyle]}>
        <Reanimated.View style={[{ alignItems: 'center' }, contentStyle]}>
          <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', marginBottom: 46 }}>
            <Reanimated.View pointerEvents="none" style={[{ position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 3, borderColor: GREEN }, popStyle]} />
            <Reanimated.View style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, ringBoxStyle]}>
              <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
                <Circle cx={size / 2} cy={size / 2} r={r} stroke={hexToRgba(theme.textMain, 0.12)} strokeWidth={stroke} fill="none" />
                <ReanimatedCircle cx={size / 2} cy={size / 2} r={r} stroke={GREEN} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${circ}`} animatedProps={ringProps} />
              </Svg>
              <Reanimated.View style={[{ position: 'absolute', width: 0, height: 0, top: size / 2, left: size / 2 }, sparkContainerStyle]}>
                <Reanimated.View style={[{ position: 'absolute', width: 13, height: 13, borderRadius: 7, backgroundColor: '#FFFFFF', top: -r - 6.5, left: -6.5, shadowColor: GREEN, shadowOpacity: 0.9, shadowRadius: 8 }, sparkStyle]} />
              </Reanimated.View>
            </Reanimated.View>
            <CompletionBurst color={GREEN} visible={burst} />
          </View>
          <Reanimated.View style={[{ alignItems: 'center' }, revealStyle]}>
            <Text style={{ fontSize: 10, fontWeight: '900', letterSpacing: 4, color: theme.textSub, marginBottom: 16 }}>{tr('ACCESS EARNED')}</Text>
            <Text style={{ fontSize: 44, fontWeight: '900', letterSpacing: -1.5, color: theme.textMain, textAlign: 'center' }}>{tr('Challenges.')}</Text>
            <Text style={{ fontSize: 13, fontWeight: '500', fontStyle: 'italic', color: theme.textSub, marginTop: 12, textAlign: 'center' }}>{tr('earned, not given.')}</Text>
          </Reanimated.View>
        </Reanimated.View>
      </Reanimated.View>
    </Modal>
  );
};

const LockScreen = ({ focusHrs, tasksDone, habitScore, habitPeak, promisesKept, deepWorkUnlocked, promiseUnlocked, strengthUnlocked, onUnlock, onAwaken, theme }: {
  focusHrs: number;
  tasksDone: number;
  habitScore: number;
  habitPeak: number;
  promisesKept: number;
  // Whether the FEATURE each condition measures is itself unlocked yet. A
  // condition whose feature is still locked can't be progressed — instead of
  // a dead 0/10 bar we show a hint on how to unlock that feature first. Tasks
  // are core, so that condition is never hidden.
  deepWorkUnlocked: boolean;
  promiseUnlocked: boolean;
  strengthUnlocked: boolean;
  onUnlock: () => void;
  /** The vault was held open: Overlock. Called at the snap, with the page's own look so the plates can keep it. */
  onAwaken: (look: { bg: string; dark: boolean }) => void;
  theme: Theme;
}) => {
  const isDark = theme.isDark;
  // Sovereign overreach gate (store): null until all four conditions are first met (4/4).
  // It snapshots tasks + promises at that moment so their overreach counts only the
  // additionals earned afterward — the quick-win metrics can't be banked toward the
  // easter egg. (Deep work + habit strength bank from the requirement; not gated here.)
  const overreachGate = useAppStore((s) => s.sovereignOverreachGate);
  const armSovereignOverreach = useAppStore((s) => s.armSovereignOverreach);
  const focusPct = Math.min(1, focusHrs / LOCK_FOCUS_HOURS);
  const tasksPct = Math.min(1, tasksDone / LOCK_TASKS);
  const habitPct = Math.min(1, habitScore / LOCK_HABIT_SCORE);
  const promisePct = Math.min(1, promisesKept / LOCK_PROMISES_KEPT);
  // Sovereign overreach fractions (0..1 toward the hidden target). MIXED model:
  //  • Deep work + Habit strength are slow burns — you can't fake 10 focus-hours or 50
  //    strength in a day — so they bank straight from the requirement line: the surplus
  //    you'd already built when you qualified is real proof, kept. (habitOver uses
  //    habitPeak, peak-ever, so a later dip can't melt it.)
  //  • Tasks + Promises are quick wins — easy to stockpile — so they DON'T bank: their
  //    overreach counts only the additionals earned after the gate armed at 4/4,
  //    measured from the snapshot taken then. 0 until armed.
  // All four are still forced to 0 while their feature is locked (in the conds rows below).
  const focusOver = clamp01((focusHrs - LOCK_FOCUS_HOURS) / OVER_FOCUS);
  const habitOver = clamp01((habitPeak - LOCK_HABIT_SCORE) / OVER_HABIT);
  const tasksOver = overreachGate ? clamp01((tasksDone - overreachGate.tasks) / OVER_TASKS) : 0;
  const promiseOver = overreachGate ? clamp01((promisesKept - overreachGate.promise) / OVER_PROMISE) : 0;
  // Per-condition hints, shown only while the underlying feature is locked.
  // Copy mirrors the real unlock thresholds: Deep Work + Promise both gate on
  // 4 active tasks (lib/unlockTriggers.ts); Strength on dayConqueredEver — a
  // fully conquered day (every scheduled habit done) with 3+ habits
  // (isDayConquered in lib/habitScore.ts).
  const focusHint = deepWorkUnlocked ? undefined : tr('This requires four active tasks to unlock.');
  const promiseHint = promiseUnlocked ? undefined : tr('This requires four active tasks to unlock.');
  const habitHint = strengthUnlocked ? undefined : tr('This requires completing every habit on a day with three or more to unlock.');

  // One row per condition — mirrors the original Bar's display + met logic. A
  // locked feature's condition can never count as met: its bar stays empty and
  // shows the hint, so the gate holds until the user unlocks that feature.
  const conds = [
    { key: 'focus',   label: tr('Deep work'),      pct: focusPct,   display: tr('{hours} / {total} hrs', { hours: Math.round(Math.min(focusHrs, LOCK_FOCUS_HOURS) * 10) / 10, total: LOCK_FOCUS_HOURS }),            met: !focusHint && focusPct >= 1,     over: focusHint ? 0 : focusOver,     locked: !!focusHint,   hint: focusHint },
    { key: 'tasks',   label: tr('Tasks done'),     pct: tasksPct,   display: ratio(Math.min(tasksDone, LOCK_TASKS), LOCK_TASKS, ' / '),                     met: tasksPct >= 1,                   over: tasksOver,                     locked: false,         hint: undefined as string | undefined },
    { key: 'habit',   label: tr('Habit strength'), pct: habitPct,   display: ratio(Math.min(habitScore, LOCK_HABIT_SCORE), LOCK_HABIT_SCORE, ' / '),         met: !habitHint && habitPct >= 1,     over: habitHint ? 0 : habitOver,     locked: !!habitHint,   hint: habitHint },
    { key: 'promise', label: tr('Promises kept'),  pct: promisePct, display: ratio(Math.min(promisesKept, LOCK_PROMISES_KEPT), LOCK_PROMISES_KEPT, ' / '),  met: !promiseHint && promisePct >= 1, over: promiseHint ? 0 : promiseOver, locked: !!promiseHint, hint: promiseHint },
  ];
  const metCount = conds.filter(c => c.met).length;
  const allMet = metCount === 4;
  const frac = metCount / 4;
  // Sovereign trigger — overreaching ALL FOUR conditions awakens the hidden theme. Deep
  // work + habit bank from the requirement; tasks + promises only accrue past the 4/4 gate
  // snapshot. It fires when the last one crosses and is permanent once set.
  const allOverreached = conds.every((c) => !c.locked && c.over >= 1);
  // Arm the overreach gate the first moment all four conditions are met — snapshotting
  // where tasks + promises sit so their overreach counts only the additionals from here
  // on. The store action is latched (idempotent), so re-running on later renders never
  // moves the baseline. allMet counts only unlocked+met conditions, so a still-locked
  // feature holds the gate shut. Lazily evaluated: arms the next time the locked screen
  // sees 4/4 — it can only ever under-count tasks/promises, never hand out free credit.
  useEffect(() => {
    if (!overreachGate && allMet) {
      armSovereignOverreach({ tasks: tasksDone, promise: promisesKept });
    }
  }, [overreachGate, allMet, tasksDone, promisesKept, armSovereignOverreach]);
  const size = 132, stroke = 6, r = (size - stroke) / 2, circ = 2 * Math.PI * r;

  // How full the ring and each bar are drawn, 0 to 1.
  const ringAnim = useRef(new Animated.Value(0)).current;
  const barAnims = useRef([0, 0, 0, 0].map(() => new Animated.Value(0))).current;
  const [displayCount, setDisplayCount] = useState(0);
  const [unlocked, setUnlocked] = useState(false);
  const [ceremony, setCeremony] = useState(false);

  // The first time, everything fills from empty, row after row. After that each moves
  // from where it was to where it is now, back as well as forward: an un-ticked task,
  // a promise taken back or a missed habit is seen leaving the bar.
  const filled = conds.map(c => (c.locked ? 0 : c.pct));
  const swept = useRef(false);
  useEffect(() => {
    const first = !swept.current;
    const to = (value: Animated.Value, toValue: number, duration: number, delay = 0) =>
      Animated.timing(value, { toValue, duration, delay, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    const move = Animated.parallel([
      to(ringAnim, frac, first ? 1000 : 700),
      ...barAnims.map((bar, i) => to(bar, filled[i], first ? 850 : 700, first ? 150 + i * 90 : 0)),
    ]);
    move.start(({ finished }) => { if (finished) swept.current = true; });
    return () => move.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `filled` is a new array each time; its values are what counts
  }, [frac, ...filled]);

  // The number in the middle counts along with the ring.
  useEffect(() => {
    const id = ringAnim.addListener(({ value }) => setDisplayCount(Math.round(value * 4)));
    return () => ringAnim.removeListener(id);
  }, [ringAnim]);

  // Tapping the earned button confirms it (the button morphs to "UNLOCKED"),
  // then hands off to the full-screen ceremony, which opens the gate when done.
  const handleUnlock = () => {
    if (!allMet || ceremony) return;
    setUnlocked(true);
    setCeremony(true);
  };

  // Overreaching all four turns the focal ring amethyst, matching the row checks, just before the
  // page folds shut into the vault.
  const ringColor = allOverreached ? SOVEREIGN_ACCENT : (allMet || unlocked ? '#10B981' : theme.textMain);

  return (
    <View style={{ flex: 1 }}>
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 32, paddingVertical: 48, flexGrow: 1, justifyContent: 'center' }} showsVerticalScrollIndicator={false}>
        <View style={{ alignItems: 'center' }}>
          <Text style={{ fontSize: 10, fontWeight: '900', letterSpacing: 3, color: theme.textSub, marginBottom: 6 }}>{tr('EARN ACCESS')}</Text>
          <Text style={{ fontSize: 13, color: theme.textSub, lineHeight: 20 }}>{tr('Four conditions, met at once.')}</Text>
          <View style={{ width: size, height: size, marginVertical: 28, alignItems: 'center', justifyContent: 'center' }}>
            <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
              <Circle cx={size / 2} cy={size / 2} r={r} stroke={hexToRgba(theme.textMain, 0.1)} strokeWidth={stroke} fill="none" />
              <AnimatedCircle
                cx={size / 2} cy={size / 2} r={r} stroke={ringColor} strokeWidth={stroke} fill="none" strokeLinecap="round"
                strokeDasharray={`${circ}`}
                strokeDashoffset={ringAnim.interpolate({ inputRange: [0, 1], outputRange: [circ, 0] })}
              />
            </Svg>
            <Text style={{ fontSize: 40, fontWeight: '900', color: theme.textMain, fontVariant: ['tabular-nums'] }}>{num(displayCount)}<Text style={{ fontSize: 18, fontWeight: '800', color: theme.textSub }}>{IS_FA ? ' از ۴' : ' / 4'}</Text></Text>
          </View>
          <View style={{ alignSelf: 'stretch', gap: 18 }}>
            {conds.map((c, i) => {
              const col = c.locked ? theme.textSub : c.met ? '#10B981' : theme.textMain;
              return (
                <View key={c.key} style={{ gap: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    {/* fixed-width icon column so labels align across met / overreached / locked */}
                    <View style={{ width: 16, alignItems: 'center' }}>
                      {c.locked
                        ? <Feather name="lock" size={12} color={theme.textSub} />
                        : allMet && c.over >= 1
                          ? <View style={{ width: 15, height: 15, borderRadius: 4.5, backgroundColor: SOVEREIGN_ACCENT, alignItems: 'center', justifyContent: 'center' }}><Feather name="check" size={10} color="#FFFFFF" /></View>
                          : c.met
                            ? <Feather name="check" size={13} color="#10B981" />
                            : <View style={{ width: 13, height: 13, borderRadius: 7, borderWidth: 1.5, borderColor: theme.textSub }} />}
                    </View>
                    <Text style={{ flex: 1, fontSize: 13, fontWeight: '700', color: c.met ? theme.textMain : theme.textSub }}>{c.label}</Text>
                    {/* count stays capped at the requirement — the overshoot is never shown */}
                    <Text style={{ fontSize: 12, fontWeight: '700', color: c.met ? '#10B981' : theme.textSub, fontVariant: ['tabular-nums'] }}>{c.locked ? tr('Locked') : c.display}</Text>
                  </View>
                  {/* hairline + amethyst overreach (Sovereign hint): only AFTER all four are met, push one past its requirement */}
                  <View style={{ height: 8, justifyContent: 'center' }}>
                    {!c.locked && allMet && c.over > 0 && <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${c.over * 100}%`, backgroundColor: hexToRgba(SOVEREIGN_ACCENT, 0.18), borderRadius: 4 }} />}
                    <View style={{ height: 2, backgroundColor: hexToRgba(theme.textMain, isDark ? 0.1 : 0.08), overflow: 'hidden' }}>
                      {!c.locked && <Animated.View style={{ height: '100%', width: barAnims[i].interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }), backgroundColor: col }} />}
                      {!c.locked && allMet && c.over > 0 && <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${c.over * 100}%`, backgroundColor: SOVEREIGN_ACCENT }} />}
                    </View>
                    {!c.locked && allMet && c.over > 0 && c.over < 1 && <View style={{ position: 'absolute', left: `${c.over * 100}%`, top: '50%', width: 4, height: 4, borderRadius: 2, marginLeft: -2, marginTop: -2, backgroundColor: SOVEREIGN_ACCENT_SOFT }} />}
                  </View>
                  {c.locked && c.hint ? <Text style={{ fontSize: 11, color: theme.textSub, marginTop: 2, lineHeight: 16, opacity: 0.85 }}>{c.hint}</Text> : null}
                </View>
              );
            })}
          </View>
          <EarnedButton theme={theme} allMet={allMet} unlocked={unlocked} onPress={handleUnlock} />
        </View>
      </ScrollView>
      {ceremony ? <UnlockCeremony theme={theme} onDone={onUnlock} /> : null}
    </SafeAreaView>
      {/* Overreached all four: the page folds shut into the vault. Hold it and it opens into Overlock. */}
      {allOverreached ? (
        <Reanimated.View style={StyleSheet.absoluteFill} entering={FadeIn.duration(500)}>
          <VaultGate bg={theme.bg} dark={theme.isDark} onSnap={() => onAwaken({ bg: theme.bg, dark: theme.isDark })} />
        </Reanimated.View>
      ) : null}
    </View>
  );
};

// Wrapper that owns the metric computation. Mounted only when the tab
// is locked — once unlocked, this component (and all its expensive
// reductions over tasks/habits/sessions) never instantiates. Cuts the
// "challenges tab takes a while to open" cost for unlocked users.
export const LockGate = ({ onUnlock, onAwaken, theme }: { onUnlock: () => void; onAwaken: (look: { bg: string; dark: boolean }) => void; theme: Theme }) => {
  const deepWorkSessions = useAppStore(s => s.deepWorkSessions);
  const promiseStats = useAppStore(s => s.promiseStats);
  const allHabits = useAppStore(s => s.habits);
  // Each condition measures a feature that may itself still be locked. We pass
  // these down so the LockScreen can hint at how to unlock the feature instead
  // of showing a condition the user has no way to make progress on yet.
  const deepWorkUnlocked = useIsUnlocked(FEATURE_IDS.DEEP_WORK);
  const promiseUnlocked = useIsUnlocked(FEATURE_IDS.PROMISE);
  const strengthUnlocked = useIsUnlocked(FEATURE_IDS.STRENGTH_SCORE);

  const focusHrs = useMemo(
    () => deepWorkSessions.reduce((acc, s) => acc + (s.durationMs || 0), 0) / 3_600_000,
    [deepWorkSessions]
  );
  // Sticky lifetime completed-task count from the store — NOT a filter over the
  // live list, so deleting/sweeping a done task no longer reverts this gate's
  // progress; only un-checking a task lowers it. (Was: tasks.filter(...).length.)
  const tasksDone = useAppStore(s => s.tasksCompletedCount ?? 0);
  // Strength also drops by itself, on a day a habit was missed: follow the date too.
  const today = useToday();
  const habitScore = useMemo(() => calculateGlobalStrength(allHabits, today), [allHabits, today]);
  const promisesKept = promiseStats.keptTotal;
  // Peak-ever strength for the Sovereign overreach — bump the stored peak from the current
  // value, and pass the higher of the two down (so a later dip can't lower the over-fraction).
  const peakStored = useAppStore((s) => s.peakHabitStrength ?? 0);
  const notePeakStrength = useAppStore((s) => s.notePeakStrength);
  useEffect(() => { notePeakStrength(habitScore); }, [habitScore, notePeakStrength]);
  const habitPeak = Math.max(peakStored, habitScore);

  return (
    <LockScreen
      focusHrs={focusHrs}
      tasksDone={tasksDone}
      habitScore={habitScore}
      habitPeak={habitPeak}
      promisesKept={promisesKept}
      deepWorkUnlocked={deepWorkUnlocked}
      promiseUnlocked={promiseUnlocked}
      strengthUnlocked={strengthUnlocked}
      onUnlock={onUnlock}
      onAwaken={onAwaken}
      theme={theme}
    />
  );
};

// ── DAY-2 TEASER ────────────────────────────────────────────────────────────
// The ONE sanctioned exception to "locked UI is completely absent": on day 2 the
// Challenges tab appears as a visible-but-locked teaser — a shimmering line (the
// "Line" motif) over a quiet countdown to the day-3 reveal. Calm + typographic,
// not gamified, no terminal chrome (per the Challenges redesign's locked
// aesthetic). The countdown is cosmetic — the real reveal is driven by the
// CHALLENGES_TAB trigger at daysSinceInstall>=3 (lib/unlockTriggers.ts). First
// pass on copy/visual — expect a taste tune.
// Day-2 teaser, pared down to ONE thing: a bare 24h countdown ticking down to
// the reveal. No title, no shimmer, no copy — just the timer. (revealAt =
// first-seen + 24h, stamped in app/_layout; null only in the beat before that.)
export const ChallengeTeaser = ({ theme, revealAt, onReveal }: { theme: Theme; revealAt: number | null; onReveal?: () => void }) => {
  const [now, setNow] = useState(() => Date.now());
  const firedRef = useRef(false);
  useEffect(() => {
    const t = setInterval(() => {
      const n = Date.now();
      setNow(n);
      // The instant we cross the boundary, tell the parent to reveal — so the
      // countdown transitions live instead of freezing at 00:00:00.
      if (revealAt != null && n >= revealAt && !firedRef.current) {
        firedRef.current = true;
        onReveal?.();
      }
    }, 1000);
    return () => clearInterval(t);
  }, [revealAt, onReveal]);
  const msLeft = revealAt != null ? Math.max(0, revealAt - now) : null;
  const pad = (n: number) => String(n).padStart(2, '0');
  const text = msLeft == null ? '--:--:--'
    : num(`${pad(Math.floor(msLeft / 3_600_000))}:${pad(Math.floor((msLeft % 3_600_000) / 60_000))}:${pad(Math.floor((msLeft % 60_000) / 1000))}`);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40 }}>
        <Text style={{ fontSize: 10, fontWeight: '900', letterSpacing: 4, color: theme.textSub, marginBottom: 18 }}>{tr('UNLOCKS IN')}</Text>
        <Text style={{ fontSize: 52, fontWeight: '900', letterSpacing: 1, color: theme.textMain, fontVariant: ['tabular-nums'] }}>{text}</Text>
      </View>
    </SafeAreaView>
  );
};
