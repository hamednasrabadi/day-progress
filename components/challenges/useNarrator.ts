/** Achievements as they are earned, and the narrator who tells one of them at a time. */
import { useCallback, useState } from 'react';
import { useAppStore, type Achievement, type AchievementId } from '../../store/useAppStore';
import { ACHIEVEMENT_DEFS, ACHIEVEMENT_IMPORTANCE, isUnlocked, momentOf, type NarratorMoment } from './achievements';

const importance = (id?: AchievementId) => (id ? ACHIEVEMENT_IMPORTANCE[id] || 0 : -1);

export function useNarrator() {
  const [narration, setNarration] = useState<NarratorMoment | null>(null);

  /**
   * Notes what was earned (what was earned before is left out). Of several, from one event or from two close
   * together, only the most important is told; the rest unlock silently and live in the dossier. It is set
   * directly, not through a queue: a queue put two or three frames between the act and the words.
   */
  const earn = useCallback((ids: AchievementId[]) => {
    const { achievements, setAchievements } = useAppStore.getState();
    const updated: Achievement[] = [...achievements];
    const fresh: AchievementId[] = [];
    const add = (id: AchievementId) => {
      const def = ACHIEVEMENT_DEFS.find(d => d.id === id);
      if (!def || isUnlocked(id, updated)) return;
      updated.push({ ...def, unlockedAt: Date.now() });
      fresh.push(id);
    };
    ids.forEach(add);
    if (updated.filter(a => a.unlockedAt).length >= 5) add('you_were_watched');
    if (!fresh.length) return;
    setAchievements(updated);
    const top = fresh.reduce((best, id) => (importance(id) > importance(best) ? id : best));
    // One that is being told is never cut off, except by something strictly more important.
    setNarration(prev => (prev && importance(top) <= importance(prev.achievementId) ? prev : momentOf(top, true)));
  }, []);

  /** Tells one again, from the dossier. */
  const tell = useCallback((id: AchievementId) => setNarration(momentOf(id, false)), []);
  const hush = useCallback(() => setNarration(null), []);
  return { narration, earn, tell, hush };
}
