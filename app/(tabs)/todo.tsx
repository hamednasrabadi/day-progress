/**
 * The Tasks tab: the list, and which sheet is open over it. What the list holds is
 * worked out in lib/taskFeed.ts, changes to tasks are in lib/taskActions.ts, and
 * each card, row and sheet is its own file in components/tasks.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, TouchableOpacity, View, type ScrollView, type ScrollViewProps } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import { useFocusEffect } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AdhdMode, type AdhdItem } from '../../components/AdhdMode';
import { DeadlineCheck } from '../../components/DeadlineCheck';
import { ChainSheet } from '../../components/tasks/ChainSheet';
import { DeleteProjectModal } from '../../components/tasks/DeleteProjectModal';
import { FeedRowView, type FeedActions } from '../../components/tasks/FeedRowView';
import { OrderSheet, type OrderRequest } from '../../components/tasks/OrderSheet';
import { ProjectEditorSheet, type ProjectEditorHandle } from '../../components/tasks/ProjectEditorSheet';
import { ProjectSheet, type ProjectSheetHandle } from '../../components/tasks/ProjectSheet';
import { QuickAddBar } from '../../components/tasks/QuickAddBar';
import { RestSheet } from '../../components/tasks/RestSheet';
import { StorageSheet, type StorageHandle } from '../../components/tasks/StorageSheet';
import { TaskCard } from '../../components/tasks/TaskCard';
import { TaskEditor } from '../../components/tasks/TaskEditor';
import { TodayPicker } from '../../components/tasks/TodayPicker';
import { ToolTiles } from '../../components/tasks/ToolTiles';
import { WhisperToast, whisperOnce } from '../../components/tasks/WhisperToast';
import { getTheme, lateText } from '../../components/tasks/shared';
import { completionsOn } from '../../lib/pactRules';
import { getFormatDateStr } from '../../lib/days';
import { isHabitScheduledOn } from '../../lib/habitScore';
import { tr } from '../../lib/i18n';
import { dayLabel } from '../../lib/i18n/dates';
import { playSfx } from '../../lib/sounds';
import { addStep, archiveProject, archiveTask, breakPromise, reclaimProject, reclaimTask, restTask, sweepDone, toggleSubTask, toggleToday, trashTask, wakeRestingTasks } from '../../lib/taskActions';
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

type EditorRequest = { opened: number; visible: boolean; task?: Task; projectId?: string };

const checkTask = (id: string) => {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  const store = useAppStore.getState();
  if (store.reopenTask(id)) { playSfx('undo'); return; }
  const isVoid = store.tasks.find(t => t.id === id)?.text === ' ';
  const done = store.completeTask(id);
  if (!done) return;
  playSfx(done.keptPromise ? 'success' : 'complete');
  if (isVoid) whisperOnce('the_void', tr('You created nothing. The system accepted it. Some days are like that.'), 400);
  else if (!done.repeats && useAppStore.getState().tasks.filter(t => t.completed && t.completedAt).length >= 50) whisperOnce('fifty_tasks', tr("50 down. You're not just planning anymore."), 450);
};
const checkSubTask = (id: string, subId: string) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); playSfx('tap'); toggleSubTask(id, subId); };
const trash = (t: Task) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy); playSfx('undo'); trashTask(t.id); };
const archive = (t: Task) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); archiveTask(t.id); };
const addStepTo = (id: string, text: string) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); useAppStore.getState().markDotSeen(FEATURE_IDS.SUBTASKS); addStep(id, text); };
const moveToday = (id: string) => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); playSfx('tap'); toggleToday(id); };
const reclaimed = () => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); whisperOnce('reclaim_first', tr('Reclaimed. The drift ends.'), 350); };
const reclaim = (id: string) => { reclaimTask(id); reclaimed(); };
const firstTaskAdded = () => { if (useAppStore.getState().tasks.length === 1) whisperOnce('first_task', tr('First task captured. The list begins.'), 450); };

const completeAdhdItem = (kind: AdhdItem['kind'], id: string) => {
  if (kind === 'task') useAppStore.getState().completeTask(id);
  else useAppStore.getState().toggleHabitAction(id, 'done', getFormatDateStr());
};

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
  const [scheduledOpen, setScheduledOpen] = useState(false);
  const [editor, setEditor] = useState<EditorRequest>({ opened: 0, visible: false });
  const [pickingForToday, setPickingForToday] = useState(false);
  const [ordering, setOrdering] = useState<OrderRequest | null>(null);
  const [chaining, setChaining] = useState<Task | null>(null);
  const [restTarget, setRestTarget] = useState<Task | null>(null);
  const [deletingProjectId, setDeletingProjectId] = useState<string | null>(null);
  const [adhdVisible, setAdhdVisible] = useState(false);
  const [promiseCheckOpen, setPromiseCheckOpen] = useState(false);
  const listRef = useRef<FlashListRef<FeedRow>>(null);
  const storage = useRef<StorageHandle>(null);
  const projectEditor = useRef<ProjectEditorHandle>(null);
  const projectSheet = useRef<ProjectSheetHandle>(null);

  const feed = useMemo(
    () => buildFeed({ tasks, projects, promiseStats, now, expandedId, expandedProjectId, scheduledOpen }),
    [tasks, projects, promiseStats, now, expandedId, expandedProjectId, scheduledOpen]);
  const { today, activeProjects } = feed;

  // The ten most pressing tasks that wait for nothing, then today's unfinished habits.
  const adhdPool = useMemo((): AdhdItem[] => [
    ...feed.open.filter(t => !feed.chains.get(t.id)?.waitsFor).slice(0, 10).map(t => ({ kind: 'task' as const, id: t.id, title: t.text, color: t.color })),
    ...habits.filter(h => h.status === 'active' && isHabitScheduledOn(h, today) && completionsOn(h, today) < h.targetCount)
      .map(h => ({ kind: 'habit' as const, id: h.id, title: h.title, color: h.color })),
  ], [feed.open, feed.chains, habits, today]);

  // ── Each time the tab opens ──
  useFocusEffect(useCallback(() => {
    wakeRestingTasks(getFormatDateStr());
    const store = useAppStore.getState();
    store.syncPromiseMonth();
    if (store.tasks.some(t => promiseDeadlinePassed(t, Date.now()))) setPromiseCheckOpen(true);
    Notifications.getPermissionsAsync().then(({ status }) => { if (status !== 'granted') Notifications.requestPermissionsAsync(); });
    // One frame later, once the list has measured itself.
    requestAnimationFrame(() => {
      listRef.current?.scrollToOffset({ offset: isUnlocked(FEATURE_IDS.DEEP_WORK) ? TILES_HEIGHT - TILES_PEEK : 0, animated: false });
    });
    return () => storage.current?.close();
  }, []));

  // Open the folder with the most pressing task, once. After that it is the user's list.
  const autoExpanded = useRef(false);
  useFocusEffect(useCallback(() => {
    if (autoExpanded.current || expandedProjectId !== null) return;
    const { tasks: all, projects: folders } = useAppStore.getState();
    const { open } = buildFeed({ tasks: all, projects: folders, promiseStats: useAppStore.getState().promiseStats, now: Date.now(), expandedId: null, expandedProjectId: null, scheduledOpen: false });
    const top = mostPressing(open.filter(t => t.projectId), Date.now());
    if (!top?.task.projectId) return;
    autoExpanded.current = true;
    setExpandedProjectId(top.task.projectId);
  }, [expandedProjectId]));

  // A promise whose deadline passed is asked about, one at a time, never broken silently.
  const promiseToCheck = promiseCheckOpen ? tasks.find(t => promiseDeadlinePassed(t, Date.now())) : undefined;
  useEffect(() => { if (promiseCheckOpen && !promiseToCheck) setPromiseCheckOpen(false); }, [promiseCheckOpen, promiseToCheck]);

  const openEditor = useCallback((task?: Task, projectId?: string) => {
    Keyboard.dismiss();
    setEditor(e => ({ opened: e.opened + 1, visible: true, task, projectId }));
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
    archiveProject(id);
    setExpandedProjectId(null);
  }, []);

  // Read when the button is pressed, so the buttons don't change with every task.
  const latestFeed = useRef(feed);
  useEffect(() => { latestFeed.current = feed; }, [feed]);
  const openOrder = useCallback((list: Parameters<FeedActions['reorder']>[0]) => {
    const { todayTasks, inboxOrder, projectOrder } = latestFeed.current;
    if (list === 'today') setOrdering({ title: tr('Today'), tasks: todayTasks, place: 'todayRank' });
    else if (list === 'inbox') setOrdering({ title: tr('Inbox'), tasks: inboxOrder, place: 'rank' });
    else setOrdering({ title: useAppStore.getState().projects.find(p => p.id === list.projectId)?.name ?? '', tasks: projectOrder.get(list.projectId) ?? [], place: 'rank' });
  }, []);

  const actions = useMemo((): FeedActions => ({
    reorder: openOrder,
    addTask: (projectId) => openEditor(undefined, projectId),
    pickForToday: () => setPickingForToday(true),
    sweep: () => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); sweepDone(); },
    toggleScheduled: () => setScheduledOpen(open => !open),
    toggleProject: (id) => setExpandedProjectId(current => current === id ? null : id),
    openProject: (id) => projectSheet.current?.open(id),
    showInProject: (projectId, taskId) => { setExpandedProjectId(projectId); setExpandedId(taskId); },
    archiveProject: putAwayProject,
    reclaimProject: (id) => { reclaimProject(id); reclaimed(); },
    deleteProject: setDeletingProjectId,
  }), [openEditor, openOrder, putAwayProject]);

  const renderItem = useCallback(({ item }: { item: FeedRow }) => item.type !== 'task'
    ? <FeedRowView item={item} now={now} theme={theme} calSystem={calendarType} actions={actions} />
    : (
      <TaskCard
        task={item.task}
        urgency={item.urgency}
        late={lateText(item.task, now)}
        inToday={item.inToday}
        chain={item.chain}
        isExp={item.isExp}
        isSeed={item.isSeed}
        isFirstInFolder={item.isFirstInFolder}
        indentInFolder={item.indentInFolder}
        theme={theme}
        calSystem={calendarType}
        activeProjects={activeProjects}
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
      />
    ), [now, theme, calendarType, actions, activeProjects, editTask, toggleExpanded, askRest]);

  const deletingProject = projects.find(p => p.id === deletingProjectId);

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: theme.bg }}>
      <BottomSheetModalProvider>
        <SafeAreaView style={{ flex: 1 }} edges={['top']}>
          <View style={{ paddingHorizontal: 24, paddingTop: 30, paddingBottom: 15, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View>
              <Text style={{ fontSize: 36, fontWeight: '900', color: theme.textMain, letterSpacing: -1 }}>{tr('Tasks.')}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 3 }}>
                <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '700' }}>{dayLabel(today, calendarType, { weekday: true })}</Text>
                <TouchableOpacity onPress={toggleCalendar} hitSlop={15}>
                  <Text style={{ fontSize: 9, color: theme.textSub, opacity: 0.5, fontWeight: '900', letterSpacing: 0.5 }}>• {calendarType === 'shamsi' ? tr('SHAMSI') : tr('GREGORIAN')}</Text>
                </TouchableOpacity>
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
              {projectsUnlocked ? (
                <TouchableOpacity onPress={() => projectEditor.current?.open()} hitSlop={15}><Feather name="folder-plus" size={20} color={theme.textMain} /></TouchableOpacity>
              ) : null}
              <TouchableOpacity onPress={() => storage.current?.open()} hitSlop={15}><Feather name="archive" size={20} color={theme.textMain} /></TouchableOpacity>
              <TouchableOpacity onPress={() => openEditor()} hitSlop={15}><Feather name="plus-circle" size={22} color={theme.textMain} /></TouchableOpacity>
            </View>
          </View>

          <View style={{ flex: 1 }}>
            <FlashList
              ref={listRef}
              data={feed.rows}
              keyExtractor={item => item.id}
              // One recycling pool per kind of row: a cell reused across kinds can paint blank.
              getItemType={item => item.type}
              renderItem={renderItem}
              renderScrollComponent={KeyboardList}
              contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120 }}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="always"
              ListHeaderComponent={<ToolTiles theme={theme} adhdCount={adhdPool.length} onAdhd={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); setAdhdVisible(true); }} />}
            />
          </View>
          <QuickAddBar theme={theme} onAdded={firstTaskAdded} />
          <WhisperToast theme={theme} />

          <TaskEditor
            key={editor.opened} visible={editor.visible} task={editor.task} projectId={editor.projectId}
            projects={activeProjects} theme={theme} calSystem={calendarType}
            onClose={() => setEditor(e => ({ ...e, visible: false }))} onAdded={firstTaskAdded}
          />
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
          {ordering ? <OrderSheet {...ordering} theme={theme} onClose={() => setOrdering(null)} /> : null}
          {chaining ? <ChainSheet task={chaining} projects={activeProjects} theme={theme} onClose={() => setChaining(null)} /> : null}
          <RestSheet
            task={restTarget} theme={theme} onClose={() => setRestTarget(null)}
            onRest={(id, until) => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); restTask(id, until); setRestTarget(null); }}
          />
          {deletingProject ? <DeleteProjectModal project={deletingProject} theme={theme} onClose={() => setDeletingProjectId(null)} /> : null}
          {promiseToCheck ? (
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
