/**
 * Tapped notifications and widgets. A tap can arrive before the app has a screen to show, even
 * before React runs, so it waits here until the root layout can open it.
 */
import * as Notifications from 'expo-notifications';
import notifee, { EventType } from '@notifee/react-native';
import { storage } from '../store/useAppStore';
import { listenForAlarmTaps } from './alarms';
import { listenForWidgetTaps } from './dayWidget';
import { notificationItem, notificationTarget, type NotificationTarget } from './notificationRoutes';

export type Tapped = { target: NotificationTarget; item: string | null };
type Tap = Tapped & { id: string };
type Open = (tapped: Tapped) => void;
let waiting: Tap | null = null;
let open: Open | null = null;

// One tap is often reported twice, and the one that started the app again after a reload
// (a language switch). Ids are never used for a second notification, so the last is enough.
const LAST_TAP = 'last-notification-tap';

function follow({ id, target, item }: Tap, to: Open) {
  if (storage.getString(LAST_TAP) === id) return;
  storage.set(LAST_TAP, id);
  to({ target, item });
}

const arrived = (tap: Tap) => { if (open) follow(tap, open); else waiting = tap; };

/** A notification the server pushed has its own id; the one that carries what it is about is in its data. */
const pushedId = (n: Notifications.Notification): string | undefined => {
  const id = n.request.content.data?.id;
  return typeof id === 'string' ? id : n.request.identifier;
};

export function notificationTapped(id: string | undefined) {
  const target = notificationTarget(id);
  if (id && target) arrived({ id, target, item: notificationItem(id) });
}

/** Call once the app can navigate. Opens a tap that was waiting, then every new one. Returns how to stop. */
export function openTapsWith(handler: Open): () => void {
  open = handler;
  if (waiting) { follow(waiting, handler); waiting = null; }
  return () => { open = null; };
}

/**
 * Listens for taps while the app runs and picks up the one that started it. Android
 * and iPhone each deliver some through notifee and some through expo-notifications.
 * Taps in the background come through lib/notificationBackground.ts.
 */
export function listenForTaps(): () => void {
  notifee.getInitialNotification().then(first => notificationTapped(first?.notification?.id)).catch(() => {});
  try {
    const last = Notifications.getLastNotificationResponse()?.notification;
    notificationTapped(last ? pushedId(last) : undefined);
    Notifications.clearLastNotificationResponse();
  } catch {}
  const stopNotifee = notifee.onForegroundEvent(({ type, detail }) => { if (type === EventType.PRESS) notificationTapped(detail.notification?.id); });
  const expo = Notifications.addNotificationResponseReceivedListener(({ notification }) => notificationTapped(pushedId(notification)));
  const stopAlarms = listenForAlarmTaps(notificationTapped);
  const stopWidgets = listenForWidgetTaps(({ at, ...tap }) => arrived({ id: `widget_${at}`, ...tap }));
  return () => { stopNotifee(); expo.remove(); stopAlarms(); stopWidgets(); };
}
