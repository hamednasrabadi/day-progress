/**
 * A project of a circle, as a folder that opens in place like the ones of one's own: what is to do,
 * a line to write the next one, and what is done, folded away. Everything here works offline.
 */
import React, { useEffect, useRef, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import Animated, { Easing, FadeIn, FadeOut, LayoutAnimationConfig, LinearTransition, useReducedMotion } from 'react-native-reanimated';
import { circles } from '../../lib/circles';
import { TASKS_PER_PROJECT, TASK_LENGTH, tasksOf, type Circle, type GroupProject, type GroupTask } from '../../lib/circles/rules';
import { inkOn } from '../../lib/color';
import { tr } from '../../lib/i18n';
import { DEFAULT_COLOR } from '../../lib/palette';
import { inputAlignFor, inputIsRtl, persianSafeInputStyle } from '../../lib/rtl';
import { ARRIVE_AFTER, ARRIVE_MS, GLIDE_MS, LEAVE_MS } from '../../lib/rowMotion';
import { Text, TextInput } from '../../lib/typography';
import { FolderDone, FolderHead, FolderPanel } from '../tasks/FolderMark';
import type { Theme } from '../tasks/shared';
import { IntoView } from './CirclesFrame';
import { People, PersonPill, SharedTask, TICK, type Opened } from './SharedTask';

export const GLIDE = LinearTransition.duration(GLIDE_MS).easing(Easing.out(Easing.cubic));
const COMES = FadeIn.delay(ARRIVE_AFTER).duration(ARRIVE_MS);
const GOES = FadeOut.duration(170);

/** The done tasks that already stand under "Completed". A tick is drawn and seen first, then its row goes, also when somebody else made it. */
function useSettled(tasks: GroupTask[]): ReadonlySet<string> {
  const still = useReducedMotion();
  const done = tasks.filter((t) => t.doneAt !== null).map((t) => t.id).sort().join(' ');
  const [settled, setSettled] = useState(done);
  useEffect(() => {
    if (done === settled) return;
    const timer = setTimeout(() => setSettled(done), still ? 0 : LEAVE_MS.done);
    return () => clearTimeout(timer);
  }, [done, settled, still]);
  return new Set(settled.split(' '));
}

/** What was being written, by project: a folder closed halfway loses nothing. */
const drafts = new Map<string, string>();

/** The last line of the open folder: the next task, and whose it will be. */
function NextTask({ circle, project, me, color, giving, onGive, fresh, theme }: { circle: Circle; project: GroupProject; me: string; color: string; giving: boolean; onGive: (giving: boolean) => void; /** Just made: ready to write in. */ fresh: boolean; theme: Theme }) {
  const [text, write] = useState(drafts.get(project.id) ?? '');
  const [forId, setForId] = useState<string | null>(null);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const full = project.tasks.length >= TASKS_PER_PROJECT;
  // A moment later: Android opens no keyboard while the form's window is still going.
  useEffect(() => { if (!fresh) return; const timer = setTimeout(() => input.current?.focus(), 120); return () => clearTimeout(timer); }, [fresh]);
  const ready = !!text.trim() && !full;
  const setText = (words: string) => { drafts.set(project.id, words); write(words); };
  const add = () => {
    if (!ready) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    circles.addTask(circle.id, project.id, text, forId);
    setText(''); setForId(null); onGive(false);
  };
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54 }}>
        {/* The same as enter; the keyboard stays for the next one. */}
        <TouchableOpacity onPress={() => { add(); input.current?.focus(); }} disabled={full} hitSlop={{ top: 15, bottom: 15, left: 18, right: 8 }} accessibilityRole="button" accessibilityLabel={tr('Add')} style={{ width: TICK, height: TICK, borderRadius: TICK / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: ready ? color : 'transparent' }}>
          <Feather name="plus" size={ready ? 15 : 19} color={ready ? inkOn(color) : theme.textSub} />
        </TouchableOpacity>
        <TextInput
          ref={input} value={text} onChangeText={setText} onSubmitEditing={add} submitBehavior="submit" returnKeyType="done" maxLength={TASK_LENGTH} editable={!full}
          placeholder={full ? tr('This project is full. Delete a task first.') : tr('Add a task')} placeholderTextColor={theme.textSub} accessibilityLabel={tr('Add a task')}
          style={[persianSafeInputStyle, { flex: 1, minWidth: 0, height: 44, color: theme.textMain, paddingVertical: 0, paddingHorizontal: 0, fontSize: 15, fontWeight: '600', textAlign: inputAlignFor(inputIsRtl(text)), writingDirection: inputIsRtl(text) ? 'rtl' : 'ltr' }]}
        />
        {/* Only once there is something to give. */}
        {ready || forId || giving ? <PersonPill circle={circle} me={me} value={forId} color={color} open={giving} onPress={() => onGive(!giving)} theme={theme} /> : null}
      </View>
      {giving ? <IntoView style={{ paddingBottom: 12 }}><People circle={circle} me={me} value={forId} onPick={(id) => { setForId(id); onGive(false); }} theme={theme} /></IntoView> : null}
    </View>
  );
}

const NEXT = 'next';

function Body({ circle, project, me, color, fresh, theme }: { circle: Circle; project: GroupProject; me: string; color: string; fresh: boolean; theme: Theme }) {
  // One thing is open at a time: under a task, or under the line that is being written.
  const [opened, setOpened] = useState<{ id: string; what: Opened } | null>(null);
  const [doneOpen, setDoneOpen] = useState(false);
  const { open, done } = tasksOf(project, useSettled(project.tasks));
  const row = (task: GroupTask, settled: boolean) => (
    <Animated.View key={task.id} layout={GLIDE} entering={COMES} exiting={GOES} style={{ paddingHorizontal: 6 }}>
      <SharedTask circle={circle} project={project} task={task} me={me} settled={settled} opened={opened?.id === task.id ? opened.what : null} onOpen={(what) => setOpened(what && { id: task.id, what })} theme={theme} />
    </Animated.View>
  );
  return (
    <Animated.View entering={FadeIn.duration(160)}>
      <FolderPanel color={color} isFirst isLast theme={theme}>
        <LayoutAnimationConfig skipEntering skipExiting>
          {/* One list, so a ticked task glides to its new place. */}
          {[
            ...open.map((task) => row(task, false)),
            <Animated.View key={NEXT} layout={GLIDE} style={{ paddingHorizontal: 6 }}>
              <NextTask circle={circle} project={project} me={me} color={color} fresh={fresh} giving={opened?.id === NEXT} onGive={(on) => setOpened(on ? { id: NEXT, what: 'people' } : null)} theme={theme} />
            </Animated.View>,
            done.length ? <Animated.View key="done" layout={GLIDE} entering={COMES}><FolderDone count={done.length} isOpen={doneOpen} onPress={() => setDoneOpen(!doneOpen)} theme={theme} /></Animated.View> : null,
            ...(doneOpen ? done.map((task) => row(task, true)) : []),
          ]}
        </LayoutAnimationConfig>
      </FolderPanel>
    </Animated.View>
  );
}

export function SharedFolder({ circle, project, me, isOpen, fresh, onToggle, onEdit, theme }: { circle: Circle; project: GroupProject; me: string; isOpen: boolean; fresh: boolean; onToggle: () => void; onEdit: () => void; theme: Theme }) {
  const { open, done } = tasksOf(project);
  const mine = open.filter((t) => t.assigneeId === me).length;
  const color = project.color ?? DEFAULT_COLOR;
  return (
    <Animated.View layout={GLIDE}>
      <FolderHead
        project={{ name: project.name, icon: project.icon ?? undefined, color }} done={done.length} total={project.tasks.length} isOpen={isOpen} onPress={onToggle} onLongPress={onEdit} theme={theme}
        aside={mine ? <Text style={{ color: theme.textMain, fontSize: 12, fontWeight: '700' }}>{tr('{count} for you', { count: mine })}</Text> : null}
        buttons={(
          <TouchableOpacity onPress={onEdit} hitSlop={12} accessibilityRole="button" accessibilityLabel={tr('Edit project')}>
            <Feather name="more-horizontal" size={20} color={theme.textSub} />
          </TouchableOpacity>
        )}
      />
      {isOpen ? <Body circle={circle} project={project} me={me} color={color} fresh={fresh} theme={theme} /> : null}
    </Animated.View>
  );
}
