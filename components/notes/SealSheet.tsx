/**
 * Pick the day a note is sealed until. The page only remembers the choice: the
 * note is sealed when it is committed, so the writer can keep editing or change
 * their mind.
 */
import React, { useMemo, useState } from 'react';
import { Modal, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { CalendarSystem } from '../../store/useAppStore';
import { Text } from '../../lib/typography';
import { num, tr } from '../../lib/i18n';
import { GREGORIAN_MONTHS_SHORT, SHAMSI_MONTHS } from '../../lib/i18n/dates';
import { g2j, j2g, shamsiMonthLength } from '../../lib/shamsi';
import { artAccent, hexToRgba, type Theme } from './shared';

type Props = {
  /** Local midnight picked earlier, null when the note is not going to be sealed. */
  sealAt: number | null;
  onPick: (sealAt: number | null) => void;
  onClose: () => void;
  calSystem: CalendarSystem;
  theme: Theme;
};

type CalType = 'gregorian' | 'jalali';
type DialDate = { y: number; m: number; d: number }; // m is 0-11 in both calendars

// Days-in-month for both calendars. Powers the seal-modal dial — without
// this, the dial happily let users pick e.g. February 31, which then rolled
// over into March on save. Now the dial day caps at the real month length
// and an overflow press wraps to day 1 of the next month.
const daysInMonth = (y: number, m: number, cal: CalType): number => {
  if (cal === 'gregorian') {
    // `new Date(y, m+1, 0)` rolls into the last day of month m.
    return new Date(y, m + 1, 0).getDate();
  }
  return shamsiMonthLength(y, m + 1);
};

const toDial = (date: Date, cal: CalType): DialDate => {
  if (cal === 'gregorian') return { y: date.getFullYear(), m: date.getMonth(), d: date.getDate() };
  const [y, m, d] = g2j(date.getFullYear(), date.getMonth() + 1, date.getDate());
  return { y, m: m - 1, d };
};

const fromDial = (dial: DialDate, cal: CalType): Date => {
  if (cal === 'gregorian') return new Date(dial.y, dial.m, dial.d);
  const [y, m, d] = j2g(dial.y, dial.m + 1, dial.d);
  return new Date(y, m - 1, d);
};

export function SealSheet({ visible, ...props }: Props & { visible: boolean }) {
  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={props.onClose}>
      {visible && <SealDial {...props} />}
    </Modal>
  );
}

function SealDial({ sealAt, onPick, onClose, calSystem, theme }: Props) {
  const [calType, setCalType] = useState<CalType>(calSystem === 'shamsi' ? 'jalali' : 'gregorian');
  // Opens on the day picked before, otherwise on tomorrow.
  const [dial, setDial] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return toDial(sealAt ? new Date(sealAt) : tomorrow, calType);
  });

  const { targetMs, daysLeft, isPast } = useMemo(() => {
    const ms = fromDial(dial, calType).getTime();
    const days = Math.round((ms - new Date().setHours(0, 0, 0, 0)) / 86400000);
    return { targetMs: ms, daysLeft: days, isPast: days <= 0 };
  }, [dial, calType]);

  const toggleCalendarDial = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const next = calType === 'gregorian' ? 'jalali' : 'gregorian';
    setDial(toDial(fromDial(dial, calType), next));
    setCalType(next);
  };

  // The dial moves freely; a past date only disables the button.
  return (
    <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.85)", justifyContent: "flex-end" }}>
      <View style={{ backgroundColor: theme.surface, borderTopLeftRadius: 32, borderTopRightRadius: 32, borderWidth: 1, borderColor: hexToRgba(artAccent, 0.3) }}>
        
        <View style={{ padding: 32, paddingBottom: 50, paddingTop: 40 }}>
          <View style={{ alignItems: "center", marginBottom: 24 }}>
            <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: hexToRgba(artAccent, 0.1), borderWidth: 1, borderColor: hexToRgba(artAccent, 0.25), justifyContent: "center", alignItems: "center", marginBottom: 20 }}>
              <Feather name="clock" size={30} color={artAccent} />
            </View>
            <Text style={{ color: theme.textMain, fontSize: 26, fontWeight: "900", letterSpacing: -0.5, marginBottom: 8 }}>{tr('When shall we meet?')}</Text>
            <Text style={{ color: theme.textSub, fontSize: 14, fontWeight: "500", textAlign: "center", lineHeight: 22 }}>{tr('Select the specific date this note will resurface.')}</Text>
          </View>

          <View style={{ flexDirection: 'row', justifyContent: 'center', marginBottom: 24 }}>
            <View style={{ flexDirection: 'row', backgroundColor: theme.bg, borderRadius: 100, padding: 4, borderWidth: 1, borderColor: theme.border }}>
              <TouchableOpacity onPress={toggleCalendarDial} style={{ paddingHorizontal: 16, paddingVertical: 8, borderRadius: 100, backgroundColor: calType === 'gregorian' ? theme.surface : 'transparent', shadowColor: calType === 'gregorian' ? '#000' : 'transparent', shadowOpacity: 0.1, shadowRadius: 4 }}>
                 <Text style={{ fontWeight: '800', fontSize: 13, color: calType === 'gregorian' ? theme.textMain : theme.textSub }}>{tr('Gregorian')}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={toggleCalendarDial} style={{ paddingHorizontal: 16, paddingVertical: 8, borderRadius: 100, backgroundColor: calType === 'jalali' ? theme.surface : 'transparent', shadowColor: calType === 'jalali' ? '#000' : 'transparent', shadowOpacity: 0.1, shadowRadius: 4 }}>
                 <Text style={{ fontWeight: '800', fontSize: 13, color: calType === 'jalali' ? theme.textMain : theme.textSub }}>{tr('Shamsi')}</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={s.dialContainer}>
            {/* Day / Month / Year all loop and spill into adjacent
                units: day past month-end → day 1 of next month;
                month past Dec → year + 1; and reverse for the down
                chevrons. Past-date safety lives entirely on the
                Lock-Capsule button (`disabled={isPast}`) so dial
                navigation can be free in both directions without
                hidden disables, and day stays clamped to the actual
                days-in-month of the chosen calendar (no more Feb 31). */}
            <View style={[s.dialColumn, { backgroundColor: theme.bg, borderColor: theme.border }]}>
              <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setDial(d => {
                const max = daysInMonth(d.y, d.m, calType);
                if (d.d < max) return { ...d, d: d.d + 1 };
                if (d.m < 11) return { ...d, d: 1, m: d.m + 1 };
                return { d: 1, m: 0, y: d.y + 1 };
              }); }} hitSlop={15}><Feather name="chevron-up" size={20} color={theme.textSub} /></TouchableOpacity>
              <Text style={[s.dialValue, { color: theme.textMain }]} adjustsFontSizeToFit numberOfLines={1}>{num(dial.d)}</Text>
              <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setDial(d => {
                if (d.d > 1) return { ...d, d: d.d - 1 };
                if (d.m > 0) return { ...d, m: d.m - 1, d: daysInMonth(d.y, d.m - 1, calType) };
                return { y: d.y - 1, m: 11, d: daysInMonth(d.y - 1, 11, calType) };
              }); }} hitSlop={15}><Feather name="chevron-down" size={20} color={theme.textSub} /></TouchableOpacity>
              <Text style={s.dialLabel}>{tr('Day')}</Text>
            </View>

            <View style={[s.dialColumn, { backgroundColor: theme.bg, borderColor: theme.border, width: 110 }]}>
              <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setDial(d => {
                const newY = d.m === 11 ? d.y + 1 : d.y;
                const newM = d.m === 11 ? 0 : d.m + 1;
                return { y: newY, m: newM, d: Math.min(d.d, daysInMonth(newY, newM, calType)) };
              }); }} hitSlop={15}><Feather name="chevron-up" size={20} color={theme.textSub} /></TouchableOpacity>
              <Text style={[s.dialValue, { color: theme.textMain }]} adjustsFontSizeToFit numberOfLines={1}>{calType === 'gregorian' ? GREGORIAN_MONTHS_SHORT[dial.m] : SHAMSI_MONTHS[dial.m]}</Text>
              <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setDial(d => {
                const newY = d.m === 0 ? d.y - 1 : d.y;
                const newM = d.m === 0 ? 11 : d.m - 1;
                return { y: newY, m: newM, d: Math.min(d.d, daysInMonth(newY, newM, calType)) };
              }); }} hitSlop={15}><Feather name="chevron-down" size={20} color={theme.textSub} /></TouchableOpacity>
              <Text style={s.dialLabel}>{tr('Month')}</Text>
            </View>

            <View style={[s.dialColumn, { backgroundColor: theme.bg, borderColor: theme.border }]}>
              <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setDial(d => {
                const newY = d.y + 1;
                return { ...d, y: newY, d: Math.min(d.d, daysInMonth(newY, d.m, calType)) };
              }); }} hitSlop={15}><Feather name="chevron-up" size={20} color={theme.textSub} /></TouchableOpacity>
              <Text style={[s.dialValue, { color: theme.textMain }]} adjustsFontSizeToFit numberOfLines={1}>{num(dial.y)}</Text>
              <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setDial(d => {
                const newY = d.y - 1;
                return { ...d, y: newY, d: Math.min(d.d, daysInMonth(newY, d.m, calType)) };
              }); }} hitSlop={15}><Feather name="chevron-down" size={20} color={theme.textSub} /></TouchableOpacity>
              <Text style={s.dialLabel}>{tr('Year')}</Text>
            </View>
          </View>

          <View style={s.daysCounter}>
            <Text style={[s.daysCounterValue, isPast && { color: theme.textSub, fontSize: 32 }]}>
              {isPast ? tr('Invalid Date') : num(daysLeft)}
            </Text>
            <Text style={s.daysCounterLabel}>
              {isPast ? tr('Cannot seal a note in the past') : (daysLeft === 1 ? tr('Day of patience') : tr('Days of patience'))}
            </Text>
          </View>

          {/* The modal now SETS pending-seal state instead of saving
              immediately. The actual sealing + notification scheduling
              happen when the user taps Commit on the editor — see the
              Commit handler below. "Don't seal" only renders when a
              date was previously chosen this session, giving the user
              a clean way to back out of the sealing intent without
              having to close the editor. */}
          <View style={{ flexDirection: "row", gap: 12 }}>
            <TouchableOpacity onPress={onClose} style={{ flex: 1, paddingVertical: 16, borderRadius: 100, backgroundColor: theme.bg, alignItems: "center", borderWidth: 1, borderColor: theme.border }}>
              <Text style={{ color: theme.textMain, fontWeight: "800", fontSize: 16 }}>{tr('Cancel')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              disabled={isPast}
              onPress={() => {
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                onPick(targetMs);
              }}
              style={{ flex: 2, paddingVertical: 16, borderRadius: 100, backgroundColor: isPast ? theme.border : artAccent, alignItems: "center" }}
            >
              <Text style={{ color: isPast ? theme.textSub : "#FFF", fontWeight: "900", fontSize: 16 }}>{sealAt ? tr('Update seal date') : tr('Set seal date')}</Text>
            </TouchableOpacity>
          </View>
          {sealAt ? (
            <TouchableOpacity
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onPick(null); }}
              style={{ marginTop: 12, paddingVertical: 12, alignItems: 'center' }}
            >
              <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '800' }}>{tr("Don't seal")}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  dialContainer: { flexDirection: 'row', gap: 20, justifyContent: 'center', width: '100%' },
  dialColumn: { alignItems: 'center', width: 85, paddingVertical: 15, borderRadius: 20, borderWidth: 1 },
  dialValue: { fontSize: 18, fontWeight: '800', marginVertical: 10 },
  dialLabel: { fontSize: 10, fontWeight: '700', color: '#BBB', textTransform: 'uppercase' },
  daysCounter: { marginVertical: 30, alignItems: 'center' },
  daysCounterValue: { fontSize: 56, fontWeight: '900', color: artAccent, letterSpacing: -2 },
  daysCounterLabel: { fontSize: 14, color: '#888', fontWeight: '700' },
});
