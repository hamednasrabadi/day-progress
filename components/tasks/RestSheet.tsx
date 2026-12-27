/** Putting an overdue task aside until a day that suits. */
import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addDays, getFormatDateStr } from '../../lib/days';
import { tr } from '../../lib/i18n';
import { dirIcon } from '../../lib/rtl';
import { Text } from '../../lib/typography';
import type { Task } from '../../store/useAppStore';
import { SheetPull } from '../motion/Sheet';
import { SheetModal, rtlTextStyle, type Theme } from './shared';

const OPTIONS = [
  { label: tr('Tomorrow'), sub: tr('One day off'), days: 1 },
  { label: tr('In 3 days'), sub: tr('Short breather'), days: 3 },
  { label: tr('Next week'), sub: tr('7 days from now'), days: 7 },
];

export function RestSheet({ task, theme, onRest, onClose }: { task: Task | null; theme: Theme; onRest: (id: string, until: string) => void; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <SheetModal visible={!!task} onClose={onClose} theme={theme} bottom={insets.bottom}>
      <SheetPull>
        <View style={{ paddingHorizontal: 24, paddingBottom: 8 }}>
          <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 2, marginBottom: 8 }}>{tr('REST UNTIL')}</Text>
          <Text style={[{ color: theme.textMain, fontSize: 20, fontWeight: '900', letterSpacing: -0.5, marginBottom: 6 }, rtlTextStyle(task?.text)]} numberOfLines={2}>{task?.text}</Text>
          <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '600', marginBottom: 22 }}>{tr("Snooze the task. It'll come back into view on the date you pick.")}</Text>
          <View style={{ gap: 8, marginBottom: 14 }}>
            {OPTIONS.map(o => (
              <TouchableOpacity
                key={o.days}
                onPress={() => task && onRest(task.id, addDays(getFormatDateStr(), o.days))}
                activeOpacity={0.85}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 12, backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border }}
              >
                <Feather name="moon" size={16} color={theme.textMain} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: '900', letterSpacing: -0.2 }}>{o.label}</Text>
                  <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '600', marginTop: 2 }}>{o.sub}</Text>
                </View>
                <Feather name={dirIcon('chevron-right')} size={14} color={theme.textSub} />
              </TouchableOpacity>
            ))}
          </View>
          <TouchableOpacity onPress={onClose} style={{ paddingVertical: 14, borderRadius: 12, borderWidth: 1, borderColor: theme.border, alignItems: 'center' }}>
            <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '800' }}>{tr('Cancel')}</Text>
          </TouchableOpacity>
        </View>
      </SheetPull>
    </SheetModal>
  );
}
