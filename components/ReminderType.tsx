/**
 * How a reminder comes: as a notification, or as an alarm that rings until it is answered.
 * Says what is missing when the phone would hold the alarm back. Nothing on a phone
 * without alarms: there every reminder is a notification.
 */
import React, { useEffect, useState } from 'react';
import { AppState, TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { ALARMS, alarmAccess, openAlarmSettings, type AlarmAccess } from '../lib/alarms';
import { tr } from '../lib/i18n';
import { askForNotifications } from '../lib/reminders';
import type { Theme } from '../lib/timelineTheme';
import { Text } from '../lib/typography';
import { GlidePills } from './motion/GlidePills';

export const missingAccess = ({ notifications, exact, fullScreen }: AlarmAccess): keyof AlarmAccess | null =>
  (!notifications ? 'notifications' : !exact ? 'exact' : !fullScreen ? 'fullScreen' : null);
export const accessText = (lacks: keyof AlarmAccess): string => (
  lacks === 'notifications' ? tr("Dawn's notifications are off, so it cannot ring. Tap to turn them on.")
    : lacks === 'exact' ? tr('Alarms are not allowed for Dawn, so it comes as a notification. Tap to allow them.')
    : tr('It rings, but cannot fill the lock screen. Tap to allow full-screen notifications.')
);

export function ReminderType({ alarm, onChange, theme }: {
  alarm: boolean;
  onChange: (alarm: boolean) => void;
  theme: Theme;
}) {
  const [access, setAccess] = useState(alarmAccess);
  useEffect(() => {
    if (!alarm || !ALARMS) return;
    let left = false;
    const look = () => { if (!left) setAccess(alarmAccess()); };
    askForNotifications().then(look);
    // Back from the phone's settings.
    const app = AppState.addEventListener('change', (state) => { if (state === 'active') look(); });
    return () => { left = true; app.remove(); };
  }, [alarm]);
  if (!ALARMS) return null;

  const lacks = alarm ? missingAccess(access) : null;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ backgroundColor: theme.bg, padding: 3, borderRadius: 12, borderWidth: 1, borderColor: theme.border }}>
        <GlidePills
          ids={['notification', 'alarm'] as const} value={alarm ? 'alarm' : 'notification'} onPress={id => { Haptics.selectionAsync(); onChange(id === 'alarm'); }}
          chip={{ flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 9 }} off={{}} on={theme.surface}
        >
          {(id, on) => <Text style={{ color: on ? theme.textMain : theme.textSub, fontWeight: '600', fontSize: 13 }}>{id === 'alarm' ? tr('Alarm') : tr('Notification')}</Text>}
        </GlidePills>
      </View>
      {alarm ? <Text style={{ color: theme.textSub, fontSize: 12, lineHeight: 18, fontWeight: '500' }}>{tr('Rings over the lock screen until you dismiss or snooze it.')}</Text> : null}
      {lacks ? (
        <TouchableOpacity onPress={() => openAlarmSettings(lacks)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}>
          <Feather name="alert-circle" size={14} color={theme.freeze} />
          <Text style={{ flex: 1, color: theme.textMain, fontSize: 12, lineHeight: 18, fontWeight: '600' }}>
            {accessText(lacks)}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}
