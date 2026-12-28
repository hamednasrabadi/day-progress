/**
 * The Tasks tab: the list, and which sheet is open over it. What the list holds is
 * worked out in lib/taskFeed.ts, changes to tasks are in lib/taskActions.ts, and
 * each card, row and sheet is its own file in components/tasks.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, StyleSheet, TouchableOpacity, View, type ScrollView, type ScrollViewProps } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import * as Haptics from 'expo-haptics';
import { useFocusEffect } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useReducedMotion } from 'react-native-reanimated';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AdhdMode, type AdhdItem } from '../../components/AdhdMode';
import { SpaceSwitch, type Space } from '../../components/circles/CirclesView';
import { ProjectsView } from '../../components/circles/ProjectsView';
import type { StartMode } from '../../components/circles/StartSheet';
import { DeadlineCheck } from '../../components/DeadlineCheck';
import { ChainSheet } from '../../components/tasks/ChainSheet';
import { DeleteProjectModal } from '../../components/tasks/DeleteProjectModal';
import { FeedRowView, type FeedActions } from '../../components/tasks/FeedRowView';
import { FolderPanel } from '../../components/tasks/FolderMark';
import { OrderSheet, type OrderRequest } from '../../components/tasks/OrderSheet';
import { ProjectEditorSheet, type ProjectEditorHandle } from '../../components/tasks/ProjectEditorSheet';
import { ProjectSheet, type ProjectSheetHandle } from '../../components/tasks/ProjectSheet';
import { QuickAddBar } from '../../components/tasks/QuickAddBar';
import { RestSheet } from '../../components/tasks/RestSheet';
import { SeparatorModal, type SeparatorRequest } from '../../components/tasks/SeparatorModal';
import { StorageSheet, type StorageHandle } from '../../components/tasks/StorageSheet';
import { SweepAway, sweepSteps, sweepTime } from '../../components/tasks/SweepAway';
import { TaskCard } from '../../components/tasks/TaskCard';
import { TaskEditor } from '../../components/tasks/TaskEditor';
import { TodayPicker } from '../../components/tasks/TodayPicker';
import { ToolTiles } from '../../components/tasks/ToolTiles';
import { UndoToast } from '../../components/UndoToast';
import { WhisperToast } from '../../components/WhisperToast';
import { GlideCell, Row, RowMotion } from '../../components/tasks/RowMotion';
import { arriveRows, leaveRow, useHeldRows, useRowMotion } from '../../lib/rowMotion';
import { NEW_TASK, useTappedItem } from '../../lib/tappedItem';
import { TO_ARCHIVE, TO_TRASH, offerUndo } from '../../lib/undo';
import { whisperOnce } from '../../lib/whisper';
import { getTheme, lateText } from '../../components/tasks/shared';
import { isSignedOut, showCircles, useCircles } from '../../lib/circles';
import { sharedMine, withPending, type SharedMine } from '../../lib/circles/rules';
import { useIsInvited } from '../../lib/circles/invite';
import { hasCloud } from '../../lib/cloud';
import { completionsOn } from '../../lib/pactRules';
import { getFormatDateStr } from '../../lib/days';
import { isHabitScheduledOn } from '../../lib/habitScore';
import { tr } from '../../lib/i18n';
import { dayLabel } from '../../lib/i18n/dates';
import { openProfile } from '../../lib/profileSheet';
import { askForNotifications } from '../../lib/reminders';
import { playSfx } from '../../lib/sounds';
import { byItself } from '../../lib/sync/byItself';
import { addStep, archiveProject, archiveTask, autoSweep, breakPromise, reclaimProject, reclaimTask, restTask, sweepDone, toggleSubTask, toggleToday, trashTask, undoSweep, wakeRestingTasks } from '../../lib/taskActions';
import { rowKeeper } from '../../lib/rowKeeper';
import { buildFeed, mostPressing, type FeedRow } from '../../lib/taskFeed';
import { promiseDeadlinePassed } from '../../lib/taskRules';
import { Text } from '../../lib/typography';
import { FEATURE_IDS, isUnlocked, useIsUnlocked } from '../../lib/unlocks';
import { useMinute } from '../../lib/useMinute';
import { useAppStore, type Task } from '../../store/useAppStore';

// The tool tiles sit above the list and start scrolled out of view, with a strip showing.
const TILES_HEIGHT = 74;
const TILES_PEEK = 14;

// Keeps the step being typed above the keyboard and the quick-add bar.
const KeyboardList = React.forwardRef<ScrollView, ScrollViewProps>(function KeyboardList(props, ref) {
  return <KeyboardAwareScrollView {...props} ref={ref} bottomOffset={110} />;
});

type ListRow = FeedRow & { late?: string | null; projectName?: string };
type EditorRequest = { opened: number; visible: boolean; task?: Task; projectId?: string; sectionId?: string; forToday?: boolean };

const checkTask = (id: string) => {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  const store = useAppStore.getState();
  if (store.tasks.find(t => t.id === id)?.completed) { leaveRow(id, 'reopened', () => store.reopenTask(id)); playSfx('undo'); return; }
  const isVoid = store.tasks.find(t => t.id === id)?.text === ' ';
  const done = leaveRow(id, 'done', () => store.completeTask(id));
  if (!done) return;
  playSfx(done.keptPromise ? 'success' : 'complete');
  if (isVoid) whisperOnce('the_void', tr('You created nothing. The system accepted it. Some days are like that.'), 400);
  else if (!done.repeats && useAppStore.getState().tasks.filter(t => t.completed && t.completedAt).length >= 50) whisperOnce('fifty_tasks', tr("50 down. You're not just planning anymore."), 450);
};
const checkSubTask = (id: string, subId: string) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); playSfx('tap'); toggleSubTask(id, subId); };
/** `putAway` are the tasks as they were: undone, they come back into their places. */
const offerBack = (message: string, putAway: Task[]) => offerUndo('tasks', message, () => arriveRows(() => { undoSweep(putAway); return putAway.map(t => t.id); }));
const removeCard = (id: string, change: (id: string) => void, message: string) => {
  const before = useAppStore.getState().tasks.find(t => t.id === id);
  leaveRow(id, 'removed', () => change(id));
  if (before) offerBack(message, [before]);
};
const trash = (t: Task) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy); playSfx('undo'); removeCard(t.id, trashTask, TO_TRASH); };
const archive = (t: Task) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); removeCard(t.id, archiveTask, TO_ARCHIVE); };
const addStepTo = (id: string, text: string) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); useAppStore.getState().markDotSeen(FEATURE_IDS.SUBTASKS); addStep(id, text); };
const moveToday = (id: string) => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); playSfx('tap'); arriveRows(() => { toggleToday(id); return [id]; }); };
const reclaimed = () => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); whisperOnce('reclaim_first', tr('Reclaimed. The drift ends.'), 350); };
const reclaim = (id: string) => { reclaimTask(id); reclaimed(); };
const firstTaskAdded = () => { if (useAppStore.getState().tasks.length === 1) whisperOnce('first_task', tr('First task captured. The list begins.'), 450); };

const completeAdhdItem = (kind: AdhdItem['kind'], id: string) => {
  if (kind === 'task') useAppStore.getState().completeTask(id);
  else useAppStore.getState().tickHabit(id, getFormatDateStr(), true);
};

const withLabels = (rows: FeedRow[], now: number, projects: ReturnType<typeof buildFeed>['activeProjects']) => rows.map((row): ListRow => {
  if (!('task' in row)) return row;
  const projectName = row.type === 'task' && row.isExp && !row.folder ? projects.find(p => p.id === row.task.projectId)?.name : undefined;
  return { ...row, late: lateText(row.task, now), projectName };
});

export default function TodoScreen() {
  const tasks = useAppStore(s => s.tasks);
  const projects = useAppStore(s => s.projects);
  const habits = useAppStore(s => s.habits);
  const promiseStats = useAppStore(s => s.promiseStats);
  const calendarType = useAppStore(s => s.calendarType);
  const toggleCalendar = useAppStore(s => s.toggleCalendar);
  const themeMode = useAppStore(s => s.themeMode);
  const theme = useMemo(() => getTheme(themeMode), [themeMode]);
  const projectsUnlocked = useIsUnlocked(FEATURE_IDS.PROJECTS);
  // Lateness and "today" move with the clock, not only when a task changes.
  const now = useMinute();

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [expandedProjectId, setExpandedProjectId] = useState<string | null>(null);
  const [openDoneId, setOpenDoneId] = useState<string | null>(null);
  const [scheduledOpen, setScheduledOpen] = useState(false);
  const [editor, setEditor] = useState<EditorRequest>({ opened: 0, visible: false });
  const [pickingForToday, setPickingForToday] = useState(false);
  const [ordering, setOrdering] = useState<OrderRequest | null>(null);
  const [separator, setSeparator] = useState<SeparatorRequest | null>(null);
  const [chaining, setChaining] = useState<Task | null>(null);
  const [restTarget, setRestTarget] = useState<Task | null>(null);
  const [deletingProjectId, setDeletingProjectId] = useState<string | null>(null);
  const [adhdVisible, setAdhdVisible] = useState(false);
  const [promiseCheckOpen, setPromiseCheckOpen] = useState(false);
  // Group projects: the other half of the tab.
  const [space, setSpace] = useState<Space>('personal');
  const [startingCircle, setStartingCircle] = useState<StartMode | null>(null);
  const inCircles = space === 'circles';
  const invited = useIsInvited('tasks');
  useEffect(() => { if (invited && hasCloud) setSpace('circles'); }, [invited]);
  const listRef = useRef<FlashListRef<ListRow>>(null);
  const storage = useRef<StorageHandle>(null);
  const projectEditor = useRef<ProjectEditorHandle>(null);
  const projectSheet = useRef<ProjectSheetHandle>(null);

  // Tasks given to me in the shared projects of a circle stand among my own.
  const circleFeed = useCircles((s) => s.feed);
  const circleQueue = useCircles((s) => s.queue);
  const circleMe = useCircles((s) => s.me);
  const shared = useMemo(() => (hasCloud ? sharedMine(withPending(circleFeed, circleQueue, circleMe), circleMe) : []), [circleFeed, circleQueue, circleMe]);
  // Opening one goes to its project, in Circles.
  const [jump, setJump] = useState<{ projectId: string; nonce: number } | undefined>();
  const feed = useMemo(
    () => buildFeed({ tasks, projects, promiseStats, now, expandedId, expandedProjectId, openDoneId, scheduledOpen, shared }),
    [tasks, projects, promiseStats, now, expandedId, expandedProjectId, openDoneId, scheduledOpen, shared]);
  const { today, activeProjects } = feed;
  const [keep] = useState(() => rowKeeper<ListRow>());
  const rows = useHeldRows(useMemo(() => keep(withLabels(feed.rows, now, activeProjects)), [keep, feed.rows, now, activeProjects]));

  // The ten most pressing tasks that wait for nothing, then today's unfinished habits.
  const adhdPool = useMemo((): AdhdItem[] => [
    ...feed.open.filter(t => !feed.chains.get(t.id)?.waitsFor).slice(0, 10).map(t => ({ kind: 'task' as const, id: t.id, title: t.text, color: t.color })),
    ...habits.filter(h => h.status === 'active' && isHabitScheduledOn(h, today) && completionsOn(h, today) < h.targetCount)
      .map(h => ({ kind: 'habit' as const, id: h.id, title: h.title, color: h.color })),
  ], [feed.open, feed.chains, habits, today]);

  // While Tasks is on screen the circles are kept up to date, also on the Personal side, which shows what was given to me.
  useFocusEffect(useCallback(() => {
    if (!hasCloud) return;
    showCircles(true);
    return () => showCircles(false);
  }, []));

  // ── Each time the tab opens ──
  useFocusEffect(useCallback(() => {
    wakeRestingTasks(getFormatDateStr());
    const store = useAppStore.getState();
    byItself(store.syncPromiseMonth);
    if (store.tasks.some(t => promiseDeadlinePassed(t, Date.now()))) setPromiseCheckOpen(true);
    askForNotifications();
    // One frame later, once the list has measured itself.
    requestAnimationFrame(() => {
      listRef.current?.scrollToOffset({ offset: isUnlocked(FEATURE_IDS.DEEP_WORK) ? TILES_HEIGHT - TILES_PEEK : 0, animated: false });
    });
    // A question left open would cover the next tab too. It is asked again here.
    return () => { storage.current?.close(); setPromiseCheckOpen(false); };
  }, []));

  // Open the folder with the most pressing task, once. After that it is the user's list.
  const autoExpanded = useRef(false);
  useFocusEffect(useCallback(() => {
    if (autoExpanded.current || expandedProjectId !== null) return;
    const { tasks: all, projects: folders } = useAppStore.getState();
    const { open } = buildFeed({ tasks: all, projects: folders, promiseStats: useAppStore.getState().promiseStats, now: Date.now(), expandedId: null, expandedProjectId: null, openDoneId: null, scheduledOpen: false });
    const top = mostPressing(open.filter(t => t.projectId), Date.now());
    if (!top?.task.projectId) return;
    autoExpanded.current = true;
    setExpandedProjectId(top.task.projectId);
  }, [expandedProjectId]));

  // A promise whose deadline passed is asked about, one at a time, never broken silently.
  const promiseToCheck = promiseCheckOpen ? tasks.find(t => promiseDeadlinePassed(t, Date.now())) : undefined;
  useEffect(() => { if (promiseCheckOpen && !promiseToCheck) setPromiseCheckOpen(false); }, [promiseCheckOpen, promiseToCheck]);

  const openEditor = useCallback((task?: Task, projectId?: string, sectionId?: string) => {
    Keyboard.dismiss();
    setEditor(e => ({ opened: e.opened + 1, visible: true, task, projectId, sectionId }));
  }, []);
  const editTask = useCallback((t: Task) => openEditor(t), [openEditor]);
  const toggleExpanded = useCallback((id: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setExpandedId(current => current === id ? null : id);
  }, []);
  const askRest = useCallback((t: Task) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setRestTarget(t);
    whisperOnce('rest_intro', tr("That deadline passed. Rest this one — bring it back when you're ready."), 500);
  }, []);
  const putAwayProject = useCallback((id: string) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const before = useAppStore.getState().projects.find(p => p.id === id);
    archiveProject(id);
    if (before) offerUndo('tasks', TO_ARCHIVE, () => useAppStore.getState().addOrUpdateProject(before));
    setExpandedProjectId(null);
  }, []);

  // Read when the button is pressed, so the buttons don't change with every task.
  const latestFeed = useRef(feed);
  useEffect(() => { latestFeed.current = feed; }, [feed]);
  const openOrder = useCallback((list: Parameters<FeedActions['reorder']>[0]) => {
    const { todayTasks, inboxOrder, projectOrder } = latestFeed.current;
    if (list === 'today') setOrdering({ title: tr('Today'), tasks: todayTasks, place: 'todayRank' });
    else if (list === 'inbox') setOrdering({ title: tr('Inbox'), tasks: inboxOrder, place: 'rank' });
    else {
      const project = useAppStore.getState().projects.find(p => p.id === list.projectId);
      if (project) setOrdering({ title: project.name, tasks: projectOrder.get(project.id) ?? [], place: 'rank', project });
    }
  }, []);

  // A tapped reminder or widget: the task opens where it stands, in Today or in its folder.
  useTappedItem('/todo', (id) => {
    if (id === NEW_TASK) { setSpace('personal'); setEditor(e => ({ opened: e.opened + 1, visible: true, forToday: true })); return; }
    const task = useAppStore.getState().tasks.find(t => t.id === id);
    if (!task) {
      // A task given to me in a circle: the Personal list, where it stands.
      setSpace('personal');
      setTimeout(() => {
        const row = latestFeed.current.rows.findIndex(r => r.type === 'shared_task' && r.item.id === id);
        if (row >= 0) listRef.current?.scrollToIndex({ index: row, viewPosition: 0.2, animated: true });
      }, 350);
      return;
    }
    setSpace('personal');
    setEditor(e => ({ ...e, visible: false }));
    if (task.projectId) { autoExpanded.current = true; setExpandedProjectId(task.projectId); }
    setExpandedId(id);
    // After the tab has scrolled itself to its usual place.
    setTimeout(() => {
      const row = latestFeed.current.rows.findIndex(r => r.type === 'task' && r.task.id === id);
      if (row >= 0) listRef.current?.scrollToIndex({ index: row, viewPosition: 0.2, animated: true });
    }, 350);
  });

  // The cards slide off, then the tasks are archived and Undo shows for a while.
  const [sweeping, setSweeping] = useState(false);
  const sweepingNow = useRef(false);
  const reducedMotion = useReducedMotion();
  useEffect(() => useRowMotion.setState({ still: reducedMotion }), [reducedMotion]);
  const sweep = useCallback(() => {
    const count = latestFeed.current.rows.filter(r => r.type === 'task' && r.sweepIndex !== undefined).length;
    if (!count || sweepingNow.current) return;
    sweepingNow.current = true;
    playSfx('sweep');
    const finish = () => { sweepingNow.current = false; const swept = sweepDone(); setSweeping(false); offerBack(tr(swept.length === 1 ? '{count} task moved to the archive' : '{count} tasks moved to the archive', { count: swept.length }), swept); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); };
    if (reducedMotion) { finish(); return; }
    setSweeping(true);
    for (const at of sweepSteps(count)) setTimeout(() => Haptics.selectionAsync(), at);
    setTimeout(finish, sweepTime(count));
  }, [reducedMotion]);
  // The app can stay open past midnight; other days it runs at launch (app/_layout.tsx).
  useEffect(() => { autoSweep(); }, [today]);

  const actions = useMemo((): FeedActions => ({
    reorder: openOrder,
    addTask: (projectId, sectionId) => openEditor(undefined, projectId, sectionId),
    editSeparator: setSeparator,
    pickForToday: () => setPickingForToday(true),
    sweep,
    toggleScheduled: () => setScheduledOpen(open => !open),
    toggleProject: (id) => setExpandedProjectId(current => current === id ? null : id),
    toggleDone: (id) => setOpenDoneId(current => current === id ? null : id),
    openProject: (id) => projectSheet.current?.open(id),
    showInProject: (projectId, taskId) => { setExpandedProjectId(projectId); setExpandedId(taskId); },
    archiveProject: putAwayProject,
    reclaimProject: (id) => { reclaimProject(id); reclaimed(); },
    deleteProject: setDeletingProjectId,
    openShared: (mine: SharedMine) => { setSpace('circles'); setJump({ projectId: mine.projectId, nonce: Date.now() }); },
  }), [openEditor, openOrder, putAwayProject, sweep]);

  const renderItem = useCallback(({ item }: { item: ListRow }) => {
    const inPanel = (row: React.ReactElement) => <Row rowId={item.id} taskId={item.type === 'task' ? item.task.id : undefined}>{item.folder ? <FolderPanel {...item.folder} theme={theme}>{row}</FolderPanel> : row}</Row>;
    if (item.type !== 'task') return inPanel(<FeedRowView item={item} theme={theme} calSystem={calendarType} actions={actions} />);
    const card = (
      <RowMotion taskId={item.task.id}><TaskCard
        task={item.task}
        urgency={item.urgency}
        late={item.late ?? null}
        inToday={item.inToday}
        chain={item.chain}
        isExp={item.isExp}
        isFaint={item.isFaint}
        isSeed={item.isSeed}
        inFolder={!!item.folder}
        theme={theme}
        calSystem={calendarType}
        projectName={item.projectName}
        onCheck={checkTask}
        onSubCheck={checkSubTask}
        onAddStep={addStepTo}
        onToday={moveToday}
        onChain={setChaining}
        onTrash={trash}
        onArchive={archive}
        onEdit={editTask}
        onExpand={toggleExpanded}
        onReclaim={reclaim}
        onRest={askRest}
      /></RowMotion>
    );
    return inPanel(item.sweepIndex === undefined ? card : <SweepAway index={item.sweepIndex} active={sweeping}>{card}</SweepAway>);
  }, [theme, calendarType, actions, sweeping, editTask, toggleExpanded, askRest]);

  const deletingProject = projects.find(p => p.id === deletingProjectId);

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: theme.bg }}>
      <BottomSheetModalProvider>
        <SafeAreaView style={{ flex: 1 }} edges={['top']}>
          <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View>
              <Text style={{ fontSize: 32, fontWeight: '900', color: theme.textMain, letterSpacing: -1 }}>{tr('Tasks.')}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 3 }}>
                <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '700' }}>{dayLabel(today, calendarType, { weekday: true })}</Text>
                <TouchableOpacity onPress={toggleCalendar} hitSlop={15}>
                  <Text style={{ fontSize: 9, color: theme.textSub, opacity: 0.5, fontWeight: '900', letterSpacing: 0.5 }}>• {calendarType === 'shamsi' ? tr('SHAMSI') : tr('GREGORIAN')}</Text>
                </TouchableOpacity>
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
              {projectsUnlocked && !inCircles ? (
                <TouchableOpacity onPress={() => projectEditor.current?.open()} hitSlop={15}><Feather name="folder-plus" size={20} color={theme.textMain} /></TouchableOpacity>
              ) : null}
              {inCircles ? null : <TouchableOpacity onPress={() => storage.current?.open()} hitSlop={15}><Feather name="archive" size={20} color={theme.textMain} /></TouchableOpacity>}
              <TouchableOpacity onPress={() => { if (!inCircles) openEditor(); else if (isSignedOut()) openProfile('profile'); else setStartingCircle('create'); }} hitSlop={15}><Feather name="plus-circle" size={22} color={theme.textMain} /></TouchableOpacity>
            </View>
          </View>

          {hasCloud ? <SpaceSwitch value={space} onChange={(id) => { Keyboard.dismiss(); setSpace(id); }} theme={theme} /> : null}
          <View style={{ flex: 1 }}>
            <FlashList
              ref={listRef}
              data={rows}
              CellRendererComponent={GlideCell}
              keyExtractor={item => item.id}
              // One recycling pool per kind of row: a cell reused across kinds can paint blank.
              getItemType={item => (item.type !== 'task' ? item.type : item.folder ? 'folder_task' : item.sweepIndex !== undefined ? 'done' : 'task')}
              renderItem={renderItem}
              renderScrollComponent={KeyboardList}
              contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 48 }}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="always"
              ListHeaderComponent={<ToolTiles theme={theme} adhdCount={adhdPool.length} onAdhd={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); setAdhdVisible(true); }} />}
            />
            {/* Over the list, which stays where it was. */}
            {inCircles ? <View style={StyleSheet.absoluteFill}><ProjectsView theme={theme} starting={startingCircle} onStart={setStartingCircle} jump={jump} /></View> : null}
          </View>
          <View>
            <UndoToast tab="tasks" theme={theme} bottom={12} />
          </View>
          {inCircles ? null : <QuickAddBar theme={theme} onAdded={firstTaskAdded} />}
          <WhisperToast theme={theme} bottom={76} />

          {editor.opened > 0 ? <TaskEditor
            key={editor.opened} visible={editor.visible} task={editor.task} projectId={editor.projectId} sectionId={editor.sectionId} forToday={editor.forToday}
            projects={activeProjects} theme={theme} calSystem={calendarType}
            onClose={() => setEditor(e => ({ ...e, visible: false }))} onAdded={firstTaskAdded}
          /> : null}
          <ProjectEditorSheet ref={projectEditor} theme={theme} />
          <ProjectSheet
            ref={projectSheet} theme={theme} calSystem={calendarType} seedInfoOf={feed.seedInfoOf} now={now}
            onRename={p => projectEditor.current?.open(p)} onArchive={putAwayProject} onDelete={setDeletingProjectId}
            onAddTask={projectId => openEditor(undefined, projectId)} onEditTask={editTask} onCheck={checkTask}
          />
          <StorageSheet ref={storage} theme={theme} />
          <TodayPicker
            visible={pickingForToday} tasks={feed.candidates} projects={activeProjects} now={now} theme={theme} onClose={() => setPickingForToday(false)}
            onPick={(id) => { moveToday(id); setPickingForToday(false); }}
          />
          {ordering ? <OrderSheet {...ordering} theme={theme} onAddSeparator={projectId => setSeparator({ projectId, thenOrder: true })} onClose={() => setOrdering(null)} /> : null}
          {separator ? <SeparatorModal {...separator} theme={theme} onClose={() => { setSeparator(null); if (separator.thenOrder) openOrder({ projectId: separator.projectId }); }} /> : null}
          {chaining ? <ChainSheet task={chaining} projects={activeProjects} theme={theme} onClose={() => setChaining(null)} /> : null}
          <RestSheet
            task={restTarget} theme={theme} onClose={() => setRestTarget(null)}
            onRest={(id, until) => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); restTask(id, until); setRestTarget(null); }}
          />
          {deletingProject ? <DeleteProjectModal project={deletingProject} theme={theme} onClose={() => setDeletingProjectId(null)} /> : null}
          {/* About one's own tasks, and it would stand under the form an invite opens: it waits until Personal is shown. */}
          {promiseToCheck && !inCircles ? (
            <DeadlineCheck
              visible theme={theme} color={promiseToCheck.color} icon="shield"
              kicker={tr('PROMISE · DEADLINE PASSED')} title={promiseToCheck.text}
              question={tr('Did you complete this? You might have finished it and forgotten to check it off.')}
              onYes={() => checkTask(promiseToCheck.id)}
              onNo={() => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning); breakPromise(promiseToCheck.id); }}
              onLater={() => setPromiseCheckOpen(false)}
            />
          ) : null}
          <AdhdMode visible={adhdVisible} pool={adhdPool} onComplete={completeAdhdItem} onClose={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setAdhdVisible(false); }} />
        </SafeAreaView>
      </BottomSheetModalProvider>
    </GestureHandlerRootView>
  );
}
