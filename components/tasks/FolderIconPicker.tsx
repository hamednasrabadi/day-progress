/** Picking a folder's icon: none, an emoji (ready-made or typed), or a line icon. Only for bottom sheets. */
import React, { useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { tintOver } from '../../lib/color';
import { FOLDER_EMOJIS, FOLDER_ICONS, isFolderIcon, lastEmoji } from '../../lib/folderIcon';
import { tr } from '../../lib/i18n';
import { FolderIcon } from './FolderMark';
import type { Theme } from './shared';

const PER_ROW = 8;
const GAP = 8;

export function FolderIconPicker({ value, color, theme, onChange }: { value?: string; color: string; theme: Theme; onChange: (icon?: string) => void }) {
  const [width, setWidth] = useState(0);
  const size = width > 0 ? Math.min(48, Math.floor((width - GAP * (PER_ROW - 1)) / PER_ROW)) : 38;
  const typed = value && !isFolderIcon(value) && !FOLDER_EMOJIS.includes(value) ? value : '';
  const look = (selected: boolean) => ({
    width: size, height: size, borderRadius: Math.round(size * 0.31), alignItems: 'center' as const, justifyContent: 'center' as const,
    backgroundColor: selected ? tintOver(theme.surface, color, theme.isDark ? 0.24 : 0.16) : theme.surface,
    borderWidth: selected ? 2 : 1, borderColor: selected ? color : theme.border,
  });
  const cell = (icon?: string) => (
    <TouchableOpacity
      key={icon ?? 'none'}
      activeOpacity={0.8}
      onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onChange(icon); }}
      accessibilityRole="button"
      accessibilityLabel={icon ?? tr('No icon')}
      accessibilityState={{ selected: value === icon }}
      style={look(value === icon)}
    >
      <FolderIcon icon={icon} color={icon ? value === icon ? theme.textMain : theme.textSub : color} size={Math.round(size * 0.46)} dot={Math.round(size * 0.3)} />
    </TouchableOpacity>
  );
  return (
    <View onLayout={e => setWidth(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}>
      {cell()}
      {FOLDER_EMOJIS.map(cell)}
      <View style={[look(!!typed), typed ? null : { borderStyle: 'dashed', borderColor: theme.textSub }]}>
        {typed ? null : <View pointerEvents="none" style={{ position: 'absolute' }}><Feather name="smile" size={Math.round(size * 0.42)} color={theme.textSub} /></View>}
        <BottomSheetTextInput
          value={typed}
          // Letters are ignored; the newest emoji takes the place of the one before.
          onChangeText={text => { const emoji = lastEmoji(text); if (emoji || !text) onChange(emoji); }}
          selectTextOnFocus
          caretHidden
          accessibilityLabel={tr('Your own emoji')}
          style={{ width: size, height: size, padding: 0, textAlign: 'center', textAlignVertical: 'center', fontSize: Math.round(size * 0.46), color: theme.textMain }}
        />
      </View>
      {FOLDER_ICONS.map(cell)}
    </View>
  );
}
