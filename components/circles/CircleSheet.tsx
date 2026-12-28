/** A circle from the inside: everyone's day, the invite, and the log with short messages in it. */
import React, { useMemo, useRef, useState } from 'react';
import { Keyboard, ScrollView, Share, TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { circles } from '../../lib/circles';
import { circleProblem } from '../../lib/circles/problem';
import { MESSAGE_LENGTH, dayOf, linkFor, logOf, spellCode, type Circle, type LogEntry, type Member } from '../../lib/circles/rules';
import { addDays } from '../../lib/days';
import { LIST_SEPARATOR, tr } from '../../lib/i18n';
import { clockTime, dayLabel } from '../../lib/i18n/dates';
import { isRtl } from '../../lib/rtl';
import type { Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import { useAppStore } from '../../store/useAppStore';
import { Avatar } from '../Avatar';
import { Sheet, SheetScroll, type SheetHandle } from '../motion/Sheet';
import { MemberFace } from './MemberFace';
import { AskBar, START, Standings, TodayButton, Together, WriteBar, colorOf, dayText, isolate } from './shared';

function deedText({ kind, member, also }: LogEntry, me: string): string {
  if (also.length) return [member, ...also].map((m) => (m.id === me ? tr('You') : isolate(m.name))).join(LIST_SEPARATOR);
  const name = isolate(member.name);
  if (kind === 'started') return member.id === me ? tr('You started the circle') : tr('{name} started the circle', { name });
  if (kind === 'joined') return member.id === me ? tr('You joined') : tr('{name} joined', { name });
  return member.id === me ? tr('You did your part') : tr('{name} did their part', { name });
}

/** The people of a circle for tasks: who only looks, and for the owner a way to change it. It needs a connection, and says so when there is none. */
function People({ circle, me, theme }: { circle: Circle; me: string; theme: Theme }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const owner = circle.ownerId === me;
  const change = async (m: Member) => {
    Haptics.selectionAsync();
    setBusy(m.id);
    setProblem(null);
    try { await circles.setRole(circle.id, m.id, m.role === 'viewer' ? 'member' : 'viewer'); } catch (error) { setProblem(circleProblem(error)); }
    setBusy(null);
  };
  const members = [...circle.members].sort((a, b) => Number(b.id === circle.ownerId) - Number(a.id === circle.ownerId));
  return (
    <View style={{ paddingHorizontal: 24, paddingTop: 26 }}>
      <Text style={{ color: theme.textMain, fontSize: 15, fontWeight: '800', marginBottom: 4 }}>{tr('People')}</Text>
      {members.map((m) => (
        <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50 }}>
          <Avatar name={m.name} color={colorOf(circle, m)} size={28} theme={theme} />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ color: theme.textMain, fontSize: 14.5, fontWeight: '700', textAlign: 'left' }}>{m.id === me ? tr('You') : m.name}</Text>
            <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', textAlign: 'left' }}>{m.id === circle.ownerId ? tr('Owner') : m.role === 'viewer' ? tr('Can only look and comment') : tr('Can edit')}</Text>
          </View>
          {owner && m.id !== circle.ownerId ? (
            <TouchableOpacity onPress={() => change(m)} disabled={busy !== null} accessibilityRole="button" style={{ height: 34, paddingHorizontal: 14, borderRadius: 17, borderWidth: 1, borderColor: theme.border, justifyContent: 'center', opacity: busy === m.id ? 0.5 : 1 }}>
              <Text style={{ color: theme.textMain, fontSize: 12.5, fontWeight: '700' }}>{m.role === 'viewer' ? tr('Let them edit') : tr('Only look')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ))}
      {problem ? <Text accessibilityLiveRegion="polite" style={{ color: theme.danger, fontSize: 13, fontWeight: '700', lineHeight: 20, marginTop: 6, textAlign: 'left' }}>{problem}</Text> : null}
    </View>
  );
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
  const forTasks = circle.kind === 'tasks'; // only its people, the code and the messages: there is no daily part
  const bottom = Math.max(insets.bottom, 12);

  const copy = async () => {
    await Clipboard.setStringAsync(spellCode(circle.code));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  const share = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Share.share({ message: `${tr('Join my circle in Dawn: {title}', { title: circle.title })}\n${tr('Code: {code}', { code: spellCode(circle.code) })}\n${linkFor(circle.code, circle.kind)}` }).catch(() => {});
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
          <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '600', marginTop: 4 }}>{forTasks ? tr(circle.members.length === 1 ? '{count} member' : '{count} members', { count: circle.members.length }) : dayText(circle, today)}</Text>
        </View>
      )}
    >
      <SheetScroll showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 24 }}>
        {circle.mode === 'team' ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 18, gap: 4 }}>
            {circle.members.map((m) => (
              <View key={m.id} style={{ width: 66, alignItems: 'center' }}>
                <MemberFace member={m} color={colorOf(circle, m)} done={!forTasks && !!m.checks[today]} open={!forTasks && dayOf(circle, today).state === 'running'} size={40} theme={theme} ground={theme.bg} />
                <Text numberOfLines={1} style={{ color: theme.textMain, fontSize: 12, fontWeight: '700', marginTop: 8 }}>{m.id === me ? tr('You') : m.name}</Text>
                {forTasks ? null : <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '600', marginTop: 1 }}>{tr(Object.keys(m.checks).length === 1 ? '{count} day' : '{count} days', { count: Object.keys(m.checks).length })}</Text>}
              </View>
            ))}
          </ScrollView>
        ) : null}

        <View style={{ paddingHorizontal: 24, paddingTop: circle.mode === 'team' ? 22 : 4, gap: 18 }}>
          {forTasks ? null : circle.mode === 'team' ? <Together circle={circle} theme={theme} /> : <Standings circle={circle} me={me} today={today} theme={theme} ground={theme.bg} />}
          {forTasks ? null : <TodayButton circle={circle} me={me} today={today} theme={theme} />}
          <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: theme.surface, borderRadius: 14, borderWidth: 1, borderColor: theme.border, paddingLeft: 16, paddingRight: 6, height: 58 }}>
            <View style={{ flex: 1 }}>
              <Text style={heading}>{copied ? tr('Copied') : tr('Invite code')}</Text>
              <Text selectable style={{ color: theme.textMain, fontSize: 16, fontWeight: '800', letterSpacing: 1.5, marginTop: 1, textAlign: 'left' }}>{`\u2066${spellCode(circle.code)}\u2069`}</Text>
            </View>
            {iconButton(copied ? 'check' : 'copy', tr('Copy the code'), copy)}
            {iconButton('share-2', tr('Share the invite'), share)}
          </View>
        </View>

        {forTasks && circle.members.length > 1 ? <People circle={circle} me={me} theme={theme} /> : null}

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

      {asking ? (
        <AskBar
          question={forTasks
            ? owner ? tr('The circle, its projects and messages will be deleted for everyone.') : tr('Your messages in this circle will be deleted. The tasks stay with the others.')
            : owner ? tr('The circle, its projects, check-ins and messages will be deleted for everyone.') : tr('Your check-ins and messages in this circle will be deleted.')}
          yes={owner ? tr('Delete') : tr('Leave')} onYes={leave} onNo={() => { setAsking(false); setProblem(null); }} busy={leaving} problem={problem} bottom={bottom} theme={theme}
        />
      ) : (
        <WriteBar value={message} onChange={setMessage} onSend={send} placeholder={tr('A short message')} sendLabel={tr('Send')} maxLength={MESSAGE_LENGTH} bottom={bottom} theme={theme} />
      )}
    </Sheet>
  );
}
