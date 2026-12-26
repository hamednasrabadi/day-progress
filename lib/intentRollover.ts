/** Brings yesterday's open intents to today (rules in lib/intentRules.ts) while the app is open. */
import { AppState } from 'react-native';
import { useAppStore } from '../store/useAppStore';
import { byItself } from './sync/byItself';

/** At the start, when the app comes back, past midnight, and after a restored backup. Returns how to stop. */
export function watchIntents(): () => void {
  const roll = () => byItself(useAppStore.getState().rollIntentsToToday);
  roll();
  const stopStore = useAppStore.subscribe((s, before) => { if (s.intentsRolledOn !== before.intentsRolledOn) roll(); });
  const app = AppState.addEventListener('change', (state) => { if (state === 'active') roll(); });
  const timer = setInterval(roll, 30000);
  return () => { stopStore(); app.remove(); clearInterval(timer); };
}
