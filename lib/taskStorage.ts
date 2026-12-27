/** The archived folders in the storage of the Tasks tab, as a flat list. Pure, so scripts/verify-tasks.mjs can load it. */
import type { Project, Task } from '../store/useAppStore';

export type ArchivedFolderRow =
  | { type: 'label'; id: string; isDone: boolean; count: number }
  | { type: 'folder'; id: string; project: Project; total: number; done: number; isDone: boolean; isOpen: boolean }
  | { type: 'child'; id: string; task: Task; isFirst: boolean; isLast: boolean; /** The folder's, for the colour of its edge. */ isDone: boolean };

/** Unfinished ones first: they might be taken up again. The two kinds have a line above them only when both are there. */
export function archivedFolderRows(projects: Project[], tasks: Task[], openId: string | null): ArchivedFolderRow[] {
  const archived = projects.filter(p => p.status === 'archived');
  const own = new Map(archived.map((p): [string, Task[]] => [p.id, []]));
  for (const t of tasks) if (t.projectId && t.status !== 'trash') own.get(t.projectId)?.push(t);
  const folders = archived.map((project) => {
    const inside = own.get(project.id)!;
    const done = inside.filter(t => t.completed).length;
    return { project, inside, done, isDone: inside.length > 0 && done === inside.length };
  });
  const kinds = [false, true].map(isDone => ({ isDone, list: folders.filter(f => f.isDone === isDone) }));
  const labelled = kinds.every(k => k.list.length > 0);
  return kinds.flatMap(({ isDone, list }): ArchivedFolderRow[] => [
    ...(labelled ? [{ type: 'label' as const, id: isDone ? 'done' : 'pending', isDone, count: list.length }] : []),
    ...list.flatMap(({ project, inside, done }): ArchivedFolderRow[] => [
      { type: 'folder', id: project.id, project, total: inside.length, done, isDone, isOpen: project.id === openId },
      ...(project.id === openId ? inside.map((task, i) => ({ type: 'child' as const, id: task.id, task, isFirst: i === 0, isLast: i === inside.length - 1, isDone })) : []),
    ]),
  ]);
}
