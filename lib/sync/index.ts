/** Runs the sync (./engine.ts) for the real store while the app is open. */
import { AppState } from 'react-native';
import { createMMKV } from 'react-native-mmkv';
import { create } from 'zustand';
import { flushStore, useAppStore } from '../../store/useAppStore';
import { hasCloud } from '../cloud';
import { getFormatDateStr } from '../days';
import { rollArrived } from '../intentRules';
import { isOffline } from '../offline';
import { openProfile } from '../profileSheet';
import { keepSessionFresh, supabase } from '../supabase';
import { setByItself } from './byItself';
import { createSync } from './engine';
import { supabaseRemote } from './remote';

type SyncStatus = {
  /** null: signed out. undefined: not known yet. */
  user: { id: string; email: string; /** What Google calls them. */ name?: string } | null | undefined;
  /** What is on this phone belongs to another account, so nothing syncs until the person decides. */
  otherOwner: boolean;
  state: 'idle' | 'syncing' | 'offline' | 'failed';
  syncedAt?: number;
  waiting: number;
  refused: number;
};
export const useSyncStatus = create<SyncStatus>(() => ({ user: undefined, otherOwner: false, state: 'idle', waiting: 0, refused: 0 }));

const LOOK_MS = 60; // before the store writes itself to disk (SAVE_DELAY_MS), so the queue is never behind it
const SEND_MS = 4000; // a burst of taps goes out together
const EVERY_MS = 60000;
const ASK_NAME_MS = 60000; // later than this after signing in, the question would come out of nowhere
const IDLE_MS = 45000; // so an open app looks for news every time EVERY_MS comes round

/** What came from the cloud. Yesterday's open plan may arrive after today has started on this phone. */
function arrive(part: Partial<ReturnType<typeof useAppStore.getState>>): void {
  useAppStore.setState(part);
  if (!part.intents) return;
  const state = useAppStore.getState();
  const intents = rollArrived(state, getFormatDateStr(), Date.now());
  if (intents !== state.intents) sync.automatic(() => useAppStore.setState({ intents }));
}

const sync = createSync({
  storage: createMMKV({ id: 'dawn-sync' }),
  getState: useAppStore.getState,
  setState: arrive,
  saveStore: flushStore,
  remote: supabaseRemote(() => supabase!), // only used once someone is signed in
});
setByItself(sync.automatic);
const report = (part: Partial<SyncStatus> = {}) => useSyncStatus.setState({ waiting: sync.waiting(), refused: sync.refused(), syncedAt: sync.syncedAt(), ...part });
let signedInAt = 0; // by the person, just now; 0 once the name was looked at
const mayRun = () => { const { user } = useSyncStatus.getState(); return !!user && sync.owner() === user.id; };

export async function syncNow(): Promise<void> {
  if (!mayRun()) return;
  sync.capture();
  report({ state: 'syncing' });
  try {
    await sync.sync();
    report({ state: 'idle' });
    // Now it is known whether the account has a name.
    if (signedInAt && Date.now() - signedInAt < ASK_NAME_MS && !useAppStore.getState().profile?.name) openProfile('welcome');
    signedInAt = 0;
  } catch (error: any) {
    const offline = isOffline(error);
    if (!offline) console.warn('[sync]', error?.code, error?.message);
    report({ state: offline ? 'offline' : 'failed' });
  }
}

/** Put what is on this phone into the account that is signed in now. */
export function addThisPhonesData(): void {
  const { user } = useSyncStatus.getState();
  if (!user) return;
  // The other account's own name and color win; without any it gets the ones from here.
  const { profile } = useAppStore.getState();
  if (profile) useAppStore.setState({ profile: { ...profile, updatedAt: undefined } });
  if (signedInAt) signedInAt = Date.now(); // the question about the data took its time
  sync.link(user.id);
  report({ otherOwner: false });
  void syncNow();
}

function signedInAs(user: SyncStatus['user']) {
  if (user?.id === useSyncStatus.getState().user?.id && useSyncStatus.getState().user !== undefined) return;
  // From signed out to signed in. On a start with a saved session it goes from not known to signed in.
  signedInAt = user && useSyncStatus.getState().user === null ? Date.now() : 0;
  useSyncStatus.setState({ user, otherOwner: !!user && !!sync.owner() && sync.owner() !== user.id, state: 'idle' });
  if (user && !sync.owner()) sync.link(user.id);
  report();
  void syncNow();
}

/** From the start of the app, once the store is loaded. Returns how to stop. */
export function watchSync(): () => void {
  if (!hasCloud) return () => {};
  let look: ReturnType<typeof setTimeout> | null = null;
  let send: ReturnType<typeof setTimeout> | null = null;
  const lookNow = () => {
    if (look) clearTimeout(look);
    look = null;
    sync.capture();
    if (sync.waiting() !== useSyncStatus.getState().waiting) report();
    if (sync.waiting() && mayRun()) { if (send) clearTimeout(send); send = setTimeout(syncNow, SEND_MS); }
  };
  const stopStore = useAppStore.subscribe(() => { look ??= setTimeout(lookNow, LOOK_MS); });

  // Reading everything once takes a moment on an old phone; the first screen goes first.
  let authTurn: ReturnType<typeof setTimeout> | undefined;
  let stopAuth = () => {};
  let stopRefresh = () => {};
  const begin = setTimeout(() => {
    stopRefresh = keepSessionFresh();
    sync.start();
    // No Supabase calls inside this callback: it holds the lock they would wait for.
    const { data } = supabase!.auth.onAuthStateChange((_, session) => {
      const user = session ? { id: session.user.id, email: session.user.email ?? '', name: session.user.user_metadata?.full_name || undefined } : null;
      clearTimeout(authTurn);
      authTurn = setTimeout(() => signedInAs(user), 0);
    });
    stopAuth = () => data.subscription.unsubscribe();
  }, 1000);

  const app = AppState.addEventListener('change', (state) => {
    if (look) lookNow();
    // Also when leaving: what was just ticked should not wait for the next visit.
    if (state === 'active' || sync.waiting()) void syncNow();
  });
  const timer = setInterval(() => {
    if (AppState.currentState === 'active' && (sync.waiting() || Date.now() - (sync.syncedAt() ?? 0) > IDLE_MS)) void syncNow();
  }, EVERY_MS);
  return () => { stopRefresh(); stopStore(); stopAuth(); app.remove(); clearInterval(timer); for (const t of [look, send, begin, authTurn]) if (t) clearTimeout(t); };
}
