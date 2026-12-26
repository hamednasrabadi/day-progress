import { useSyncStatus } from '.';
import { tr } from '../i18n';
import { useMinute } from '../useMinute';

/** One line on how the sync is doing. */
export function useSyncLine(): string {
  const { user, otherOwner, state, syncedAt, waiting, refused } = useSyncStatus();
  const now = useMinute();
  if (!user) return tr('Not signed in');
  if (otherOwner) return tr('Sync is waiting for you');
  if (state === 'syncing') return tr('Syncing…');
  if (state === 'offline') return tr('Offline. It goes on when you are connected.');
  if (state === 'failed') return tr('The last sync did not finish. The app tries again by itself.');
  if (refused) return tr('Could not be saved: {n}', { n: refused });
  if (waiting) return tr('Waiting to be sent: {n}', { n: waiting });
  const minutes = Math.floor((now - (syncedAt ?? now)) / 60000);
  return minutes < 2 ? tr('Everything is synced') : minutes < 60 ? tr('Synced {n} min ago', { n: minutes }) : tr('Synced {n} h ago', { n: Math.floor(minutes / 60) });
}
