/** What the Tasks components share: theme, dates, text direction, small views. */
import React from 'react';
import { Modal, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { num, tr } from '../../lib/i18n';
import { inputAlignFor, textAlignFor } from '../../lib/rtl';
import { g2j } from '../../lib/shamsi';
import { lateBy } from '../../lib/taskRules';
import { getTheme as baseTheme, hexToRgba, type Theme as BaseTheme, type ThemeMode } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import type { CalendarSystem, Task, UrgencyLevel } from '../../store/useAppStore';

export { hexToRgba };

export type Theme = BaseTheme & { warning: string; accent: string };
export const getTheme = (mode: ThemeMode): Theme => ({
  ...baseTheme(mode), warning: '#F59E0B', accent: mode === 'sovereign' ? '#A855F7' : mode === 'blue' ? '#82AAFF' : '#3B82F6',
});

// One Persian letter is enough here: task names often start with a Latin word.
const isRtl = (text?: string) => !!text && /[\u0600-\u06FF]/.test(text);
export const rtlTextStyle = (text?: string) => isRtl(text) ? { writingDirection: 'rtl' as const, textAlign: textAlignFor(true) } : null;
// Changing writingDirection while typing can drop characters, so inputs only flip their alignment.
export const rtlInputStyle = (text?: string) => isRtl(text) ? { textAlign: inputAlignFor(true) } : null;
// Android only: without it, deep letters (ر ز ژ) bump the input's height.
export const persianSafeInputStyle = { includeFontPadding: false as const };

export const formatDisplayDate = (day: string | undefined, cal: CalendarSystem) => {
  if (!day || cal !== 'shamsi') return num(day);
  const [y, m, d] = day.split('-').map(Number);
  const [jy, jm, jd] = g2j(y, m, d);
  return num(`${jy}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')}`);
};

/** "3d late", or null while the deadline is still ahead. */
export const lateText = (t: Task, now: number) => {
  const late = lateBy(t, now);
  if (!late) return null;
  return late.unit === 'm' ? tr('{n}m late', { n: late.n }) : late.unit === 'h' ? tr('{n}h late', { n: late.n }) : tr('{n}d late', { n: late.n });
};

/** Overdue, or due within a day. */
export const isPressing = (u: UrgencyLevel) => u === 'overdue' || u === 'critical' || u === 'high';

export const EmptyArt = ({ icon, message, theme }: { icon: any; message: string; theme: Theme }) => (
  <View style={{ alignItems: 'center', justifyContent: 'center', marginTop: 80, paddingHorizontal: 40, paddingBottom: 60 }}>
    <Feather name={icon} size={64} color={theme.textSub} style={{ opacity: 0.15, marginBottom: 20 }} />
    <Text style={{ color: theme.textSub, fontSize: 15, fontWeight: '700', textAlign: 'center', opacity: 0.6, lineHeight: 22 }}>{message}</Text>
  </View>
);

export type ConfirmRequest = { title: string; message: string; label: string; onConfirm: () => void };

/** A yes / no question about something that can't be undone. Render it only while there is one. */
export const ConfirmModal = ({ title, message, label, onConfirm, onCancel, theme }: ConfirmRequest & { onCancel: () => void; theme: Theme }) => (
  <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
    <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', alignItems: 'center', padding: 24 }}>
      <View style={{ backgroundColor: theme.surface, width: '100%', maxWidth: 340, borderRadius: 24, padding: 24, borderWidth: 1, borderColor: theme.border }}>
        <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: hexToRgba(theme.danger, 0.15), justifyContent: 'center', alignItems: 'center', marginBottom: 16 }}><Feather name="alert-triangle" size={24} color={theme.danger} /></View>
        <Text style={{ color: theme.textMain, fontSize: 20, fontWeight: '900', marginBottom: 8 }}>{title}</Text>
        <Text style={{ color: theme.textSub, fontSize: 14, lineHeight: 22, marginBottom: 24 }}>{message}</Text>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <TouchableOpacity onPress={onCancel} style={{ flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: 'center', backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border }}><Text style={{ color: theme.textMain, fontWeight: '800', fontSize: 14 }}>{tr('Cancel')}</Text></TouchableOpacity>
          <TouchableOpacity onPress={() => { onConfirm(); onCancel(); }} style={{ flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: 'center', backgroundColor: theme.danger }}><Text style={{ color: '#FFF', fontWeight: '900', fontSize: 14 }}>{label}</Text></TouchableOpacity>
        </View>
      </View>
    </View>
  </Modal>
);

/** The dim background and rounded sheet every bottom sheet here uses. */
export const SheetModal = ({ visible, onClose, theme, children, maxHeight = '80%', bottom }: {
  visible: boolean; onClose: () => void; theme: Theme; children: React.ReactNode; maxHeight?: `${number}%`; bottom: number;
}) => (
  <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
    <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' }}>
      <TouchableOpacity style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} activeOpacity={1} onPress={onClose} />
      <View style={{ backgroundColor: theme.surface, borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingTop: 16, paddingBottom: Math.max(bottom, 16) + 8, maxHeight }}>
        <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: theme.border, alignSelf: 'center', marginBottom: 16 }} />
        {children}
      </View>
    </View>
  </Modal>
);
