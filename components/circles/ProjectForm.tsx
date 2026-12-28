/** A project of a circle, new or changed: its name, icon and colour. Works offline. */
import React, { useRef, useState } from 'react';
import { Keyboard, ScrollView, TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { circles as engine } from '../../lib/circles';
import { PROJECTS_PER_CIRCLE, PROJECT_NAME_LENGTH, keptOf, inUse, type Circle, type GroupProject } from '../../lib/circles/rules';
import { tr } from '../../lib/i18n';
import { DEFAULT_COLOR, PROJECT_PALETTE } from '../../lib/palette';
import { inputAlignFor, inputIsRtl, persianSafeInputStyle } from '../../lib/rtl';
import { Text, TextInput } from '../../lib/typography';
import { ColorPicker } from '../ColorPicker';
import { Sheet, SheetScroll, type SheetHandle } from '../motion/Sheet';
import { FolderIconPicker } from '../tasks/FolderIconPicker';
import { FolderIcon } from '../tasks/FolderMark';
import type { Theme } from '../tasks/shared';
import { AskBar } from './shared';

export function ProjectForm({ circle, project, canDelete = false, theme, onClose, onMade }: { circle: Circle; project?: GroupProject; canDelete?: boolean; theme: Theme; onClose: () => void; onMade?: (projectId: string) => void }) {
  const insets = useSafeAreaInsets();
  const sheet = useRef<SheetHandle>(null);
  const [name, setName] = useState(project?.name ?? '');
  const [icon, setIcon] = useState(project?.icon ?? undefined);
  const [color, setColor] = useState(project?.color ?? DEFAULT_COLOR);
  const [asking, setAsking] = useState(false);
  const [sent, setSent] = useState(false);
  // A new one can start from another: its separators and tasks, none of it done.
  const [from, setFrom] = useState<GroupProject | null>(null);
  const sources = [...keptOf(circle).filter((p) => p.state === 'template'), ...inUse(circle)];
  const full = !project && circle.projects.filter((p) => p.state !== 'archived').length >= PROJECTS_PER_CIRCLE;
  const ready = !!name.trim() && !sent && !full;
  const bottom = Math.max(insets.bottom, 16) + 12;
  const go = () => {
    if (!ready) return;
    setSent(true);
    const look = { name, icon: icon ?? null, color };
    if (!project) { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); onMade?.(from ? engine.copyProject(circle.id, from, look) : engine.addProject(circle.id, look)); }
    else if (name.trim() !== project.name || look.icon !== (project.icon ?? null) || color !== (project.color ?? DEFAULT_COLOR)) engine.editProject(circle.id, project.id, look);
    sheet.current?.close();
  };
  // Out of sight first, or it would vanish instead of leaving.
  const removed = useRef(false);
  const remove = () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy); removed.current = true; sheet.current?.close(); };
  // Out of the way, or kept as a template, or back: a change of state is sent when the sheet has gone.
  const state = useRef<GroupProject['state'] | undefined>(undefined);
  const keep = (next: GroupProject['state']) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); state.current = next; sheet.current?.close(); };
  const closed = () => { onClose(); if (!project) return; if (removed.current) engine.removeProject(circle.id, project.id); else if (state.current !== undefined) engine.setProjectState(circle.id, project.id, state.current); };
  const label = { color: theme.textSub, fontSize: 12, fontWeight: '700' as const, marginBottom: 9, textAlign: 'left' as const };
  return (
    <Sheet ref={sheet} visible onClose={closed} theme={theme} dim={0.65} avoidKeyboard gripGap={18} style={{ maxHeight: '92%' }}>
      <SheetScroll showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: asking ? 20 : bottom }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginBottom: 20 }}>
          <Text style={{ color: theme.textMain, fontSize: 20, fontWeight: '900', letterSpacing: -0.4, textAlign: 'left' }}>{project ? tr('Edit project') : tr('New group project')}</Text>
          {canDelete && !asking ? <TouchableOpacity onPress={() => { Keyboard.dismiss(); setAsking(true); }} hitSlop={12} accessibilityRole="button" accessibilityLabel={tr('Delete project')}><Feather name="trash-2" size={18} color={theme.textSub} /></TouchableOpacity> : null}
        </View>
        {!project && sources.length ? (
          <View style={{ marginBottom: 20 }}>
            <Text style={label}>{tr('Start from')}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8 }}>
              {[null, ...sources].map((p) => {
                const on = (p?.id ?? null) === (from?.id ?? null);
                return (
                  <TouchableOpacity key={p?.id ?? 'empty'} onPress={() => { Haptics.selectionAsync(); setFrom(p); if (p) { setIcon(p.icon ?? undefined); setColor(p.color ?? DEFAULT_COLOR); } }} accessibilityRole="radio" accessibilityState={{ checked: on }} style={{ flexDirection: 'row', alignItems: 'center', gap: 7, height: 34, paddingHorizontal: 12, borderRadius: 11, borderWidth: 1, borderColor: on ? theme.textMain : theme.border }}>
                    {p ? <FolderIcon icon={p.icon ?? undefined} color={on ? theme.textMain : theme.textSub} size={13} /> : null}
                    <Text numberOfLines={1} style={{ maxWidth: 140, color: on ? theme.textMain : theme.textSub, fontSize: 12.5, fontWeight: '700' }}>{p ? p.name : tr('Empty')}</Text>
                    {p?.state === 'template' ? <Text style={{ color: theme.textSub, fontSize: 10.5, fontWeight: '800' }}>{tr('Template')}</Text> : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        ) : null}
        <Text style={label}>{tr('Name')}</Text>
        <TextInput
          value={name} onChangeText={setName} onSubmitEditing={go} returnKeyType="done" maxLength={PROJECT_NAME_LENGTH} accessibilityLabel={tr('Name')}
          placeholder={tr('e.g. Trip to the north')} placeholderTextColor={theme.textSub}
          style={[persianSafeInputStyle, { height: 50, backgroundColor: theme.bg, color: theme.textMain, borderWidth: 1, borderColor: theme.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 0, fontSize: 16, fontWeight: '600', marginBottom: 20, textAlign: inputAlignFor(inputIsRtl(name)), writingDirection: inputIsRtl(name) ? 'rtl' : 'ltr' }]}
        />
        <Text style={label}>{tr('Icon')}</Text>
        <FolderIconPicker value={icon} color={color} theme={theme} onChange={setIcon} />
        <Text style={[label, { marginTop: 20 }]}>{tr('Color')}</Text>
        <ColorPicker colors={PROJECT_PALETTE} value={color} onChange={setColor} rows={1} gap={10} minSize={24} ringColor={theme.textMain} borderColor={theme.border} style={{ marginBottom: 24 }} />
        {full ? <Text accessibilityLiveRegion="polite" style={{ color: theme.danger, fontSize: 13, fontWeight: '700', lineHeight: 20, marginBottom: 14, textAlign: 'left' }}>{tr('This circle has 20 projects already. Delete one first.')}</Text> : null}
        {project && !asking ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
            {project.state === 'archived' ? null : (
              <TouchableOpacity onPress={() => keep(project.state === 'template' ? null : 'template')} accessibilityRole="button" style={{ height: 38, paddingHorizontal: 14, borderRadius: 19, borderWidth: 1, borderColor: theme.border, justifyContent: 'center' }}>
                <Text style={{ color: theme.textMain, fontSize: 13, fontWeight: '700' }}>{project.state === 'template' ? tr('Not a template') : tr('Keep as a template')}</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={() => keep(project.state === 'archived' ? null : 'archived')} accessibilityRole="button" style={{ height: 38, paddingHorizontal: 14, borderRadius: 19, borderWidth: 1, borderColor: theme.border, justifyContent: 'center' }}>
              <Text style={{ color: theme.textMain, fontSize: 13, fontWeight: '700' }}>{project.state === 'archived' ? tr('Bring back') : tr('Archive')}</Text>
            </TouchableOpacity>
          </View>
        ) : null}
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
