/** Asked when leaving a changed note while auto-save is off, or with a seal waiting for Commit. */
import React from 'react';
import { Modal, TouchableOpacity, View } from 'react-native';
import { Text } from '../../lib/typography';
import { tr } from '../../lib/i18n';
import type { Theme } from './shared';

export function LeaveSheet({ sealing, onSave, onDiscard, onStay, theme }: {
  sealing: boolean; onSave: () => void; onDiscard: () => void; onStay: () => void; theme: Theme;
}) {
  const button = { paddingVertical: 14, borderRadius: 12, alignItems: 'center' as const };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onStay}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', alignItems: 'center', padding: 24 }}>
        <View style={{ backgroundColor: theme.surface, width: '100%', maxWidth: 340, borderRadius: 24, padding: 24, borderWidth: 1, borderColor: theme.border }}>
          <Text style={{ color: theme.textMain, fontSize: 20, fontWeight: '900', marginBottom: 8 }}>{tr('Save this note?')}</Text>
          <Text style={{ color: theme.textSub, fontSize: 14, lineHeight: 22, marginBottom: 24 }}>
            {sealing ? tr('It will be saved without a seal. To seal it, go back and tap Commit.') : tr('You have changes that are not saved yet.')}
          </Text>
          <View style={{ gap: 8 }}>
            <TouchableOpacity onPress={onSave} style={[button, { backgroundColor: theme.textMain }]}>
              <Text style={{ color: theme.bg, fontWeight: '900', fontSize: 14 }}>{tr('Save')}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={onStay} style={[button, { backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border }]}>
              <Text style={{ color: theme.textMain, fontWeight: '800', fontSize: 14 }}>{tr('Keep writing')}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={onDiscard} style={button}>
              <Text style={{ color: theme.danger, fontWeight: '800', fontSize: 14 }}>{tr('Discard changes')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}
