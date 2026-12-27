/**
 * Push for circles: this phone leaves its Expo push token with the server, which uses it to tell the
 * person a task was given to, also while the app is closed (supabase/migrations/20261228010000_push.sql).
 * Without the Firebase file in the build, or with notifications off, there is no token and the app
 * shows the notification itself when it learns of the task (lib/circles/index.ts).
 */
import { AppState, Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { createMMKV } from 'react-native-mmkv';
import type { SupabaseClient } from '@supabase/supabase-js';
import { IS_FA } from '../i18n';
import { notificationsAllowed } from '../reminders';
import { useSyncStatus } from '../sync';

const state = createMMKV({ id: 'dawn-push' });
/** True once the server has this phone's token: from then on the server tells me, and the app does not say it twice. */
export const pushIsOn = (): boolean => state.getBoolean('on') === true;

async function register(db: SupabaseClient): Promise<void> {
  const user = useSyncStatus.getState().user;
  if (!user || Platform.OS === 'web') return;
  try {
    if (!(await notificationsAllowed())) { state.set('on', false); return; }
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const { data: token } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    const mark = `${user.id}|${token}|${IS_FA ? 'fa' : 'en'}`;
    if (state.getString('sent') !== mark) {
      const { error } = await db.rpc('save_device_token', { p_token: token, p_platform: Platform.OS === 'ios' ? 'ios' : 'android', p_lang: IS_FA ? 'fa' : 'en' });
      if (error) throw error;
      state.set('sent', mark);
    }
    state.set('on', true);
  } catch (e) {
    // No Firebase file in this build, no connection, or the server said no: the app does it itself.
    state.set('on', false);
    console.warn('Push is not available', e);
  }
}

/** Keeps this phone's token with the server while the app lives. Returns how to stop. */
export function watchPush(db: () => SupabaseClient): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const soon = () => { if (timer) clearTimeout(timer); timer = setTimeout(() => { timer = null; void register(db()); }, 1500); };
  const stopUser = useSyncStatus.subscribe((now, before) => { if (now.user?.id !== before.user?.id) soon(); });
  // Notifications may have been allowed since: coming back is the time to look again.
  const app = AppState.addEventListener('change', (next) => { if (next === 'active' && !pushIsOn()) soon(); });
  soon();
  return () => { stopUser(); app.remove(); if (timer) clearTimeout(timer); };
}
