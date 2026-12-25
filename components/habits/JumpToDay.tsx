/** Calendar for going straight to a day in the strip's range. */
import React from 'react';
import { Modal, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DAYS_AHEAD, DAYS_BACK, addDays } from '../../lib/days';
import { tr } from '../../lib/i18n';
import type { Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import type { CalendarSystem } from '../../store/useAppStore';
import { CalendarPicker } from '../CalendarPicker';

export function JumpToDay({ selected, today, calendar, theme, onPick, onClose }: {
  selected: string; today: string; calendar: CalendarSystem; theme: Theme; onPick: (day: string) => void; onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible animationType="fade" transparent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' }}>
        <TouchableOpacity style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} activeOpacity={1} onPress={onClose} />
        <View style={{ backgroundColor: theme.surface, borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: 20, paddingBottom: Math.max(insets.bottom, 16) + 24 }}>
          <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: theme.border, alignSelf: 'center', marginBottom: 16 }} />
          <Text style={{ color: theme.textMain, fontSize: 20, fontWeight: '900', letterSpacing: -0.4, marginBottom: 16 }}>{tr('Go to a day')}</Text>
          <CalendarPicker
            value={selected} onChange={onPick} theme={theme} calSystem={calendar}
            allowPast required minDate={addDays(today, -DAYS_BACK)} maxDate={addDays(today, DAYS_AHEAD)}
          />
        </View>
      </View>
    </Modal>
  );
}
