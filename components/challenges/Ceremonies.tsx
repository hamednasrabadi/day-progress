/** The full-screen moments of the Challenges tab: the narrator, a win that is counted out, and the burst of the unlock. */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Dimensions, Easing, Modal, Pressable, StatusBar, StyleSheet, TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { IS_RTL, num, tr } from '../../lib/i18n';
import { isRtl } from '../../lib/rtl';
import type { Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import type { AchievementId, Challenge, NarratorTone } from '../../store/useAppStore';
import { ACHIEVEMENT_DEFS, type NarratorMoment } from './achievements';

const { width } = Dimensions.get('window');

const daysUntil = (ts?: number) => (ts ? Math.ceil((ts - Date.now()) / 86400000) : null);

const EXISTENTIAL_OVERRIDES = new Set<AchievementId>(['first_blood', 'initiation', 'recidivist', 'you_were_watched', 'cleared', 'the_long_game', 'ghost']);
const NARRATOR_CHAR_SPEED: Record<NarratorTone, number> = { cold: 12, existential: 42, clinical: 20 };
const NARRATOR_LINE_PAUSE: Record<NarratorTone, number> = { cold: 120, existential: 520, clinical: 240 };

export const CompletionBurst = ({ color, visible }: { color: string; visible: boolean }) => {
  const anims = useRef(Array.from({ length: 12 }, () => new Animated.Value(0))).current;
  useEffect(() => { if (!visible) return; Animated.parallel(anims.map((a, i) => Animated.sequence([Animated.delay(i * 25), Animated.spring(a, { toValue: 1, friction: 5, tension: 80, useNativeDriver: true })]))).start(); const t = setTimeout(() => Animated.parallel(anims.map(a => Animated.timing(a, { toValue: 0, duration: 400, useNativeDriver: true }))).start(), 1400); return () => clearTimeout(t); }, [visible]);
  if (!visible) return null;
  return (<View style={StyleSheet.absoluteFill} pointerEvents="none">{anims.map((anim, i) => { const angle = (i / 12) * Math.PI * 2; return <Animated.View key={i} style={{ position: 'absolute', top: '45%', left: '45%', width: 8, height: 8, borderRadius: 4, backgroundColor: color, opacity: anim, transform: [{ translateX: anim.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(angle) * 90] }) }, { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(angle) * 90] }) }, { scale: anim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1.6, 0.5] }) }] }} />; })}</View>);
};

// The narrator — typed, frame-driven (requestAnimationFrame). Characters are
// revealed from ELAPSED TIME, so the pace self-corrects instead of drifting and
// stuttering the way per-character setTimeout did. The typing lives in its own
// NarratorText component, so only the text repaints while it types — never the
// symbol or the dismiss button — which is what keeps it smooth. Still holds on
// punctuation (the delivery), monospace, no cursor, and runs faster than the
// original (it dragged). Reuses the tone constants the "reframed" build left.
const NARRATOR_LINE_STYLE = { fontSize: 15, lineHeight: 27, letterSpacing: 0.2, textAlign: 'center' as const, marginBottom: 7 };

const NarratorText = React.memo(function NarratorText({ lines, charMs, linePause, color, onDone }: { lines: string[]; charMs: number; linePause: number; color: string; onDone: () => void }) {
  const [done, setDone] = useState<string[]>([]);
  const [cur, setCur] = useState('');
  const linesKey = lines.join('|');

  useEffect(() => {
    let alive = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const add = (fn: () => void, ms: number) => { const t = setTimeout(() => { if (alive) fn(); }, ms); timers.push(t); };
    // The punctuation-pause curve — the soul of it: hold on the sentence's end.
    const pause = (ch: string) =>
      (ch === '.' || ch === '…') ? charMs * 5
      : (ch === '!' || ch === '?') ? charMs * 4
      : ch === ',' ? charMs * 3
      : ch === ' ' ? charMs * 1.3
      : charMs;
    const localDone: string[] = [];
    // ONE character per tick — a true typewriter, not a chunk-reveal. Smooth
    // despite being per-char because only THIS isolated component repaints; the
    // old lag came from re-rendering the whole ceremony on every letter.
    const typeLine = (li: number) => {
      if (!alive) return;
      if (li >= lines.length) { onDone(); return; }
      const line = lines[li];
      let ci = 0;
      const tick = () => {
        if (!alive) return;
        if (ci < line.length) { ci++; setCur(line.slice(0, ci)); add(tick, pause(line[ci - 1])); }
        else { localDone.push(line); setDone(localDone.slice()); setCur(''); add(() => typeLine(li + 1), linePause); }
      };
      tick();
    };
    setDone([]); setCur('');
    add(() => typeLine(0), 420); // a beat after the symbol settles
    return () => { alive = false; timers.forEach(clearTimeout); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linesKey, charMs, linePause]);

  return (
    <View style={{ width: '100%' }}>
      {done.map((line, i) => (<Text key={i} style={[NARRATOR_LINE_STYLE, { color }]}>{line}</Text>))}
      {cur.length > 0 && (<Text style={[NARRATOR_LINE_STYLE, { color }]}>{cur}</Text>)}
    </View>
  );
});

export const NarratorCeremony = ({ moment, theme, onDone }: { moment: NarratorMoment; theme: Theme; onDone: () => void }) => {
  const ach = moment.achievementId ? ACHIEVEMENT_DEFS.find(a => a.id === moment.achievementId) : null;
  const effectiveTone = (moment.achievementId && EXISTENTIAL_OVERRIDES.has(moment.achievementId)) ? 'existential' as NarratorTone : moment.tone;
  // Tone constants. One char per tick at 0.85× the original — a touch quicker
  // than the (laggy) original felt, still a deliberate per-character pace. Tune
  // this single SPEED number if it wants to be faster (lower) or slower (higher).
  const SPEED = 0.85;
  const charMs = NARRATOR_CHAR_SPEED[effectiveTone] * SPEED;
  const linePause = Math.max(200, NARRATOR_LINE_PAUSE[effectiveTone] * 0.7);
  const linesKey = moment.lines.join('|');

  const symAnim = useRef(new Animated.Value(0)).current;
  const btnAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    symAnim.setValue(0); btnAnim.setValue(0);
    Animated.timing(symAnim, { toValue: 1, duration: 600, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [linesKey, moment.achievementId]);

  const handleTypingDone = useCallback(() => {
    Animated.timing(btnAnim, { toValue: 1, duration: 600, delay: 300, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [btnAnim]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg, justifyContent: 'center', alignItems: 'center', padding: 44 }}>
      <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} />
      {ach && (
        <Animated.View style={{ marginBottom: 40, opacity: symAnim, transform: [{ scale: symAnim.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1] }) }], alignItems: 'center' }}>
          <Text style={{ fontSize: 50, color: theme.textMain, fontWeight: '400', textAlign: 'center' }}>{ach.sym}</Text>
          {!moment.firstTime && (<Text style={{ fontSize: 9, fontWeight: '900', letterSpacing: 3, color: theme.textSub, textAlign: 'center', marginTop: 14, opacity: 0.7 }}>{ach.name}</Text>)}
        </Animated.View>
      )}
      <NarratorText key={linesKey} lines={moment.lines} charMs={charMs} linePause={linePause} color={theme.textMain} onDone={handleTypingDone} />
      <Animated.View style={{ position: 'absolute', bottom: 60, opacity: btnAnim }}>
        <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onDone(); }} hitSlop={{ top: 20, bottom: 20, left: 40, right: 40 }}>
          <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '900', letterSpacing: 2.5 }}>{moment.dismissLabel}</Text>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
};

export const CompletionCeremony = ({ visible, challenge, theme, onDone, onAchievementQueue }: { visible: boolean; challenge: Challenge | null; theme: Theme; onDone: () => void; onAchievementQueue: (ids: AchievementId[]) => void; }) => {
  // A win is counted out mechanically, like the vault: one click per unit (at most twelve,
  // closer together as it goes), the number rises with the clicks, and the last click is the
  // heavy snap. Then the line, the title and a hold; a tap, or the hold running out, ends it.
  const [displayNum, setDisplayNum] = useState(0);
  const [snapped, setSnapped] = useState(false);
  const numScale = useRef(new Animated.Value(1)).current;
  const ofAnim = useRef(new Animated.Value(0)).current;
  const lineAnim = useRef(new Animated.Value(0)).current;
  const titleAnim = useRef(new Animated.Value(0)).current;
  const rewardAnim = useRef(new Animated.Value(0)).current;
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const alive = useRef(false);
  const closing = useRef(false);
  const isCenturion = challenge?.target === 100;
  const daysLeft = challenge?.deadlineTs ? daysUntil(challenge.deadlineTs) : null;

  const finish = () => { if (closing.current) return; closing.current = true; onDone(); };

  useEffect(() => {
    if (!visible || !challenge) return;
    alive.current = true; closing.current = false; setDisplayNum(0); setSnapped(false);
    numScale.setValue(1); ofAnim.setValue(0); lineAnim.setValue(0); titleAnim.setValue(0); rewardAnim.setValue(0);
    timers.current.forEach(clearTimeout); timers.current = [];
    const add = (fn: () => void, ms: number) => { const t = setTimeout(() => { if (alive.current) fn(); }, ms); timers.current.push(t); };
    const total = Math.max(1, challenge.current);
    const clicks = Math.min(12, Math.max(3, total));
    let at = 260; let gap = 170;
    for (let i = 1; i <= clicks; i++) {
      at += gap; gap = Math.max(70, gap - 8);
      add(() => {
        setDisplayNum(i === clicks ? total : Math.round((i / clicks) * total));
        numScale.setValue(1.07); Animated.timing(numScale, { toValue: 1, duration: 70, useNativeDriver: true }).start();
        if (i < 4) Haptics.selectionAsync(); else if (i < 9) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      }, at);
    }
    const snapAt = at + 150;
    add(() => {
      setSnapped(true); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      numScale.setValue(1.22); Animated.timing(numScale, { toValue: 1, duration: 130, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    }, snapAt);
    add(() => {
      Animated.timing(ofAnim, { toValue: 1, duration: 200, useNativeDriver: true }).start();
      Animated.timing(lineAnim, { toValue: 1, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      Animated.timing(titleAnim, { toValue: 1, duration: 260, delay: 120, useNativeDriver: true }).start();
      Animated.timing(rewardAnim, { toValue: 1, duration: 260, delay: 420, useNativeDriver: true }).start();
    }, snapAt + 90);
    const achIds: AchievementId[] = [];
    if (isCenturion) achIds.push('centurion');
    if (daysLeft !== null && daysLeft >= 7) achIds.push('early_finish');
    else if (daysLeft !== null && daysLeft >= 0 && daysLeft < 1) achIds.push('last_second');
    if (achIds.length > 0) add(() => onAchievementQueue(achIds), snapAt + 800);
    add(finish, snapAt + (challenge.reward ? 5000 : 2300));
    return () => { alive.current = false; timers.current.forEach(clearTimeout); };
  }, [visible, challenge?.id]);

  if (!visible || !challenge) return null;
  return (
    <Modal visible animationType="fade" transparent={false}>
      <Pressable
        onPress={() => { if (snapped) { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); finish(); } }}
        accessibilityRole="button" accessibilityLabel={tr('CONTINUE')}
        style={{ flex: 1, backgroundColor: theme.bg, justifyContent: 'center', alignItems: 'center', padding: 44 }}
      >
        <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} />
        <View style={{ alignItems: 'center', marginBottom: 32 }}>
          <Animated.Text style={{ fontSize: Math.min(90, width * 0.22), fontWeight: '900', color: challenge.color, letterSpacing: -4, transform: [{ scale: numScale }] }}>{num(displayNum)}</Animated.Text>
          <Animated.Text style={{ opacity: ofAnim, color: theme.textSub, fontSize: 12, fontWeight: '800', letterSpacing: 2, marginTop: 4 }}>{tr('OF {target} {unit}', { target: challenge.target, unit: challenge.unit.toUpperCase() })}</Animated.Text>
        </View>
        <Animated.View style={{ width: '100%', height: 2, backgroundColor: challenge.color, marginBottom: 32, transform: [{ scaleX: lineAnim }], transformOrigin: IS_RTL ? 'right' : 'left' }} />
        <Animated.View style={{ opacity: titleAnim, transform: [{ translateY: titleAnim.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] }}>
          <Text style={{ color: theme.textMain, fontSize: 20, letterSpacing: -0.4, textAlign: 'center', fontWeight: '700', paddingHorizontal: 16, writingDirection: isRtl(challenge.title) ? 'rtl' : 'ltr' }}>{challenge.title}</Text>
        </Animated.View>
        {challenge.reward ? (
          <Animated.View style={{ opacity: rewardAnim, marginTop: 24, padding: 16, borderWidth: 1, borderColor: theme.border, borderRadius: 8 }}>
            <Text style={{ color: theme.textSub, fontSize: 9, fontWeight: '900', letterSpacing: 2, marginBottom: 4, opacity: 0.7 }}>{tr('REWARD')}</Text>
            <Text style={{ color: theme.textMain, fontSize: 13, fontWeight: '700', opacity: 0.85 }}>{challenge.reward}</Text>
          </Animated.View>
        ) : null}
      </Pressable>
    </Modal>
  );
};
