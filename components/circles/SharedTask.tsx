/** A task the people of a circle share: its tick, its words, and whose it is. */
import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { circles } from '../../lib/circles';
import { TASK_LENGTH, canWrite, inUse, isOverdue, stepsOf, type Circle, type GroupProject, type GroupTask } from '../../lib/circles/rules';
import { addDays, getFormatDateStr } from '../../lib/days';
import { DOT, num, tr } from '../../lib/i18n';
import { clockTime, dayLabel } from '../../lib/i18n/dates';
import { DEFAULT_COLOR } from '../../lib/palette';
import { inputAlignFor, inputIsRtl, isRtl, persianSafeInputStyle } from '../../lib/rtl';
import { playSfx } from '../../lib/sounds';
import { Text, TextInput } from '../../lib/typography';
import { useAppStore } from '../../store/useAppStore';
import { Avatar } from '../Avatar';
import { DrawnTick } from '../DrawnTick';
import { FolderIcon, folderChip } from '../tasks/FolderMark';
import { hexToRgba, type Theme } from '../tasks/shared';
import { IntoView } from './CirclesFrame';
import { TaskDetails } from './TaskDetails';
import { TaskComments } from './TaskComments';
import { START, colorOf, isolate } from './shared';

export const TICK = 24;
/** What is open under a task: its words with where it is kept, or the people to give it to. */
export type Opened = 'words' | 'people';

/** Drawn also when somebody else ticks it. */
function Tick({ done, theme }: { done: boolean; theme: Theme }) {
  const drawn = useSharedValue(done ? 1 : 0);
  useEffect(() => { drawn.value = withTiming(done ? 1 : 0, { duration: done ? 260 : 120 }); }, [done, drawn]);
  return (
    <View style={{ width: TICK, height: TICK }}>
      {/* The check leaves its ring open at the top right. */}
      {done ? <Svg width={TICK} height={TICK} viewBox="0 0 24 24" style={{ position: 'absolute' }}><Path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" stroke={theme.success} strokeWidth={2} strokeLinecap="round" fill="none" /></Svg>
        : <Feather name="circle" size={TICK} color={theme.textSub} style={{ position: 'absolute' }} />}
      <DrawnTick shape="inCircle" size={TICK} color={theme.success} progress={drawn} />
    </View>
  );
}

const MetaChip = ({ icon, text, color, wash, theme }: { icon?: React.ComponentProps<typeof Feather>['name']; text?: string; color: string; wash?: boolean; theme: Theme }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, ...(wash ? { backgroundColor: hexToRgba(color, 0.13) } : null) }}>
    {icon ? <Feather name={icon} size={11} color={color} /> : null}
    {text ? <Text style={{ color, fontSize: 11, fontWeight: '700' }}>{text}</Text> : null}
  </View>
);

/** What an open task says, in a line under its words: where it stands, when it is due, how much it matters, its steps. */
export function Meta({ task, theme }: { task: GroupTask; theme: Theme }) {
  const calendar = useAppStore((s) => s.calendarType);
  const today = getFormatDateStr();
  const steps = stepsOf(task);
  const late = isOverdue(task, today);
  const note = task.status === 'blocked' && task.blockedNote ? task.blockedNote : null;
  const said = task.comments?.length ?? 0;
  if (!task.status && !task.dueOn && task.priority !== 'high' && !steps.length && !task.notes && !said) return null;
  return (
    <View style={{ marginTop: 3 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4, marginStart: -6 }}>
        {task.status === 'doing' ? <MetaChip text={tr('Doing')} color={theme.accent} wash theme={theme} /> : null}
        {task.status === 'blocked' ? <MetaChip text={tr('Blocked')} color={theme.warning} wash theme={theme} /> : null}
        {task.dueOn ? <MetaChip icon="calendar" text={task.dueOn === today ? tr('Today') : task.dueOn === addDays(today, 1) ? tr('Tomorrow') : dayLabel(task.dueOn, calendar)} color={late ? theme.danger : theme.textSub} wash={late} theme={theme} /> : null}
        {task.priority === 'high' ? <MetaChip icon="flag" text={tr('High')} color={theme.warning} theme={theme} /> : null}
        {steps.length ? <MetaChip icon="check-square" text={`${num(steps.filter((x) => x.done).length)}/${num(steps.length)}`} color={theme.textSub} theme={theme} /> : null}
        {task.notes ? <MetaChip icon="align-left" color={theme.textSub} theme={theme} /> : null}
        {said ? <MetaChip icon="message-circle" text={num(said)} color={theme.textSub} theme={theme} /> : null}
      </View>
      {note ? <Text numberOfLines={2} style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', marginTop: 2, textAlign: 'left', writingDirection: isRtl(note) ? 'rtl' : 'ltr' }}>{tr('Waiting on: {note}', { note })}</Text> : null}
    </View>
  );
}

const nobody = (size: number, theme: Theme) => (
  <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1, borderStyle: 'dashed', borderColor: theme.textSub, alignItems: 'center', justifyContent: 'center', opacity: 0.75 }}>
    <Feather name="user-plus" size={size * 0.44} color={theme.textSub} />
  </View>
);

/** Whose it is, at the end of the line: a face with a name, or an empty place. A tap opens the people under the line. */
export function PersonPill({ circle, me, value, color, open, onPress, disabled = false, theme }: { circle: Circle; me: string; value: string | null; color: string; open: boolean; onPress: () => void; /** For someone who only looks. */ disabled?: boolean; theme: Theme }) {
  const person = circle.members.find((m) => m.id === value);
  const mine = value === me;
  return (
    <TouchableOpacity
      onPress={() => { Haptics.selectionAsync(); onPress(); }} disabled={disabled} hitSlop={{ top: 12, bottom: 12, left: 8, right: 10 }} activeOpacity={0.7}
      accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityHint={tr('Who does it?')}
      accessibilityLabel={person ? tr('For {name}', { name: mine ? tr('You') : isolate(person.name) }) : tr('For anyone')}
    >
      {person ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 28, borderRadius: 14, paddingStart: 3, paddingEnd: 10, backgroundColor: folderChip(theme, color, true) }}>
          <Avatar name={person.name} color={colorOf(circle, person)} size={22} theme={theme} />
          <Text numberOfLines={1} style={{ maxWidth: 62, color: mine ? theme.textMain : theme.textSub, fontSize: 12, fontWeight: mine ? '800' : '700' }}>{mine ? tr('You') : person.name.trim().split(/\s+/)[0]}</Text>
        </View>
      ) : nobody(28, theme)}
    </TouchableOpacity>
  );
}

/** Everyone it can be given to, whoever looks first. One tap gives it. */
export function People({ circle, me, value, onPick, theme }: { circle: Circle; me: string; value: string | null; onPick: (id: string | null) => void; theme: Theme }) {
  const face = (id: string | null, name: string, avatar: React.ReactNode) => (
    <TouchableOpacity key={id ?? 'anyone'} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onPick(id); }} accessibilityRole="radio" accessibilityState={{ checked: id === value }} accessibilityLabel={name} style={{ width: 54, alignItems: 'center', paddingVertical: 4 }}>
      <View style={{ padding: 2, borderRadius: 23, borderWidth: 2, borderColor: id === value ? theme.textMain : 'transparent' }}>{avatar}</View>
      <Text numberOfLines={1} style={{ color: id === value ? theme.textMain : theme.textSub, fontSize: 11, fontWeight: '700', marginTop: 3 }}>{name}</Text>
    </TouchableOpacity>
  );
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      {[...circle.members].sort((a, b) => Number(b.id === me) - Number(a.id === me)).map((m) => face(m.id, m.id === me ? tr('You') : m.name, <Avatar name={m.name} color={colorOf(circle, m)} size={36} theme={theme} />))}
      {face(null, tr('Anyone'), nobody(36, theme))}
    </ScrollView>
  );
}

/** The words of the open task. Kept when the field is left or the row closes. */
function BodyField({ body, onKeep, onDone, theme }: { body: string; onKeep: (body: string) => void; onDone: () => void; theme: Theme }) {
  const [text, setText] = useState(body);
  const latest = useRef({ text, kept: body, onKeep });
  useEffect(() => { latest.current.text = text; latest.current.onKeep = onKeep; });
  const keep = () => { const now = latest.current; const words = now.text.trim(); if (words && words !== now.kept) { now.kept = words; now.onKeep(words); } };
  useEffect(() => keep, []);
  return (
    <TextInput
      value={text} onChangeText={setText} onBlur={keep} onSubmitEditing={onDone} returnKeyType="done" maxLength={TASK_LENGTH} accessibilityLabel={tr('Task')}
      style={[persianSafeInputStyle, { flex: 1, minWidth: 0, height: 36, color: theme.textMain, borderBottomWidth: 1, borderBottomColor: theme.border, paddingVertical: 0, paddingHorizontal: 0, fontSize: 15, fontWeight: '600', textAlign: inputAlignFor(inputIsRtl(text)), writingDirection: inputIsRtl(text) ? 'rtl' : 'ltr' }]}
    />
  );
}

/** The circle's folders; the one it is in stands out. One tap moves it. */
function Folders({ circle, project, onPick, theme }: { circle: Circle; project: GroupProject; onPick: (id: string) => void; theme: Theme }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8 }}>
      {inUse(circle).map((p) => {
        const here = p.id === project.id;
        return (
          <TouchableOpacity key={p.id} disabled={here} onPress={() => onPick(p.id)} accessibilityRole="radio" accessibilityState={{ checked: here }} accessibilityLabel={tr('In {name}', { name: isolate(p.name) })} style={{ flexDirection: 'row', alignItems: 'center', gap: 7, height: 34, paddingHorizontal: 12, borderRadius: 11, borderWidth: 1, borderColor: here ? theme.textMain : theme.border }}>
            <FolderIcon icon={p.icon ?? undefined} color={here ? theme.textMain : theme.textSub} size={13} />
            <Text numberOfLines={1} style={{ maxWidth: 130, color: here ? theme.textMain : theme.textSub, fontSize: 12.5, fontWeight: '700' }}>{p.name}</Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

export function SharedTask({ circle, project, task, me, settled, opened, onOpen, theme }: { circle: Circle; project: GroupProject; task: GroupTask; me: string; /** It stands under "Completed". A fresh tick doesn't yet: until then only its words change, so nothing jumps. */ settled: boolean; opened: Opened | null; onOpen: (opened: Opened | null) => void; theme: Theme }) {
  const calendar = useAppStore((s) => s.calendarType);
  const [sure, setSure] = useState(false);
  if (opened !== 'words' && sure) setSure(false);
  const { body, doneAt } = task;
  const done = doneAt !== null;
  const doer = circle.members.find((m) => m.id === task.doneBy);
  const writer = canWrite(circle, me);

  const turn = () => {
    if (done) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); else Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    playSfx(done ? 'undo' : 'complete');
    if (opened) onOpen(null);
    circles.turnTask(circle.id, project.id, task);
  };
  const when = () => {
    if (!doneAt) return null;
    const at = new Date(doneAt);
    const day = getFormatDateStr(at);
    return day === getFormatDateStr() ? clockTime(at, undefined, { hour: 'numeric', minute: '2-digit' }) : dayLabel(day, calendar);
  };
  const remove = () => {
    if (!sure) { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setSure(true); return; }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    playSfx('undo');
    onOpen(null);
    circles.removeTask(circle.id, project.id, task.id);
  };
  const edit = (patch: Parameters<typeof circles.editTask>[3]) => circles.editTask(circle.id, project.id, task.id, patch);

  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: theme.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54 }}>
        <TouchableOpacity onPress={turn} disabled={!writer} hitSlop={{ top: 15, bottom: 15, left: 18, right: 8 }} accessibilityRole="checkbox" accessibilityState={{ checked: done, disabled: !writer }} accessibilityLabel={body}><Tick done={done} theme={theme} /></TouchableOpacity>
        {opened === 'words' && !done && writer ? <BodyField body={body} onKeep={(words) => edit({ body: words })} onDone={() => onOpen(null)} theme={theme} /> : (
          <TouchableOpacity onPress={() => { Haptics.selectionAsync(); onOpen(opened === 'words' ? null : 'words'); }} activeOpacity={0.6} accessibilityRole="button" accessibilityState={{ expanded: opened === 'words' }} style={{ flex: 1, paddingVertical: 11 }}>
            <Text style={{ color: done ? theme.textSub : theme.textMain, fontSize: 15, fontWeight: '600', lineHeight: 21, textAlign: 'left', writingDirection: isRtl(body) ? 'rtl' : 'ltr', textDecorationLine: done ? 'line-through' : 'none' }}>{body}</Text>
            {settled ? <Text style={{ color: theme.textSub, fontSize: 11.5, fontWeight: '600', marginTop: 2, textAlign: 'left' }}>{START + [doer && (doer.id === me ? tr('You') : isolate(doer.name)), when()].filter(Boolean).join(DOT)}</Text> : null}
            {settled || done ? null : <Meta task={task} theme={theme} />}
          </TouchableOpacity>
        )}
        {settled ? null : <PersonPill circle={circle} me={me} value={task.assigneeId} color={project.color ?? DEFAULT_COLOR} open={opened === 'people'} onPress={() => onOpen(opened === 'people' ? null : 'people')} disabled={!writer} theme={theme} />}
      </View>
      {opened === 'people' && !done && writer ? (
        <IntoView style={{ paddingBottom: 12 }}>
          <People circle={circle} me={me} value={task.assigneeId} onPick={(assigneeId) => { onOpen(null); if (assigneeId !== task.assigneeId) edit({ assigneeId }); }} theme={theme} />
        </IntoView>
      ) : null}
      {opened === 'words' ? (
        <IntoView style={{ paddingTop: 4, paddingBottom: 12, gap: 16 }}>
          {done ? <TaskComments circle={circle} project={project} task={task} me={me} theme={theme} /> : <TaskDetails circle={circle} project={project} task={task} me={me} readOnly={!writer} color={project.color ?? DEFAULT_COLOR} onEdit={edit} onDone={turn} theme={theme} />}
          {writer && inUse(circle).length > 1 && !done ? (
            <View>
              <Text style={{ color: theme.textSub, fontSize: 9, fontWeight: '900', letterSpacing: 1.3, marginBottom: 8, textAlign: 'left' }}>{tr('PROJECT')}</Text>
              <Folders circle={circle} project={project} onPick={(projectId) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); playSfx('tap'); onOpen(null); edit({ projectId }); }} theme={theme} />
            </View>
          ) : null}
          {writer ? (
            <TouchableOpacity onPress={remove} hitSlop={8} accessibilityRole="button" style={{ alignSelf: 'flex-start', paddingVertical: 4 }}>
              <Text style={{ color: sure ? theme.danger : theme.textSub, fontSize: 13, fontWeight: '700' }}>{sure ? tr('Delete for everyone?') : tr('Delete')}</Text>
            </TouchableOpacity>
          ) : null}
        </IntoView>
      ) : null}
    </View>
  );
}
