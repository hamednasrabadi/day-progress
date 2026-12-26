/**
 * Reminders that ring like an alarm clock: over the lock screen, with sound and vibration,
 * until they are dismissed or snoozed. The phone's side is modules/dawn-alarm, Android only;
 * it rings without this code running. Which reminders ring is decided in
 * lib/reminderPlan.ts, and lib/reminders.ts hands them over.
 */
import { AppState } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { useAppStore } from '../store/useAppStore';
import { IS_FA, num, tr } from './i18n';
import { stillOwed, type Reminder } from './reminderPlan';
import { getTheme } from './timelineTheme';

export type AlarmAccess = { notifications: boolean; exact: boolean; fullScreen: boolean };
type NativeAlarm = {
  access(): AlarmAccess;
  held(): { id: string; at: number; pending: boolean }[];
  set(planned: string, drop: string[], look: string): Promise<void>;
  openSettings(which: keyof AlarmAccess): void;
  takeTap(): string | null;
};
// Missing on iPhone, on the web and in a build older than this code.
const native = requireOptionalNativeModule<NativeAlarm>('DawnAlarm');

/** Whether this phone can have alarms at all. */
export const ALARMS = !!native;
const SNOOZE_MINUTES = [5, 10];

export const alarmAccess = (): AlarmAccess => native?.access() ?? { notifications: false, exact: false, fullScreen: false };
export const openAlarmSettings = (which: keyof AlarmAccess) => native?.openSettings(which);

/** Without these two an alarm would come late or could not be turned off, so it comes as a notification. */
export const alarmsWork = () => { const { notifications, exact } = alarmAccess(); return notifications && exact; };

/** The words and colours of the ringing screen. Nobody wants a white one at six in the morning. */
function look() {
  const { themeMode } = useAppStore.getState();
  const { bg, textMain, textSub } = getTheme(themeMode === 'light' ? 'dark' : themeMode);
  return {
    bg, text: textMain, sub: textSub, rtl: IS_FA, digits: num('0123456789'),
    dismiss: tr('Dismiss'), snoozes: SNOOZE_MINUTES.map(n => ({ minutes: n, label: tr('Snooze {n} min', { n }) })),
    snoozed: tr('Rings again at {time}'), missed: tr('Alarm missed at {time}'),
    channel: tr('Alarms'), quietChannel: tr('Snoozed and missed alarms'),
  };
}

/** Makes the phone hold exactly these. One that is ringing or snoozed stays, unless it was ticked, moved or switched off since. */
export async function setAlarms(planned: [string, Reminder][]): Promise<void> {
  if (!native) return;
  const state = useAppStore.getState();
  const drop = native.held().filter(a => a.pending && !stillOwed(state, a)).map(a => a.id);
  await native.set(JSON.stringify(planned.map(([id, { at, title, body, alarm }]) => ({ id, at, title, body, color: alarm }))), drop, JSON.stringify(look()));
}

export const heldAlarms = (): string[] => native?.held().map(a => a.id) ?? [];

/** Reports the line of a snoozed or missed alarm that was tapped. Returns how to stop. */
export function listenForAlarmTaps(tapped: (id: string) => void): () => void {
  const take = () => { const id = native?.takeTap(); if (id) tapped(id); };
  take();
  const app = AppState.addEventListener('change', (state) => { if (state === 'active') take(); });
  return () => app.remove();
}
