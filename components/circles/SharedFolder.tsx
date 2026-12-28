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
import { SECTIONS_PER_PROJECT, SECTION_NAME_LENGTH, TASKS_PER_PROJECT, TASK_LENGTH, canWrite, matches, partsOf, tasksOf, type Circle, type GroupProject, type GroupSection, type GroupTask, type TaskFilter } from '../../lib/circles/rules';
import { getFormatDateStr } from '../../lib/days';
import { inkOn } from '../../lib/color';
import { num, tr } from '../../lib/i18n';
import { DEFAULT_COLOR } from '../../lib/palette';
import { inputAlignFor, inputIsRtl, persianSafeInputStyle } from '../../lib/rtl';
import { ARRIVE_AFTER, ARRIVE_MS, GLIDE_MS, LEAVE_MS } from '../../lib/rowMotion';
import { Text, TextInput } from '../../lib/typography';
import { FolderDone, FolderHead, FolderPanel } from '../tasks/FolderMark';
import { SeparatorModal } from '../tasks/SeparatorModal';
import { rtlTextStyle, type Theme } from '../tasks/shared';
import { IntoView } from './CirclesFrame';
import { ProjectActivity } from './ProjectActivity';
import { ProjectOrder } from './ProjectOrder';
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
function NextTask({ circle, project, sectionId, me, color, giving, onGive, fresh, theme }: { circle: Circle; project: GroupProject; /** The separator it is written under; none when the line is above them all. */ sectionId: string | null; me: string; color: string; giving: boolean; onGive: (giving: boolean) => void; /** Just made: ready to write in. */ fresh: boolean; theme: Theme }) {
  const draft = sectionId ? `${project.id} ${sectionId}` : project.id;
  const [text, write] = useState(drafts.get(draft) ?? '');
  const [forId, setForId] = useState<string | null>(null);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const full = project.tasks.length >= TASKS_PER_PROJECT;
  // A moment later: Android opens no keyboard while the form's window is still going.
  useEffect(() => { if (!fresh) return; const timer = setTimeout(() => input.current?.focus(), 120); return () => clearTimeout(timer); }, [fresh]);
  const ready = !!text.trim() && !full;
  const setText = (words: string) => { drafts.set(draft, words); write(words); };
  const add = () => {
    if (!ready) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    circles.addTask(circle.id, project.id, text, forId, sectionId);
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

/** A separator: its name, how many tasks stand under it, and a + to write one there. A tap on the name renames it. */
function SectionHead({ section, count, adding, readOnly, onAdd, onEdit, theme }: { section: GroupSection; count: number; adding: boolean; /** For someone who only looks. */ readOnly: boolean; onAdd: () => void; onEdit: () => void; theme: Theme }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8, minHeight: 40 }}>
      <TouchableOpacity onPress={onEdit} disabled={readOnly} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={section.name} accessibilityHint={readOnly ? undefined : tr('Edit separator')} style={{ flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 }}>
        <Text numberOfLines={1} style={[{ flexShrink: 1, color: theme.textMain, fontSize: 13, fontWeight: '800' }, rtlTextStyle(section.name)]}>{section.name}</Text>
        {count > 0 ? <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '700' }}>{num(count)}</Text> : null}
      </TouchableOpacity>
      <View style={{ flex: 1, height: 1, backgroundColor: theme.border }} />
      {readOnly ? null : (
        <TouchableOpacity onPress={onAdd} hitSlop={12} accessibilityRole="button" accessibilityState={{ expanded: adding }} accessibilityLabel={tr('Add Task to {name}', { name: section.name })}>
          <Feather name={adding ? 'minus' : 'plus'} size={16} color={theme.textSub} />
        </TouchableOpacity>
      )}
    </View>
  );
}

function Body({ circle, project, me, color, fresh, filter, theme }: { circle: Circle; project: GroupProject; me: string; color: string; fresh: boolean; filter: TaskFilter; theme: Theme }) {
  // One thing is open at a time: under a task, or under the line that is being written.
  const [opened, setOpened] = useState<{ id: string; what: Opened } | null>(null);
  const [doneOpen, setDoneOpen] = useState(false);
  // The separator whose line for the next task is open, and the form to make or change one.
  const [addingTo, setAddingTo] = useState<string | null>(null);
  const [separator, setSeparator] = useState<{ section?: GroupSection } | null>(null);
  const [ordering, setOrdering] = useState(false);
  const writer = canWrite(circle, me);
  const { open, done } = tasksOf(project, useSettled(project.tasks));
  // A filtered folder is for looking and ticking: nothing is written in it.
  const filtering = filter !== 'all';
  const today = getFormatDateStr();
  const parts = partsOf(project, filtering ? open.filter((t) => matches(t, filter, me, today)) : open, !filtering);
  const row = (task: GroupTask, settled: boolean) => (
    <Animated.View key={task.id} layout={GLIDE} entering={COMES} exiting={GOES} style={{ paddingHorizontal: 6 }}>
      <SharedTask circle={circle} project={project} task={task} me={me} settled={settled} opened={opened?.id === task.id ? opened.what : null} onOpen={(what) => setOpened(what && { id: task.id, what })} theme={theme} />
    </Animated.View>
  );
  const items: React.ReactNode[] = [];
  for (const { section, tasks } of parts) {
    if (section) {
      items.push(
        <Animated.View key={`part ${section.id}`} layout={GLIDE} style={{ paddingHorizontal: 6 }}>
          <SectionHead section={section} count={tasks.length} adding={addingTo === section.id} readOnly={!writer} onAdd={() => { Haptics.selectionAsync(); setAddingTo(addingTo === section.id ? null : section.id); }} onEdit={() => setSeparator({ section })} theme={theme} />
        </Animated.View>,
      );
    }
    items.push(...tasks.map((task) => row(task, false)));
    // The line above the separators writes under none; each separator opens its own with its +.
    const line = section ? `${NEXT} ${section.id}` : NEXT;
    if (!filtering && writer && (!section || addingTo === section.id)) {
      items.push(
        <Animated.View key={line} layout={GLIDE} style={{ paddingHorizontal: 6 }}>
          <NextTask circle={circle} project={project} sectionId={section?.id ?? null} me={me} color={color} fresh={section ? true : fresh} giving={opened?.id === line} onGive={(on) => setOpened(on ? { id: line, what: 'people' } : null)} theme={theme} />
        </Animated.View>,
      );
    }
  }
  const sections = project.sections ?? [];
  return (
    <Animated.View entering={FadeIn.duration(160)}>
      <FolderPanel color={color} isFirst isLast theme={theme}>
        <LayoutAnimationConfig skipEntering skipExiting>
          {/* One list, so a ticked task glides to its new place. */}
          {[
            ...items,
            !filtering && writer && sections.length < SECTIONS_PER_PROJECT ? (
              <Animated.View key="new-separator" layout={GLIDE} style={{ paddingHorizontal: 6 }}>
                <TouchableOpacity onPress={() => { Haptics.selectionAsync(); setSeparator({}); }} activeOpacity={0.7} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40 }}>
                  <Feather name="minus" size={14} color={theme.textSub} />
                  <Text style={{ color: theme.textSub, fontSize: 12.5, fontWeight: '700' }}>{tr('New separator')}</Text>
                </TouchableOpacity>
              </Animated.View>
            ) : null,
            !filtering && writer && open.length + sections.length > 1 ? (
              <Animated.View key="reorder" layout={GLIDE} style={{ paddingHorizontal: 6 }}>
                <TouchableOpacity onPress={() => { Haptics.selectionAsync(); setOrdering(true); }} activeOpacity={0.7} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40 }}>
                  <Feather name="menu" size={14} color={theme.textSub} />
                  <Text style={{ color: theme.textSub, fontSize: 12.5, fontWeight: '700' }}>{tr('Reorder')}</Text>
                </TouchableOpacity>
              </Animated.View>
            ) : null,
            done.length && !filtering ? <Animated.View key="done" layout={GLIDE} entering={COMES}><FolderDone count={done.length} isOpen={doneOpen} onPress={() => setDoneOpen(!doneOpen)} theme={theme} /></Animated.View> : null,
            ...(doneOpen && !filtering ? done.map((task) => row(task, true)) : []),
            !filtering ? <Animated.View key="activity" layout={GLIDE}><ProjectActivity circle={circle} project={project} me={me} theme={theme} /></Animated.View> : null,
          ]}
        </LayoutAnimationConfig>
      </FolderPanel>
      {ordering ? <ProjectOrder circle={circle} project={project} theme={theme} onClose={() => setOrdering(false)} /> : null}
      {separator ? (
        <SeparatorModal
          projectId={project.id} section={separator.section} theme={theme} onClose={() => setSeparator(null)}
          actions={{
            add: (name) => setAddingTo(circles.addSection(circle.id, project.id, name)),
            rename: (id, name) => circles.renameSection(circle.id, project.id, id, name),
            remove: (id) => { if (addingTo === id) setAddingTo(null); circles.removeSection(circle.id, project.id, id); },
            maxLength: SECTION_NAME_LENGTH,
          }}
        />
      ) : null}
    </Animated.View>
  );
}

export function SharedFolder({ circle, project, me, isOpen, fresh, filter, onToggle, onEdit, theme }: { circle: Circle; project: GroupProject; me: string; isOpen: boolean; fresh: boolean; filter: TaskFilter; onToggle: () => void; onEdit: () => void; theme: Theme }) {
  const { open, done } = tasksOf(project);
  const filtering = filter !== 'all';
  // Under a filter a folder shows only what matches, and stays away when nothing does.
  if (filtering && !open.some((t) => matches(t, filter, me, getFormatDateStr()))) return null;
  const mine = open.filter((t) => t.assigneeId === me).length;
  const color = project.color ?? DEFAULT_COLOR;
  const writer = canWrite(circle, me);
  return (
    <Animated.View layout={GLIDE}>
      <FolderHead
        project={{ name: project.name, icon: project.icon ?? undefined, color }} done={done.length} total={project.tasks.length} isOpen={isOpen || filtering} onPress={onToggle} onLongPress={writer ? onEdit : undefined} theme={theme}
        aside={mine ? <Text style={{ color: theme.textMain, fontSize: 12, fontWeight: '700' }}>{tr('{count} for you', { count: mine })}</Text> : null}
        buttons={writer ? (
          <TouchableOpacity onPress={onEdit} hitSlop={12} accessibilityRole="button" accessibilityLabel={tr('Edit project')}>
            <Feather name="more-horizontal" size={20} color={theme.textSub} />
          </TouchableOpacity>
        ) : undefined}
      />
      {isOpen || filtering ? <Body circle={circle} project={project} me={me} color={color} fresh={fresh} filter={filter} theme={theme} /> : null}
    </Animated.View>
  );
}
