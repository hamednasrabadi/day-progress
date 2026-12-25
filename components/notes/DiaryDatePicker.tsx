/** The day a diary entry is about: today, yesterday or any earlier day. */
import React from 'react';
import { Modal, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { CalendarSystem } from '../../store/useAppStore';
import { Text } from '../../lib/typography';
import { tr } from '../../lib/i18n';
import { daysAgo, daysSince, pickEntryDate, toYmd } from '../../lib/diaryDate';
import { CalendarPicker } from '../CalendarPicker';

type SheetTheme = { bg: string; surface: string; border: string; textMain: string; textSub: string };

export function DiaryDatePicker({ visible, value, onPick, onClose, calSystem, theme, marks, choosing }: {
  visible: boolean; value: number; onPick: (entryDate: number) => void; onClose: () => void; calSystem: CalendarSystem; theme: SheetTheme;
  /** Days that have entries, in the colors of their moods. */
  marks?: Record<string, string>;
  /** No day is set yet: today counts as a choice too. */
  choosing?: boolean;
}) {
  const insets = useSafeAreaInsets();
  // The same day again changes nothing, not even the stored moment.
  const pick = (day: number) => (!choosing && daysSince(day) === daysSince(value) ? onClose() : onPick(day));
  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' }}>
        <TouchableOpacity style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} activeOpacity={1} onPress={onClose} />
        <View style={{ backgroundColor: theme.surface, borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: 20, paddingBottom: Math.max(insets.bottom, 16) + 24 }}>
          <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: theme.border, alignSelf: 'center', marginBottom: 16 }} />
          <Text style={{ color: theme.textMain, fontSize: 20, fontWeight: '900', letterSpacing: -0.4, marginBottom: 4 }}>{tr('Date for this entry')}</Text>
          <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', marginBottom: 16 }}>{tr('Backdate a memory to the day it actually happened.')}</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
            {[{ days: 0, text: tr('Today') }, { days: 1, text: tr('Yesterday') }].map(({ days, text }) => {
              const active = !choosing && daysSince(value) === days;
              return (
                <TouchableOpacity key={days} onPress={() => pick(daysAgo(days))} accessibilityRole="button" accessibilityState={{ selected: active }}
                  style={{ flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? theme.textMain : theme.bg, borderWidth: 1, borderColor: active ? theme.textMain : theme.border }}>
                  <Text style={{ color: active ? theme.bg : theme.textMain, fontSize: 14, fontWeight: '800' }}>{text}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <CalendarPicker
            value={choosing ? '' : toYmd(value)} marks={marks}
            onChange={(ymd) => { const day = pickEntryDate(ymd); if (day !== null) pick(day); }}
            theme={theme} calSystem={calSystem} allowPast required maxDate={toYmd(Date.now())}
          />
        </View>
      </View>
    </Modal>
  );
}
