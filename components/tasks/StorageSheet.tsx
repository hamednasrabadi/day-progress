/** Trash, archived tasks and archived projects. */
import React, { useImperativeHandle, useMemo, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { BottomSheetModal, BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { ScrollView as GHScrollView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tr } from '../../lib/i18n';
import { deleteArchivedDone, deleteTask, emptyTrash, removeProject, restoreTask } from '../../lib/taskActions';
import { Text } from '../../lib/typography';
import { useAppStore, type Project, type Task } from '../../store/useAppStore';
import { EmptyState } from '../EmptyState';
import { FolderIcon } from './FolderMark';
import { ConfirmModal, hexToRgba, rtlTextStyle, type ConfirmRequest, type Theme } from './shared';
import { useSheet } from './useSheet';

export type StorageHandle = { open: () => void; close: () => void };

export function StorageSheet({ ref: handle, theme }: { ref: React.Ref<StorageHandle>; theme: Theme }) {
  const insets = useSafeAreaInsets();
  const { ref, sheetProps } = useSheet(theme);
  useImperativeHandle(handle, () => ({ open: () => ref.current?.present(), close: () => ref.current?.dismiss() }), [ref]);
  const tasks = useAppStore(s => s.tasks);
  const projects = useAppStore(s => s.projects);
  const addOrUpdateProject = useAppStore(s => s.addOrUpdateProject);
  const [storageTab, setStorageTab] = useState<'trash' | 'archived' | 'projects'>('trash');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [question, setQuestion] = useState<ConfirmRequest | null>(null);
  const trashTasks = useMemo(() => tasks.filter(t => t.status === 'trash'), [tasks]);
  // Latest first: what was just swept is on top.
  const archivedTasks = useMemo(() => {
    const putAway = (t: Task) => Math.max(t.completedAt ?? 0, t.lastTouchedAt ?? 0);
    return tasks.filter(t => t.status === 'archived').sort((a, b) => putAway(b) - putAway(a));
  }, [tasks]);
  const archivedProjects = useMemo(() => projects.filter(p => p.status === 'archived'), [projects]);
  const snapPoints = useMemo(() => ['100%'], []);

  const askPurgeAll = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    setQuestion({ title: tr('Purge trash?'), message: tr("Permanently delete every task in the trash? This can't be undone."), label: tr('Purge all'), onConfirm: emptyTrash });
  };

  const askDeleteDone = () => setQuestion({ title: tr('Delete finished tasks?'), message: tr('Every finished task in the archive is deleted for good. Unfinished ones stay.'), label: tr('Delete'), onConfirm: deleteArchivedDone });

  return (
    <BottomSheetModal {...sheetProps} snapPoints={snapPoints} enableDynamicSizing={false} index={0} topInset={insets.top}>
      <View style={{ paddingHorizontal: 24, paddingTop: 10, paddingBottom: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ fontSize: 28, fontWeight: '900', color: theme.textMain, letterSpacing: -1 }}>{tr('Storage.')}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
          {storageTab === 'archived' && archivedTasks.some(t => t.completed) ? (
            <TouchableOpacity onPress={askDeleteDone} hitSlop={15}><Text style={{ color: theme.danger, fontWeight: '800', fontSize: 14 }}>{tr('Delete finished')}</Text></TouchableOpacity>
          ) : null}
          {storageTab === 'trash' && trashTasks.length > 0 && (
            <TouchableOpacity onPress={askPurgeAll} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}><Text style={{ color: theme.danger, fontWeight: '800', fontSize: 14 }}>{tr('Purge all')}</Text></TouchableOpacity>
          )}
          <TouchableOpacity onPress={() => ref.current?.dismiss()} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}><Feather name="x" size={24} color={theme.textMain} /></TouchableOpacity>
        </View>
      </View>
      <View style={{ paddingHorizontal: 24, marginBottom: 20 }}>
        <GHScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
          {(['trash', 'archived', 'projects'] as const).map(t => (
            <TouchableOpacity key={t} onPress={() => setStorageTab(t)} style={{ paddingVertical: 10, paddingHorizontal: 16, borderRadius: 20, backgroundColor: storageTab === t ? theme.textMain : theme.surface, borderWidth: 1, borderColor: theme.border }}>
              <Text style={{ color: storageTab === t ? theme.bg : theme.textSub, fontWeight: '800', fontSize: 13, textTransform: 'capitalize' }}>{tr(t)}</Text>
            </TouchableOpacity>
          ))}
        </GHScrollView>
      </View>
      <BottomSheetScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        {storageTab === 'trash' && trashTasks.length === 0 ? <EmptyState scene="bin" title={tr('Trash is empty.')} body={tr('Your deleted tasks will appear here.')} theme={theme} /> : null}
        {storageTab === 'archived' && archivedTasks.length === 0 ? <EmptyState scene="box" title={tr('Archive is empty.')} body={tr('Tasks you tuck away for later will live here.')} theme={theme} /> : null}
        {storageTab === 'projects' && archivedProjects.length === 0 ? <EmptyState scene="folder" title={tr('No archived projects yet.')} body={tr('Completed ones will rest here.')} theme={theme} /> : null}

        {(storageTab === 'trash' ? trashTasks : storageTab === 'archived' ? archivedTasks : []).map((t: Task) => (
          <View key={t.id} style={{ backgroundColor: theme.surface, borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: theme.border, flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}><Text style={[{ color: theme.textSub, fontSize: 15, fontWeight: '700', textDecorationLine: t.completed ? 'line-through' : 'none' }, rtlTextStyle(t.text)]}>{t.text}</Text></View>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <TouchableOpacity onPress={() => restoreTask(t.id)} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }} style={{ padding: 8, backgroundColor: theme.bg, borderRadius: 8 }}><Feather name="refresh-ccw" size={16} color={theme.success} /></TouchableOpacity>
              <TouchableOpacity onPress={() => setQuestion({ title: storageTab === 'archived' ? tr('Delete Archived Task') : tr('Purge Task'), message: tr('Are you sure? This cannot be undone.'), label: tr('Purge Forever'), onConfirm: () => deleteTask(t.id) })} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }} style={{ padding: 8, backgroundColor: theme.bg, borderRadius: 8 }}><Feather name="x" size={16} color={theme.danger} /></TouchableOpacity>
            </View>
          </View>
        ))}

        {storageTab === 'projects' && (() => {
          // Partition archived folders by completion. Pending first (actionable — user might revive),
          // Completed second (trophies). Section labels only when BOTH groups exist.
          const entries = archivedProjects.map((p: Project) => {
            const ptasks = tasks.filter(t => t.projectId === p.id && t.status !== 'trash');
            const totalCount = ptasks.length;
            const doneCount = ptasks.filter(t => t.completed).length;
            const isComplete = totalCount > 0 && doneCount === totalCount;
            return { p, totalCount, doneCount, isComplete };
          });
          const pending = entries.filter(e => !e.isComplete);
          const completed = entries.filter(e => e.isComplete);
          const showLabels = pending.length > 0 && completed.length > 0;

          const renderFolder = ({ p, totalCount, doneCount, isComplete }: typeof entries[number]) => {
            const pendingCount = totalCount - doneCount;
            const expanded = expandedId === p.id;
            const childTasks = tasks.filter(t => t.projectId === p.id && t.status !== 'trash');
            return (
              <View key={p.id} style={{ marginBottom: 12 }}>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setExpandedId(prev => prev === p.id ? null : p.id); }}
                  style={{ backgroundColor: theme.surface, borderRadius: expanded ? 16 : 16, borderTopLeftRadius: 16, borderTopRightRadius: 16, borderBottomLeftRadius: expanded ? 0 : 16, borderBottomRightRadius: expanded ? 0 : 16, padding: 16, borderWidth: 1, borderColor: isComplete ? hexToRgba(theme.success, 0.4) : theme.border, flexDirection: 'row', alignItems: 'center', borderBottomWidth: expanded ? 0 : 1 }}
                >
                  {isComplete ? (
                    <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: hexToRgba(theme.success, 0.18), alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
                      <Feather name="check" size={13} color={theme.success} />
                    </View>
                  ) : (
                    <View style={{ marginRight: p.icon ? 12 : 14 }}><FolderIcon icon={p.icon} color={p.color} size={18} dot={12} /></View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={[{ color: theme.textMain, fontSize: 16, fontWeight: '800' }, rtlTextStyle(p.name)]}>{p.name}</Text>
                    <Text style={{ color: isComplete ? theme.success : theme.textSub, fontSize: 11, fontWeight: '700', marginTop: 3, opacity: 0.9 }}>
                      {isComplete ? tr('Completed · {totalCount} done', { totalCount }) : totalCount === 0 ? tr('Empty project') : tr('Pending · {pendingCount} unfinished', { pendingCount })}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                    {totalCount > 0 ? (
                      <Feather name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={theme.textSub} />
                    ) : null}
                    <TouchableOpacity onPress={() => addOrUpdateProject({ ...p, status: undefined })} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }} style={{ padding: 8, backgroundColor: theme.bg, borderRadius: 8 }}><Feather name="refresh-ccw" size={16} color={theme.success} /></TouchableOpacity>
                    <TouchableOpacity onPress={() => setQuestion({ title: tr('Delete Project'), message: tr('Deleting this project will permanently erase it and send all contained tasks to the Trash.'), label: tr('Purge Forever'), onConfirm: () => removeProject(p.id, true) })} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }} style={{ padding: 8, backgroundColor: theme.bg, borderRadius: 8 }}><Feather name="x" size={16} color={theme.danger} /></TouchableOpacity>
                  </View>
                </TouchableOpacity>
                {expanded && childTasks.length > 0 ? (
                  <View style={{ backgroundColor: theme.bg, borderBottomLeftRadius: 16, borderBottomRightRadius: 16, borderWidth: 1, borderTopWidth: 0, borderColor: isComplete ? hexToRgba(theme.success, 0.4) : theme.border, paddingVertical: 4 }}>
                    {childTasks.map(t => (
                      <View key={t.id} style={{ paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <Feather name={t.completed ? 'check-square' : 'square'} size={14} color={t.completed ? theme.success : theme.textSub} style={{ opacity: t.completed ? 1 : 0.5 }} />
                        <Text
                          numberOfLines={1}
                          style={[{ flex: 1, color: theme.textSub, fontSize: 13, fontWeight: '600', textDecorationLine: t.completed ? 'line-through' : 'none' }, rtlTextStyle(t.text)]}
                        >
                          {t.text || tr('(empty)')}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            );
          };

          return (
            <>
              {showLabels && pending.length > 0 ? (
                <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 2, marginBottom: 10, marginLeft: 4 }}>{tr('PENDING · {count}', { count: pending.length })}</Text>
              ) : null}
              {pending.map(renderFolder)}
              {showLabels && completed.length > 0 ? (
                <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 2, marginBottom: 10, marginTop: 12, marginLeft: 4 }}>{tr('COMPLETED · {count}', { count: completed.length })}</Text>
              ) : null}
              {completed.map(renderFolder)}
            </>
          );
        })()}
      </BottomSheetScrollView>
      {question ? <ConfirmModal {...question} theme={theme} onCancel={() => setQuestion(null)} /> : null}
    </BottomSheetModal>
  );
}
