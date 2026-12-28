/** Dragging the open tasks and separators of a shared project into order. Mount it only while it is open. Each drop is sent at once. */
import React, { useRef } from 'react';
import { circles } from '../../lib/circles';
import { SEPARATOR, partsOf, placement, tasksOf, type Circle, type GroupProject } from '../../lib/circles/rules';
import { tr } from '../../lib/i18n';
import { DEFAULT_COLOR } from '../../lib/palette';
import { ReorderSheet, type ReorderItem } from '../ReorderSheet';
import type { Theme } from '../tasks/shared';

export function ProjectOrder({ circle, project, theme, onClose }: { circle: Circle; project: GroupProject; theme: Theme; onClose: () => void }) {
  // What the drop is worked out from is the project as it is now, not as it was when the sheet opened.
  const latest = useRef(project);
  latest.current = project;
  const color = project.color ?? DEFAULT_COLOR;
  const items = useRef<ReorderItem[]>(partsOf(project, tasksOf(project).open).flatMap(({ section, tasks }) => [
    ...(section ? [{ id: SEPARATOR + section.id, label: section.name, separator: true } as ReorderItem] : []),
    ...tasks.map((t): ReorderItem => ({ id: t.id, label: t.body, icon: 'circle', color })),
  ])).current;
  const save = (ids: string[], moved: string) => {
    const change = placement(latest.current, ids, moved);
    if (!change) return;
    if ('task' in change) circles.editTask(circle.id, project.id, change.task.id, change.task.patch);
    else circles.placeSection(circle.id, project.id, change.section.id, change.section.pos);
  };
  return <ReorderSheet title={tr('Reorder {name}', { name: project.name })} items={items} theme={theme} onReorder={save} onClose={onClose} />;
}
