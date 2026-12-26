/**
 * What notifee reports while no screen is open. Imported first of all (index.js): without
 * a listener already in place, Android starts the app for each event and only logs an error.
 */
import notifee, { EventType } from '@notifee/react-native';
import { notificationTapped } from './notificationTaps';

notifee.onBackgroundEvent(async ({ type, detail }) => {
  // Nothing to do when one is swiped away: cancelling by id would also drop a later
  // reminder that shares it.
  if (type === EventType.PRESS) notificationTapped(detail.notification?.id);
});
