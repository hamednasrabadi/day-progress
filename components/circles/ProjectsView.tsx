/** The other half of the Tasks tab: projects whose tasks the people of a circle share. */
import React, { useRef, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { tasksOf, type Circle, type GroupProject } from '../../lib/circles/rules';
import { tr } from '../../lib/i18n';
import type { Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import { EmptyState } from '../EmptyState';
import { CirclesList, NoCircles, useMyCircles } from './CirclesFrame';
import { GroupProjectSheet } from './GroupProjectSheet';
import { NewProjectSheet } from './NewProjectSheet';
import { Bar } from './shared';
import { StartSheet, type StartMode } from './StartSheet';

function ProjectCard({ circle, project, me, theme, onOpen }: { circle: Circle; project: GroupProject; me: string; theme: Theme; onOpen: () => void }) {
  const { open, done } = tasksOf(project);
  const total = project.tasks.length;
  const mine = open.filter((t) => t.assigneeId === me).length;
  const small = { color: theme.textSub, fontSize: 12, fontWeight: '600' as const };
  return (
    <TouchableOpacity onPress={onOpen} activeOpacity={0.7} accessibilityRole="button" accessibilityHint={tr('Opens the project')} style={{ backgroundColor: theme.surface, borderRadius: 20, borderWidth: 1, borderColor: theme.border, padding: 18, marginBottom: 14 }}>
      <Text numberOfLines={2} style={{ color: theme.textMain, fontSize: 18, fontWeight: '800', letterSpacing: -0.3, textAlign: 'left' }}>{project.name}</Text>
      <Text numberOfLines={1} style={[small, { marginTop: 4, marginBottom: 18, textAlign: 'left' }]}>{circle.title}</Text>
      <Bar done={done.length} total={total} theme={theme} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: 8 }}>
        <Text style={small}>{total ? tr('{done} of {total} done', { done: done.length, total }) : tr('No tasks yet.')}</Text>
        {mine ? <Text style={[small, { color: theme.textMain, fontWeight: '800' }]}>{tr('{count} for you', { count: mine })}</Text> : null}
      </View>
    </TouchableOpacity>
  );
}

/** `starting`: the form for a new project is open; the + in the header opens it too. Without a circle it is the form for one. */
export function ProjectsView({ theme, starting, onStart }: { theme: Theme; starting: boolean; onStart: (starting: boolean) => void }) {
  const mine = useMyCircles();
  const { list, me, signedOut, ready } = mine;
  const [circleForm, setCircleForm] = useState<StartMode>('create');
  const [openId, setOpenId] = useState<string | null>(null);
  const made = useRef<string | null>(null);
  // Which form it is stays as it was when it opened, also once the new circle is in the list.
  const [form, setForm] = useState<'circle' | 'project' | null>(null);
  if (!starting && form) setForm(null);
  if (starting && !form && ready) setForm(list.length ? 'project' : 'circle');

  const finished = ({ project: { tasks } }: { project: GroupProject }) => (tasks.length && tasks.every((t) => t.doneAt !== null) ? 1 : 0);
  const projects = list.flatMap((circle) => circle.projects.map((project) => ({ circle, project }))).sort((a, b) => finished(a) - finished(b) || b.project.at - a.project.at);
  const open = projects.find(({ project }) => project.id === openId);

  // The new project opens once the form is gone: iOS shows one window at a time.
  const closeForm = () => { onStart(false); if (made.current) setOpenId(made.current); made.current = null; };
  const startCircle = (mode: StartMode) => { setCircleForm(mode); onStart(true); };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <CirclesList mine={mine} theme={theme} signIn={{ scene: 'folder', title: tr('Projects, together'), body: tr('Share tasks with the people of a circle, and see who does what. It needs an account.') }}>
        {projects.length ? projects.map(({ circle, project }) => <ProjectCard key={project.id} circle={circle} project={project} me={me!} theme={theme} onOpen={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setOpenId(project.id); }} />)
          : list.length ? <EmptyState scene="folder" title={tr('No group projects yet.')} body={tr('Everyone in the circle sees its tasks, who does them, and what is done.')} theme={theme} action={{ label: tr('New project'), onPress: () => onStart(true) }} />
          : <NoCircles scene="folder" title={tr('A circle comes first')} body={tr('A group project belongs to a circle. Create one, or join with a code.')} theme={theme} onStart={startCircle} />}
      </CirclesList>
      {open && me ? <GroupProjectSheet key={open.project.id} circle={open.circle} project={open.project} me={me} theme={theme} onClose={() => setOpenId(null)} /> : null}
      {form === 'project' ? <NewProjectSheet circles={list} theme={theme} onClose={closeForm} onMade={(id) => { made.current = id; }} /> : null}
      {form === 'circle' && !signedOut ? <StartSheet key={circleForm} mode={circleForm} theme={theme} onClose={() => { setCircleForm('create'); onStart(false); }} onStarted={() => {}} /> : null}
    </View>
  );
}
