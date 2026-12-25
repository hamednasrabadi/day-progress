/** One project up close: progress, its tasks, and what can be done with it. */
import React, { useImperativeHandle, useMemo, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { BottomSheetModal, BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { DOT, num, percentText, ratio, tr } from '../../lib/i18n';
import type { SeedInfo } from '../../lib/taskFeed';
import { getUrgency, sortTasks } from '../../lib/taskRules';
import { Text } from '../../lib/typography';
import { useAppStore, type CalendarSystem, type Project, type Task } from '../../store/useAppStore';
import { formatDisplayDate, hexToRgba, rtlTextStyle, type Theme } from './shared';
import { useSheet } from './useSheet';

export type ProjectSheetHandle = { open: (projectId: string) => void };

export function ProjectSheet({ ref: handle, theme, calSystem, seedInfoOf, now, onRename, onArchive, onDelete, onAddTask, onEditTask, onCheck }: {
  ref: React.Ref<ProjectSheetHandle>;
  theme: Theme;
  calSystem: CalendarSystem;
  seedInfoOf: Map<string, SeedInfo>;
  now: number;
  onRename: (p: Project) => void;
  onArchive: (id: string) => void;
  onDelete: (id: string) => void;
  onAddTask: (projectId: string) => void;
  onEditTask: (t: Task) => void;
  onCheck: (id: string) => void;
}) {
  const { ref, sheetProps } = useSheet(theme);
  const [projectId, setProjectId] = useState<string | null>(null);
  useImperativeHandle(handle, () => ({ open: (id) => { setProjectId(id); ref.current?.present(); } }), [ref]);
  const p = useAppStore(s => s.projects.find(x => x.id === projectId));
  const tasks = useAppStore(s => s.tasks);
  const snapPoints = useMemo(() => ['90%'], []);
  const content = () => {
    if (!p) return null;
    const ptasks = tasks.filter(t => t.projectId === p.id && t.status !== 'trash' && t.status !== 'archived');
    const active = sortTasks(ptasks.filter(t => !t.completed), now);
    const comp = ptasks.filter(t => t.completed);
    const pct = ptasks.length > 0 ? Math.round((comp.length / ptasks.length) * 100) : 0;
    const seedInfo = seedInfoOf.get(p.id);
    const isSeed = !!seedInfo?.isSeed;
    const isComplete = pct === 100 && ptasks.length > 0;
    return (
      <View>
        {/* ── HERO HEADER ── color chip + name + rename, then progress bar or seed-pressure row */}
        <View style={{ marginBottom: 20, marginTop: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: p.color }} />
            <Text style={[{ flex: 1, fontSize: 28, fontWeight: '900', color: theme.textMain, letterSpacing: -1 }, rtlTextStyle(p.name)]} numberOfLines={1}>{p.name}</Text>
            <TouchableOpacity
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onRename(p); }}
              hitSlop={12}
              style={{ padding: 6 }}
            >
              <Feather name="edit-3" size={18} color={theme.textSub} />
            </TouchableOpacity>
          </View>
          {isSeed ? (
            <View style={{ marginTop: 14, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: hexToRgba('#10B981', 0.4), backgroundColor: hexToRgba('#10B981', 0.08), flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Feather name="alert-circle" size={14} color="#10B981" />
              <Text style={{ color: '#10B981', fontWeight: '800', fontSize: 12, flex: 1 }}>{tr('Dormant {daysDormant}d — take action or dissolve', { daysDormant: seedInfo?.daysDormant })}</Text>
            </View>
          ) : (
            <View style={{ marginTop: 14 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '700', letterSpacing: 0.5 }}>
                  {tr('{count} ACTIVE · {count2} DONE', { count: active.length, count2: comp.length })}
                </Text>
                <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '900' }}>{percentText(pct)}</Text>
              </View>
              <View style={{ height: 3, backgroundColor: theme.border, borderRadius: 2, overflow: 'hidden' }}>
                <View style={{ height: 3, width: `${pct}%`, backgroundColor: p.color, borderRadius: 2 }} />
              </View>
            </View>
          )}
        </View>

        {isComplete ? (
          <TouchableOpacity onPress={() => { onArchive(p.id); ref.current?.dismiss(); }} style={{ backgroundColor: hexToRgba(theme.success, 0.15), borderWidth: 1, borderColor: theme.success, borderRadius: 16, padding: 16, alignItems: 'center', marginBottom: 20, flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
            <Feather name="archive" size={18} color={theme.success} />
            <Text style={{ color: theme.success, fontWeight: '900', fontSize: 14 }}>{tr('Project Complete. Archive.')}</Text>
          </TouchableOpacity>
        ) : null}

        {active.length === 0 && comp.length === 0 ? (
          <View style={{ paddingVertical: 36, alignItems: 'center' }}>
            <Feather name="folder" size={32} color={theme.border} />
            <Text style={{ color: theme.textSub, marginTop: 12, fontSize: 13, fontWeight: '700' }}>{tr('This project is empty')}</Text>
          </View>
        ) : null}

        {/* ── ACTIVE TASKS — urgency-sorted, tap to edit ── */}
        {active.map((t: Task) => {
          const urgency = getUrgency(t, now);
          const accentColor = urgency === 'overdue' ? theme.danger : urgency === 'critical' || urgency === 'high' ? theme.warning : p.color;
          const subDone = t.subTasks?.filter(s => s.completed).length || 0;
          const subTotal = t.subTasks?.length || 0;
          const hasMeta = !!t.deadlineDate || t.priority === 'High' || subTotal > 0;
          return (
            <TouchableOpacity
              key={t.id}
              activeOpacity={0.7}
              onPress={() => onEditTask(t)}
              style={{ padding: 14, backgroundColor: theme.surface, borderRadius: 16, marginBottom: 10, borderWidth: 1, borderColor: theme.border, borderLeftWidth: 3, borderLeftColor: accentColor }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <TouchableOpacity onPress={() => onCheck(t.id)} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} style={{ marginRight: 14 }}>
                  <Feather name="circle" size={22} color={p.color} />
                </TouchableOpacity>
                <Text style={[{ flex: 1, color: theme.textMain, fontSize: 15, fontWeight: '700' }, rtlTextStyle(t.text)]} numberOfLines={2}>{t.text}</Text>
              </View>
              {hasMeta ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8, marginLeft: 36, flexWrap: 'wrap' }}>
                  {t.deadlineDate ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <Feather name="calendar" size={10} color={urgency === 'overdue' ? theme.danger : theme.textSub} />
                      <Text style={{ color: urgency === 'overdue' ? theme.danger : theme.textSub, fontSize: 11, fontWeight: '800' }}>
                        {formatDisplayDate(t.deadlineDate, calSystem)}{t.deadlineTime ? `${DOT}${num(t.deadlineTime)}` : ''}
                      </Text>
                    </View>
                  ) : null}
                  {t.priority === 'High' ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: theme.warning }} />
                      <Text style={{ color: theme.warning, fontSize: 10, fontWeight: '900', letterSpacing: 0.5 }}>{tr('HIGH')}</Text>
                    </View>
                  ) : null}
                  {subTotal > 0 ? (
                    <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '800' }}>{ratio(subDone, subTotal)}</Text>
                  ) : null}
                </View>
              ) : null}
            </TouchableOpacity>
          );
        })}

        {/* ── ADD TASK TO FOLDER — inline dashed button, layer-on-layer over folder sheet ── */}
        {!isComplete ? (
          <TouchableOpacity
            onPress={() => { onAddTask(p.id); }}
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: theme.border, borderStyle: 'dashed', marginTop: 4, marginBottom: 4 }}
          >
            <Feather name="plus" size={14} color={theme.textSub} />
            <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '900', letterSpacing: 1.5 }}>{tr('ADD TASK')}</Text>
          </TouchableOpacity>
        ) : null}

        {comp.length > 0 ? (
          <View style={{ marginTop: 24 }}>
            <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 2, marginBottom: 12 }}>{tr('COMPLETED · {count}', { count: comp.length })}</Text>
            {comp.map((t: Task) => (
              <TouchableOpacity key={t.id} onPress={() => onCheck(t.id)} activeOpacity={0.7} style={{ flexDirection: 'row', alignItems: 'center', padding: 14, backgroundColor: theme.surface, borderRadius: 16, marginBottom: 10, opacity: 0.65, borderWidth: 1, borderColor: theme.border }}>
                <View style={{ marginRight: 14 }}>
                  <Feather name="check-circle" size={20} color={p.color} />
                </View>
                <Text style={[{ color: theme.textSub, fontSize: 14, fontWeight: '700', flex: 1, textDecorationLine: 'line-through' }, rtlTextStyle(t.text)]} numberOfLines={1}>{t.text}</Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}

        {/* ── FOLDER ACTIONS ── Archive keeps folder + tasks (restorable from storage). Delete returns tasks to Inbox. */}
        <View style={{ marginTop: 32, paddingTop: 20, borderTopWidth: 1, borderTopColor: theme.border, flexDirection: 'row', gap: 10 }}>
          <TouchableOpacity onPress={() => { onArchive(p.id); ref.current?.dismiss(); }} style={{ flex: 1, paddingVertical: 13, borderRadius: 12, borderWidth: 1, borderColor: theme.border, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
            <Feather name="archive" size={14} color={theme.textSub} />
            <Text style={{ color: theme.textSub, fontWeight: '800', fontSize: 13 }}>{tr('Archive')}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => { ref.current?.dismiss(); setTimeout(() => onDelete(p.id), 250); }} style={{ flex: 1, paddingVertical: 13, borderRadius: 12, borderWidth: 1, borderColor: hexToRgba(theme.danger, 0.3), alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
            <Feather name="trash-2" size={14} color={theme.danger} />
            <Text style={{ color: theme.danger, fontWeight: '800', fontSize: 13 }}>{tr('Delete')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <BottomSheetModal {...sheetProps} snapPoints={snapPoints}>
      <BottomSheetScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 100 }} showsVerticalScrollIndicator={false}>
        {content()}
      </BottomSheetScrollView>
    </BottomSheetModal>
  );
}
