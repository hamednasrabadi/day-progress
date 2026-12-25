/**
 * Task reminders. Nothing in the app schedules or cancels one by hand: after any
 * change to the tasks, what the OS holds is brought in line with what the tasks
 * ask for. So a reminder follows its task however it was changed: ticked from Deep
 * Work, moved to its next date, archived, swept, restored from a backup.
 */
import { AppState, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import notifee, { AlarmType, TriggerType } from '@notifee/react-native';
import { useAppStore, type Task } from '../store/useAppStore';
import { num, tr } from './i18n';
import { TASK_CHANNEL_ID, ensureAppChannels } from './notifChannels';
import { reminderAt } from './taskRules';

const PREFIX = 'task_';

const textFor = (t: Task) => {
  const offset = t.reminderOffsetDays || 0;
  const time = t.deadlineTime || t.reminderTime;
  const body = t.notes ? t.notes.substring(0, 80)
    : offset > 0 ? tr('Due {offsetLabel} at {deadlineTime}', { offsetLabel: offset === 1 ? tr('tomorrow') : tr('in {offset} days', { offset }), deadlineTime: num(time) })
      : tr('Reminder for task due at {deadlineTime}', { deadlineTime: num(t.deadlineTime) || tr('today') });
  return { title: t.priority === 'High' ? `🔴 ${t.text}` : (t.text || tr('Task reminder')), body };
};

const hash = (s: string) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
};

/** What should be scheduled, by id. The id carries the time and text, so an edit makes a new one. */
function wanted(now: number) {
  const out = new Map<string, { at: number; title: string; body: string }>();
  for (const t of useAppStore.getState().tasks) {
    const at = reminderAt(t);
    if (at === null || at <= now) continue;
    const text = textFor(t);
    out.set(`${PREFIX}${t.id}_${at}_${hash(text.title + text.body)}`, { at, ...text });
  }
  return out;
}

const scheduledIds = async (): Promise<string[]> => (Platform.OS === 'android'
  ? notifee.getTriggerNotificationIds()
  : (await Notifications.getAllScheduledNotificationsAsync()).map(n => n.identifier));

const cancel = (id: string) => (Platform.OS === 'android' ? notifee.cancelTriggerNotification(id) : Notifications.cancelScheduledNotificationAsync(id));

const schedule = (id: string, { at, title, body }: { at: number; title: string; body: string }) => (Platform.OS === 'android'
  // Exact and allowed in Doze: a locked phone would otherwise hold it until unlocked.
  ? notifee.createTriggerNotification(
    { id, title, body, android: { channelId: TASK_CHANNEL_ID, pressAction: { id: 'default' } } },
    { type: TriggerType.TIMESTAMP, timestamp: at, alarmManager: { type: AlarmType.SET_EXACT_AND_ALLOW_WHILE_IDLE } })
  : Notifications.scheduleNotificationAsync({
    identifier: id, content: { title, body, sound: true },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at) },
  }));

// Reminders set by older versions carry ids of their own, kept on the task.
let oldOnesCleared = false;
async function clearOldReminders() {
  if (oldOnesCleared) return;
  oldOnesCleared = true;
  const ids = useAppStore.getState().tasks.map(t => t.notificationId).filter((id): id is string => !!id && !id.startsWith(PREFIX));
  await Promise.all(ids.map(id => Notifications.cancelScheduledNotificationAsync(id).catch(() => {})));
}

async function sync() {
  await clearOldReminders();
  await ensureAppChannels();
  const want = wanted(Date.now());
  const have = new Set((await scheduledIds()).filter(id => id.startsWith(PREFIX)));
  const jobs = [
    ...[...have].filter(id => !want.has(id)).map(id => cancel(id)),
    ...[...want].filter(([id]) => !have.has(id)).map(([id, reminder]) => schedule(id, reminder)),
  ];
  for (const result of await Promise.allSettled(jobs as Promise<unknown>[])) {
    if (result.status === 'rejected') console.warn('Task reminder failed', result.reason);
  }
}

let running: Promise<void> | null = null;
let again = false;
/** Safe to call at any time; calls made while one runs become one more run. */
export function syncTaskReminders(): Promise<void> {
  if (running) { again = true; return running; }
  running = sync().catch(e => console.warn('Task reminders failed', e)).finally(() => {
    running = null;
    if (again) { again = false; syncTaskReminders(); }
  });
  return running;
}

/** Keeps reminders in step for as long as the app lives. Returns how to stop. */
export function watchTaskReminders(): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = () => { if (timer) clearTimeout(timer); timer = null; syncTaskReminders(); };
  const stopStore = useAppStore.subscribe((s, prev) => {
    if (s.tasks === prev.tasks) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(flush, 600);
  });
  // Leaving the app: don't wait, it may be closed next.
  const app = AppState.addEventListener('change', (state) => { if (state === 'active' || timer) flush(); });
  flush();
  return () => { stopStore(); app.remove(); if (timer) clearTimeout(timer); };
}
