/** What an open task of a shared project says besides its words: where it stands, when it is due, how much it matters, notes, steps, and the separator it stands under. */
import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { BLOCKED_NOTE_LENGTH, NOTES_LENGTH, STEPS_PER_TASK, STEP_LENGTH, stepsOf, type Circle, type GroupProject, type GroupTask, type Step, type TaskPatch, type TaskStatus } from '../../lib/circles/rules';
import { addDays, getFormatDateStr } from '../../lib/days';
import { tr } from '../../lib/i18n';
import { dayLabel } from '../../lib/i18n/dates';
import { inputAlignFor, inputIsRtl, persianSafeInputStyle } from '../../lib/rtl';
import { Text, TextInput } from '../../lib/typography';
import { useAppStore } from '../../store/useAppStore';
import { CalendarPicker } from '../CalendarPicker';
import { GlidePills } from '../motion/GlidePills';
import type { Theme } from '../tasks/shared';
import { TaskComments } from './TaskComments';
import { isolate } from './shared';

type Where = 'todo' | 'doing' | 'blocked' | 'done';
const WHERE: readonly Where[] = ['todo', 'doing', 'blocked', 'done'];
const PRIORITY = ['Medium', 'High'] as const;

const Label = ({ text, theme }: { text: string; theme: Theme }) => (
  <Text style={{ color: theme.textSub, fontSize: 9, fontWeight: '900', letterSpacing: 1.3, marginBottom: 8, textAlign: 'left' }}>{text}</Text>
);

const dir = (text: string) => ({ textAlign: inputAlignFor(inputIsRtl(text)), writingDirection: inputIsRtl(text) ? 'rtl' : 'ltr' }) as const;

/** A line of words kept when the field is left, and not lost if the row closes first. */
function KeptField({ value, onKeep, placeholder, maxLength, multiline, theme }: { value: string; onKeep: (text: string) => void; placeholder: string; maxLength: number; multiline?: boolean; theme: Theme }) {
  const [text, setText] = useState(value);
  const latest = useRef({ text, kept: value, onKeep });
  useEffect(() => { latest.current.text = text; latest.current.onKeep = onKeep; });
  const keep = () => { const now = latest.current; const words = now.text.trim(); if (words !== now.kept) { now.kept = words; now.onKeep(words); } };
  useEffect(() => keep, []);
  return (
    <TextInput
      value={text} onChangeText={setText} onBlur={keep} maxLength={maxLength} multiline={multiline} placeholder={placeholder} placeholderTextColor={theme.textSub} accessibilityLabel={placeholder}
      returnKeyType={multiline ? 'default' : 'done'}
      style={[persianSafeInputStyle, dir(text), { color: theme.textMain, fontSize: 14, fontWeight: '500', lineHeight: 20, backgroundColor: theme.bg, borderRadius: 12, borderWidth: 1, borderColor: theme.border, paddingHorizontal: 12, paddingVertical: multiline ? 10 : 9, minHeight: multiline ? 76 : 40, textAlignVertical: multiline ? 'top' : 'center' }]}
    />
  );
}

function Chip({ text, on, onPress, theme }: { text: string; on: boolean; onPress: () => void; theme: Theme }) {
  return (
    <TouchableOpacity onPress={() => { Haptics.selectionAsync(); onPress(); }} activeOpacity={0.7} accessibilityRole="radio" accessibilityState={{ checked: on }} style={{ height: 34, paddingHorizontal: 12, borderRadius: 11, borderWidth: 1, borderColor: on ? theme.textMain : theme.border, backgroundColor: on ? theme.bg : 'transparent', justifyContent: 'center' }}>
      <Text numberOfLines={1} style={{ maxWidth: 150, color: on ? theme.textMain : theme.textSub, fontSize: 12.5, fontWeight: '700' }}>{text}</Text>
    </TouchableOpacity>
  );
}

const stepId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** The steps: a tap ticks one, an x takes it out, and the line below writes the next. */
function Steps({ steps, onChange, color, theme }: { steps: Step[]; onChange: (steps: Step[]) => void; color: string; theme: Theme }) {
  const [text, setText] = useState('');
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const full = steps.length >= STEPS_PER_TASK;
  const add = () => { const words = text.trim(); if (words && !full) { onChange([...steps, { id: stepId(), text: words, done: false }]); setText(''); } };
  const row = { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, paddingHorizontal: 12 } as const;
  return (
    <View style={{ borderRadius: 14, backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border, overflow: 'hidden' }}>
      {steps.map((step, i) => (
        <View key={step.id} style={[row, { borderTopWidth: i ? 1 : 0, borderTopColor: theme.border }]}>
          <TouchableOpacity onPress={() => { Haptics.selectionAsync(); onChange(steps.map((s) => (s.id === step.id ? { ...s, done: !s.done } : s))); }} activeOpacity={0.6} accessibilityRole="checkbox" accessibilityState={{ checked: step.done }} accessibilityLabel={step.text} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}>
            <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: color, backgroundColor: step.done ? color : 'transparent', alignItems: 'center', justifyContent: 'center', opacity: step.done ? 0.55 : 1 }}>
              {step.done ? <Feather name="check" size={12} color="#FFF" /> : null}
            </View>
            <Text style={{ flex: 1, color: step.done ? theme.textSub : theme.textMain, fontSize: 14, fontWeight: step.done ? '500' : '600', lineHeight: 20, textAlign: 'left', writingDirection: inputIsRtl(step.text) ? 'rtl' : 'ltr', textDecorationLine: step.done ? 'line-through' : 'none' }}>{step.text}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => onChange(steps.filter((s) => s.id !== step.id))} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr('Remove')}>
            <Feather name="x" size={15} color={theme.textSub} />
          </TouchableOpacity>
        </View>
      ))}
      {full ? null : (
        <View style={[row, { borderTopWidth: steps.length ? 1 : 0, borderTopColor: theme.border }]}>
          <TouchableOpacity onPress={() => { add(); input.current?.focus(); }} hitSlop={14} accessibilityRole="button" accessibilityLabel={tr('Add step...')} style={{ width: 20, height: 20, alignItems: 'center', justifyContent: 'center' }}>
            <Feather name="plus" size={17} color={text.trim() ? theme.textMain : theme.textSub} />
          </TouchableOpacity>
          <TextInput
            ref={input} value={text} onChangeText={setText} onSubmitEditing={add} onBlur={add} submitBehavior="submit" returnKeyType="done" maxLength={STEP_LENGTH}
            placeholder={tr('Add step...')} placeholderTextColor={theme.textSub}
            style={[persianSafeInputStyle, dir(text), { flex: 1, minWidth: 0, height: 44, paddingVertical: 0, color: theme.textMain, fontSize: 14, fontWeight: '600' }]}
          />
        </View>
      )}
    </View>
  );
}

/** For someone who only looks: the notes and the steps as they are, and the comments, which are theirs to write. */
function Looking({ circle, project, task, me, color, theme }: { circle: Circle; project: GroupProject; task: GroupTask; me: string; color: string; theme: Theme }) {
  const steps = stepsOf(task);
  return (
    <View style={{ gap: 16 }}>
      {task.notes ? <View><Label text={tr('NOTES')} theme={theme} /><Text selectable style={{ color: theme.textMain, fontSize: 14, fontWeight: '500', lineHeight: 20, textAlign: 'left', writingDirection: inputIsRtl(task.notes) ? 'rtl' : 'ltr' }}>{task.notes}</Text></View> : null}
      {steps.length ? (
        <View>
          <Label text={tr('STEPS')} theme={theme} />
          {steps.map((step) => (
            <View key={step.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 34 }}>
              <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: color, backgroundColor: step.done ? color : 'transparent', opacity: step.done ? 0.55 : 1, alignItems: 'center', justifyContent: 'center' }}>{step.done ? <Feather name="check" size={11} color="#FFF" /> : null}</View>
              <Text style={{ flex: 1, color: step.done ? theme.textSub : theme.textMain, fontSize: 14, fontWeight: '600', textAlign: 'left', textDecorationLine: step.done ? 'line-through' : 'none' }}>{step.text}</Text>
            </View>
          ))}
        </View>
      ) : null}
      <View><Label text={tr('COMMENTS')} theme={theme} /><TaskComments circle={circle} project={project} task={task} me={me} theme={theme} /></View>
    </View>
  );
}

export function TaskDetails({ circle, project, task, me, readOnly = false, color, onEdit, onDone, theme }: { circle: Circle; project: GroupProject; task: GroupTask; me: string; /** Someone who only looks. */ readOnly?: boolean; color: string; onEdit: (patch: TaskPatch) => void; /** The "Done" of the row of states is the tick. */ onDone: () => void; theme: Theme }) {
  const calendar = useAppStore((s) => s.calendarType);
  const [picking, setPicking] = useState(false);
  const today = getFormatDateStr();
  const tomorrow = addDays(today, 1);
  const where: Where = task.status ?? 'todo';
  const sections = project.sections ?? [];
  const due = task.dueOn ?? '';
  const other = !!due && due !== today && due !== tomorrow;
  const setDue = (dueOn: string | null) => { setPicking(false); if (dueOn !== (task.dueOn ?? null)) onEdit({ dueOn }); };
  if (readOnly) return <Looking circle={circle} project={project} task={task} me={me} color={color} theme={theme} />;
  return (
    <View style={{ gap: 16 }}>
      <View>
        <Label text={tr('STATUS')} theme={theme} />
        <GlidePills
          ids={WHERE} value={where}
          onPress={(id) => { if (id === 'done') { onDone(); return; } onEdit({ status: id === 'todo' ? null : (id as TaskStatus), ...(id === 'blocked' ? {} : { blockedNote: null }) }); }}
          label={(id) => (id === 'todo' ? tr('To do') : id === 'doing' ? tr('Doing') : id === 'blocked' ? tr('Blocked') : tr('Done'))}
          style={{ gap: 6 }} chip={{ flex: 1, paddingVertical: 9, paddingHorizontal: 2, borderRadius: 10, alignItems: 'center', borderWidth: 1 }} off={{ backgroundColor: theme.bg, borderColor: theme.border }} on={theme.bg} edge={(id) => (id === 'blocked' ? theme.warning : theme.textMain)}
        >
          {(id, on) => <Text numberOfLines={1} style={{ color: on ? theme.textMain : theme.textSub, fontSize: 12, fontWeight: '800' }}>{id === 'todo' ? tr('To do') : id === 'doing' ? tr('Doing') : id === 'blocked' ? tr('Blocked') : tr('Done')}</Text>}
        </GlidePills>
        {task.status === 'blocked' ? <View style={{ marginTop: 8 }}><KeptField value={task.blockedNote ?? ''} onKeep={(text) => onEdit({ blockedNote: text || null })} placeholder={tr('Waiting on...')} maxLength={BLOCKED_NOTE_LENGTH} theme={theme} /></View> : null}
      </View>

      <View>
        <Label text={tr('DUE')} theme={theme} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Chip text={tr('Today')} on={due === today} onPress={() => setDue(today)} theme={theme} />
          <Chip text={tr('Tomorrow')} on={due === tomorrow} onPress={() => setDue(tomorrow)} theme={theme} />
          <Chip text={other ? dayLabel(due, calendar) : tr('Pick a date')} on={other || picking} onPress={() => setPicking(!picking)} theme={theme} />
          {due ? <Chip text={tr('No date')} on={false} onPress={() => setDue(null)} theme={theme} /> : null}
        </View>
        {picking ? <View style={{ marginTop: 10 }}><CalendarPicker value={due} onChange={(day) => setDue(day)} theme={theme} calSystem={calendar} /></View> : null}
      </View>

      <View>
        <Label text={tr('PRIORITY')} theme={theme} />
        <GlidePills
          ids={PRIORITY} value={task.priority === 'high' ? 'High' : 'Medium'} onPress={(p) => onEdit({ priority: p === 'High' ? 'high' : null })}
          style={{ gap: 8 }} chip={{ flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: 'center', borderWidth: 1 }} off={{ backgroundColor: theme.bg, borderColor: theme.border }} on={theme.bg} edge={theme.textMain}
        >
          {(p, on) => <Text style={{ color: on ? theme.textMain : theme.textSub, fontSize: 12, fontWeight: '800' }}>{tr(p)}</Text>}
        </GlidePills>
      </View>

      <View>
        <Label text={tr('STEPS')} theme={theme} />
        <Steps steps={stepsOf(task)} onChange={(steps) => onEdit({ steps })} color={color} theme={theme} />
      </View>

      <View>
        <Label text={tr('NOTES')} theme={theme} />
        <KeptField value={task.notes ?? ''} onKeep={(text) => onEdit({ notes: text || null })} placeholder={tr('Add details or notes...')} maxLength={NOTES_LENGTH} multiline theme={theme} />
      </View>

      {sections.length ? (
        <View>
          <Label text={tr('SEPARATOR')} theme={theme} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8 }}>
            <Chip text={tr('No separator')} on={!task.sectionId || !sections.some((s) => s.id === task.sectionId)} onPress={() => { if (task.sectionId) onEdit({ sectionId: null }); }} theme={theme} />
            {sections.map((s) => <Chip key={s.id} text={isolate(s.name)} on={task.sectionId === s.id} onPress={() => { if (task.sectionId !== s.id) onEdit({ sectionId: s.id }); }} theme={theme} />)}
          </ScrollView>
        </View>
      ) : null}

      <View>
        <Label text={tr('COMMENTS')} theme={theme} />
        <TaskComments circle={circle} project={project} task={task} me={me} theme={theme} />
      </View>
    </View>
  );
}
