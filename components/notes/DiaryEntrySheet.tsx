/**
 * What can be done with a diary entry: a long press on it opens this. There is no archive here: an entry is
 * private memory, not workflow material that benefits from a separate "set aside" state.
 */
import React from 'react';
import { TouchableOpacity } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { tr } from '../../lib/i18n';
import { LEAVE } from '../../lib/springs';
import { Text } from '../../lib/typography';
import type { Note } from '../../store/useAppStore';
import { Sheet, SheetPull } from '../motion/Sheet';
import type { Theme } from './shared';

export function DiaryEntrySheet({ entry, theme, bottom, onClose, onEdit, onRedate, onFullEditor, onDelete }: {
  entry: Note | null; theme: Theme; bottom: number; onClose: () => void;
  onEdit: (entry: Note) => void; onRedate: (entry: Note) => void; onFullEditor: (entry: Note) => void; onDelete: (entry: Note) => void;
}) {
  return (
    <Sheet visible={!!entry} onClose={onClose} theme={theme} dim={0.65} gripGap={18} style={{ paddingHorizontal: 24, paddingBottom: Math.max(bottom, 16) + 12 }}>
      <SheetPull>
        <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '900', letterSpacing: 1.5, marginBottom: 12 }}>
          {tr('DIARY ENTRY')}
        </Text>
        <TouchableOpacity
          onPress={() => {
            const target = entry;
            onClose();
            if (target) setTimeout(() => onEdit(target), LEAVE + 40);
          }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16, paddingHorizontal: 16, borderRadius: 14, backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border, marginBottom: 10 }}
        >
          <Feather name="edit-3" size={18} color={theme.textMain} />
          <Text style={{ color: theme.textMain, fontWeight: '800', fontSize: 15 }}>{tr('Edit')}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => {
            const target = entry;
            onClose();
            if (target) setTimeout(() => onRedate(target), LEAVE + 40);
          }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16, paddingHorizontal: 16, borderRadius: 14, backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border, marginBottom: 10 }}
        >
          <Feather name="calendar" size={18} color={theme.textMain} />
          <Text style={{ color: theme.textMain, fontWeight: '800', fontSize: 15 }}>{tr('Change the date')}</Text>
        </TouchableOpacity>
        {/* The full editor: a title, formatting and everything attached. */}
        <TouchableOpacity
          onPress={() => {
            const target = entry;
            onClose();
            if (target) setTimeout(() => onFullEditor(target), LEAVE + 40);
          }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16, paddingHorizontal: 16, borderRadius: 14, backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border, marginBottom: 10 }}
        >
          <Feather name="maximize-2" size={18} color={theme.textMain} />
          <Text style={{ color: theme.textMain, fontWeight: '800', fontSize: 15 }}>{tr('Full editor')}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => {
            const target = entry;
            onClose();
            if (target) onDelete(target);
          }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16, paddingHorizontal: 16, borderRadius: 14, backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border, marginBottom: 18 }}
        >
          <Feather name="trash-2" size={18} color={theme.danger} />
          <Text style={{ color: theme.danger, fontWeight: '800', fontSize: 15 }}>{tr('Delete')}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={onClose}
          style={{ paddingVertical: 14, alignItems: 'center', borderRadius: 14, backgroundColor: theme.textMain }}
        >
          <Text style={{ color: theme.bg, fontWeight: '900', fontSize: 14 }}>{tr('Cancel')}</Text>
        </TouchableOpacity>
      </SheetPull>
    </Sheet>
  );
}
