/** A project of a circle, new or changed: its name, icon and colour, and for a new one the circle it belongs to. Works offline. */
import React, { useRef, useState } from 'react';
import { Keyboard, TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { circles as engine } from '../../lib/circles';
import { PROJECTS_PER_CIRCLE, PROJECT_NAME_LENGTH, type Circle, type GroupProject } from '../../lib/circles/rules';
import { tr } from '../../lib/i18n';
import { DEFAULT_COLOR, PROJECT_PALETTE } from '../../lib/palette';
import { inputAlignFor, inputIsRtl, persianSafeInputStyle } from '../../lib/rtl';
import { Text, TextInput } from '../../lib/typography';
import { ColorPicker } from '../ColorPicker';
import { Sheet, SheetScroll, type SheetHandle } from '../motion/Sheet';
import { FolderIconPicker } from '../tasks/FolderIconPicker';
import type { Theme } from '../tasks/shared';
import { AskBar } from './shared';

export function ProjectForm({ circles, project, canDelete = false, theme, onClose, onMade }: { /** For a project that exists: only its own. */ circles: Circle[]; project?: GroupProject; canDelete?: boolean; theme: Theme; onClose: () => void; onMade?: (projectId: string) => void }) {
  const insets = useSafeAreaInsets();
  const sheet = useRef<SheetHandle>(null);
  const [name, setName] = useState(project?.name ?? '');
  const [icon, setIcon] = useState(project?.icon ?? undefined);
  const [color, setColor] = useState(project?.color ?? DEFAULT_COLOR);
  const [chosen, setChosen] = useState(circles[0]?.id);
  const [asking, setAsking] = useState(false);
  const [sent, setSent] = useState(false);
  const circle = circles.find((c) => c.id === chosen);
  const full = !project && !!circle && circle.projects.length >= PROJECTS_PER_CIRCLE;
  const ready = !!circle && !!name.trim() && !sent && !full;
  const bottom = Math.max(insets.bottom, 16) + 12;
  const go = () => {
    if (!ready) return;
    setSent(true);
    const look = { name, icon: icon ?? null, color };
    if (!project) { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); onMade?.(engine.addProject(circle.id, look)); }
    else if (name.trim() !== project.name || look.icon !== (project.icon ?? null) || color !== (project.color ?? DEFAULT_COLOR)) engine.editProject(circle.id, project.id, look);
    sheet.current?.close();
  };
  // Out of sight first, or it would vanish instead of leaving.
  const removed = useRef(false);
  const remove = () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy); removed.current = true; sheet.current?.close(); };
  const closed = () => { onClose(); if (removed.current && project) engine.removeProject(circles[0].id, project.id); };
  const label = { color: theme.textSub, fontSize: 12, fontWeight: '700' as const, marginBottom: 9, textAlign: 'left' as const };
  return (
    <Sheet ref={sheet} visible onClose={closed} theme={theme} dim={0.65} avoidKeyboard gripGap={18} style={{ maxHeight: '92%' }}>
      <SheetScroll showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: asking ? 20 : bottom }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginBottom: 20 }}>
          <Text style={{ color: theme.textMain, fontSize: 20, fontWeight: '900', letterSpacing: -0.4, textAlign: 'left' }}>{project ? tr('Edit project') : tr('New group project')}</Text>
          {canDelete && !asking ? <TouchableOpacity onPress={() => { Keyboard.dismiss(); setAsking(true); }} hitSlop={12} accessibilityRole="button" accessibilityLabel={tr('Delete project')}><Feather name="trash-2" size={18} color={theme.textSub} /></TouchableOpacity> : null}
        </View>
        <Text style={label}>{tr('Name')}</Text>
        <TextInput
          value={name} onChangeText={setName} onSubmitEditing={go} returnKeyType="done" maxLength={PROJECT_NAME_LENGTH} accessibilityLabel={tr('Name')}
          placeholder={tr('e.g. Trip to the north')} placeholderTextColor={theme.textSub}
          style={[persianSafeInputStyle, { height: 50, backgroundColor: theme.bg, color: theme.textMain, borderWidth: 1, borderColor: theme.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 0, fontSize: 16, fontWeight: '600', marginBottom: 20, textAlign: inputAlignFor(inputIsRtl(name)), writingDirection: inputIsRtl(name) ? 'rtl' : 'ltr' }]}
        />
        {!project && circles.length > 1 ? (
          <View style={{ marginBottom: 14 }}>
            <Text style={[label, { marginBottom: 2 }]}>{tr('With which circle?')}</Text>
            {circles.map((c) => (
              <TouchableOpacity key={c.id} onPress={() => { Haptics.selectionAsync(); setChosen(c.id); }} accessibilityRole="radio" accessibilityState={{ checked: c.id === chosen }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}>
                <Text numberOfLines={1} style={{ flex: 1, color: c.id === chosen ? theme.textMain : theme.textSub, fontSize: 15, fontWeight: '700', textAlign: 'left' }}>{c.title}</Text>
                <Feather name="check" size={18} color={c.id === chosen ? theme.textMain : 'transparent'} />
              </TouchableOpacity>
            ))}
          </View>
        ) : null}
        <Text style={label}>{tr('Icon')}</Text>
        <FolderIconPicker value={icon} color={color} theme={theme} onChange={setIcon} />
        <Text style={[label, { marginTop: 20 }]}>{tr('Color')}</Text>
        <ColorPicker colors={PROJECT_PALETTE} value={color} onChange={setColor} rows={1} gap={10} minSize={24} ringColor={theme.textMain} borderColor={theme.border} style={{ marginBottom: 24 }} />
        {full ? <Text accessibilityLiveRegion="polite" style={{ color: theme.danger, fontSize: 13, fontWeight: '700', lineHeight: 20, marginBottom: 14, textAlign: 'left' }}>{tr('This circle has 20 projects already. Delete one first.')}</Text> : null}
        {asking ? null : (
          <TouchableOpacity onPress={go} disabled={!ready} accessibilityRole="button" accessibilityState={{ disabled: !ready }} style={{ height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.textMain, opacity: ready ? 1 : 0.4 }}>
            <Text style={{ color: theme.bg, fontSize: 15, fontWeight: '900' }}>{project ? tr('Save') : tr('Create')}</Text>
          </TouchableOpacity>
        )}
      </SheetScroll>
      {asking ? <AskBar question={tr('The project and its tasks will be deleted for everyone.')} yes={tr('Delete')} onYes={remove} onNo={() => setAsking(false)} bottom={bottom} theme={theme} /> : null}
    </Sheet>
  );
}
