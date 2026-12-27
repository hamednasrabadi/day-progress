/** One project up close: progress, its tasks, and what can be done with it. */
import React, { useImperativeHandle, useMemo, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { BottomSheetModal } from '@gorhom/bottom-sheet';
import { DOT, num, percentText, ratio, tr } from '../../lib/i18n';
import type { SeedInfo } from '../../lib/taskFeed';
import { getUrgency, sortTasks } from '../../lib/taskRules';
import { Text } from '../../lib/typography';
import { useAppStore, type CalendarSystem, type Project, type Task } from '../../store/useAppStore';
import { EmptyState } from '../EmptyState';
import { SheetList } from '../SheetList';
import { FolderTile } from './FolderMark';
import { formatDisplayDate, hexToRgba, rtlTextStyle, type Theme } from './shared';
import { useSheet } from './useSheet';

export type ProjectSheetHandle = { open: (projectId: string) => void };
type Actions = {
  onRename: (p: Project) => void;
  onArchive: (id: string) => void;
  onDelete: (id: string) => void;
  onAddTask: (projectId: string) => void;
  onEditTask: (t: Task) => void;
  onCheck: (id: string) => void;
};
/** With more tasks than this the sheet is as tall as it can get, however tall the screen. */
const LONG = 40;
type Row = { type: 'open' | 'done'; id: string; task: Task } | { type: 'add' | 'label'; id: string };

export function ProjectSheet({ ref: handle, ...about }: Actions & {
  ref: React.Ref<ProjectSheetHandle>;
  theme: Theme;
  calSystem: CalendarSystem;
  seedInfoOf: Map<string, SeedInfo>;
  now: number;
}) {
  const { ref, sheetProps } = useSheet(about.theme);
  const [projectId, setProjectId] = useState<string | null>(null);
  useImperativeHandle(handle, () => ({ open: (id) => { setProjectId(id); ref.current?.present(); } }), [ref]);
  const p = useAppStore(s => s.projects.find(x => x.id === projectId));
  const isLong = useAppStore(s => projectId !== null && s.tasks.filter(t => t.projectId === projectId && t.status !== 'trash' && t.status !== 'archived').length > LONG);
  // A short folder is as high as what is in it, or 90%. A long one has the same two heights a measured one
  // gets, given up front: a sheet that measures its list has to draw all of it.
  const snapPoints = useMemo(() => (isLong ? ['90%', '100%'] : ['90%']), [isLong]);
  return (
    <BottomSheetModal {...sheetProps} snapPoints={snapPoints} enableDynamicSizing={!isLong}>
      {p ? <Folder project={p} {...about} onClose={() => ref.current?.dismiss()} /> : null}
    </BottomSheetModal>
  );
}

/** What is in it. Only there while the sheet is open. */
function Folder({ project: p, theme, calSystem, seedInfoOf, now, onRename, onArchive, onDelete, onAddTask, onEditTask, onCheck, onClose }: Actions & {
  project: Project; theme: Theme; calSystem: CalendarSystem; seedInfoOf: Map<string, SeedInfo>; now: number; onClose: () => void;
}) {
  const tasks = useAppStore(s => s.tasks);
  const { rows, activeCount, doneCount } = useMemo(() => {
    const own = tasks.filter(t => t.projectId === p.id && t.status !== 'trash' && t.status !== 'archived');
    const active = sortTasks(own.filter(t => !t.completed), now);
    const done = own.filter(t => t.completed);
    const list: Row[] = active.map(task => ({ type: 'open', id: task.id, task }));
    if (active.length > 0 || done.length === 0) list.push({ type: 'add', id: 'add' });
    if (done.length > 0) list.push({ type: 'label', id: 'label' }, ...done.map((task): Row => ({ type: 'done', id: task.id, task })));
    return { rows: list, activeCount: active.length, doneCount: done.length };
  }, [tasks, p.id, now]);
  const count = activeCount + doneCount;
  const pct = count > 0 ? Math.round((doneCount / count) * 100) : 0;
  const seedInfo = seedInfoOf.get(p.id);
  const isSeed = !!seedInfo?.isSeed;
  // Not by the percentage: 199 of 200 rounds to 100.
  const isComplete = count > 0 && activeCount === 0;
  const archive = () => { onArchive(p.id); onClose(); };

  const header = (
    <>
      {/* ── HERO HEADER ── icon + name + rename, then progress bar or seed-pressure row */}
      <View style={{ marginBottom: 20, marginTop: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <FolderTile project={p} theme={theme} size={40} />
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
                {tr('{count} ACTIVE · {count2} DONE', { count: activeCount, count2: doneCount })}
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
        <TouchableOpacity onPress={archive} style={{ backgroundColor: hexToRgba(theme.success, 0.15), borderWidth: 1, borderColor: theme.success, borderRadius: 16, padding: 16, alignItems: 'center', marginBottom: 20, flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
          <Feather name="archive" size={18} color={theme.success} />
          <Text style={{ color: theme.success, fontWeight: '900', fontSize: 14 }}>{tr('Project Complete. Archive.')}</Text>
        </TouchableOpacity>
      ) : null}

      {activeCount === 0 && doneCount === 0 ? (
        <EmptyState compact scene="folder" title={tr('Project is empty.')} theme={theme} />
      ) : null}
    </>
  );
  // Archive keeps folder + tasks (restorable from storage). Delete returns tasks to Inbox.
  const footer = (
    <View style={{ marginTop: 32, paddingTop: 20, borderTopWidth: 1, borderTopColor: theme.border, flexDirection: 'row', gap: 10 }}>
      <TouchableOpacity onPress={archive} style={{ flex: 1, paddingVertical: 13, borderRadius: 12, borderWidth: 1, borderColor: theme.border, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
        <Feather name="archive" size={14} color={theme.textSub} />
        <Text style={{ color: theme.textSub, fontWeight: '800', fontSize: 13 }}>{tr('Archive')}</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={() => { onClose(); setTimeout(() => onDelete(p.id), 250); }} style={{ flex: 1, paddingVertical: 13, borderRadius: 12, borderWidth: 1, borderColor: hexToRgba(theme.danger, 0.3), alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
        <Feather name="trash-2" size={14} color={theme.danger} />
        <Text style={{ color: theme.danger, fontWeight: '800', fontSize: 13 }}>{tr('Delete')}</Text>
      </TouchableOpacity>
    </View>
  );

  const renderItem = ({ item }: { item: Row }) => {
    if (item.type === 'open') return <OpenTask task={item.task} color={p.color} now={now} calSystem={calSystem} theme={theme} onEdit={onEditTask} onCheck={onCheck} />;
    if (item.type === 'done') return <DoneTask task={item.task} color={p.color} theme={theme} onCheck={onCheck} />;
    if (item.type === 'label') return <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 2, marginTop: 24, marginBottom: 12 }}>{tr('COMPLETED · {count}', { count: doneCount })}</Text>;
    return (
      <TouchableOpacity
        onPress={() => { onAddTask(p.id); }}
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: theme.border, borderStyle: 'dashed', marginTop: 4, marginBottom: 4 }}
      >
        <Feather name="plus" size={14} color={theme.textSub} />
        <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '900', letterSpacing: 1.5 }}>{tr('ADD TASK')}</Text>
      </TouchableOpacity>
    );
  };

  return (
    <SheetList
      data={rows} renderItem={renderItem} keyExtractor={row => `${row.type}:${row.id}`} getItemType={row => row.type} extraData={[theme, now, p.color]}
      ListHeaderComponent={header} ListFooterComponent={footer} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 100 }}
    />
  );
}

type TaskProps = { task: Task; color: string; theme: Theme; onCheck: (id: string) => void };

/** Sorted by urgency, tap to edit. */
const OpenTask = React.memo(function OpenTask({ task: t, color, now, calSystem, theme, onEdit, onCheck }: TaskProps & { now: number; calSystem: CalendarSystem; onEdit: (t: Task) => void }) {
  const urgency = getUrgency(t, now);
  const accentColor = urgency === 'overdue' ? theme.danger : urgency === 'critical' || urgency === 'high' ? theme.warning : color;
  const subDone = t.subTasks?.filter(s => s.completed).length || 0;
  const subTotal = t.subTasks?.length || 0;
  const hasMeta = !!t.deadlineDate || t.priority === 'High' || subTotal > 0;
  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={() => onEdit(t)}
      style={{ padding: 14, backgroundColor: theme.surface, borderRadius: 16, marginBottom: 10, borderWidth: 1, borderColor: theme.border, borderLeftWidth: 3, borderLeftColor: accentColor }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <TouchableOpacity onPress={() => onCheck(t.id)} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} style={{ marginRight: 14 }}>
          <Feather name="circle" size={22} color={color} />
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
});

const DoneTask = React.memo(function DoneTask({ task: t, color, theme, onCheck }: TaskProps) {
  return (
    <TouchableOpacity onPress={() => onCheck(t.id)} activeOpacity={0.7} style={{ flexDirection: 'row', alignItems: 'center', padding: 14, backgroundColor: theme.surface, borderRadius: 16, marginBottom: 10, opacity: 0.65, borderWidth: 1, borderColor: theme.border }}>
      <View style={{ marginRight: 14 }}>
        <Feather name="check-circle" size={20} color={color} />
      </View>
      <Text style={[{ color: theme.textSub, fontSize: 14, fontWeight: '700', flex: 1, textDecorationLine: 'line-through' }, rtlTextStyle(t.text)]} numberOfLines={1}>{t.text}</Text>
    </TouchableOpacity>
  );
});
