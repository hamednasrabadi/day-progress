/** A circle from the inside: everyone's day, the invite, and the log with short messages in it. */
import React, { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, ScrollView, Share, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { circles } from '../../lib/circles';
import { circleProblem } from '../../lib/circles/problem';
import { MESSAGE_LENGTH, dayOf, linkFor, logOf, spellCode, type Circle, type LogEntry } from '../../lib/circles/rules';
import { addDays } from '../../lib/days';
import { IS_FA, LIST_SEPARATOR, tr } from '../../lib/i18n';
import { clockTime, dayLabel } from '../../lib/i18n/dates';
import { inputAlignFor, inputIsRtl, isRtl, persianSafeInputStyle } from '../../lib/rtl';
import type { Theme } from '../../lib/timelineTheme';
import { Text, TextInput } from '../../lib/typography';
import { useAppStore } from '../../store/useAppStore';
import { Avatar } from '../Avatar';
import { Sheet, SheetPull, SheetScroll, type SheetHandle } from '../motion/Sheet';
import { MemberFace } from './MemberFace';
import { TodayButton, Together, colorOf, dayText } from './shared';

/** A name inside a sentence keeps its own direction, and the sentence that of the language, whatever it starts with. */
const isolate = (name: string) => `\u2068${name}\u2069`;
const START = IS_FA ? '\u200F' : '\u200E';

function deedText({ kind, member, also }: LogEntry, me: string): string {
  if (also.length) return [member, ...also].map((m) => (m.id === me ? tr('You') : isolate(m.name))).join(LIST_SEPARATOR);
  const name = isolate(member.name);
  if (kind === 'started') return member.id === me ? tr('You started the circle') : tr('{name} started the circle', { name });
  if (kind === 'joined') return member.id === me ? tr('You joined') : tr('{name} joined', { name });
  return member.id === me ? tr('You did your part') : tr('{name} did their part', { name });
}

function LogRow({ entry, color, me, theme }: { entry: LogEntry; color: string; me: string; theme: Theme }) {
  const { kind, member, body = '', waiting } = entry;
  const small = { color: theme.textSub, fontSize: 11, fontWeight: '600' as const };
  const time = waiting
    ? <Feather name="clock" size={11} color={theme.textSub} accessibilityLabel={tr('Not sent yet')} />
    : <Text style={small}>{clockTime(new Date(entry.at), undefined, { hour: 'numeric', minute: '2-digit' })}</Text>;
  if (kind !== 'message') return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 }}>
      <View style={{ width: 26, alignItems: 'center' }}><Feather name={kind === 'check' ? 'check' : 'user-plus'} size={14} color={kind === 'check' ? theme.success : theme.textSub} /></View>
      <Text style={{ flex: 1, color: theme.textSub, fontSize: 13, fontWeight: '600', lineHeight: 19, textAlign: 'left' }}>{START + deedText(entry, me)}</Text>
      {time}
    </View>
  );
  return (
    <View style={{ flexDirection: 'row', gap: 10, paddingVertical: 8, opacity: waiting ? 0.6 : 1 }}>
      <Avatar name={member.name} color={color} size={26} theme={theme} />
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text numberOfLines={1} style={{ flex: 1, color: theme.textSub, fontSize: 12, fontWeight: '700', textAlign: 'left' }}>{member.id === me ? tr('You') : member.name}</Text>
          {time}
        </View>
        <Text style={{ color: theme.textMain, fontSize: 14.5, fontWeight: '500', lineHeight: 21, marginTop: 2, textAlign: 'left', writingDirection: isRtl(body) ? 'rtl' : 'ltr' }}>{body}</Text>
      </View>
    </View>
  );
}

export function CircleSheet({ circle, me, today, theme, onClose }: { circle: Circle; me: string; today: string; theme: Theme; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const calendar = useAppStore((s) => s.calendarType);
  const sheet = useRef<SheetHandle>(null);
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);
  const [asking, setAsking] = useState(false); // whether to leave
  const [leaving, setLeaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const log = useMemo(() => logOf(circle), [circle]);
  const owner = circle.ownerId === me;
  const bottom = Math.max(insets.bottom, 12);

  const copy = async () => {
    await Clipboard.setStringAsync(spellCode(circle.code));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  const share = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Share.share({ message: `${tr('Join my circle in Dawn: {title}', { title: circle.title })}\n${tr('Code: {code}', { code: spellCode(circle.code) })}\n${linkFor(circle.code)}` }).catch(() => {});
  };
  const send = () => { if (!message.trim()) return; Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); circles.say(circle.id, message); setMessage(''); };
  const leave = async () => {
    setLeaving(true);
    setProblem(null);
    try { await circles.leave(circle); } catch (error) { setProblem(circleProblem(error)); setLeaving(false); }
  };

  const heading = { color: theme.textSub, fontSize: 11, fontWeight: '800' as const };
  const dayName = (day: string) => (day === today ? tr('Today') : day === addDays(today, -1) ? tr('Yesterday') : dayLabel(day, calendar));
  const iconButton = (icon: 'copy' | 'check' | 'share-2', label: string, onPress: () => void) => (
    <TouchableOpacity onPress={onPress} hitSlop={6} accessibilityRole="button" accessibilityLabel={label} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
      <Feather name={icon} size={17} color={icon === 'check' ? theme.success : theme.textMain} />
    </TouchableOpacity>
  );

  return (
    <Sheet
      ref={sheet} visible onClose={onClose} theme={theme} ground={theme.bg} tall avoidKeyboard
      header={(
        <View style={{ paddingHorizontal: 24, paddingTop: 12, paddingBottom: 16 }}>
          <Text numberOfLines={2} style={{ color: theme.textMain, fontSize: 24, fontWeight: '900', letterSpacing: -0.5, textAlign: 'left' }}>{circle.title}</Text>
          <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '600', marginTop: 4 }}>{dayText(circle, today)}</Text>
        </View>
      )}
    >
      <SheetScroll showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 24 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 18, gap: 4 }}>
          {circle.members.map((m) => (
            <View key={m.id} style={{ width: 66, alignItems: 'center' }}>
              <MemberFace member={m} color={colorOf(circle, m)} done={!!m.checks[today]} open={dayOf(circle, today).state === 'running'} size={40} theme={theme} ground={theme.bg} />
              <Text numberOfLines={1} style={{ color: theme.textMain, fontSize: 12, fontWeight: '700', marginTop: 8 }}>{m.id === me ? tr('You') : m.name}</Text>
              <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '600', marginTop: 1 }}>{tr(Object.keys(m.checks).length === 1 ? '{count} day' : '{count} days', { count: Object.keys(m.checks).length })}</Text>
            </View>
          ))}
        </ScrollView>

        <View style={{ paddingHorizontal: 24, paddingTop: 22, gap: 18 }}>
          <Together circle={circle} theme={theme} />
          <TodayButton circle={circle} me={me} today={today} theme={theme} />
          <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: theme.surface, borderRadius: 14, borderWidth: 1, borderColor: theme.border, paddingLeft: 16, paddingRight: 6, height: 58 }}>
            <View style={{ flex: 1 }}>
              <Text style={heading}>{copied ? tr('Copied') : tr('Invite code')}</Text>
              <Text selectable style={{ color: theme.textMain, fontSize: 16, fontWeight: '800', letterSpacing: 1.5, marginTop: 1, textAlign: 'left' }}>{`\u2066${spellCode(circle.code)}\u2069`}</Text>
            </View>
            {iconButton(copied ? 'check' : 'copy', tr('Copy the code'), copy)}
            {iconButton('share-2', tr('Share the invite'), share)}
          </View>
        </View>

        <View style={{ paddingHorizontal: 24, paddingTop: 26 }}>
          <Text style={{ color: theme.textMain, fontSize: 15, fontWeight: '800', marginBottom: 4 }}>{tr('Huddle')}</Text>
          {log.map((entry, i) => (
            <React.Fragment key={entry.key}>
              {entry.day !== log[i - 1]?.day ? <Text style={[heading, { marginTop: 12, marginBottom: 4 }]}>{dayName(entry.day)}</Text> : null}
              <LogRow entry={entry} color={colorOf(circle, entry.member)} me={me} theme={theme} />
            </React.Fragment>
          ))}
        </View>

        <TouchableOpacity onPress={() => { Keyboard.dismiss(); setAsking(true); }} hitSlop={8} accessibilityRole="button" style={{ alignSelf: 'flex-start', marginHorizontal: 24, marginTop: 28, paddingVertical: 8 }}>
          <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '700' }}>{owner ? tr('Delete circle') : tr('Leave circle')}</Text>
        </TouchableOpacity>
      </SheetScroll>

      <SheetPull>
        {/* The question stands where the message is written: always in sight. */}
        {asking ? (
          <View style={{ paddingHorizontal: 24, paddingTop: 18, paddingBottom: bottom + 8, borderTopWidth: 1, borderTopColor: theme.border }}>
            <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: '600', lineHeight: 21, textAlign: 'left' }}>{owner ? tr('The circle, its check-ins and its messages will be deleted for everyone.') : tr('Your check-ins and messages in this circle will be deleted.')}</Text>
            {problem ? <Text accessibilityLiveRegion="polite" style={{ color: theme.danger, fontSize: 12.5, fontWeight: '700', marginTop: 8 }}>{problem}</Text> : null}
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 28, marginTop: 16 }}>
              <TouchableOpacity onPress={() => { setAsking(false); setProblem(null); }} disabled={leaving} hitSlop={12} accessibilityRole="button"><Text style={{ color: theme.textSub, fontSize: 14, fontWeight: '700' }}>{tr('Cancel')}</Text></TouchableOpacity>
              <TouchableOpacity onPress={leave} disabled={leaving} hitSlop={12} accessibilityRole="button" accessibilityState={{ busy: leaving }}>
                {leaving ? <ActivityIndicator size={18} color={theme.danger} /> : <Text style={{ color: theme.danger, fontSize: 14, fontWeight: '800' }}>{owner ? tr('Delete') : tr('Leave')}</Text>}
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingTop: 10, paddingBottom: bottom, borderTopWidth: 1, borderTopColor: theme.border }}>
            <TextInput
              value={message} onChangeText={setMessage} onSubmitEditing={send} submitBehavior="submit" maxLength={MESSAGE_LENGTH} returnKeyType="send"
              placeholder={tr('A short message')} placeholderTextColor={theme.textSub} accessibilityLabel={tr('A short message')}
              style={[persianSafeInputStyle, { flex: 1, height: 44, backgroundColor: theme.surface, color: theme.textMain, borderWidth: 1, borderColor: theme.border, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 0, fontSize: 15, fontWeight: '500', textAlign: inputAlignFor(inputIsRtl(message)), writingDirection: inputIsRtl(message) ? 'rtl' : 'ltr' }]}
            />
            <TouchableOpacity onPress={send} disabled={!message.trim()} accessibilityRole="button" accessibilityLabel={tr('Send')} style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.textMain, opacity: message.trim() ? 1 : 0.3 }}>
              <Feather name="arrow-up" size={19} color={theme.bg} />
            </TouchableOpacity>
          </View>
        )}
      </SheetPull>
    </Sheet>
  );
}
