/** Linking tasks that go one after another: tap them in order. Mount it only while it is open. */
import React, { useMemo, useRef, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { num, tr } from '../../lib/i18n';
import { saveChain } from '../../lib/taskActions';
import { chainMembers, isLive } from '../../lib/taskRules';
import { Text } from '../../lib/typography';
import { useAppStore, type Project, type Task } from '../../store/useAppStore';
import { SheetPull, SheetScroll, useRowsAsNeeded, type SheetHandle } from '../motion/Sheet';
import { SheetModal, rtlTextStyle, type Theme } from './shared';

export function ChainSheet({ task, projects, theme, onClose }: { task: Task; projects: Project[]; theme: Theme; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const sheet = useRef<SheetHandle>(null);
  const tasks = useAppStore(s => s.tasks);
  // Finished tasks keep their numbers at the front; only what is still open can be rearranged.
  const members = useMemo(() => task.chainId ? chainMembers(tasks, task.chainId) : [], [tasks, task.chainId]);
  const done = members.filter(t => t.completed).map(t => t.id);
  const [picked, setPicked] = useState(() => members.length ? members.filter(t => !t.completed).map(t => t.id) : [task.id]);

  // This chain first, then the same folder, then the rest. A repeating task is never
  // finished, so nothing could follow it.
  // Sorted once, on opening: rows must not jump while they are being tapped.
  const [choices] = useState(() => {
    const nearness = (t: Task) => picked.includes(t.id) ? 0 : t.projectId === task.projectId ? 1 : 2;
    return tasks
      .filter(t => isLive(t) && !t.completed && t.text.trim() && (!t.recurType || t.recurType === 'none') && (!t.chainId || t.chainId === task.chainId))
      .sort((a, b) => nearness(a) - nearness(b) || picked.indexOf(a.id) - picked.indexOf(b.id));
  });

  const [shown, more] = useRowsAsNeeded(choices);

  const toggle = (id: string) => {
    Haptics.selectionAsync();
    setPicked(ids => ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]);
  };
  const total = done.length + picked.length;
  const canSave = total > 1 || members.length > 0;
  const save = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    saveChain([...done, ...picked], task.chainId);
    sheet.current?.close();
  };

  return (
    <SheetModal ref={sheet} visible onClose={onClose} theme={theme} maxHeight="85%" bottom={insets.bottom}>
      <SheetPull>
        <View style={{ paddingHorizontal: 24, marginBottom: 14 }}>
          <Text style={{ color: theme.textMain, fontSize: 22, fontWeight: '900', letterSpacing: -0.5 }}>{tr('Chain')}</Text>
          <Text style={{ color: theme.textSub, fontSize: 12.5, fontWeight: '600', lineHeight: 19, marginTop: 4 }}>{tr('Tap tasks in the order you will do them. Each one waits for the one before it.')}</Text>
        </View>
      </SheetPull>
      <SheetScroll onNearEnd={more} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 8 }} showsVerticalScrollIndicator={false}>
        {shown.map((t) => {
          const at = picked.indexOf(t.id);
          const project = projects.find(p => p.id === t.projectId);
          return (
            <TouchableOpacity
              key={t.id}
              onPress={() => toggle(t.id)}
              activeOpacity={0.8}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: at >= 0 }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 10, paddingHorizontal: 14, marginBottom: 8, borderRadius: 12, backgroundColor: theme.bg, borderWidth: 1, borderColor: at >= 0 ? t.color : theme.border }}
            >
              <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: at >= 0 ? t.color : 'transparent', borderWidth: at >= 0 ? 0 : 1.5, borderColor: theme.border }}>
                {at >= 0 ? <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '900' }}>{num(done.length + at + 1)}</Text> : null}
              </View>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={2} style={[{ color: theme.textMain, fontSize: 14, fontWeight: '700' }, rtlTextStyle(t.text)]}>{t.text}</Text>
                {project ? <Text numberOfLines={1} style={{ color: theme.textSub, fontSize: 11, fontWeight: '600', marginTop: 2 }}>{project.name}</Text> : null}
              </View>
            </TouchableOpacity>
          );
        })}
      </SheetScroll>
      <TouchableOpacity onPress={save} disabled={!canSave} activeOpacity={0.85} style={{ marginHorizontal: 20, marginTop: 10, paddingVertical: 16, borderRadius: 14, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.textMain, opacity: canSave ? 1 : 0.35 }}>
        <Feather name="link" size={14} color={theme.bg} />
        <Text style={{ color: theme.bg, fontSize: 14, fontWeight: '900' }}>{total > 1 ? tr('Link {count} tasks', { count: total }) : members.length ? tr('Unlink') : tr('Link tasks')}</Text>
      </TouchableOpacity>
    </SheetModal>
  );
}
