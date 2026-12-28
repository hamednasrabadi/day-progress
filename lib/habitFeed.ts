/**
 * What the Habits list shows for a day, top to bottom, as a flat list of rows. Pure: the same habits and the
 * same day always give the same rows.
 */
import type { Habit, TimeBlock } from '../store/useAppStore';
import { getFormatDateStr } from './days';
import { chainPlaces, keepChains, type HabitChainPlace } from './habitChains';
import { calculateGlobalStrength, calculateStreak, calculateStrengthScore, isHabitScheduledOn, scoreDay } from './habitScore';
import { completionsOn } from './pactRules';

const BLOCKS: TimeBlock[] = ['morning', 'afternoon', 'evening', 'anytime'];

export type HabitStatusOn = 'pending' | 'done' | 'rest' | 'skipped';
export type HabitRow =
  | { type: 'header'; id: string; block: TimeBlock; total: number; completed: number; strength: number; canReorder: boolean }
  | {
    type: 'habit'; id: string; habit: Habit; count: number; status: HabitStatusOn; streak: number; strength: number;
    /** Its place among the linked habits of the day. */
    chain?: HabitChainPlace;
    /** The one before it in the chain is done, and it is today. */
    isNext: boolean;
    /** The next step of the chain stands right under it. */
    joinsNext: boolean;
  }
  | { type: 'empty'; id: string; /** Nothing was made yet, on any day. */ noHabits: boolean };

export function statusOn(habit: Habit, day: string, count = completionsOn(habit, day)): HabitStatusOn {
  if (habit.skippedDays?.includes(day)) return 'skipped';
  if (habit.restDays?.includes(day)) return 'rest';
  return count >= habit.targetCount ? 'done' : 'pending';
}

/** The active habits due on a day. One exists from the day it was made. */
export const habitsDue = (habits: Habit[], day: string): Habit[] =>
  habits.filter(h => h.status === 'active' && getFormatDateStr(new Date(h.createdAt)) <= day && isHabitScheduledOn(h, day));

/** Whether nothing is left to do that day, and there was something. */
export const isDayDone = (due: Habit[], day: string): boolean => due.length > 0 && due.every(h => statusOn(h, day) !== 'pending');

export function habitRows(habits: Habit[], due: Habit[], day: string, today: string): HabitRow[] {
  const strengthDay = scoreDay(day, today);
  const chains = chainPlaces(due, day);
  const rows = BLOCKS.flatMap((block): HabitRow[] => {
    const own = keepChains(due.filter(h => h.timeBlock === block));
    if (!own.length) return [];
    const list = own.map((habit, i): Extract<HabitRow, { type: 'habit' }> => {
      const count = completionsOn(habit, day);
      const chain = chains.get(habit.id);
      return {
        type: 'habit', id: habit.id, habit, count, status: statusOn(habit, day, count), streak: calculateStreak(habit, today), strength: calculateStrengthScore(habit, strengthDay),
        chain, isNext: !!chain?.isNext && day === today, joinsNext: !!chain && own[i + 1]?.chainId === habit.chainId,
      };
    });
    return [{
      type: 'header', id: `header-${block}`, block, total: own.length, completed: list.filter(row => row.status !== 'pending').length,
      strength: calculateGlobalStrength(own, strengthDay), canReorder: habits.filter(h => h.status === 'active' && h.timeBlock === block).length > 1,
    }, ...list];
  });
  return rows.length ? rows : [{ type: 'empty', id: 'empty', noHabits: !habits.some(h => h.status === 'active') }];
}
