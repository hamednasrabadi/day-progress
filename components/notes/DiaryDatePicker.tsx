/** The day a diary entry is about: today, yesterday or any earlier day. */
import React from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { CalendarSystem } from '../../store/useAppStore';
import { Text } from '../../lib/typography';
import { tr } from '../../lib/i18n';
import { daysAgo, daysSince, pickEntryDate, toYmd } from '../../lib/diaryDate';
import { diffInDays } from '../../lib/days';
import { useToday } from '../../lib/useMinute';
import { CalendarPicker } from '../CalendarPicker';
import { GlidePills } from '../motion/GlidePills';
import { Sheet, SheetPull } from '../motion/Sheet';

type SheetTheme = { bg: string; surface: string; border: string; textMain: string; textSub: string };

export function DiaryDatePicker({ visible, value, onPick, onClose, calSystem, theme, marks }: {
  visible: boolean; value: number; onPick: (entryDate: number) => void; onClose: () => void; calSystem: CalendarSystem; theme: SheetTheme;
  /** Days that have entries, in the colors of their moods. */
  marks?: Record<string, string>;
}) {
  const insets = useSafeAreaInsets();
  // The picker stays mounted while it is closed, also past midnight.
  const today = useToday();
  const ago = diffInDays(toYmd(value), today);
  // The same day again changes nothing, not even the stored moment.
  const pick = (day: number) => (daysSince(day) === daysSince(value) ? onClose() : onPick(day));
  return (
    <Sheet visible={visible} onClose={onClose} theme={theme} dim={0.65} style={{ maxHeight: '100%', paddingHorizontal: 20, paddingBottom: Math.max(insets.bottom, 16) + 24 }}>
      <SheetPull>
        <Text style={{ color: theme.textMain, fontSize: 20, fontWeight: '900', letterSpacing: -0.4, marginBottom: 4 }}>{tr('Date for this entry')}</Text>
        <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', marginBottom: 16 }}>{tr('Backdate a memory to the day it actually happened.')}</Text>
        <GlidePills
          ids={['0', '1'] as const} value={ago === 0 ? '0' : ago === 1 ? '1' : null} onPress={(days) => pick(daysAgo(Number(days)))}
          style={{ gap: 8, marginBottom: 12 }} chip={{ flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1 }}
          off={{ backgroundColor: theme.bg, borderColor: theme.border }} on={theme.textMain}
        >
          {(days, on) => <Text style={{ color: on ? theme.bg : theme.textMain, fontSize: 14, fontWeight: '800' }}>{days === '0' ? tr('Today') : tr('Yesterday')}</Text>}
        </GlidePills>
        <CalendarPicker
          value={toYmd(value)} marks={marks}
          onChange={(ymd) => { const day = pickEntryDate(ymd); if (day !== null) pick(day); }}
          theme={theme} calSystem={calSystem} allowPast required maxDate={today}
        />
      </SheetPull>
    </Sheet>
  );
}
