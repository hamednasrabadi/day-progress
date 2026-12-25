/** New project / edit: a name, an icon and a colour. */
import React, { useImperativeHandle, useMemo, useState } from 'react';
import { Keyboard, Pressable, View, useWindowDimensions } from 'react-native';
import { BottomSheetModal, BottomSheetScrollView, BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { tr } from '../../lib/i18n';
import { DEFAULT_COLOR, PROJECT_PALETTE } from '../../lib/palette';
import { Text, uiFont } from '../../lib/typography';
import { useAppStore, type Project } from '../../store/useAppStore';
import { ColorPicker } from '../ColorPicker';
import { FolderIconPicker } from './FolderIconPicker';
import { persianSafeInputStyle, rtlInputStyle, type Theme } from './shared';
import { useSheet } from './useSheet';

export type ProjectEditorHandle = { open: (project?: Project) => void };

export function ProjectEditorSheet({ ref: handle, theme }: { ref: React.Ref<ProjectEditorHandle>; theme: Theme }) {
  const { ref, sheetProps } = useSheet(theme);
  const addOrUpdateProject = useAppStore(s => s.addOrUpdateProject);
  const [project, setProject] = useState<Project | undefined>();
  const [name, setName] = useState('');
  const [color, setColor] = useState(DEFAULT_COLOR);
  const [icon, setIcon] = useState<string | undefined>();
  useImperativeHandle(handle, () => ({
    open: (p) => { setProject(p); setName(p?.name ?? ''); setColor(p?.color ?? DEFAULT_COLOR); setIcon(p?.icon); ref.current?.present(); },
  }), [ref]);

  // The sheet is 80% tall and its top is pinned there: the keyboard slides over the
  // empty space at the bottom instead of pushing the sheet up.
  const { height } = useWindowDimensions();
  const snapPoints = useMemo(() => ['80%'], []);

  return (
    <BottomSheetModal
      {...sheetProps}
      snapPoints={snapPoints}
      topInset={Math.round(height * 0.2)}
      enableDynamicSizing={false}
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustPan"
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 4, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: theme.border }}>
        <Pressable hitSlop={15} onPress={() => ref.current?.dismiss()}>
          <Text style={{ color: theme.textSub, fontWeight: '800', fontSize: 15 }}>{tr('Cancel')}</Text>
        </Pressable>
        <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '900', letterSpacing: 2 }}>{project ? tr('EDIT PROJECT') : tr('NEW PROJECT')}</Text>
        <Pressable onPress={() => {
          if (!name.trim()) return;
          Keyboard.dismiss();
          addOrUpdateProject({ ...(project ?? { id: `p_${Date.now()}`, createdAt: Date.now() }), name: name.trim(), color, icon });
          ref.current?.dismiss();
        }} style={{ backgroundColor: theme.textMain, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 100, opacity: name.trim() ? 1 : 0.4 }}>
          <Text style={{ color: theme.bg, fontWeight: '900', fontSize: 13 }}>{project ? tr('Save') : tr('Create')}</Text>
        </Pressable>
      </View>
      <BottomSheetScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 40 }}>
        {/* Name first (most important), then the icon: its emoji field has to stay above the keyboard. The sheet itself stays locked by topInset. */}
        <Text style={{ color: theme.textSub, fontSize: 9, fontWeight: '900', letterSpacing: 1.3, marginBottom: 8 }}>{tr('NAME')}</Text>
        <BottomSheetTextInput style={[uiFont, { backgroundColor: theme.surface, color: theme.textMain, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12, fontSize: 15, fontWeight: '700', marginBottom: 20, borderWidth: 1, borderColor: theme.border }, persianSafeInputStyle, rtlInputStyle(name)]} placeholder={tr('Project name...')} placeholderTextColor={theme.textSub} value={name} onChangeText={setName} />
        <Text style={{ color: theme.textSub, fontSize: 9, fontWeight: '900', letterSpacing: 1.3, marginBottom: 10 }}>{tr('ICON')}</Text>
        <FolderIconPicker value={icon} color={color} theme={theme} onChange={setIcon} />
        <Text style={{ color: theme.textSub, fontSize: 9, fontWeight: '900', letterSpacing: 1.3, marginTop: 20, marginBottom: 10 }}>{tr('COLOR')}</Text>
        <ColorPicker colors={PROJECT_PALETTE} value={color} onChange={setColor} rows={1} ringColor={theme.textMain} borderColor={theme.border} />
      </BottomSheetScrollView>
    </BottomSheetModal>
  );
}
