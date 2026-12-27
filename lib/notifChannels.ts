/**
 * Cross-tab Android notification channel setup.
 *
 * Each surface that fires a user-visible reminder gets its own channel so the
 * user can mute one without losing the others. Every reminder channel is
 * HIGH/MAX importance so notifications surface as a heads-up banner over the
 * current screen rather than sitting silently in the tray.
 *
 * On iOS this is a no-op — heads-up presentation is controlled by
 * setNotificationHandler in app/_layout.tsx (already returns shouldShowBanner).
 */

import * as Notifications from 'expo-notifications';
import notifee, { AlarmType, AndroidImportance, AndroidNotificationSetting } from '@notifee/react-native';
import { Platform } from 'react-native';
import { tr } from './i18n';

export const HABIT_CHANNEL_ID    = 'notif_pop_v4';   // habits.tsx already references this id
export const TASK_CHANNEL_ID     = 'task-reminders';
export const CAPSULE_CHANNEL_ID  = 'capsule-unlock';
// "Remind me" quick reminders — set from Timeline's bell icon. Separate
// channel from task-reminders so the user can mute one without losing the
// other, and so notification grouping reads cleanly.
export const REMINDER_CHANNEL_ID = 'quick-reminders';
// Challenge deadlines — approaching warnings + the expiry notice. Its own
// channel so the user can mute deadline pressure without losing other
// reminders. MAX importance: a deadline closing is exactly when the app
// should interrupt.
export const CHALLENGE_CHANNEL_ID = 'challenge-deadlines';
// Deep Work — the "time's up" alert fired when a focus timer completes. Scheduled
// via a notifee TIMESTAMP trigger at session start so it lands even if the app was
// backgrounded or killed mid-session. Own channel so it's mutable independently.
export const DEEPWORK_CHANNEL_ID = 'deep-work';
// The diary's evening question. Its own channel so it can be muted without losing the others.
export const DIARY_CHANNEL_ID = 'diary-evening';

/** Android draws a notification's icon from its outline only; the launcher icon would be a blank square. Made by the expo-notifications plugin (app.json). */
export const SMALL_ICON = 'notification_icon';

/**
 * How Android should hold an alarm. Both kinds ring on a sleeping phone. Exact is to the
 * minute, but where "Alarms & reminders" is switched off for the app, notifee drops an exact
 * one without a word: then a few minutes late is better than never.
 */
export async function alarmManager(): Promise<{ type: AlarmType }> {
  const off = Platform.OS === 'android' && (await notifee.getNotificationSettings()).android.alarm === AndroidNotificationSetting.DISABLED;
  return { type: off ? AlarmType.SET_AND_ALLOW_WHILE_IDLE : AlarmType.SET_EXACT_AND_ALLOW_WHILE_IDLE };
}

let ready = false;

export async function ensureAppChannels(): Promise<void> {
  if (ready || Platform.OS !== 'android') { ready = true; return; }

  // Habits — fired by notifee. Keep the existing id so historical scheduled
  // triggers still resolve to a real channel after this code lands.
  await notifee.createChannel({
    id: HABIT_CHANNEL_ID,
    name: tr('Habit reminders'),
    importance: AndroidImportance.HIGH,
    sound: 'pop',
  });

  // Tasks.
  await Notifications.setNotificationChannelAsync(TASK_CHANNEL_ID, {
    name: tr('Task reminders'),
    importance: Notifications.AndroidImportance.MAX,
    sound: 'default',
  });

  // Time-capsule unlock — when a sealed note's unlock date arrives. Single shot per capsule, MAX importance because it's
  // a "moment" notification (your past self is talking to you).
  await Notifications.setNotificationChannelAsync(CAPSULE_CHANNEL_ID, {
    name: tr('Time capsule unlocks'),
    importance: Notifications.AndroidImportance.MAX,
    sound: 'default',
  });

  // Quick "remind me" reminders. MAX importance because a user setting a
  // 5-minute timer wants the OS to interrupt them — it's the whole point.
  await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
    name: tr('Reminders'),
    importance: Notifications.AndroidImportance.MAX,
    sound: 'default',
  });

  // Challenge deadlines. MAX importance: the
  // whole point of a commitment is that the deadline pressure reaches you.
  await Notifications.setNotificationChannelAsync(CHALLENGE_CHANNEL_ID, {
    name: tr('Challenge deadlines'),
    importance: Notifications.AndroidImportance.MAX,
    sound: 'default',
  });

  // The diary asks how the day was. Quiet: a question, not a deadline.
  await notifee.createChannel({
    id: DIARY_CHANNEL_ID,
    name: tr('Diary reminder'),
    importance: AndroidImportance.DEFAULT,
    sound: 'default',
  });

  // Deep Work — fired by notifee via a TIMESTAMP trigger scheduled at session
  // start, so "time's up" reaches the user even if the app was backgrounded or
  // killed mid-session. HIGH importance: a completed focus block should surface.
  await notifee.createChannel({
    id: DEEPWORK_CHANNEL_ID,
    name: tr('Deep Work timer'),
    importance: AndroidImportance.HIGH,
    sound: 'default',
  });

  ready = true;
}
