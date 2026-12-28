/** What the Habits tab asks before something is gone, and how a finished habit is put to rest. */
import React from 'react';
import { Modal, TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { tr } from '../../lib/i18n';
import { hexToRgba, type Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import type { Habit } from '../../store/useAppStore';

export const ConfirmModal = ({ visible, title, message, label, dim = 0.7, onCancel, onConfirm, theme }: {
  visible: boolean; title: string; message: string; label: string; dim?: number; onCancel: () => void; onConfirm: () => void; theme: Theme;
}) => (
  <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
    <View style={{ flex: 1, backgroundColor: `rgba(0,0,0,${dim})`, justifyContent: 'center', alignItems: 'center', padding: 24 }}>
      <View style={{ backgroundColor: theme.surface, width: '100%', maxWidth: 340, borderRadius: 24, padding: 24, borderWidth: 1, borderColor: theme.border }}>
        <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: hexToRgba(theme.danger, 0.15), justifyContent: 'center', alignItems: 'center', marginBottom: 16 }}>
          <Feather name="alert-triangle" size={24} color={theme.danger} />
        </View>
        <Text style={{ color: theme.textMain, fontSize: 20, fontWeight: '900', marginBottom: 8 }}>{title}</Text>
        <Text style={{ color: theme.textSub, fontSize: 14, lineHeight: 22, marginBottom: 24 }}>{message}</Text>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <TouchableOpacity onPress={onCancel} style={{ flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: 'center', backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border }}>
            <Text style={{ color: theme.textMain, fontWeight: '800', fontSize: 14 }}>{tr('Cancel')}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={onConfirm} style={{ flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: 'center', backgroundColor: theme.danger }}>
            <Text style={{ color: '#FFF', fontWeight: '900', fontSize: 14 }}>{label}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  </Modal>
);

/** Honors a finished habit. "Keep" freezes its score as a trophy that can lift the grade but never lower it; "Vanish" drops it from both the Retired screen and the grade. */
export function RetireModal({ habit, theme, onClose, onRetire }: { habit: Habit; theme: Theme; onClose: () => void; onRetire: (keep: boolean) => void }) {
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', alignItems: 'center', padding: 24 }}>
        <View style={{ backgroundColor: theme.surface, width: '100%', maxWidth: 360, borderRadius: 24, padding: 24, borderWidth: 1, borderColor: theme.border }}>
          <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: hexToRgba(habit.color, 0.15), justifyContent: 'center', alignItems: 'center', marginBottom: 16 }}>
            <Feather name="award" size={24} color={habit.color} />
          </View>
          <Text style={{ color: theme.textMain, fontSize: 20, fontWeight: '900', marginBottom: 8 }}>{tr('Retire this habit?')}</Text>
          <Text style={{ color: theme.textSub, fontSize: 14, lineHeight: 22, marginBottom: 22 }}>{tr('It leaves your active list, but the strength it earned stays in your grade — that effort happened. Keep it as a trophy, or set it down quietly.')}</Text>
          <TouchableOpacity
            onPress={() => { onRetire(true); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); }}
            style={{ paddingVertical: 14, borderRadius: 12, alignItems: 'center', backgroundColor: habit.color, marginBottom: 10 }}
          >
            <Text style={{ color: '#FFF', fontWeight: '900', fontSize: 14 }}>{tr('Keep as a trophy')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => { onRetire(false); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); }}
            style={{ paddingVertical: 14, borderRadius: 12, alignItems: 'center', backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border, marginBottom: 10 }}
          >
            <Text style={{ color: theme.textMain, fontWeight: '800', fontSize: 14 }}>{tr('Vanish it')}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={onClose} style={{ paddingVertical: 10, alignItems: 'center' }}>
            <Text style={{ color: theme.textSub, fontWeight: '700', fontSize: 13 }}>{tr('Cancel')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}
