/**
 * What was ticked on the home screen (modules/dawn-widget), done in the store as if it had been
 * ticked in the app. The same tick may come twice, when the app ended before it could say it was
 * done: each one says how things should be, not what to flip.
 */
import { flushStore, useAppStore } from '../store/useAppStore';
import { getFormatDateStr } from './days';
import { completionsOn } from './pactRules';

export type WidgetTick = {
  /** Counts up; the app reports back the last one it did. */
  n: number;
  /** `later`: an intent moved to tomorrow. */
  kind: 'task' | 'habit' | 'plan' | 'later';
  id: string;
  /** The day it was ticked for, and the moment. */
  day: string; at: number;
  on: boolean;
  /** Habits: how often it is done that day. */
  count: number;
};

function findIntent(id: string, day: string) {
  const find = () => useAppStore.getState().intents.find(i => i.id === id);
  // Past midnight the widget shows today's copy before the app has made it.
  if (!find() && day === getFormatDateStr()) useAppStore.getState().rollIntentsToToday();
  return find();
}

function applyTick({ kind, id, day, at, on, count }: WidgetTick): void {
  const s = useAppStore.getState();
  if (kind === 'task') {
    const task = s.tasks.find(t => t.id === id);
    if (!on) s.reopenTask(id);
    // A repeating task is open again after its tick; `at` tells that this one was counted.
    else if (task && !task.completed && task.lastDoneAt !== at) s.completeTask(id, at);
  } else if (kind === 'habit') {
    const habit = s.habits.find(h => h.id === id);
    if (!habit) return;
    const done = completionsOn(habit, day);
    if (!on) { if (done > 0) s.toggleHabitAction(id, 'pending', day); return; }
    for (let i = done; i < Math.min(count, habit.targetCount); i++) s.tickHabit(id, day);
  } else {
    const intent = findIntent(id, day);
    if (!intent) return;
    if (kind === 'plan') { if (intent.completed !== on) s.toggleIntent(id); }
    else if (!intent.completed && intent.date === day) s.pushIntentToTomorrow(id);
  }
}

export function applyTicks(ticks: WidgetTick[]): void {
  for (const tick of ticks) {
    try { applyTick(tick); } catch (e) { console.warn('A tick from the home screen failed', e); }
  }
  flushStore();
}
