/** Dragging the tasks of Today, the Inbox or a folder into order. Mount it only while it is open. */
import React, { useState } from 'react';
import { tr } from '../../lib/i18n';
import { placeFolder, placeTasks, unplaceTasks } from '../../lib/taskActions';
import { SEPARATOR, isDragged } from '../../lib/taskRules';
import type { Project, Task } from '../../store/useAppStore';
import { ReorderSheet, type ReorderItem } from '../ReorderSheet';
import type { Theme } from './shared';

/** A folder comes with its project, so its separators can be dragged along with the tasks. */
export type OrderRequest = { title: string; tasks: Task[]; place: 'rank' | 'todayRank'; project?: Project };

const taskItem = (t: Task): ReorderItem => ({ id: t.id, label: t.text, icon: 'circle', color: t.color });

function folderItems(tasks: Task[], project: Project): ReorderItem[] {
  const sections = project.sections ?? [];
  return [
    ...tasks.filter(t => !sections.some(s => s.id === t.sectionId)).map(taskItem),
    ...sections.flatMap(s => [{ id: SEPARATOR + s.id, label: s.name, separator: true }, ...tasks.filter(t => t.sectionId === s.id).map(taskItem)]),
  ];
}

export function OrderSheet({ title, tasks, place, project, theme, onClose }: OrderRequest & { theme: Theme; onClose: () => void }) {
  const [items] = useState(() => (project ? folderItems(tasks, project) : tasks.map(taskItem)));
  const [dragged, setDragged] = useState(() => isDragged(tasks, place));
  return (
    <ReorderSheet
      title={title}
      items={items}
      theme={theme}
      onReorder={(ids) => { if (project) placeFolder(project.id, ids); else placeTasks(ids, place); setDragged(true); }}
      reset={dragged ? { label: tr('Sort by urgency again'), onPress: () => { unplaceTasks(tasks.map(t => t.id), place); onClose(); } } : undefined}
      onClose={onClose}
    />
  );
}
