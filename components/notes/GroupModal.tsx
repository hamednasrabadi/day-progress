/** Renames a folder of notes, or takes the folder away and keeps its notes. Give it a new `key` for every opening. */
import React, { useState } from 'react';
import { Modal, TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { tr } from '../../lib/i18n';
import { persianSafeInputStyle, rtlInputStyle } from '../../lib/rtl';
import { Text, TextInput } from '../../lib/typography';
import { useAppStore } from '../../store/useAppStore';
import type { ConfirmRequest } from './ConfirmModal';
import { hexToRgba, type Theme } from './shared';

/** Moves every note of one folder to another, or out of any, in one change. */
function moveNotes(from: string, to: string | undefined) {
  const { notes, setNotes } = useAppStore.getState();
  const updatedAt = Date.now();
  setNotes(notes.map(n => (n.group === from ? { ...n, group: to, updatedAt, history: n.history ?? [] } : n)));
}

export function GroupModal({ visible, group, theme, onClose, onMoved, onAsk }: {
  visible: boolean; group: string; theme: Theme; onClose: () => void;
  /** The folder has another name now, or is gone. */
  onMoved: (to: string | undefined) => void;
  /** Asks first; null when it was answered. */
  onAsk: (question: ConfirmRequest | null) => void;
}) {
  const [name, setName] = useState(group);
  const move = (to: string | undefined) => {
    moveNotes(group, to);
    onMoved(to);
    onClose();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };
  const rename = () => {
    const to = name.trim().toLowerCase();
    if (!to) return;
    if (to === group) { onClose(); return; }
    const notes = useAppStore.getState().notes;
    // Another folder has that name: the two would become one, so it is asked about.
    if (!notes.some(n => n.group === to)) { move(to); return; }
    const movingCount = notes.filter(n => n.group === group).length;
    onClose();
    onAsk({
      title: tr('Merge into existing group?'),
      message: tr(movingCount === 1 ? '"{newGroup}" already exists. {movingCount} note from "{oldGroup}" will be merged into it.' : '"{newGroup}" already exists. {movingCount} notes from "{oldGroup}" will be merged into it.', { newGroup: to, movingCount, oldGroup: group }),
      label: tr('Merge'),
      onConfirm: () => { onAsk(null); move(to); },
    });
  };
  const remove = () => move(undefined);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.7)", justifyContent: "center", alignItems: "center", padding: 24 }}>
        <View style={{ backgroundColor: theme.surface, width: "100%", maxWidth: 340, borderRadius: 24, padding: 24, borderWidth: 1, borderColor: theme.border }}>
          <Text style={{ color: theme.textMain, fontSize: 20, fontWeight: "900", marginBottom: 4 }}>{tr('Manage Group')}</Text>
          <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: "600", marginBottom: 20 }}>&quot;{group}&quot;</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder={tr('New name...')}
            placeholderTextColor={theme.textSub}
            style={[{ backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, fontSize: 16, fontWeight: "700", color: theme.textMain, marginBottom: 16 }, persianSafeInputStyle, rtlInputStyle(name)]}
            autoFocus
          />
          <View style={{ gap: 8 }}>
            <TouchableOpacity onPress={rename} style={{ paddingVertical: 14, borderRadius: 12, alignItems: "center", backgroundColor: theme.textMain }}>
              <Text style={{ color: theme.bg, fontWeight: "900", fontSize: 14 }}>{tr('Rename')}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={remove} style={{ paddingVertical: 14, borderRadius: 12, alignItems: "center", backgroundColor: hexToRgba(theme.danger, 0.1) }}>
              <Text style={{ color: theme.danger, fontWeight: "800", fontSize: 14 }}>{tr('Remove Group (keep notes)')}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={onClose} style={{ paddingVertical: 14, borderRadius: 12, alignItems: "center" }}>
              <Text style={{ color: theme.textSub, fontWeight: "800", fontSize: 14 }}>{tr('Cancel')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}
