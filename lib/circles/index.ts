/** Circles (./engine.ts) for the real server, while the app is open. Tables: supabase/migrations. */
import { AppState } from 'react-native';
import * as Crypto from 'expo-crypto';
import { createMMKV } from 'react-native-mmkv';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { useAppStore } from '../../store/useAppStore';
import { DOT, LIST_SEPARATOR, tr } from '../i18n';
import { notifyNow, plugSharedTasks, sharedTasksChanged } from '../reminders';
import { hasCloud } from '../cloud';
import { isOffline } from '../offline';
import { hasSavedSession, supabase } from '../supabase';
import { useSyncStatus } from '../sync';
import { createCircles } from './engine';
import { newlyGiven, sharedMine, withPending } from './rules';
import { watchPush, pushIsOn } from './push';
import { circlesRemote } from './remote';

const EVERY_MS = 30000; // while circles are on screen, or something waits to be sent
const SOON_MS = 250; // one tap is several changes on the server

const db = () => supabase!; // only used once someone is signed in

export const circles = createCircles({ storage: createMMKV({ id: 'dawn-circles' }), remote: circlesRemote(db), name: () => useAppStore.getState().profile?.name, isOffline, newId: Crypto.randomUUID });
export const useCircles = circles.use;
// The reminders ask what is given to me, and are told when it changes.
plugSharedTasks(() => { const { feed, queue, me } = circles.use.getState(); return sharedMine(withPending(feed, queue, me), me); });
circles.use.subscribe((now, before) => { if (now.feed !== before.feed || now.queue !== before.queue || now.me !== before.me) sharedTasksChanged(); });

/** Signed out for real, not only unable to renew the session because there is no connection. */
export const isSignedOut = () => useSyncStatus.getState().user === null && !hasSavedSession();

// ─── NEWS ───
let screens = 0; // Habits and Tasks: on the way from one to the other both are there for a moment
let soon: ReturnType<typeof setTimeout> | null = null;
const refreshSoon = () => { soon ??= setTimeout(() => { soon = null; void circles.refresh(); }, SOON_MS); };
const isUser = () => { const { user } = useSyncStatus.getState(); return !!user && user.id === useCircles.getState().me; };

const lines = new Map<string, RealtimeChannel>();
/** Hears of changes in the circles while they are on screen. Without it (some networks block it) the timer does. */
function listen() {
  const ids = screens > 0 && isUser() && AppState.currentState === 'active' ? useCircles.getState().feed.map((c) => c.id) : [];
  for (const [id, line] of lines) if (!ids.includes(id)) { lines.delete(id); void db().removeChannel(line); }
  for (const id of ids) {
    if (lines.has(id)) continue;
    const line = db().channel(`circle:${id}`, { config: { private: true } }).on('broadcast', { event: 'changed' }, refreshSoon);
    lines.set(id, line);
    void db().realtime.setAuth().then(() => { if (lines.get(id) === line) line.subscribe(); }).catch(() => {
      if (lines.get(id) !== line) return;
      lines.delete(id);
      void db().removeChannel(line);
    });
  }
}

// ─── GIVEN TO ME ───
const givenBefore = createMMKV({ id: 'dawn-circles-given' }); // per account: the tasks given to me that this phone has already shown

/** Says so when a task is given to me by someone else. What I give myself is in the list before the server answers, so it is never news. */
function watchGiven(): () => void {
  let forMe: string | null = null;
  let known: Set<string> | null = null;
  const look = () => {
    const { me, feed, queue, seen } = useCircles.getState();
    if (!me || !seen) return;
    if (forMe !== me) {
      forMe = me;
      try { const saved = givenBefore.getString(me); known = saved ? new Set<string>(JSON.parse(saved)) : null; } catch { known = null; }
    }
    const mine = sharedMine(withPending(feed, queue, me), me);
    const fresh = newlyGiven(mine, known);
    known = new Set(mine.map((m) => m.id));
    givenBefore.set(me, JSON.stringify([...known]));
    // With push on, the server has already told this phone.
    if (pushIsOn()) return;
    if (fresh.length === 1) void notifyNow(`given_${fresh[0].id}_${Date.now()}`, fresh[0].task.body, tr('Given to you') + DOT + fresh[0].circleTitle);
    else if (fresh.length) void notifyNow(`given_many_${Date.now()}`, tr('{count} tasks were given to you', { count: fresh.length }), fresh.slice(0, 3).map((m) => m.task.body).join(LIST_SEPARATOR));
  };
  look();
  return useCircles.subscribe((now, before) => { if (now.feed !== before.feed || now.queue !== before.queue || now.me !== before.me || now.seen !== before.seen) look(); });
}

/** Called by a screen when it comes and goes. */
export function showCircles(shown: boolean) {
  screens += shown ? 1 : -1;
  if (shown && isUser()) void circles.refresh();
  listen();
}

/** From the start of the app. Returns how to stop. */
export function watchCircles(): () => void {
  if (!hasCloud) return () => {};
  circles.start();
  const go = () => { if (isUser() && (screens > 0 || useCircles.getState().queue.length)) void circles.refresh(); };
  const signedIn = ({ user }: { user: { id: string } | null | undefined }) => { if (user) circles.signedInAs(user.id); go(); listen(); };
  signedIn(useSyncStatus.getState());
  const stopUser = useSyncStatus.subscribe((now, before) => { if (now.user !== before.user) signedIn(now); });
  const stopFeed = useCircles.subscribe((now, before) => { if (now.feed !== before.feed) listen(); });
  const stopGiven = watchGiven();
  const stopPush = watchPush(db);
  const app = AppState.addEventListener('change', (state) => { if (state === 'active') go(); listen(); });
  const timer = setInterval(() => { if (AppState.currentState === 'active') { go(); listen(); } }, EVERY_MS);
  return () => {
    stopUser(); stopFeed(); stopGiven(); stopPush(); app.remove(); clearInterval(timer);
    if (soon) clearTimeout(soon);
    soon = null;
    for (const line of lines.values()) void db().removeChannel(line);
    lines.clear();
  };
}
