/**
 * The Supabase client. The address and the publishable key come from the build (.env.local here,
 * eas.json for builds). Both are public by design and end up in every APK; what protects the data
 * is row level security (supabase/migrations). A build without them has no accounts and no sync.
 */
import { AppState, Platform } from 'react-native';
import * as Crypto from 'expo-crypto';
import { createMMKV } from 'react-native-mmkv';
import { createClient, processLock } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;

// React Native has no web crypto. Supabase's sign-in needs real random numbers and SHA-256.
if (Platform.OS !== 'web' && !globalThis.crypto?.subtle) {
  Object.defineProperty(globalThis, 'crypto', {
    configurable: true,
    value: { getRandomValues: Crypto.getRandomValues, randomUUID: Crypto.randomUUID, subtle: { digest: (_: string, data: Uint8Array<ArrayBuffer>) => Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, data) } },
  });
}

// The session has a file of its own, so it is never part of a backup.
const session = createMMKV({ id: 'dawn-account' });

// A dead connection (a VPN that hangs) would otherwise hold a sync open for minutes.
const TIMEOUT_MS = 30000;
const timedFetch: typeof fetch = async (input, init) => {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), TIMEOUT_MS);
  const signal = init?.signal ?? (typeof Request !== 'undefined' && input instanceof Request ? input.signal : undefined);
  const abort = () => stop.abort();
  if (signal?.aborted) abort();
  else signal?.addEventListener('abort', abort);
  try { return await fetch(input, { ...init, signal: stop.signal }); } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
};

// The static web export runs this file in Node, where storage throws.
const hasStorage = Platform.OS !== 'web' || typeof window !== 'undefined';

export const supabase = url && key && hasStorage ? createClient(url, key, {
  auth: {
    storage: { getItem: (k) => session.getString(k) ?? null, setItem: (k, v) => session.set(k, v), removeItem: (k) => { session.remove(k); } },
    flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, lock: processLock,
  },
  global: { fetch: timedFetch },
}) : null;

/**
 * Whether someone signed in here and has not signed out. Opened offline after an hour or more, the client
 * reports no session because it can't renew it; the session is still here and works once there is a connection.
 */
export const hasSavedSession = () => session.getAllKeys().some((k) => k.endsWith('-auth-token'));

/** Sessions are renewed only while the app is open. Returns how to stop. */
export function keepSessionFresh(): () => void {
  if (!supabase) return () => {};
  const { auth } = supabase;
  const follow = (state: string) => { if (state === 'active') auth.startAutoRefresh(); else auth.stopAutoRefresh(); };
  follow(AppState.currentState);
  const app = AppState.addEventListener('change', follow);
  return () => { app.remove(); auth.stopAutoRefresh(); };
}
