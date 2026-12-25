/** Dragging the tasks of Today, the Inbox or a folder into order. Mount it only while it is open. */
import React, { useState } from 'react';
import { tr } from '../../lib/i18n';
import { placeFolder, placeTasks, unplaceTasks } from '../../lib/taskActions';
import { SEPARATOR, isDragged, settleOrder } from '../../lib/taskRules';
import type { Project, Task } from '../../store/useAppStore';
import { ReorderSheet, type ReorderAction, type ReorderItem } from '../ReorderSheet';
import type { Theme } from './shared';

/** A folder comes with its project, so its separators can be dragged along with the tasks. */
export type OrderRequest = { title: string; tasks: Task[]; place: 'rank' | 'todayRank'; project?: Project };

function listItems(tasks: Task[], project?: Project): ReorderItem[] {
  // The link shows which rows move together.
  const taskItem = (t: Task): ReorderItem => ({ id: t.id, label: t.text, icon: t.chainId && tasks.some(x => x !== t && x.chainId === t.chainId) ? 'link' : 'circle', color: t.color });
  if (!project) return tasks.map(taskItem);
  const sections = project.sections ?? [];
  return [
    ...tasks.filter(t => !sections.some(s => s.id === t.sectionId)).map(taskItem),
    ...sections.flatMap(s => [{ id: SEPARATOR + s.id, label: s.name, separator: true }, ...tasks.filter(t => t.sectionId === s.id).map(taskItem)]),
  ];
}

export function OrderSheet({ title, tasks, place, project, theme, onAddSeparator, onClose }: OrderRequest & {
  theme: Theme; onAddSeparator: (projectId: string) => void; onClose: () => void;
}) {
  const [items] = useState(() => listItems(tasks, project));
  const [dragged, setDragged] = useState(() => isDragged(tasks, place));
  // A chain keeps its order: drop one of its tasks somewhere and the others come along.
  const save = (ids: string[], moved: string) => {
    const settled = settleOrder(ids, tasks, moved);
    if (project) placeFolder(project.id, settled); else placeTasks(settled, place);
    setDragged(true);
    return settled;
  };
  const actions: ReorderAction[] = [];
  if (project) actions.push({ icon: 'minus', label: tr('Add separator'), onPress: () => { onClose(); onAddSeparator(project.id); } });
  if (dragged) actions.push({ icon: 'rotate-ccw', label: tr('Sort by urgency again'), onPress: () => { unplaceTasks(tasks.map(t => t.id), place); onClose(); } });
  return (
    <ReorderSheet
      title={title}
      items={items}
      theme={theme}
      actions={actions}
      onReorder={save}
      onClose={onClose}
    />
  );
}
