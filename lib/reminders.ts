/**
 * Makes the phone hold exactly the reminders the data asks for (lib/reminderPlan.ts).
 * Nothing else in the app schedules or cancels one: whatever changes a habit, task,
 * challenge or capsule, from any screen or a restored backup, the reminders follow.
 */
import { AppState, Linking, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import notifee, { TriggerType, type AlarmType } from '@notifee/react-native';
import { useAppStore } from '../store/useAppStore';
import type { SharedMine } from './circles/rules';
import { ALARMS, alarmsWork, heldAlarms, setAlarms } from './alarms';
import { DEEP_WORK_PREFIX } from './deepWork';
import { CAPSULE_CHANNEL_ID, CHALLENGE_CHANNEL_ID, DIARY_CHANNEL_ID, HABIT_CHANNEL_ID, SMALL_ICON, TASK_CHANNEL_ID, alarmManager, ensureAppChannels } from './notifChannels';
import { planReminders, type Reminder, type ReminderKind } from './reminderPlan';

const ANDROID = Platform.OS === 'android';
// Android refuses a 501st alarm, iPhone keeps 64. Deep Work needs a few of its own.
const LIMIT = ANDROID ? 300 : 50;
const CHANNEL: Record<ReminderKind, string> = { habit: HABIT_CHANNEL_ID, task: TASK_CHANNEL_ID, challenge: CHALLENGE_CHANNEL_ID, capsule: CAPSULE_CHANNEL_ID, diary: DIARY_CHANNEL_ID };

// What is given to me in the circles, as this phone knows it. The circles say where to read it and when it changed,
// so this file does not have to know them.
let readShared: () => SharedMine[] = () => [];
const sharedListeners = new Set<() => void>();
export const plugSharedTasks = (read: () => SharedMine[]) => { readShared = read; };
export const sharedTasksChanged = () => sharedListeners.forEach((listener) => listener());
const sharedNow = () => readShared();
const plan = () => planReminders({ ...useAppStore.getState(), shared: sharedNow() }, Date.now(), LIMIT);

/** The notifications the phone holds, Deep Work's own alerts left out. */
const scheduledIds = async () => (ANDROID
  ? await notifee.getTriggerNotificationIds()
  : (await Notifications.getAllScheduledNotificationsAsync()).map(n => n.identifier)).filter(id => !id.startsWith(DEEP_WORK_PREFIX));

const schedule = (id: string, { kind, at, title, body }: Reminder, alarm: { type: AlarmType }): Promise<unknown> => (ANDROID
  ? notifee.createTriggerNotification(
    // Without a pressAction, tapping it does nothing at all.
    { id, title, body, android: { channelId: CHANNEL[kind], smallIcon: SMALL_ICON, pressAction: { id: 'default' } } },
    { type: TriggerType.TIMESTAMP, timestamp: at, alarmManager: alarm })
  : Notifications.scheduleNotificationAsync({
    identifier: id, content: { title, body, sound: kind === 'habit' ? 'pop.wav' : true },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at) },
  }));

const cancel = async (ids: string[]) => {
  if (!ids.length) return;
  if (ANDROID) await notifee.cancelTriggerNotifications(ids);
  else await Promise.all(ids.map(id => Notifications.cancelScheduledNotificationAsync(id)));
};

/** Says something now, as a notification, to the phone that is running this: what the app has just learnt and no reminder planned. */
export async function notifyNow(id: string, title: string, body: string): Promise<void> {
  try {
    if (!(await notificationsAllowed())) return;
    await ensureAppChannels();
    if (ANDROID) {
      await notifee.displayNotification({ id, title, body, android: { channelId: TASK_CHANNEL_ID, smallIcon: SMALL_ICON, pressAction: { id: 'default' } } });
    } else {
      await Notifications.scheduleNotificationAsync({ identifier: id, content: { title, body, sound: true }, trigger: null });
    }
  } catch (e) { console.warn('A notification could not be shown', e); }
}

/** Whether notifications may be shown at all. */
export const notificationsAllowed = async () => (await Notifications.getPermissionsAsync()).granted;

// Asked at most once each time the app starts, and only when there is something to announce.
let asked = false;
export async function askForNotifications(): Promise<void> {
  if (asked || AppState.currentState !== 'active') return;
  asked = true;
  try {
    const now = await Notifications.getPermissionsAsync();
    if (!now.granted && now.canAskAgain) await Notifications.requestPermissionsAsync();
  } catch (e) { console.warn('Could not ask for notifications', e); }
}

/** From the settings: asks, or opens the phone's settings when it may not ask any more. */
export async function turnOnNotifications(): Promise<void> {
  if ((await Notifications.getPermissionsAsync()).canAskAgain) {
    const answer = await Notifications.requestPermissionsAsync();
    if (answer.granted || answer.canAskAgain) return;
  }
  await Linking.openSettings();
}

// What the phone was last told, so a change that moves no reminder doesn't ask it for all it holds.
let told = '';
const asText = (planned: Iterable<[string, Reminder]>) => [...planned].map(([id, { alarm = '' }]) => id + alarm).join();

let firstRun = true;
async function sync() {
  told = '';
  await ensureAppChannels();
  const planned = [...plan()];
  let isTold = true;
  let want = new Map(planned);
  if (ALARMS) {
    const work = alarmsWork();
    try {
      await setAlarms(work ? planned.filter(([, r]) => r.alarm) : []);
      if (work) want = new Map(planned.filter(([, r]) => !r.alarm));
    } catch (e) { isTold = false; console.warn('Alarms could not be set; they come as notifications', e); }
  }
  // Older versions set some through expo-notifications on Android. All of those are planned here now.
  if (firstRun && ANDROID) await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
  const have = new Set(await scheduledIds());
  // Anything not wanted goes, also what a removed feature of an older version left behind.
  await cancel([...have].filter(id => !want.has(id)));
  // Force-stopping an app drops its alarms but not the list of them, so each start sets them all again.
  const missing = [...want].filter(([id]) => firstRun || !have.has(id));
  firstRun = false;
  const alarm = await alarmManager();
  for (const result of await Promise.allSettled(missing.map(([id, reminder]) => schedule(id, reminder, alarm)))) {
    if (result.status === 'rejected') { isTold = false; console.warn('A reminder could not be set', result.reason); }
  }
  if (isTold) told = asText(planned);
  if (planned.length) askForNotifications();
}

let running: Promise<void> | null = null;
let again = false;
/** Safe to call at any time; calls made while one runs become one more run. Resolves when all is in place. */
export function syncReminders(): Promise<void> {
  if (running) { again = true; return running; }
  running = (async () => {
    do {
      again = false;
      await sync().catch(e => console.warn('Reminders failed', e));
    } while (again);
  })().finally(() => { running = null; });
  return running;
}

/** True when a habit asks to be reminded of and the phone would stay silent. */
export async function habitRemindersBroken(): Promise<boolean> {
  if (!useAppStore.getState().habits.some(h => h.status === 'active' && h.hasReminder && h.reminderTime)) return false;
  if (!await notificationsAllowed()) return true;
  await syncReminders();
  const have = new Set([...await scheduledIds(), ...heldAlarms()]);
  return [...plan()].some(([id, r]) => r.kind === 'habit' && !have.has(id));
}

const SOURCES = ['habits', 'pact', 'streakRemindersEnabled', 'eveningReminderTime', 'tasks', 'projects', 'challenges', 'notes', 'intents', 'diaryReminder', 'diaryReminderTime', 'diaryReminderPlan', 'calendarType'] as const;

/** Keeps reminders in step for as long as the app lives. Returns how to stop. */
export function watchReminders(): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = () => { if (timer) clearTimeout(timer); timer = null; syncReminders(); };
  // With alarms the phone is always asked: one that is snoozed is not in the plan any more, and a tick ends it.
  const flushChanges = () => { timer = null; if (running || (ALARMS && heldAlarms().length) || asText(plan()) !== told) syncReminders(); };
  const stopStore = useAppStore.subscribe((s, before) => {
    if (SOURCES.every(key => s[key] === before[key])) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(flushChanges, 600);
  });
  // A task given to me, taken back, or given a new date.
  const onShared = () => { if (timer) clearTimeout(timer); timer = setTimeout(flushChanges, 600); };
  sharedListeners.add(onShared);
  const stopCircles = () => { sharedListeners.delete(onShared); };
  // Coming back moves the planned days on. Leaving: don't wait, the app may be closed next.
  const app = AppState.addEventListener('change', (state) => { if (state === 'active' || timer) flush(); });
  flush();
  return () => { stopStore(); stopCircles(); app.remove(); if (timer) clearTimeout(timer); };
}
