/** The other half of the Tasks tab: the folders of each circle, whose tasks its people share. They open in place, one at a time. */
import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';
import { tasksOf, type Circle } from '../../lib/circles/rules';
import { num, tr } from '../../lib/i18n';
import { Text } from '../../lib/typography';
import { Avatar } from '../Avatar';
import { EmptyState } from '../EmptyState';
import type { Theme } from '../tasks/shared';
import { CirclesList, NoCircles, useMyCircles } from './CirclesFrame';
import { ProjectForm } from './ProjectForm';
import { GLIDE, SharedFolder } from './SharedFolder';
import { colorOf } from './shared';
import { StartSheet, type StartMode } from './StartSheet';

const FACES = 4;

/** Whose folders these are: the circle's name, and its people. */
function CircleHead({ circle, theme }: { circle: Circle; theme: Theme }) {
  const { members } = circle;
  const shown = members.length > FACES ? members.slice(0, FACES - 1) : members;
  return (
    <View accessible style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 26, paddingHorizontal: 4, marginBottom: 12 }}>
      <Text numberOfLines={1} style={{ flex: 1, color: theme.textSub, fontSize: 13, fontWeight: '800', textAlign: 'left' }}>{circle.title}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {shown.map((m, i) => (
          <View key={m.id} accessibilityLabel={m.name} style={{ marginStart: i ? -7 : 0, padding: 2, borderRadius: 13, backgroundColor: theme.bg }}><Avatar name={m.name} color={colorOf(circle, m)} size={22} theme={theme} /></View>
        ))}
        {members.length > shown.length ? <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '700', marginStart: 4 }}>{`+${num(members.length - shown.length)}`}</Text> : null}
      </View>
    </View>
  );
}

/** `starting`: the form for a new project is open; the + in the header opens it too. Without a circle it is the form for one. */
export function ProjectsView({ theme, starting, onStart }: { theme: Theme; starting: boolean; onStart: (starting: boolean) => void }) {
  const mine = useMyCircles();
  const { list, me, signedOut, ready } = mine;
  const [circleForm, setCircleForm] = useState<StartMode>('create');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [freshId, setFreshId] = useState<string | null>(null);
  const made = useRef<string | null>(null);
  // Which form it is stays as it was when it opened, also once the new circle is in the list.
  const [form, setForm] = useState<'circle' | 'project' | null>(null);
  if (!starting && form) setForm(null);
  if (starting && !form && ready) setForm(list.length ? 'project' : 'circle');

  const withFolders = list.filter((c) => c.projects.length);
  const all = withFolders.flatMap((circle) => circle.projects.map((project) => ({ circle, project })));
  // The first one with something for this person is open at the start, or the only one. After that it is their list.
  const [openId, setOpenId] = useState<string | null>();
  if (openId === undefined && ready && all.length) setOpenId((all.find(({ project }) => tasksOf(project).open.some((t) => t.assigneeId === me)) ?? (all.length === 1 ? all[0] : undefined))?.project.id ?? null);
  const editing = all.find(({ project }) => project.id === editingId);

  // The new folder opens once the form is gone, ready to write in.
  const closeForm = () => { onStart(false); if (made.current) { setOpenId(made.current); setFreshId(made.current); } made.current = null; };
  const startCircle = (mode: StartMode) => { setCircleForm(mode); onStart(true); };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <CirclesList mine={mine} theme={theme} signIn={{ scene: 'folder', title: tr('Projects, together'), body: tr('Share tasks with the people of a circle, and see who does what. It needs an account.') }}>
        {all.length ? withFolders.map((circle) => (
          <Animated.View key={circle.id} layout={GLIDE} style={{ marginBottom: 12 }}>
            <CircleHead circle={circle} theme={theme} />
            {circle.projects.map((project) => (
              <SharedFolder
                key={project.id} circle={circle} project={project} me={me!} isOpen={project.id === openId} fresh={project.id === freshId} theme={theme}
                onToggle={() => { setFreshId(null); setOpenId(project.id === openId ? null : project.id); }} onEdit={() => setEditingId(project.id)}
              />
            ))}
          </Animated.View>
        ))
          : list.length ? <EmptyState scene="folder" title={tr('No group projects yet.')} body={tr('Everyone in the circle sees its tasks, who does them, and what is done.')} theme={theme} action={{ label: tr('New project'), onPress: () => onStart(true) }} />
          : <NoCircles scene="folder" title={tr('A circle comes first')} body={tr('A group project belongs to a circle. Create one, or join with a code.')} theme={theme} onStart={startCircle} />}
      </CirclesList>
      {editing ? <ProjectForm key={editing.project.id} circles={[editing.circle]} project={editing.project} canDelete={editing.project.madeBy === me || editing.circle.ownerId === me} theme={theme} onClose={() => setEditingId(null)} /> : null}
      {form === 'project' ? <ProjectForm circles={list} theme={theme} onClose={closeForm} onMade={(id) => { made.current = id; }} /> : null}
      {form === 'circle' && !signedOut ? <StartSheet key={circleForm} mode={circleForm} theme={theme} onClose={() => { setCircleForm('create'); onStart(false); }} onStarted={() => {}} /> : null}
    </View>
  );
}
