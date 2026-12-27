/** Trash, archived tasks and archived projects. */
import React, { useImperativeHandle, useMemo, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { BottomSheetModal } from '@gorhom/bottom-sheet';
import { ScrollView as GHScrollView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tr } from '../../lib/i18n';
import { archivedFolderRows, type ArchivedFolderRow } from '../../lib/taskStorage';
import { deleteArchivedDone, deleteTask, emptyTrash, removeProject, restoreTask } from '../../lib/taskActions';
import { Text } from '../../lib/typography';
import { useAppStore, type Task } from '../../store/useAppStore';
import { EmptyState } from '../EmptyState';
import { GlidePills } from '../motion/GlidePills';
import { SheetList } from '../SheetList';
import { FolderIcon } from './FolderMark';
import { ConfirmModal, hexToRgba, rtlTextStyle, type ConfirmRequest, type Theme } from './shared';
import { useSheet } from './useSheet';

export type StorageHandle = { open: () => void; close: () => void };
type Tab = 'trash' | 'archived' | 'projects';
type Row = { type: 'task'; id: string; task: Task } | ArchivedFolderRow;

const SLOP = { top: 15, bottom: 15, left: 15, right: 15 };

export function StorageSheet({ ref: handle, theme }: { ref: React.Ref<StorageHandle>; theme: Theme }) {
  const insets = useSafeAreaInsets();
  const { ref, sheetProps } = useSheet(theme);
  useImperativeHandle(handle, () => ({ open: () => ref.current?.present(), close: () => ref.current?.dismiss() }), [ref]);
  const [tab, setTab] = useState<Tab>('trash');
  const [openId, setOpenId] = useState<string | null>(null);
  const [question, setQuestion] = useState<ConfirmRequest | null>(null);
  const snapPoints = useMemo(() => ['100%'], []);
  return (
    <BottomSheetModal {...sheetProps} snapPoints={snapPoints} enableDynamicSizing={false} index={0} topInset={insets.top}>
      <Storage tab={tab} onTab={setTab} openId={openId} onOpen={setOpenId} theme={theme} onClose={() => ref.current?.dismiss()} onAsk={setQuestion} />
      {question ? <ConfirmModal {...question} theme={theme} onCancel={() => setQuestion(null)} /> : null}
    </BottomSheetModal>
  );
}

/** What is in it. Only there while the sheet is open, so a closed one sorts nothing. */
function Storage({ tab, onTab, openId, onOpen, theme, onClose, onAsk }: {
  tab: Tab; onTab: (tab: Tab) => void; /** The archived folder that shows its tasks. */ openId: string | null; onOpen: (id: string | null) => void; theme: Theme; onClose: () => void; onAsk: (question: ConfirmRequest) => void;
}) {
  const tasks = useAppStore(s => s.tasks);
  const projects = useAppStore(s => s.projects);
  const rows = useMemo((): Row[] => {
    if (tab === 'projects') return archivedFolderRows(projects, tasks, openId);
    const kept = tasks.filter(t => t.status === tab);
    // Latest first: what was just swept is on top.
    const putAway = (t: Task) => Math.max(t.completedAt ?? 0, t.lastTouchedAt ?? 0);
    if (tab === 'archived') kept.sort((a, b) => putAway(b) - putAway(a));
    return kept.map(task => ({ type: 'task', id: task.id, task }));
  }, [tab, tasks, projects, openId]);

  const askPurgeAll = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    onAsk({ title: tr('Purge trash?'), message: tr("Permanently delete every task in the trash? This can't be undone."), label: tr('Purge all'), onConfirm: emptyTrash });
  };
  const askDeleteDone = () => onAsk({ title: tr('Delete finished tasks?'), message: tr('Every finished task in the archive is deleted for good. Unfinished ones stay.'), label: tr('Delete'), onConfirm: deleteArchivedDone });

  const renderItem = ({ item }: { item: Row }) => {
    if (item.type === 'task') return <PutAwayTask task={item.task} isArchived={tab === 'archived'} theme={theme} onAsk={onAsk} />;
    if (item.type === 'label') return (
      <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 2, marginBottom: 10, marginTop: item.isDone ? 12 : 0, marginLeft: 4 }}>
        {item.isDone ? tr('COMPLETED · {count}', { count: item.count }) : tr('PENDING · {count}', { count: item.count })}
      </Text>
    );
    if (item.type === 'child') return <FolderTask {...item} theme={theme} />;
    return <ArchivedFolder row={item} theme={theme} onOpen={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onOpen(openId === item.id ? null : item.id); }} onAsk={onAsk} />;
  };

  return (
    <>
      <View style={{ paddingHorizontal: 24, paddingTop: 10, paddingBottom: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ fontSize: 28, fontWeight: '900', color: theme.textMain, letterSpacing: -1 }}>{tr('Storage.')}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
          {tab === 'archived' && rows.some(r => r.type === 'task' && r.task.completed) ? (
            <TouchableOpacity onPress={askDeleteDone} hitSlop={15}><Text style={{ color: theme.danger, fontWeight: '800', fontSize: 14 }}>{tr('Delete finished')}</Text></TouchableOpacity>
          ) : null}
          {tab === 'trash' && rows.length > 0 && (
            <TouchableOpacity onPress={askPurgeAll} hitSlop={SLOP}><Text style={{ color: theme.danger, fontWeight: '800', fontSize: 14 }}>{tr('Purge all')}</Text></TouchableOpacity>
          )}
          <TouchableOpacity onPress={onClose} hitSlop={SLOP}><Feather name="x" size={24} color={theme.textMain} /></TouchableOpacity>
        </View>
      </View>
      <View style={{ paddingHorizontal: 24, marginBottom: 20 }}>
        <GHScrollView horizontal showsHorizontalScrollIndicator={false}>
          <GlidePills
            ids={['trash', 'archived', 'projects'] as const} value={tab} onPress={onTab} style={{ gap: 10 }}
            chip={{ paddingVertical: 10, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1 }} off={{ backgroundColor: theme.surface, borderColor: theme.border }} on={theme.textMain}
          >
            {(t, on) => <Text style={{ color: on ? theme.bg : theme.textSub, fontWeight: '800', fontSize: 13, textTransform: 'capitalize' }}>{tr(t)}</Text>}
          </GlidePills>
        </GHScrollView>
      </View>
      <SheetList
        key={tab} data={rows} renderItem={renderItem} keyExtractor={row => `${row.type}:${row.id}`} getItemType={row => row.type} extraData={theme}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
        ListEmptyComponent={tab === 'trash' ? <EmptyState scene="bin" title={tr('Trash is empty.')} body={tr('Your deleted tasks will appear here.')} theme={theme} />
          : tab === 'archived' ? <EmptyState scene="box" title={tr('Archive is empty.')} body={tr('Tasks you tuck away for later will live here.')} theme={theme} />
            : <EmptyState scene="folder" title={tr('No archived projects yet.')} body={tr('Completed ones will rest here.')} theme={theme} />}
      />
    </>
  );
}

type RowProps = { theme: Theme; onAsk: (question: ConfirmRequest) => void };

const PutAwayTask = React.memo(function PutAwayTask({ task: t, isArchived, theme, onAsk }: RowProps & { task: Task; isArchived: boolean }) {
  return (
    <View style={{ backgroundColor: theme.surface, borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: theme.border, flexDirection: 'row', alignItems: 'center' }}>
      <View style={{ flex: 1 }}><Text style={[{ color: theme.textSub, fontSize: 15, fontWeight: '700', textDecorationLine: t.completed ? 'line-through' : 'none' }, rtlTextStyle(t.text)]}>{t.text}</Text></View>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <TouchableOpacity onPress={() => restoreTask(t.id)} hitSlop={SLOP} style={{ padding: 8, backgroundColor: theme.bg, borderRadius: 8 }}><Feather name="refresh-ccw" size={16} color={theme.success} /></TouchableOpacity>
        <TouchableOpacity onPress={() => onAsk({ title: isArchived ? tr('Delete Archived Task') : tr('Purge Task'), message: tr('Are you sure? This cannot be undone.'), label: tr('Purge Forever'), onConfirm: () => deleteTask(t.id) })} hitSlop={SLOP} style={{ padding: 8, backgroundColor: theme.bg, borderRadius: 8 }}><Feather name="x" size={16} color={theme.danger} /></TouchableOpacity>
      </View>
    </View>
  );
});

function ArchivedFolder({ row: { project: p, total, done, isDone, isOpen }, theme, onOpen, onAsk }: RowProps & { row: Extract<ArchivedFolderRow, { type: 'folder' }>; onOpen: () => void }) {
  const addOrUpdateProject = useAppStore(s => s.addOrUpdateProject);
  // Its tasks follow as rows of their own and close the card.
  const goesOn = isOpen && total > 0;
  return (
    <TouchableOpacity
      activeOpacity={0.7} onPress={onOpen}
      style={{ backgroundColor: theme.surface, borderTopLeftRadius: 16, borderTopRightRadius: 16, borderBottomLeftRadius: isOpen ? 0 : 16, borderBottomRightRadius: isOpen ? 0 : 16, padding: 16, borderWidth: 1, borderColor: isDone ? hexToRgba(theme.success, 0.4) : theme.border, flexDirection: 'row', alignItems: 'center', borderBottomWidth: isOpen ? 0 : 1, marginBottom: goesOn ? 0 : 12 }}
    >
      {isDone ? (
        <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: hexToRgba(theme.success, 0.18), alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
          <Feather name="check" size={13} color={theme.success} />
        </View>
      ) : (
        <View style={{ marginRight: 12 }}><FolderIcon icon={p.icon} color={theme.textMain} size={18} /></View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={[{ color: theme.textMain, fontSize: 16, fontWeight: '800' }, rtlTextStyle(p.name)]}>{p.name}</Text>
        <Text style={{ color: isDone ? theme.success : theme.textSub, fontSize: 11, fontWeight: '700', marginTop: 3, opacity: 0.9 }}>
          {isDone ? tr('Completed · {totalCount} done', { totalCount: total }) : total === 0 ? tr('Empty project') : tr('Pending · {pendingCount} unfinished', { pendingCount: total - done })}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        {total > 0 ? <Feather name={isOpen ? 'chevron-up' : 'chevron-down'} size={16} color={theme.textSub} /> : null}
        <TouchableOpacity onPress={() => addOrUpdateProject({ ...p, status: undefined })} hitSlop={SLOP} style={{ padding: 8, backgroundColor: theme.bg, borderRadius: 8 }}><Feather name="refresh-ccw" size={16} color={theme.success} /></TouchableOpacity>
        <TouchableOpacity onPress={() => onAsk({ title: tr('Delete Project'), message: tr('Deleting this project will permanently erase it and send all contained tasks to the Trash.'), label: tr('Purge Forever'), onConfirm: () => removeProject(p.id, true) })} hitSlop={SLOP} style={{ padding: 8, backgroundColor: theme.bg, borderRadius: 8 }}><Feather name="x" size={16} color={theme.danger} /></TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
}

/** A task of an open archived folder. Together they are one panel under the folder's card. */
function FolderTask({ task: t, isFirst, isLast, isDone, theme }: Extract<ArchivedFolderRow, { type: 'child' }> & { theme: Theme }) {
  return (
    <View style={{ backgroundColor: theme.bg, borderColor: isDone ? hexToRgba(theme.success, 0.4) : theme.border, borderLeftWidth: 1, borderRightWidth: 1, paddingTop: isFirst ? 4 : 0, ...(isLast ? { borderBottomWidth: 1, borderBottomLeftRadius: 16, borderBottomRightRadius: 16, paddingBottom: 4, marginBottom: 12 } : null) }}>
      <View style={{ paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Feather name={t.completed ? 'check-square' : 'square'} size={14} color={t.completed ? theme.success : theme.textSub} style={{ opacity: t.completed ? 1 : 0.5 }} />
        <Text
          numberOfLines={1}
          style={[{ flex: 1, color: theme.textSub, fontSize: 13, fontWeight: '600', textDecorationLine: t.completed ? 'line-through' : 'none' }, rtlTextStyle(t.text)]}
        >
          {t.text || tr('(empty)')}
        </Text>
      </View>
    </View>
  );
}
