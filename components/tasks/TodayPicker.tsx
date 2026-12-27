/** Choosing a task for today. One tap takes it and closes: the point is the one thing today is for. */
import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tr } from '../../lib/i18n';
import { getUrgency } from '../../lib/taskRules';
import { Text } from '../../lib/typography';
import type { Project, Task } from '../../store/useAppStore';
import { SheetPull, SheetScroll, useRowsAsNeeded } from '../motion/Sheet';
import { SheetModal, hexToRgba, lateText, rtlTextStyle, type Theme } from './shared';

export function TodayPicker({ visible, tasks, projects, now, theme, onPick, onClose }: {
  visible: boolean; tasks: Task[]; projects: Project[]; now: number; theme: Theme; onPick: (id: string) => void; onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <SheetModal visible={visible} onClose={onClose} theme={theme} bottom={insets.bottom}>
      <SheetPull>
        <View style={{ paddingHorizontal: 24, marginBottom: 14 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.textMain, fontSize: 22, fontWeight: '900', letterSpacing: -0.5 }}>{tr('Add to today')}</Text>
              <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', marginTop: 4 }}>{tr('Tap a task to pull it forward.')}</Text>
            </View>
            <TouchableOpacity onPress={() => onClose()} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}>
              <Feather name="x" size={22} color={theme.textSub} />
            </TouchableOpacity>
          </View>
        </View>
      </SheetPull>
      {visible ? <Choices tasks={tasks} projects={projects} now={now} theme={theme} onPick={onPick} /> : null}
    </SheetModal>
  );
}

/** Only made while the sheet is open: the tab draws this file with every tick. */
function Choices({ tasks, projects, now, theme, onPick }: { tasks: Task[]; projects: Project[]; now: number; theme: Theme; onPick: (id: string) => void }) {
  const [shown, more] = useRowsAsNeeded(tasks);
  return (
    <SheetScroll onNearEnd={more} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 8 }} showsVerticalScrollIndicator={false}>
      {shown.map((t) => {
        const u = getUrgency(t, now);
        const project = projects.find(p => p.id === t.projectId);
        const urgentChipColor = u === 'overdue' || u === 'critical' ? theme.danger : u === 'high' ? theme.danger : u === 'medium' ? theme.warning : null;
        return (
          <TouchableOpacity
            key={t.id}
            onPress={() => onPick(t.id)}
            activeOpacity={0.85}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, marginBottom: 8, borderRadius: 12, backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border }}
          >
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: t.color }} />
            <View style={{ flex: 1 }}>
              <Text style={[{ color: theme.textMain, fontSize: 14, fontWeight: '700' }, rtlTextStyle(t.text)]} numberOfLines={1}>{t.text}</Text>
              {project ? <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '600', marginTop: 2 }} numberOfLines={1}>{project.name}</Text> : null}
            </View>
            {urgentChipColor ? (
              <View style={{ paddingHorizontal: 7, paddingVertical: 3, borderRadius: 5, backgroundColor: hexToRgba(urgentChipColor, 0.12) }}>
                <Text style={{ color: urgentChipColor, fontSize: 9, fontWeight: '900', letterSpacing: 0.5 }}>{u === 'overdue' ? lateText(t, now) : u === 'critical' ? tr('CRITICAL') : tr(u).toUpperCase()}</Text>
              </View>
            ) : t.priority === 'High' ? (
              <View style={{ paddingHorizontal: 7, paddingVertical: 3, borderRadius: 5, borderWidth: 1, borderColor: theme.border }}>
                <Text style={{ color: theme.warning, fontSize: 9, fontWeight: '900', letterSpacing: 0.5 }}>{tr('HIGH')}</Text>
              </View>
            ) : null}
          </TouchableOpacity>
        );
      })}
    </SheetScroll>
  );
}
