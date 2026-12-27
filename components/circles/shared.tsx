/** What the cards and sheets of circles and their projects have in common. */
import React, { useEffect } from 'react';
import { ActivityIndicator, TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { circles } from '../../lib/circles';
import { dayOf, progressOf, shortStandings, type Circle, type Member } from '../../lib/circles/rules';
import { IS_FA, ratio, tr } from '../../lib/i18n';
import { MEMBER_COLORS } from '../../lib/palette';
import { inputAlignFor, inputIsRtl, persianSafeInputStyle } from '../../lib/rtl';
import { playSfx } from '../../lib/sounds';
import type { Theme } from '../../lib/timelineTheme';
import { Text, TextInput } from '../../lib/typography';
import { DrawnTick } from '../DrawnTick';
import { SheetPull } from '../motion/Sheet';
import { MemberFace } from './MemberFace';

/** A name inside a sentence keeps its own direction, and the sentence that of the language, whatever it starts with. */
export const isolate = (name: string) => `\u2068${name}\u2069`;
export const START = IS_FA ? '\u200F' : '\u200E';

export const colorOf = (circle: Circle, { id }: Member) => MEMBER_COLORS[Math.max(0, circle.members.findIndex((m) => m.id === id)) % MEMBER_COLORS.length];

export function dayText(circle: Circle, today: string): string {
  const { n, state } = dayOf(circle, today);
  if (state === 'soon') return tr('Starts tomorrow');
  return state === 'over' ? tr('{days} days, finished', { days: circle.days }) : tr('Day {n} of {days}', { n, days: circle.days });
}

export function Bar({ done, total, color, theme }: { done: number; total: number; color?: string; theme: Theme }) {
  const to = total > 0 ? done / total : 0;
  const share = useSharedValue(to);
  useEffect(() => { share.value = withTiming(to, { duration: 260 }); }, [to, share]);
  const bar = useAnimatedStyle(() => ({ width: `${share.value * 100}%` }));
  return (
    <View style={{ height: 3, borderRadius: 2, backgroundColor: theme.border, overflow: 'hidden' }}>
      <Animated.View style={[{ height: 3, borderRadius: 2, backgroundColor: color ?? theme.textMain }, bar]} />
    </View>
  );
}

/** What all of them did together, out of all there is to do. */
export function Together({ circle, theme }: { circle: Circle; theme: Theme }) {
  const { done, total } = progressOf(circle);
  return (
    <View>
      <Bar done={done} total={total} theme={theme} />
      <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', marginTop: 8 }}>{tr('{done} of {total} check-ins', { done, total })}</Text>
    </View>
  );
}

/** A bar for each person, furthest first. Past `limit` only the first ones and whoever looks. */
export function Standings({ circle, me, today, theme, ground, limit = Infinity }: { circle: Circle; me: string; today: string; theme: Theme; ground: string; limit?: number }) {
  const shown = shortStandings(circle, me, limit);
  const more = circle.members.length - shown.length;
  const open = dayOf(circle, today).state === 'running';
  return (
    <View style={{ gap: 14 }}>
      {shown.map(({ member, done }) => (
        <View key={member.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <MemberFace member={member} color={colorOf(circle, member)} done={!!member.checks[today]} open={open} size={28} theme={theme} ground={ground} />
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, marginBottom: 7 }}>
              <Text numberOfLines={1} style={{ flex: 1, color: theme.textMain, fontSize: 13, fontWeight: member.id === me ? '800' : '600', textAlign: 'left' }}>{member.id === me ? tr('You') : member.name}</Text>
              <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600' }}>{ratio(done, circle.days)}</Text>
            </View>
            <Bar done={done} total={circle.days} color={member.id === me ? undefined : theme.textSub} theme={theme} />
          </View>
        </View>
      ))}
      {more > 0 ? <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600' }}>{tr('and {count} more', { count: more })}</Text> : null}
    </View>
  );
}

/** The line at the foot of a sheet where something is written and sent. */
export function WriteBar({ value, onChange, onSend, placeholder, sendLabel, maxLength, editable = true, lead, above, bottom, theme }: { value: string; onChange: (text: string) => void; onSend: () => void; placeholder: string; sendLabel: string; maxLength: number; editable?: boolean; /** Before the field. */ lead?: React.ReactNode; /** Over the whole line. */ above?: React.ReactNode; bottom: number; theme: Theme }) {
  return (
    <SheetPull style={{ borderTopWidth: 1, borderTopColor: theme.border, paddingTop: 10, paddingBottom: bottom }}>
      {above}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20 }}>
        {lead}
        <TextInput
          value={value} onChangeText={onChange} onSubmitEditing={onSend} submitBehavior="submit" maxLength={maxLength} returnKeyType="send" editable={editable}
          placeholder={placeholder} placeholderTextColor={theme.textSub} accessibilityLabel={placeholder}
          style={[persianSafeInputStyle, { flex: 1, height: 44, backgroundColor: theme.surface, color: theme.textMain, borderWidth: 1, borderColor: theme.border, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 0, fontSize: 15, fontWeight: '500', textAlign: inputAlignFor(inputIsRtl(value)), writingDirection: inputIsRtl(value) ? 'rtl' : 'ltr' }]}
        />
        <TouchableOpacity onPress={onSend} disabled={!value.trim()} accessibilityRole="button" accessibilityLabel={sendLabel} style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.textMain, opacity: value.trim() ? 1 : 0.3 }}>
          <Feather name="arrow-up" size={19} color={theme.bg} />
        </TouchableOpacity>
      </View>
    </SheetPull>
  );
}

/** A question at the foot of a sheet, where the writing line was: always in sight. */
export function AskBar({ question, yes, onYes, onNo, busy = false, problem, bottom, theme }: { question: string; yes: string; onYes: () => void; onNo: () => void; busy?: boolean; problem?: string | null; bottom: number; theme: Theme }) {
  return (
    <SheetPull>
      <View style={{ paddingHorizontal: 24, paddingTop: 18, paddingBottom: bottom + 8, borderTopWidth: 1, borderTopColor: theme.border }}>
        <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: '600', lineHeight: 21, textAlign: 'left' }}>{question}</Text>
        {problem ? <Text accessibilityLiveRegion="polite" style={{ color: theme.danger, fontSize: 12.5, fontWeight: '700', marginTop: 8 }}>{problem}</Text> : null}
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 28, marginTop: 16 }}>
          <TouchableOpacity onPress={onNo} disabled={busy} hitSlop={12} accessibilityRole="button"><Text style={{ color: theme.textSub, fontSize: 14, fontWeight: '700' }}>{tr('Cancel')}</Text></TouchableOpacity>
          <TouchableOpacity onPress={onYes} disabled={busy} hitSlop={12} accessibilityRole="button" accessibilityState={{ busy }}>
            {busy ? <ActivityIndicator size={18} color={theme.danger} /> : <Text style={{ color: theme.danger, fontSize: 14, fontWeight: '800' }}>{yes}</Text>}
          </TouchableOpacity>
        </View>
      </View>
    </SheetPull>
  );
}

/** One tap for today, another takes it back. */
export function TodayButton({ circle, me, today, theme }: { circle: Circle; me: string; today: string; theme: Theme }) {
  const done = !!circle.members.find((m) => m.id === me)?.checks[today];
  const drawn = useSharedValue(done ? 1 : 0);
  useEffect(() => { drawn.value = withTiming(done ? 1 : 0, { duration: done ? 260 : 120 }); }, [done, drawn]);
  if (dayOf(circle, today).state !== 'running') return null;
  const press = () => {
    const on = circles.toggle(circle.id, today);
    if (on) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    playSfx(on ? 'complete' : 'undo');
  };
  return (
    <TouchableOpacity
      onPress={press} activeOpacity={0.8} accessibilityRole="checkbox" accessibilityState={{ checked: done }} accessibilityLabel={tr('I did my part today')}
      style={{ height: 46, borderRadius: 13, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: done ? theme.border : theme.textMain, backgroundColor: done ? 'transparent' : theme.textMain }}
    >
      {done ? <DrawnTick shape="check" size={17} color={theme.success} progress={drawn} /> : null}
      <Text style={{ color: done ? theme.textSub : theme.bg, fontSize: 14, fontWeight: '800' }}>{done ? tr('Done for today') : tr('I did my part today')}</Text>
    </TouchableOpacity>
  );
}
