/** Dragging the tasks of Today, the Inbox or a folder into order. Mount it only while it is open. */
import React, { useState } from 'react';
import { tr } from '../../lib/i18n';
import { placeTasks, unplaceTasks } from '../../lib/taskActions';
import { isDragged } from '../../lib/taskRules';
import type { Task } from '../../store/useAppStore';
import { ReorderSheet } from '../ReorderSheet';
import type { Theme } from './shared';

export type OrderRequest = { title: string; tasks: Task[]; place: 'rank' | 'todayRank' };

export function OrderSheet({ title, tasks, place, theme, onClose }: OrderRequest & { theme: Theme; onClose: () => void }) {
  const [items] = useState(() => tasks.map(t => ({ id: t.id, label: t.text, icon: 'circle' as const, color: t.color })));
  const [dragged, setDragged] = useState(() => isDragged(tasks, place));
  return (
    <ReorderSheet
      title={title}
      items={items}
      theme={theme}
      onReorder={(ids) => { placeTasks(ids, place); setDragged(true); }}
      reset={dragged ? { label: tr('Sort by urgency again'), onPress: () => { unplaceTasks(items.map(i => i.id), place); onClose(); } } : undefined}
      onClose={onClose}
    />
  );
}
