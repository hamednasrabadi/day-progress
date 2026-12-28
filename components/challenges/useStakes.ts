/** The Ledger as the Challenges tab needs it: filled by itself, and how much of it is still open. */
import { useEffect, useMemo } from 'react';
import { byItself } from '../../lib/sync/byItself';
import { useAppStore, type Challenge } from '../../store/useAppStore';

export function useStakes(challenges: Challenge[]) {
  const stakes = useAppStore(s => s.stakes);
  const ledgerUnlocked = useAppStore(s => s.ledgerUnlocked);

  // The Ledger unlocks the first time any challenge ends (won or dead) and stays
  // unlocked. A won challenge drops its reward to claim; a dead one (deadline
  // passed) drops its punishment to pay — kept even if it's later resurrected.
  // Dedup'd by challenge id so each contributes at most one reward / punishment.
  useEffect(() => {
    const { ledgerUnlocked: isOpen, setLedgerUnlocked, stakes: held, addStake } = useAppStore.getState();
    if (!isOpen && challenges.some(c => c.deadState === 'achieved' || c.deadState === 'dead' || c.deadState === 'buried')) setLedgerUnlocked(true);
    const seen = new Set(held.filter(s => s.sourceId).map(s => `${s.sourceId}:${s.kind}`));
    const collect = (c: Challenge, kind: 'reward' | 'punishment') => {
      const text = c[kind]?.trim();
      const key = `${c.id}:${kind}`;
      if (!text || seen.has(key)) return;
      seen.add(key);
      byItself(() => addStake(kind, text, c.id));
    };
    for (const c of challenges) {
      if (c.deadState === 'achieved') collect(c, 'reward');
      if (c.deadState === 'dead' || c.deadState === 'buried') collect(c, 'punishment');
    }
  }, [challenges]);

  // Still needing action: not settled, and not a punishment voided by a comeback.
  const open = useMemo(() => {
    const won = new Set(challenges.filter(c => c.deadState === 'achieved').map(c => c.id));
    return stakes.filter(s => !s.done && !(s.kind === 'punishment' && s.sourceId && won.has(s.sourceId))).length;
  }, [stakes, challenges]);
  return { shown: ledgerUnlocked || stakes.length > 0, count: stakes.length, open };
}
