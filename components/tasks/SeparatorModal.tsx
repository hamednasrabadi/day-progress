/** Naming, renaming or deleting a separator in a folder. Mount it only while it is open. */
import React, { useState } from 'react';
import { Modal, TouchableOpacity, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { tr } from '../../lib/i18n';
import { addSection, deleteSection, renameSection } from '../../lib/taskActions';
import { Text, TextInput } from '../../lib/typography';
import type { ProjectSection } from '../../store/useAppStore';
import { persianSafeInputStyle, rtlInputStyle, type Theme } from './shared';

/** `thenOrder`: asked for from the folder's drag list, so go back there to put it in place. */
export type SeparatorRequest = { projectId: string; section?: Pick<ProjectSection, 'id' | 'name'>; thenOrder?: boolean };
/** What it does when it is not about one's own folders: the shared projects of a circle bring their own. */
export type SeparatorActions = { add: (name: string) => void; rename: (id: string, name: string) => void; remove: (id: string) => void; maxLength?: number };

export function SeparatorModal({ projectId, section, actions, theme, onClose }: SeparatorRequest & { actions?: SeparatorActions; theme: Theme; onClose: () => void }) {
  const [name, setName] = useState(section?.name ?? '');
  const act: SeparatorActions = actions ?? { add: (n) => addSection(projectId, n), rename: (id, n) => renameSection(projectId, id, n), remove: (id) => deleteSection(projectId, id) };
  const save = () => {
    if (!name.trim()) return;
    if (section) act.rename(section.id, name.trim()); else act.add(name.trim());
    onClose();
  };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: 24 }}>
        <TouchableOpacity style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} activeOpacity={1} onPress={onClose} />
        <View style={{ backgroundColor: theme.surface, borderRadius: 24, padding: 22, borderWidth: 1, borderColor: theme.border }}>
          <Text style={{ color: theme.textMain, fontSize: 18, fontWeight: '900', marginBottom: 14 }}>{section ? tr('Edit separator') : tr('New separator')}</Text>
          <TextInput
            autoFocus
            value={name}
            onChangeText={setName}
            onSubmitEditing={save}
            returnKeyType="done"
            maxLength={act.maxLength}
            placeholder={tr('Name, like "This week"')}
            placeholderTextColor={theme.textSub}
            style={[{ backgroundColor: theme.bg, color: theme.textMain, paddingHorizontal: 14, paddingVertical: 13, borderRadius: 12, fontSize: 15, fontWeight: '700', borderWidth: 1, borderColor: theme.border, marginBottom: 16 }, persianSafeInputStyle, rtlInputStyle(name)]}
          />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {section ? (
              <TouchableOpacity onPress={() => { act.remove(section.id); onClose(); }} style={{ paddingVertical: 14, paddingHorizontal: 18, borderRadius: 12, borderWidth: 1, borderColor: theme.border }}>
                <Text style={{ color: theme.danger, fontSize: 13, fontWeight: '800' }}>{tr('Delete')}</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity onPress={save} disabled={!name.trim()} style={{ flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: 'center', backgroundColor: theme.textMain, opacity: name.trim() ? 1 : 0.4 }}>
              <Text style={{ color: theme.bg, fontSize: 13, fontWeight: '900' }}>{tr('Save')}</Text>
            </TouchableOpacity>
          </View>
          {section ? <Text style={{ color: theme.textSub, fontSize: 11.5, fontWeight: '600', marginTop: 12 }}>{tr('Deleting it keeps its tasks in the folder.')}</Text> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
