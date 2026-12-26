/** A group project from the inside: its tasks, whose they are, and who did what. */
import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, ScrollView, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Animated, { Easing, LinearTransition, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { circles } from '../../lib/circles';
import { TASKS_PER_PROJECT, TASK_LENGTH, tasksOf, type Circle, type GroupProject, type GroupTask } from '../../lib/circles/rules';
import { getFormatDateStr } from '../../lib/days';
import { DOT, tr } from '../../lib/i18n';
import { clockTime, dayLabel } from '../../lib/i18n/dates';
import { inputAlignFor, inputIsRtl, isRtl, persianSafeInputStyle } from '../../lib/rtl';
import { GLIDE_MS } from '../../lib/rowMotion';
import { playSfx } from '../../lib/sounds';
import type { Theme } from '../../lib/timelineTheme';
import { Text, TextInput } from '../../lib/typography';
import { useAppStore } from '../../store/useAppStore';
import { Avatar } from '../Avatar';
import { DrawnTick } from '../DrawnTick';
import { EmptyState } from '../EmptyState';
import { Sheet, SheetScroll, type SheetHandle } from '../motion/Sheet';
import { AskBar, Bar, START, WriteBar, colorOf, isolate } from './shared';

const GLIDE = LinearTransition.duration(GLIDE_MS).easing(Easing.out(Easing.cubic));
const TICK = 24;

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

/** Whose it is: anyone's, or one of the circle. */
function People({ circle, me, value, onPick, theme }: { circle: Circle; me: string; value: string | null; onPick: (id: string | null) => void; theme: Theme }) {
  const face = (id: string | null, name: string, avatar: React.ReactNode) => (
    <TouchableOpacity key={id ?? 'anyone'} onPress={() => { Haptics.selectionAsync(); onPick(id); }} accessibilityRole="radio" accessibilityState={{ checked: id === value }} accessibilityLabel={name} style={{ width: 58, alignItems: 'center' }}>
      <View style={{ padding: 2, borderRadius: 22, borderWidth: 2, borderColor: id === value ? theme.textMain : 'transparent' }}>{avatar}</View>
      <Text numberOfLines={1} style={{ color: id === value ? theme.textMain : theme.textSub, fontSize: 11, fontWeight: '700', marginTop: 4 }}>{name}</Text>
    </TouchableOpacity>
  );
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 2 }}>
      {face(null, tr('Anyone'), <Avatar size={34} theme={theme} />)}
      {circle.members.map((m) => face(m.id, m.id === me ? tr('You') : m.name, <Avatar name={m.name} color={colorOf(circle, m)} size={34} theme={theme} />))}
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
      style={[persianSafeInputStyle, { flex: 1, height: 36, color: theme.textMain, borderBottomWidth: 1, borderBottomColor: theme.border, paddingVertical: 0, paddingHorizontal: 0, fontSize: 15, fontWeight: '600', textAlign: inputAlignFor(inputIsRtl(text)), writingDirection: inputIsRtl(text) ? 'rtl' : 'ltr' }]}
    />
  );
}

function TaskRow({ circle, projectId, task, me, open, onOpen, theme }: { circle: Circle; projectId: string; task: GroupTask; me: string; open: boolean; onOpen: (open: boolean) => void; theme: Theme }) {
  const calendar = useAppStore((s) => s.calendarType);
  const [sure, setSure] = useState(false);
  if (!open && sure) setSure(false);
  const { body, doneAt } = task;
  const done = doneAt !== null;
  const nameOf = (id: string | null) => { const m = circle.members.find((x) => x.id === id); return m && (m.id === me ? tr('You') : isolate(m.name)); };
  const owner = circle.members.find((m) => m.id === task.assigneeId);

  const turn = () => {
    if (done) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); else Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    playSfx(done ? 'undo' : 'complete');
    circles.turnTask(circle.id, projectId, task);
  };
  const when = () => {
    const at = new Date(doneAt!);
    const day = getFormatDateStr(at);
    return day === getFormatDateStr() ? clockTime(at, undefined, { hour: 'numeric', minute: '2-digit' }) : dayLabel(day, calendar);
  };
  const remove = () => {
    if (!sure) { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setSure(true); return; }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    playSfx('undo');
    onOpen(false);
    circles.removeTask(circle.id, projectId, task.id);
  };

  return (
    <View style={{ paddingHorizontal: 24, borderBottomWidth: 1, borderBottomColor: theme.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 58 }}>
        <TouchableOpacity onPress={turn} hitSlop={12} accessibilityRole="checkbox" accessibilityState={{ checked: done }} accessibilityLabel={body}><Tick done={done} theme={theme} /></TouchableOpacity>
        {open && !done ? <BodyField body={body} onKeep={(words) => circles.editTask(circle.id, projectId, task.id, { body: words })} onDone={() => onOpen(false)} theme={theme} /> : (
          <TouchableOpacity onPress={() => onOpen(!open)} activeOpacity={0.6} accessibilityRole="button" accessibilityState={{ expanded: open }} style={{ flex: 1, paddingVertical: 12 }}>
            <Text style={{ color: done ? theme.textSub : theme.textMain, fontSize: 15, fontWeight: '600', lineHeight: 21, textAlign: 'left', writingDirection: isRtl(body) ? 'rtl' : 'ltr', textDecorationLine: done ? 'line-through' : 'none' }}>{body}</Text>
            {done ? <Text style={{ color: theme.textSub, fontSize: 11.5, fontWeight: '600', marginTop: 2, textAlign: 'left' }}>{START + [nameOf(task.doneBy), when()].filter(Boolean).join(DOT)}</Text> : null}
          </TouchableOpacity>
        )}
        {done ? null : (
          <TouchableOpacity onPress={() => onOpen(!open)} hitSlop={10} accessibilityRole="button" accessibilityLabel={owner ? tr('For {name}', { name: nameOf(owner.id) }) : tr('For anyone')}>
            {owner ? <Avatar name={owner.name} color={colorOf(circle, owner)} size={28} theme={theme} /> : <Avatar size={28} theme={theme} />}
          </TouchableOpacity>
        )}
      </View>
      {open ? (
        <View style={{ paddingBottom: 14, gap: 12 }}>
          {done ? null : <People circle={circle} me={me} value={owner?.id ?? null} onPick={(assigneeId) => circles.editTask(circle.id, projectId, task.id, { assigneeId })} theme={theme} />}
          <TouchableOpacity onPress={remove} hitSlop={8} accessibilityRole="button" style={{ alignSelf: 'flex-start', paddingVertical: 4 }}>
            <Text style={{ color: sure ? theme.danger : theme.textSub, fontSize: 13, fontWeight: '700' }}>{sure ? tr('Delete for everyone?') : tr('Delete')}</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

export function GroupProjectSheet({ circle, project, me, theme, onClose }: { circle: Circle; project: GroupProject; me: string; theme: Theme; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const sheet = useRef<SheetHandle>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [forId, setForId] = useState<string | null>(null);
  const [giving, setGiving] = useState(false);
  const [asking, setAsking] = useState(false);
  const { open, done } = tasksOf(project);
  const total = project.tasks.length;
  const full = total >= TASKS_PER_PROJECT;
  const canDelete = project.madeBy === me || circle.ownerId === me;
  const bottom = Math.max(insets.bottom, 12);
  const taker = circle.members.find((m) => m.id === forId);

  const add = () => {
    if (!text.trim() || full) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    circles.addTask(circle.id, project.id, text, taker?.id ?? null);
    setText(''); setForId(null); setGiving(false);
  };
  // Out of sight first, or it would vanish instead of leaving.
  const removed = useRef(false);
  const remove = () => { removed.current = true; sheet.current?.close(); };
  const closed = () => { onClose(); if (removed.current) circles.removeProject(circle.id, project.id); };
  const row = (task: GroupTask) => (
    <Animated.View key={task.id} layout={GLIDE}>
      <TaskRow circle={circle} projectId={project.id} task={task} me={me} open={task.id === openId} onOpen={(on) => { setOpenId(on ? task.id : null); setGiving(false); }} theme={theme} />
    </Animated.View>
  );

  return (
    <Sheet
      ref={sheet} visible onClose={closed} theme={theme} ground={theme.bg} tall avoidKeyboard
      header={(
        <View style={{ paddingHorizontal: 24, paddingTop: 12, paddingBottom: 18 }}>
          <Text numberOfLines={2} style={{ color: theme.textMain, fontSize: 24, fontWeight: '900', letterSpacing: -0.5, textAlign: 'left' }}>{project.name}</Text>
          <Text numberOfLines={1} style={{ color: theme.textSub, fontSize: 13, fontWeight: '600', marginTop: 4, marginBottom: 18, textAlign: 'left' }}>{total ? `${START}${isolate(circle.title)}${DOT}${tr('{done} of {total} done', { done: done.length, total })}` : circle.title}</Text>
          <Bar done={done.length} total={total} theme={theme} />
        </View>
      )}
    >
      <SheetScroll showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 24 }}>
        {total ? null : <EmptyState compact scene="list" title={tr('No tasks yet.')} theme={theme} />}
        {/* One list, so a ticked task glides to its new place. */}
        {[
          ...open.map(row),
          done.length ? <Animated.View key="done" layout={GLIDE}><Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '800', marginHorizontal: 24, marginTop: 26, marginBottom: 4, textAlign: 'left' }}>{tr('Completed ({count})', { count: done.length })}</Text></Animated.View> : null,
          ...done.map(row),
        ]}
        {canDelete ? (
          <TouchableOpacity onPress={() => { Keyboard.dismiss(); setAsking(true); }} hitSlop={8} accessibilityRole="button" style={{ alignSelf: 'flex-start', marginHorizontal: 24, marginTop: 28, paddingVertical: 8 }}>
            <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '700' }}>{tr('Delete project')}</Text>
          </TouchableOpacity>
        ) : null}
      </SheetScroll>

      {asking ? <AskBar question={tr('The project and its tasks will be deleted for everyone.')} yes={tr('Delete')} onYes={remove} onNo={() => setAsking(false)} bottom={bottom} theme={theme} /> : (
        <WriteBar
          value={text} onChange={setText} onSend={add} placeholder={full ? tr('This project is full. Delete a task first.') : tr('Add a task')} sendLabel={tr('Add')} maxLength={TASK_LENGTH} editable={!full} bottom={bottom} theme={theme}
          above={giving ? <View style={{ paddingHorizontal: 20, paddingBottom: 10 }}><People circle={circle} me={me} value={taker?.id ?? null} onPick={(id) => { setForId(id); setGiving(false); }} theme={theme} /></View> : null}
          lead={(
            <TouchableOpacity onPress={() => { Haptics.selectionAsync(); setOpenId(null); setGiving(!giving); }} hitSlop={6} accessibilityRole="button" accessibilityLabel={tr('Who does it?')} accessibilityState={{ expanded: giving }}>
              <Avatar name={taker?.name} color={taker && colorOf(circle, taker)} size={36} theme={theme} />
            </TouchableOpacity>
          )}
        />
      )}
    </Sheet>
  );
}
