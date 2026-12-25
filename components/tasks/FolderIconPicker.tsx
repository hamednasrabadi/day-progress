/** Picking a folder's icon: the plain folder, or one of the line icons. */
import React, { useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { DEFAULT_FOLDER_ICON, FOLDER_ICONS, folderIconName } from '../../lib/folderIcon';
import { tr } from '../../lib/i18n';
import { FolderIcon, folderChip } from './FolderMark';
import type { Theme } from './shared';

const PER_ROW = 8;
const GAP = 8;

export function FolderIconPicker({ value, color, theme, onChange }: { value?: string; color: string; theme: Theme; onChange: (icon?: string) => void }) {
  const [width, setWidth] = useState(0);
  const size = width > 0 ? Math.min(48, Math.floor((width - GAP * (PER_ROW - 1)) / PER_ROW)) : 38;
  const chosen = folderIconName(value);
  return (
    <View onLayout={e => setWidth(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}>
      {[DEFAULT_FOLDER_ICON, ...FOLDER_ICONS].map(icon => {
        const selected = icon === chosen;
        const plain = icon === DEFAULT_FOLDER_ICON;
        return (
          <TouchableOpacity
            key={icon}
            activeOpacity={0.8}
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onChange(plain ? undefined : icon); }}
            accessibilityRole="button"
            accessibilityLabel={plain ? tr('No icon') : icon}
            accessibilityState={{ selected }}
            style={{
              width: size, height: size, borderRadius: Math.round(size * 0.31), alignItems: 'center', justifyContent: 'center',
              backgroundColor: selected ? folderChip(theme, color) : theme.surface,
              borderWidth: selected ? 2 : 1, borderColor: selected ? theme.textMain : theme.border,
            }}
          >
            <FolderIcon icon={icon} color={selected ? theme.textMain : theme.textSub} size={Math.round(size * 0.46)} />
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
