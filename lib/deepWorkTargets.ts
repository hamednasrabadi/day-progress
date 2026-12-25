/** What a Deep Work session can be for, grouped the way people look for it. Pure. */
import type { Challenge, DeepWorkIntent, DeepWorkSession, Habit, Task } from '../store/useAppStore';
import { isInToday, isLive, sortTasks } from './taskRules';

export type Target = { intent: DeepWorkIntent; id?: string; title: string; color?: string; day?: string; progress?: { current: number; target: number; unit: string } };
export type TargetGroup = { key: 'today' | 'recent' | 'tasks' | 'habits' | 'goals'; items: Target[] };

/** Arabic and Persian letter forms, half-spaces, digits and case don't matter when searching. */
export const foldText = (text: string) => text.toLowerCase()
  .replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[\u200c\s]+/g, ' ')
  .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06f0)).trim();

const RECENT = 4;
const keyOf = (t: { intent: DeepWorkIntent; id?: string }) => `${t.intent}:${t.id}`;

export function targetGroups({ tasks, habits, challenges, sessions, today, now, query }: {
  tasks: Task[]; habits: Habit[]; challenges: Challenge[]; sessions: DeepWorkSession[]; today: string; now: number; query: string;
}): TargetGroup[] {
  const open = sortTasks(tasks.filter(t => isLive(t) && !t.completed && t.text.trim()), now);
  const ofTask = (t: Task): Target => ({ intent: 'task', id: t.id, title: t.text, color: t.color, day: t.deadlineDate || undefined });
  const all: Record<'tasks' | 'habits' | 'goals', Target[]> = {
    tasks: open.map(ofTask),
    habits: habits.filter(h => h.status === 'active').map(h => ({ intent: 'habit', id: h.id, title: h.title, color: h.color })),
    goals: challenges.filter(c => c.deadState === 'active' || c.deadState === 'resurrected')
      .map(c => ({ intent: 'challenge', id: c.id, title: c.title, color: c.color, progress: { current: c.current, target: c.target, unit: c.unit } })),
  };
  const byKey = new Map([...all.tasks, ...all.habits, ...all.goals].map(t => [keyOf(t), t]));
  const recentKeys = new Set([...sessions].sort((a, b) => b.startedAt - a.startedAt).map(s => keyOf({ intent: s.intent, id: s.intentTargetId })));
  const recent = [...recentKeys].flatMap(key => byKey.get(key) ?? []).slice(0, RECENT);

  const words = foldText(query).split(' ').filter(Boolean);
  const listed = new Set<string>();
  const group = (key: TargetGroup['key'], items: Target[]): TargetGroup => ({
    key,
    items: items.filter((t) => {
      const title = foldText(t.title);
      if (listed.has(keyOf(t)) || !words.every(w => title.includes(w))) return false;
      listed.add(keyOf(t));
      return true;
    }),
  });
  return [
    group('today', open.filter(t => isInToday(t, today)).map(ofTask)),
    group('recent', recent), group('tasks', all.tasks), group('habits', all.habits), group('goals', all.goals),
  ].filter(g => g.items.length > 0);
}
