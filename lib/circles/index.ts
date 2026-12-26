/** Circles (./engine.ts) for the real server, while the app is open. Tables: supabase/migrations. */
import { AppState } from 'react-native';
import * as Crypto from 'expo-crypto';
import { createMMKV } from 'react-native-mmkv';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { create } from 'zustand';
import { useAppStore } from '../../store/useAppStore';
import { isOffline } from '../offline';
import { hasSavedSession, supabase } from '../supabase';
import { useSyncStatus } from '../sync';
import { createCircles } from './engine';
import { circlesRemote } from './remote';
import { readCode } from './rules';

const EVERY_MS = 30000; // while circles are on screen, or something waits to be sent
const SOON_MS = 250; // one tap is several changes on the server

const db = supabase!; // only used once someone is signed in

export const hasCircles = !!supabase;
export const circles = createCircles({ storage: createMMKV({ id: 'dawn-circles' }), remote: circlesRemote(db), name: () => useAppStore.getState().profile?.name, isOffline, newId: Crypto.randomUUID });
export const useCircles = circles.use;

/** Signed out for real, not only unable to renew the session because there is no connection. */
export const isSignedOut = () => useSyncStatus.getState().user === null && !hasSavedSession();

/** A code from an invite link, on its way to the form (app/join.tsx). */
export const useInvite = create<{ code: string | null }>(() => ({ code: null }));
export const openInvite = (text: string) => useInvite.setState({ code: readCode(text) });

// ─── NEWS ───
let screens = 0; // Habits and Tasks: on the way from one to the other both are there for a moment
let soon: ReturnType<typeof setTimeout> | null = null;
const refreshSoon = () => { soon ??= setTimeout(() => { soon = null; void circles.refresh(); }, SOON_MS); };
const isUser = () => { const { user } = useSyncStatus.getState(); return !!user && user.id === useCircles.getState().me; };

const lines = new Map<string, RealtimeChannel>();
/** Hears of changes in the circles while they are on screen. Without it (some networks block it) the timer does. */
function listen() {
  const ids = screens > 0 && isUser() && AppState.currentState === 'active' ? useCircles.getState().feed.map((c) => c.id) : [];
  for (const [id, line] of lines) if (!ids.includes(id)) { lines.delete(id); void db.removeChannel(line); }
  for (const id of ids) {
    if (lines.has(id)) continue;
    const line = db.channel(`circle:${id}`, { config: { private: true } }).on('broadcast', { event: 'changed' }, refreshSoon);
    lines.set(id, line);
    void db.realtime.setAuth().then(() => { if (lines.get(id) === line) line.subscribe(); }).catch(() => {
      if (lines.get(id) !== line) return;
      lines.delete(id);
      void db.removeChannel(line);
    });
  }
}

/** Called by a screen when it comes and goes. */
export function showCircles(shown: boolean) {
  screens += shown ? 1 : -1;
  if (shown && isUser()) void circles.refresh();
  listen();
}

/** From the start of the app. Returns how to stop. */
export function watchCircles(): () => void {
  if (!supabase) return () => {};
  circles.start();
  const go = () => { if (isUser() && (screens > 0 || useCircles.getState().queue.length)) void circles.refresh(); };
  const signedIn = ({ user }: { user: { id: string } | null | undefined }) => { if (user) circles.signedInAs(user.id); go(); listen(); };
  signedIn(useSyncStatus.getState());
  const stopUser = useSyncStatus.subscribe((now, before) => { if (now.user !== before.user) signedIn(now); });
  const stopFeed = useCircles.subscribe((now, before) => { if (now.feed !== before.feed) listen(); });
  const app = AppState.addEventListener('change', (state) => { if (state === 'active') go(); listen(); });
  const timer = setInterval(() => { if (AppState.currentState === 'active') { go(); listen(); } }, EVERY_MS);
  return () => {
    stopUser(); stopFeed(); app.remove(); clearInterval(timer);
    if (soon) clearTimeout(soon);
    soon = null;
    for (const line of lines.values()) void db.removeChannel(line);
    lines.clear();
  };
}
