/**
 * Looks at the counters that open features one by one (lib/unlockTriggers.ts). It draws nothing, and is on its
 * own so that a new task or a tick does not draw the root of the app again.
 */
import { useMemo } from 'react';
import { EMPTY_APP_STATE_FOR_UNLOCKS, FEATURE_IDS, useDaysSinceInstall, useIsUnlocked } from '../lib/unlocks';
import { useUnlockTriggers } from '../lib/unlockTriggers';
import { useAppStore } from '../store/useAppStore';

export function UnlockWatcher() {
  // Trigger evaluator snapshot. Counters come from per-tab stores via narrow
  // selectors that return primitives — Zustand's shallow comparison means
  // this only runs when a counter actually moves, not on
  // every unrelated store edit. As more tabs land their triggers, add their
  // counters here.
  const daysSinceInstall = useDaysSinceInstall();
  const totalTasksCreated = useAppStore(s => s.totalTasksCreated ?? 0);
  // Active = not completed and not archived (per the Tasks prompt's spec).
  // Intentionally broader than the in-tab `baseActiveTasks` which also drops
  // trash/resting — the gating is about "things demanding attention," not
  // the precise feed filter.
  const activeTaskCount = useAppStore(
    s => s.tasks.filter(t => !t.completed && t.status !== 'archived').length
  );
  // Timeline counters — primitives, so this only runs on actual change.
  const totalBlocksCreated = useAppStore(s => s.totalBlocksCreated ?? 0);
  const dayRatingsCount = useAppStore(s => s.dayRatingsCount ?? 0);
  const activeDaysWithBlock = useAppStore(s => s.activeDaysWithBlock ?? 0);
  // Notes counters + the derived sealingUnlocked flag (NOT a stored field —
  // derived from the SEALING unlock so it can't drift). CAPSULE_LOCK in the
  // Challenges tab reads sealingUnlocked from this snapshot.
  const totalNotesCreated = useAppStore(s => s.totalNotesCreated ?? 0);
  const diaryEntriesCreated = useAppStore(s => s.diaryEntriesCreated ?? 0);
  const sealingUnlocked = useIsUnlocked(FEATURE_IDS.SEALING);
  // Challenges + Habits counters. activeChallengesCount derived (active or
  // resurrected, not dead/buried/achieved/trash) — a primitive so root only
  // re-renders when the count moves.
  const totalChallengesCreated = useAppStore(s => s.totalChallengesCreated ?? 0);
  const activeChallengesCount = useAppStore(
    s => s.challenges.filter(c => c.deadState === 'active' || c.deadState === 'resurrected').length
  );
  const totalHabitsCreated = useAppStore(s => s.totalHabitsCreated ?? 0);
  const maxSingleHabitCompletions = useAppStore(s => s.maxSingleHabitCompletions ?? 0);
  const dayConqueredEver = useAppStore(s => s.dayConqueredEver ?? false);
  const unlockSnapshot = useMemo(() => ({
    ...EMPTY_APP_STATE_FOR_UNLOCKS,
    daysSinceInstall,
    totalTasksCreated,
    activeTaskCount,
    totalBlocksCreated,
    dayRatingsCount,
    activeDaysWithBlock,
    totalNotesCreated,
    diaryEntriesCreated,
    sealingUnlocked,
    totalChallengesCreated,
    activeChallengesCount,
    totalHabitsCreated,
    maxSingleHabitCompletions,
    dayConqueredEver,
  }), [daysSinceInstall, totalTasksCreated, activeTaskCount, totalBlocksCreated, dayRatingsCount, activeDaysWithBlock, totalNotesCreated, diaryEntriesCreated, sealingUnlocked, totalChallengesCreated, activeChallengesCount, totalHabitsCreated, maxSingleHabitCompletions, dayConqueredEver]);
  useUnlockTriggers(unlockSnapshot);
  return null;
}
