/** Calendar for going straight to a day in the strip's range. */
import React from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DAYS_AHEAD, DAYS_BACK, addDays } from '../../lib/days';
import { tr } from '../../lib/i18n';
import type { Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import type { CalendarSystem } from '../../store/useAppStore';
import { CalendarPicker } from '../CalendarPicker';
import { Sheet, SheetPull } from '../motion/Sheet';

export const JumpToDay = React.memo(function JumpToDay({ visible, selected, today, calendar, theme, onPick, onClose }: {
  visible: boolean; selected: string; today: string; calendar: CalendarSystem; theme: Theme; onPick: (day: string) => void; onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Sheet visible={visible} onClose={onClose} theme={theme} dim={0.65} style={{ maxHeight: '100%', paddingHorizontal: 20, paddingBottom: Math.max(insets.bottom, 16) + 24 }}>
      <SheetPull>
        <Text style={{ color: theme.textMain, fontSize: 20, fontWeight: '900', letterSpacing: -0.4, marginBottom: 16 }}>{tr('Go to a day')}</Text>
        <CalendarPicker
          value={selected} onChange={onPick} theme={theme} calSystem={calendar}
          allowPast required minDate={addDays(today, -DAYS_BACK)} maxDate={addDays(today, DAYS_AHEAD)}
        />
      </SheetPull>
    </Sheet>
  );
});
