/** The other half of the Tasks tab: circles made for shared projects, each with its own people, invite code and folders. A folder opens in place, one at a time. */
import React, { useRef, useState } from 'react';
import { ScrollView, TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import Animated from 'react-native-reanimated';
import { canWrite, countsOf, inUse, keptOf, matches, tasksOf, type Circle, type GroupProject, type TaskFilter } from '../../lib/circles/rules';
import { getFormatDateStr } from '../../lib/days';
import { num, tr } from '../../lib/i18n';
import { Text } from '../../lib/typography';
import { Avatar } from '../Avatar';
import type { Theme } from '../tasks/shared';
import { CircleWindows, CirclesList, NoCircles, useMyCircles } from './CirclesFrame';
import { ProjectForm } from './ProjectForm';
import { GLIDE, SharedFolder } from './SharedFolder';
import { FolderIcon } from '../tasks/FolderMark';
import { colorOf } from './shared';
import type { StartMode } from './StartSheet';

const FACES = 4;

/** Whose folders these are: the circle's name, and its people. A tap opens the circle, where the invite code is. */
function CircleHead({ circle, onOpen, theme }: { circle: Circle; onOpen: () => void; theme: Theme }) {
  const { members } = circle;
  const shown = members.length > FACES ? members.slice(0, FACES - 1) : members;
  return (
    <TouchableOpacity onPress={onOpen} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={circle.title} accessibilityHint={tr('Opens the circle')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, paddingHorizontal: 4, marginBottom: 4 }}>
      <Text numberOfLines={1} style={{ flex: 1, color: theme.textMain, fontSize: 15, fontWeight: '800', textAlign: 'left' }}>{circle.title}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {shown.map((m, i) => (
          <View key={m.id} style={{ marginStart: i ? -7 : 0, padding: 2, borderRadius: 13, backgroundColor: theme.bg }}><Avatar name={m.name} color={colorOf(circle, m)} size={22} theme={theme} /></View>
        ))}
        {members.length > shown.length ? <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '700', marginStart: 4 }}>{`+${num(members.length - shown.length)}`}</Text> : null}
      </View>
      <Feather name="user-plus" size={18} color={theme.textMain} />
    </TouchableOpacity>
  );
}

/** Projects out of the way (archived) or kept to start others from (templates), folded under the ones in use. A tap opens the sheet where they come back. */
function Kept({ circle, onOpen, theme }: { circle: Circle; onOpen: (project: GroupProject) => void; theme: Theme }) {
  const [open, setOpen] = useState(false);
  const kept = keptOf(circle);
  if (!kept.length) return null;
  return (
    <Animated.View layout={GLIDE}>
      <TouchableOpacity onPress={() => { Haptics.selectionAsync(); setOpen(!open); }} activeOpacity={0.7} accessibilityRole="button" accessibilityState={{ expanded: open }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 4 }}>
        <Feather name={open ? 'chevron-down' : 'chevron-right'} size={16} color={theme.textSub} />
        <Text style={{ color: theme.textSub, fontSize: 13.5, fontWeight: '700' }}>{tr('Archived and templates')}{` ${num(kept.length)}`}</Text>
      </TouchableOpacity>
      {open ? kept.map((p) => (
        <TouchableOpacity key={p.id} onPress={() => onOpen(p)} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={p.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, paddingStart: 28, paddingEnd: 4 }}>
          <FolderIcon icon={p.icon ?? undefined} color={p.color ?? theme.textSub} size={16} />
          <Text numberOfLines={1} style={{ flex: 1, color: theme.textMain, fontSize: 14, fontWeight: '600', textAlign: 'left' }}>{p.name}</Text>
          <Text style={{ color: theme.textSub, fontSize: 11.5, fontWeight: '700' }}>{p.state === 'template' ? tr('Template') : tr('Archived')}</Text>
        </TouchableOpacity>
      )) : null}
    </Animated.View>
  );
}

const FILTERS: readonly TaskFilter[] = ['all', 'mine', 'overdue', 'blocked'];

/** One row over all the folders: everything, or only what is mine, late, or stuck. */
function Filters({ value, counts, onChange, theme }: { value: TaskFilter; counts: Record<TaskFilter, number>; onChange: (filter: TaskFilter) => void; theme: Theme }) {
  const name = (f: TaskFilter) => (f === 'all' ? tr('All') : f === 'mine' ? tr('Mine') : f === 'overdue' ? tr('Overdue') : tr('Blocked'));
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, marginBottom: 14 }} contentContainerStyle={{ gap: 8 }}>
      {FILTERS.map((f) => {
        const on = f === value;
        const count = f === 'all' ? 0 : counts[f];
        return (
          <TouchableOpacity key={f} onPress={() => { Haptics.selectionAsync(); onChange(f); }} activeOpacity={0.7} accessibilityRole="radio" accessibilityState={{ checked: on }} style={{ height: 32, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1, borderColor: on ? theme.textMain : theme.border, backgroundColor: on ? theme.textMain : 'transparent', justifyContent: 'center' }}>
            <Text style={{ color: on ? theme.bg : theme.textSub, fontSize: 12.5, fontWeight: '700' }}>{name(f)}{count ? ` ${num(count)}` : ''}</Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

/** `starting` is the form to start or join a circle; the + in the header opens it, as in Habits. */
export function ProjectsView({ theme, starting, onStart, jump }: { theme: Theme; starting: StartMode | null; onStart: (mode: StartMode | null) => void; /** Asked from outside to open this project (a task in Personal that comes from it). */ jump?: { projectId: string; nonce: number } }) {
  const mine = useMyCircles('tasks');
  const { list, me, ready } = mine;
  const [circleId, setCircleId] = useState<string | null>(null);
  const [addingTo, setAddingTo] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [freshId, setFreshId] = useState<string | null>(null);
  const [filter, setFilter] = useState<TaskFilter>('all');
  const jumped = useRef(0);
  const made = useRef<string | null>(null);

  const all = list.flatMap((circle) => inUse(circle).map((project) => ({ circle, project })));
  // The first one with something for this person is open at the start, or the only one. After that it is their list.
  const [openId, setOpenId] = useState<string | null>();
  if (openId === undefined && ready && all.length) setOpenId((all.find(({ project }) => tasksOf(project).open.some((t) => t.assigneeId === me)) ?? (all.length === 1 ? all[0] : undefined))?.project.id ?? null);
  const counts = me ? countsOf(all.map((a) => a.project), me, getFormatDateStr()) : null;
  if (jump && jump.nonce !== jumped.current && all.some(({ project }) => project.id === jump.projectId)) {
    jumped.current = jump.nonce;
    setFilter('all'); setFreshId(null); setOpenId(jump.projectId);
  }
  const editing = list.flatMap((circle) => circle.projects.map((project) => ({ circle, project }))).find(({ project }) => project.id === editingId);
  const adding = list.find((c) => c.id === addingTo);

  // The new folder opens once the form is gone, ready to write in.
  const closeForm = () => { setAddingTo(null); if (made.current) { setOpenId(made.current); setFreshId(made.current); } made.current = null; };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <CirclesList mine={mine} theme={theme} signIn={{ scene: 'folder', title: tr('Projects, together'), body: tr('Share tasks with the people of a circle, and see who does what. It needs an account.') }}>
        {list.length && all.length ? <Filters value={filter} counts={counts!} onChange={setFilter} theme={theme} /> : null}
        {list.length && counts && filter !== 'all' && !counts[filter] ? <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '600', paddingVertical: 8 }}>{tr('Nothing here.')}</Text> : null}
        {list.length ? list.map((circle) => (filter !== 'all' && !inUse(circle).some((p) => p.tasks.some((t) => t.doneAt === null && matches(t, filter, me!, getFormatDateStr()))) ? null : (
          <Animated.View key={circle.id} layout={GLIDE} style={{ marginBottom: 24 }}>
            <CircleHead circle={circle} onOpen={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setCircleId(circle.id); }} theme={theme} />
            {inUse(circle).map((project) => (
              <SharedFolder
                key={project.id} circle={circle} project={project} me={me!} isOpen={project.id === openId} fresh={project.id === freshId} filter={filter} theme={theme}
                onToggle={() => { setFreshId(null); setOpenId(project.id === openId ? null : project.id); }} onEdit={() => setEditingId(project.id)}
              />
            ))}
            {filter !== 'all' ? null : <Kept circle={circle} onOpen={(p) => setEditingId(p.id)} theme={theme} />}
            {filter !== 'all' || !canWrite(circle, me) ? null : <Animated.View layout={GLIDE}>
              <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setAddingTo(circle.id); }} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={tr('New project')} accessibilityHint={circle.title} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 4 }}>
                <Feather name="folder-plus" size={18} color={theme.textSub} />
                <Text style={{ color: theme.textSub, fontSize: 14, fontWeight: '700' }}>{tr('New project')}</Text>
              </TouchableOpacity>
            </Animated.View>}
          </Animated.View>
        )))
          : <NoCircles scene="folder" title={tr('A circle comes first')} body={tr('A group project belongs to a circle. Create one, or join with a code.')} theme={theme} onStart={onStart} />}
      </CirclesList>
      {editing ? <ProjectForm key={editing.project.id} circle={editing.circle} project={editing.project} canDelete={editing.project.madeBy === me || editing.circle.ownerId === me} theme={theme} onClose={() => setEditingId(null)} /> : null}
      {adding ? <ProjectForm key={adding.id} circle={adding} theme={theme} onClose={closeForm} onMade={(id) => { made.current = id; }} /> : null}
      <CircleWindows kind="tasks" mine={mine} starting={starting} onStart={onStart} openId={circleId} onOpen={setCircleId} theme={theme} />
    </View>
  );
}
