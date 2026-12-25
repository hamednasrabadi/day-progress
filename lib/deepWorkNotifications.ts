/**
 * Deep Work alerts: "time's up" for a timed session, one an hour for an open one.
 * The OS holds them, so they arrive even if the app was closed. Everything that
 * sets or cancels them goes through here.
 */
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import notifee, { AlarmType, TriggerType } from '@notifee/react-native';
import type { ActiveDeepWork } from '../store/useAppStore';
import { DEEP_WORK_PREFIX, HOUR_MS, allAlertIds, pendingAlerts } from './deepWork';
import { tr } from './i18n';
import { DEEPWORK_CHANNEL_ID, SMALL_ICON, ensureAppChannels } from './notifChannels';
import { askForNotifications } from './reminders';

const textFor = (s: ActiveDeepWork, hours?: number) => (hours
  ? { title: tr(hours === 1 ? '{hours} hour of deep work' : '{hours} hours of deep work', { hours }), body: tr('Still on {targetTitle}?', { targetTitle: s.targetTitle }) }
  : { title: tr('Deep Work complete'), body: s.targetTitle ? tr("Time's up — {targetTitle}", { targetTitle: s.targetTitle }) : tr("Time's up.") });

// One at a time: a quick pause and resume must not end with the cancel landing last.
let queue: Promise<void> = Promise.resolve();
const inOrder = (job: () => Promise<void>) => {
  queue = queue.then(job).catch(e => console.warn('Deep Work alerts failed', e));
  return queue;
};

async function clear(s: ActiveDeepWork) {
  // Both the ones still to come and any already on the lock screen.
  if (Platform.OS === 'android') { await Promise.all(allAlertIds(s).map(id => notifee.cancelNotification(id))); return; }
  await Promise.all(allAlertIds(s).flatMap(id => [
    Notifications.cancelScheduledNotificationAsync(id).catch(() => {}),
    Notifications.dismissNotificationAsync(id).catch(() => {}),
  ]));
}

export const cancelDeepWorkAlerts = (s: ActiveDeepWork) => inOrder(() => clear(s));

/** Replaces whatever was scheduled with what the session still owes from now on. */
export const scheduleDeepWorkAlerts = (s: ActiveDeepWork) => inOrder(async () => {
  await clear(s);
  const alerts = pendingAlerts(s, Date.now());
  if (!alerts.length) return;
  askForNotifications();
  await ensureAppChannels();
  for (const { id, at, hours } of alerts) {
    const content = textFor(s, hours);
    if (Platform.OS === 'android') {
      await notifee.createTriggerNotification(
        // An hourly alert leaves when the next one is due, so they never pile up.
        { id, ...content, android: { channelId: DEEPWORK_CHANNEL_ID, smallIcon: SMALL_ICON, pressAction: { id: 'default' }, ...(hours ? { timeoutAfter: HOUR_MS } : {}) } },
        // Exact and allowed in Doze, so a sleeping phone doesn't hold it back.
        { type: TriggerType.TIMESTAMP, timestamp: at, alarmManager: { type: AlarmType.SET_EXACT_AND_ALLOW_WHILE_IDLE } },
      );
    } else {
      await Notifications.scheduleNotificationAsync({
        identifier: id, content: { ...content, sound: true },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at) },
      });
    }
  }
});

/**
 * When the app starts: sets a running session's alerts again, since a force-stop drops
 * them, and clears any whose session is gone.
 */
export function restoreDeepWorkAlerts(s: ActiveDeepWork | null) {
  const own = new Set(s ? allAlertIds(s) : []);
  inOrder(async () => {
    const ids = Platform.OS === 'android' ? await notifee.getTriggerNotificationIds() : (await Notifications.getAllScheduledNotificationsAsync()).map(n => n.identifier);
    const left = ids.filter(id => id.startsWith(DEEP_WORK_PREFIX) && !own.has(id));
    if (Platform.OS === 'android') { if (left.length) await notifee.cancelTriggerNotifications(left); } else await Promise.all(left.map(id => Notifications.cancelScheduledNotificationAsync(id)));
  });
  if (s && !s.endedAt) scheduleDeepWorkAlerts(s);
}
