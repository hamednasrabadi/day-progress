/**
 * Tapped notifications. A tap can arrive before the app has a screen to show, even
 * before React runs, so it waits here until the root layout can open it.
 */
import * as Notifications from 'expo-notifications';
import notifee, { EventType } from '@notifee/react-native';
import { notificationTarget, type NotificationTarget } from './notificationRoutes';

let waiting: NotificationTarget | null = null;
let open: ((target: NotificationTarget) => void) | null = null;

export function notificationTapped(id: string | undefined) {
  const target = notificationTarget(id);
  if (!target) return;
  if (open) open(target); else waiting = target;
}

/** Call once the app can navigate. Opens a tap that was waiting, then every new one. Returns how to stop. */
export function openTapsWith(handler: (target: NotificationTarget) => void): () => void {
  open = handler;
  if (waiting) { handler(waiting); waiting = null; }
  return () => { open = null; };
}

/**
 * Listens for taps while the app runs and picks up the one that started it. Android
 * and iPhone each deliver some through notifee and some through expo-notifications.
 * Taps in the background come through notifee's own handler in app/_layout.tsx.
 */
export function listenForTaps(): () => void {
  notifee.getInitialNotification().then(first => notificationTapped(first?.notification?.id)).catch(() => {});
  try {
    notificationTapped(Notifications.getLastNotificationResponse()?.notification?.request?.identifier);
    // Otherwise it would come back after a reload, such as a language switch.
    Notifications.clearLastNotificationResponse();
  } catch {}
  const stopNotifee = notifee.onForegroundEvent(({ type, detail }) => { if (type === EventType.PRESS) notificationTapped(detail.notification?.id); });
  const expo = Notifications.addNotificationResponseReceivedListener(({ notification }) => notificationTapped(notification.request.identifier));
  return () => { stopNotifee(); expo.remove(); };
}
