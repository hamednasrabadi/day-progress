/** Keeps challenges settled (lib/challengeState.ts) while the app is open. */
import { AppState } from 'react-native';
import { useAppStore } from '../store/useAppStore';
import { settleChallenges } from './challengeState';
import { byItself } from './sync/byItself';

/** Closes what is over, and opens the letters that waited for a finish line. */
export function settleAll() {
  const { challenges, setChallenges } = useAppStore.getState();
  const next = settleChallenges(challenges, Date.now());
  if (next !== challenges) byItself(() => setChallenges(next));
  for (const c of next) {
    if (c.deadState !== 'achieved' || !c.linkedCapsuleNoteId) continue;
    const { notes, addOrUpdateNote } = useAppStore.getState();
    const letter = notes.find(n => n.id === c.linkedCapsuleNoteId);
    // Still sealed: opening it is up to the user, in Notes.
    if (letter?.isSealed && !letter.unlockDate) byItself(() => addOrUpdateNote({ ...letter, unlockDate: c.achievedAt || Date.now() }));
  }
}

/** After every change to them, when the app comes back, and as deadlines pass. Returns how to stop. */
export function watchChallenges(): () => void {
  settleAll();
  const stopStore = useAppStore.subscribe((s, before) => { if (s.challenges !== before.challenges) settleAll(); });
  const app = AppState.addEventListener('change', (state) => { if (state === 'active') settleAll(); });
  const timer = setInterval(settleAll, 30000);
  return () => { stopStore(); app.remove(); clearInterval(timer); };
}
