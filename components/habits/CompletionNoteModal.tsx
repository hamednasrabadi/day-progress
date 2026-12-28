/** The note of one completion. It keeps what is typed to itself until it is saved. Give it a new `key` for every opening. */
import React, { useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { tr } from '../../lib/i18n';
import { fullDay } from '../../lib/i18n/dates';
import { persianSafeInputStyle } from '../../lib/rtl';
import type { Theme } from '../../lib/timelineTheme';
import { Text, TextInput } from '../../lib/typography';
import type { CalendarSystem } from '../../store/useAppStore';

export function CompletionNoteModal({ visible, day, note, calendar, theme, onClose, onSave }: {
  visible: boolean; day: string; note: string; calendar: CalendarSystem; theme: Theme; onClose: () => void; onSave: (text: string) => void;
}) {
  const [text, setText] = useState(note);
  return (
  <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: 24 }} onPress={onClose}>
      <Pressable onPress={() => {}} style={{ backgroundColor: theme.surface, borderRadius: 24, padding: 24, borderWidth: 1, borderColor: theme.border }}>
        <Text style={{ color: theme.textMain, fontSize: 18, fontWeight: '900', marginBottom: 4 }}>{tr('Completion Note')}</Text>
        <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', marginBottom: 16 }}>{fullDay(day, calendar)}</Text>
        <View style={{ backgroundColor: theme.bg, borderRadius: 14, borderWidth: 1, borderColor: theme.border, padding: 16, minHeight: 100, marginBottom: 20 }}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={tr('How did it go?')}
            placeholderTextColor={theme.textSub + '80'}
            style={[{ color: theme.textMain, fontSize: 15, fontWeight: '500', lineHeight: 24, textAlignVertical: 'top', textAlign: /[\u0600-\u06FF]/.test(text) ? 'right' : 'auto' }, persianSafeInputStyle]}
            multiline
            maxLength={200}
            autoFocus
          />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 12 }}>
          <Pressable onPress={onClose} style={{ paddingHorizontal: 20, paddingVertical: 12, borderRadius: 100 }}>
            <Text style={{ color: theme.textSub, fontWeight: '800', fontSize: 14 }}>{tr('Cancel')}</Text>
          </Pressable>
          <Pressable onPress={() => onSave(text)} style={{ paddingHorizontal: 20, paddingVertical: 12, borderRadius: 100, backgroundColor: theme.textMain }}>
            <Text style={{ color: theme.bg, fontWeight: '900', fontSize: 14 }}>{tr('Save')}</Text>
          </Pressable>
        </View>
      </Pressable>
    </Pressable>
  </Modal>
  );
}
