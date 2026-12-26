/**
 * One task on the list: tap to open, hold to edit, the circle ticks it. Swiping right
 * adds it to Today or takes it out, swiping left offers Archive and Trash. Dates and lateness are worked out by the list.
 * One that waits for its turn in a chain is faint, only a title and a circle, until its turn comes or a tap opens it.
 */
import React, { useEffect, useMemo, useRef } from 'react';
import { Animated as RNAnimated, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import Svg, { Path } from 'react-native-svg';
import { Swipeable } from 'react-native-gesture-handler';
import Animated, { Easing, interpolate, useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { DOT, LIST_SEPARATOR, num, ratio, tr } from '../../lib/i18n';
import { Text } from '../../lib/typography';
import { FEATURE_IDS, useIsUnlocked } from '../../lib/unlocks';
import { useRowMotion } from '../../lib/rowMotion';
import type { ChainPlace } from '../../lib/taskRules';
import type { CalendarSystem, Project, Task, UrgencyLevel } from '../../store/useAppStore';
import { openPicker } from '../deepwork/session';
import { DrawnTick } from '../DrawnTick';
import { CompletionSpark } from '../habits/CompletionSpark';
import type { Touch } from './CleanSlate';
import { SubtaskList } from './SubtaskList';
import { formatDisplayDate, hexToRgba, isPressing, rtlTextStyle, type Theme } from './shared';

export type TaskCardProps = {
  task: Task;
  urgency: UrgencyLevel;
  late: string | null;
  inToday: boolean;
  chain?: ChainPlace;
  isExp: boolean;
  isFaint: boolean;
  isSeed: boolean;
  inFolder: boolean;
  theme: Theme;
  calSystem: CalendarSystem;
  activeProjects: Project[];
  /** `at`: where on the screen it was tapped. */
  onCheck: (id: string, at?: Touch) => void;
  onSubCheck: (id: string, subId: string) => void;
  onAddStep: (id: string, text: string) => void;
  onToday: (id: string) => void;
  onChain: (t: Task) => void;
  onTrash: (t: Task) => void;
  onArchive: (t: Task) => void;
  onEdit: (t: Task) => void;
  onExpand: (id: string) => void;
  onReclaim: (id: string) => void;
  onRest: (t: Task) => void;
};

// Swiping past this adds to Today or takes out; letting go earlier does nothing.
const TODAY_SWIPE = 84;

// eslint-disable-next-line react/display-name -- Swipeable render callback, not a component
const makeTodayPanel = (theme: Theme, inToday: boolean) => (_: unknown, drag: RNAnimated.AnimatedInterpolation<number>) => (
  <View style={{ width: TODAY_SWIPE + 28, marginBottom: 12, paddingRight: 28, alignItems: 'center', justifyContent: 'center' }}>
    <RNAnimated.View style={{ alignItems: 'center', gap: 5, opacity: drag.interpolate({ inputRange: [20, TODAY_SWIPE], outputRange: [0, 1], extrapolate: 'clamp' }), transform: [{ scale: drag.interpolate({ inputRange: [0, TODAY_SWIPE], outputRange: [0.6, 1], extrapolate: 'clamp' }) }] }}>
      <Feather name={inToday ? 'minus-circle' : 'sun'} size={22} color={inToday ? theme.textSub : theme.warning} />
      <Text numberOfLines={1} style={{ fontSize: 10, fontWeight: '800', color: inToday ? theme.textSub : theme.warning }}>{inToday ? tr('Not today') : tr('Today')}</Text>
    </RNAnimated.View>
  </View>
);

// eslint-disable-next-line react/display-name -- Swipeable render callback, not a component
const makeRemovePanel = (theme: Theme, onArchive: () => void, onTrash: () => void) => () => (
  <View style={{ width: 128, marginBottom: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
    <TouchableOpacity onPress={onArchive} accessibilityRole="button" accessibilityLabel={tr('Archive')} style={{ backgroundColor: theme.textMain, padding: 14, borderRadius: 14 }}><Feather name="archive" size={18} color={theme.bg} /></TouchableOpacity>
    <TouchableOpacity onPress={onTrash} accessibilityRole="button" accessibilityLabel={tr('Trash')} style={{ backgroundColor: theme.danger, padding: 14, borderRadius: 14 }}><Feather name="trash-2" size={18} color="#FFF" /></TouchableOpacity>
  </View>
);

const TICK_MS = 280;

/** The circle of a task without steps. Ticked, its colour washes over it, the check is written and a small spark leaves it. */
function TickCircle({ done, played, color }: { done: boolean; played: boolean; color: string }) {
  // Rests at 0 and counts only while a tick plays.
  const run = useSharedValue(0);
  useEffect(() => { run.value = played ? withTiming(1, { duration: TICK_MS, easing: Easing.out(Easing.cubic) }) : withDelay(60, withTiming(0, { duration: 0 })); }, [played, run]);
  const written = useDerivedValue(() => (played ? run.value : done ? 1 : 0), [played, done]);
  const wash = useAnimatedStyle(() => ({ opacity: played && done ? interpolate(run.value, [0, 0.4, 1], [0, 0.3, 0]) : 0, transform: [{ scale: 0.3 + run.value * 0.9 }] }), [played, done]);
  const swell = useAnimatedStyle(() => ({ transform: [{ scale: played ? interpolate(run.value, [0, 0.45, 1], [1, 1.14, 1]) : 1 }] }), [played]);
  const spark = useDerivedValue(() => (played && done ? run.value : 0), [played, done]);
  return (
    <Animated.View style={[{ width: 26, height: 26, alignItems: 'center', justifyContent: 'center' }, swell]}>
      <Animated.View style={[{ position: 'absolute', width: 26, height: 26, borderRadius: 13, backgroundColor: color }, wash]} />
      {/* The check of "check-circle" leaves its ring open at the top right, so the two rings differ. */}
      {done ? <Svg width={26} height={26} viewBox="0 0 24 24" style={{ position: 'absolute' }}><Path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" stroke={color} strokeWidth={2} strokeLinecap="round" fill="none" /></Svg> : <Feather name="circle" size={26} color={color} style={{ position: 'absolute' }} />}
      {done ? <DrawnTick shape="inCircle" size={26} color={color} progress={written} /> : null}
      <View pointerEvents="none" style={{ position: 'absolute', left: 13, top: 13 }}><CompletionSpark near color={color} progress={spark} /></View>
    </Animated.View>
  );
}

/** The circle of a task with steps: it fills up as they are done. Key it by task: a recycled row must not rise from another one's level. */
function StepLevel({ level, color }: { level: number; color: string }) {
  const height = useSharedValue(level);
  useEffect(() => { height.value = withTiming(level, { duration: 320, easing: Easing.out(Easing.cubic) }); }, [level, height]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: 22 * (1 - height.value / 100) }] }));
  return (
    <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: color, overflow: 'hidden' }}>
      <Animated.View style={[{ height: 22, backgroundColor: color }, style]} />
    </View>
  );
}

const CardButton = ({ icon, label, theme, onPress }: { icon: keyof typeof Feather.glyphMap; label: string; theme: Theme; onPress: () => void }) => (
  <TouchableOpacity onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 9, paddingHorizontal: 13, borderRadius: 11, borderWidth: 1, borderColor: theme.border }}>
    <Feather name={icon} size={13} color={theme.textSub} />
    <Text style={{ fontSize: 12, fontWeight: '800', color: theme.textSub }}>{label}</Text>
  </TouchableOpacity>
);

/** What the closed card doesn't show, in one quiet line. */
const detailLine = (t: Task, calSystem: CalendarSystem, projectName?: string, waitsFor?: string) => [
  waitsFor ? tr('After: {title}', { title: waitsFor }) : null,
  projectName,
  t.startDate ? tr('Start {date}', { date: formatDisplayDate(t.startDate, calSystem) }) : null,
  t.hasReminder && t.reminderTime ? tr('Reminder {when} {time}', {
    when: t.reminderOffsetDays === 1 ? tr('1 day before') : t.reminderOffsetDays === 2 ? tr('2 days before') : t.reminderOffsetDays === 7 ? tr('1 week before') : tr('same day'),
    time: num(t.reminderTime),
  }) : null,
  t.recurType && t.recurType !== 'none' ? tr('Repeats {how}', { how: tr(t.recurType) }) : null,
].filter(Boolean).join(DOT);

export const TaskCard = React.memo(function TaskCard({
  task, urgency, late, inToday, chain, isExp, isFaint, isSeed, inFolder, theme, calSystem, activeProjects,
  onCheck, onSubCheck, onAddStep, onToday, onChain, onTrash, onArchive, onEdit, onExpand, onReclaim, onRest
}: TaskCardProps) {
  const isUrgent = isPressing(urgency);
  // The list still shows the task as it was while its tick plays (lib/rowMotion.ts).
  const leaving = useRowMotion(s => s.leaving[task.id]);
  const isDone = leaving === 'done' || (task.completed && leaving !== 'reopened');

  const deepWorkUnlocked = useIsUnlocked(FEATURE_IDS.DEEP_WORK);
  // Inside its own folder the folder's name would only repeat the header.
  const details = isExp ? detailLine(task, calSystem, inFolder ? undefined : activeProjects.find(p => p.id === task.projectId)?.name, chain?.waitsFor) : '';
  const canChain = !task.recurType || task.recurType === 'none';
  const swipe = useRef<Swipeable>(null);
  const renderLeftActions = useMemo(() => makeTodayPanel(theme, inToday), [theme, inToday]);
  const renderRightActions = useMemo(() => makeRemovePanel(theme, () => onArchive(task), () => onTrash(task)), [theme, task, onArchive, onTrash]);

  // Lifeless state — deadline passed, task not completed. Colors drain to grey;
  // only the red date pill retains its alarm-color. The card still reads as a task,
  // just one that the world has moved past.
  const isDead = urgency === 'overdue' && !isDone;
  const deadColor = theme.textSub; // muted grey for title + checkbox + border when dead

  // Promise visual state — drives the left accent stripe + "kept/broken"
  // micro-badge. `isBroken` is permanent (set ONCE by the sweep), so it
  // persists even after the user later completes or archives the task —
  // the scar doesn't fade. `isKept` is also permanent (set on completion
  // before deadline). `isPromisePending` covers the live, in-flight state
  // — promised, not yet kept or broken.
  const isBroken = !!task.promiseBrokenAt;
  const isKept = !!task.promiseKeptAt;
  const isPromisePending = !!task.promised && !isBroken && !isKept;
  const promiseStripeWidth = (task.promised || isBroken || isKept) ? 5 : 3;

  if (isSeed && !isExp && !isFaint && !task.completed) {
    const daysAgo = Math.floor((Date.now() - (task.lastTouchedAt || task.createdAt)) / 86400000);
    return (
      <View style={{ marginBottom: 16, borderWidth: 1, borderLeftWidth: 4, borderColor: theme.border, borderLeftColor: '#10B981', borderRadius: 16, overflow: 'hidden', backgroundColor: theme.surface }}>
        <View style={{ padding: 20 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 }}>
            <Text style={{ fontSize: 22 }}>🌱</Text>
            <View style={{ flex: 1 }}>
              <Text style={[{ color: theme.textMain, fontSize: 18, fontWeight: '800' }, rtlTextStyle(task.text)]}>{task.text}</Text>
              <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', marginTop: 3 }}>{tr('Planted {daysAgo} days ago.', { daysAgo })}</Text>
            </View>
          </View>
          <Text style={{ color: theme.textSub, fontSize: 12, lineHeight: 18, marginBottom: 16, opacity: 0.8 }}>{tr('This task has been sitting untouched for over a month. It might be time to either take action, or let it go.')}</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TouchableOpacity onPress={() => onReclaim(task.id)} style={{ flex: 1, paddingVertical: 13, borderRadius: 12, borderWidth: 1, borderColor: '#10B981', alignItems: 'center' }}><Text style={{ color: '#10B981', fontSize: 13, fontWeight: '900' }}>{tr('Take Action')}</Text></TouchableOpacity>
            <TouchableOpacity onPress={() => onTrash(task)} style={{ flex: 1, paddingVertical: 13, borderRadius: 12, borderWidth: 1, borderColor: theme.border, alignItems: 'center' }}><Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '700' }}>{tr('Let it go')}</Text></TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View>
      <Swipeable
        key={task.id}
        ref={swipe}
        renderLeftActions={task.completed ? undefined : renderLeftActions}
        renderRightActions={renderRightActions}
        leftThreshold={TODAY_SWIPE}
        rightThreshold={50}
        overshootRight={false}
        animationOptions={{ speed: 24, bounciness: 0 }}
        onSwipeableOpen={(side) => { if (side === 'left') { swipe.current?.close(); onToday(task.id); } }}
      >
        <View style={{ marginBottom: 12, backgroundColor: theme.surface, borderRadius: 16, borderWidth: 1, borderLeftWidth: isFaint ? 1 : promiseStripeWidth, borderColor: theme.border, borderLeftColor: isFaint ? theme.border : isBroken ? theme.textSub : (isDead ? deadColor : task.color), overflow: 'hidden', opacity: isDone ? 0.65 : isFaint ? 0.55 : 1 }}>
          <TouchableOpacity
            activeOpacity={0.85}
            onLongPress={() => onEdit(task)}
            delayLongPress={250}
            onPress={() => onExpand(task.id)}
            // Swipes can't be reached with a screen reader; these are the same things.
            accessibilityActions={[{ name: 'today', label: inToday ? tr('Not today') : tr('Add to today') }, { name: 'archive', label: tr('Archive') }, { name: 'trash', label: tr('Trash') }]}
            onAccessibilityAction={({ nativeEvent }) => (nativeEvent.actionName === 'today' ? onToday(task.id) : nativeEvent.actionName === 'archive' ? onArchive(task) : onTrash(task))}
            style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: isFaint ? 12 : 18, paddingStart: isFaint ? 20 : 18, paddingEnd: 18 }}>
            <TouchableOpacity onPress={({ nativeEvent: e }) => onCheck(task.id, { x: e.pageX, y: e.pageY })} hitSlop={{ top: 20, bottom: 20, left: 20, right: 20 }} style={{ width: 26, alignItems: 'center', marginRight: 16 }}>
              {isFaint ? <Feather name="circle" size={20} color={theme.textSub} /> : (task.subTasks || []).length > 0 ? (
                <StepLevel key={task.id} level={isDone ? 100 : task.progress} color={isDead ? deadColor : task.color} />
              ) : (
                <TickCircle done={isDone} played={leaving === 'done'} color={isDead ? deadColor : task.color} />
              )}
            </TouchableOpacity>

            <View style={{ flex: 1 }}>
              <Text style={[{ color: isDead && !isFaint ? theme.textSub : theme.textMain, fontSize: isFaint ? 15 : 17, fontWeight: isDead || isFaint ? '600' : '800', marginBottom: isFaint ? 0 : 6, textDecorationLine: isDone ? 'line-through' : 'none' }, rtlTextStyle(task.text)]} numberOfLines={isExp ? undefined : 2}>{task.text}</Text>

              {isFaint ? null : isDead ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: hexToRgba(theme.danger, 0.1) }}>
                    <Feather name="clock" size={10} color={theme.danger} />
                    <Text style={{ color: theme.danger, fontSize: 11, fontWeight: '800' }}>{late}</Text>
                  </View>
                  {chain ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6, paddingVertical: 4, borderRadius: 6, borderWidth: 1, borderColor: theme.border }}>
                      <Feather name="link" size={9} color={theme.textSub} />
                      <Text style={{ fontSize: 10, fontWeight: '800', color: theme.textSub }}>{ratio(chain.pos, chain.total)}</Text>
                    </View>
                  ) : null}
                  {/* Broken promise scar — stays visible in the dead state so
                      the user sees the cost of the missed commitment. */}
                  {isBroken ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6, paddingVertical: 3, borderRadius: 5, borderWidth: 1, borderColor: theme.border }}>
                      <Feather name="shield-off" size={9} color={theme.textSub} />
                      <Text style={{ fontSize: 9, fontWeight: '900', color: theme.textSub, letterSpacing: 0.5, opacity: 0.8 }}>{tr('BROKEN')}</Text>
                    </View>
                  ) : null}
                </View>
              ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                {task.deadlineDate ? (
                  isUrgent && !task.completed ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: hexToRgba(theme.danger, 0.1), gap: 6 }}>
                      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: theme.danger }} />
                      <Text style={{ color: theme.danger, fontSize: 10, fontWeight: '900', letterSpacing: 0.5 }}>{(formatDisplayDate(task.deadlineDate, calSystem) + (task.deadlineTime ? `${LIST_SEPARATOR}${num(task.deadlineTime)}` : '')).toUpperCase()}</Text>
                    </View>
                  ) : (
                    <Text style={{ fontSize: 11, fontWeight: '700', color: theme.textSub, marginRight: 4 }}>{formatDisplayDate(task.deadlineDate, calSystem)}</Text>
                  )
                ) : null}

                {task.priority !== 'Low' && !task.completed ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingVertical: 4, borderRadius: 6, borderWidth: 1, borderColor: theme.border, gap: 6 }}>
                    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: task.priority === 'High' ? theme.warning : theme.accent }} />
                    <Text style={{ fontSize: 10, fontWeight: '900', color: task.priority === 'High' ? theme.warning : theme.accent, letterSpacing: 0.5 }}>{tr(task.priority).toUpperCase()}</Text>
                  </View>
                ) : null}

                {chain ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6, paddingVertical: 4, borderRadius: 6, borderWidth: 1, borderColor: theme.border }}>
                    <Feather name="link" size={9} color={theme.textSub} />
                    <Text style={{ fontSize: 10, fontWeight: '800', color: theme.textSub }}>{ratio(chain.pos, chain.total)}</Text>
                  </View>
                ) : null}
                {/* In a folder, a task that is also in Today says so. */}
                {inToday && inFolder ? <Feather name="sun" size={12} color={theme.warning} /> : null}
                {task.hasReminder && !task.completed ? <Feather name="bell" size={12} color={theme.textSub} style={{ opacity: 0.7 }} /> : null}

                {/* Promise micro-badge — three exclusive states. Pending shows
                    the shield icon only (the stripe carries the color cue);
                    Kept/Broken show a small text label so the permanent
                    record is legible at a glance. Broken stays even after
                    completion/archive — the scar is the point. */}
                {isPromisePending ? (
                  <Feather name="shield" size={11} color={task.color} style={{ opacity: 0.9 }} />
                ) : null}
                {isKept ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6, paddingVertical: 3, borderRadius: 5, backgroundColor: hexToRgba(theme.success, 0.12) }}>
                    <Feather name="shield" size={9} color={theme.success} />
                    <Text style={{ fontSize: 9, fontWeight: '900', color: theme.success, letterSpacing: 0.5 }}>{tr('KEPT')}</Text>
                  </View>
                ) : null}
                {isBroken ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6, paddingVertical: 3, borderRadius: 5, borderWidth: 1, borderColor: theme.border }}>
                    <Feather name="shield-off" size={9} color={theme.textSub} />
                    <Text style={{ fontSize: 9, fontWeight: '900', color: theme.textSub, letterSpacing: 0.5, opacity: 0.8 }}>{tr('BROKEN')}</Text>
                  </View>
                ) : null}
              </View>
              )}
            </View>
          </TouchableOpacity>

          {isExp && !task.completed ? (
            <View style={{ paddingHorizontal: 18, paddingBottom: 18, gap: 14 }}>
              {task.notes ? <Text style={[{ color: theme.textSub, fontSize: 14, lineHeight: 21 }, rtlTextStyle(task.notes)]}>{task.notes}</Text> : null}
              <SubtaskList key={task.id} steps={task.subTasks || []} color={task.color} theme={theme} onToggle={subId => onSubCheck(task.id, subId)} onAdd={text => onAddStep(task.id, text)} />
              {details ? <Text style={{ color: theme.textSub, fontSize: 11.5, fontWeight: '600', lineHeight: 18 }}>{details}</Text> : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <CardButton icon="edit-3" label={tr('Edit')} theme={theme} onPress={() => onEdit(task)} />
                {deepWorkUnlocked ? <CardButton icon="target" label={tr('Focus')} theme={theme} onPress={() => openPicker({ intent: 'task', id: task.id, title: task.text, color: task.color })} /> : null}
                {canChain ? <CardButton icon="link" label={tr('Chain')} theme={theme} onPress={() => onChain(task)} /> : null}
                {isDead ? <CardButton icon="moon" label={tr('Rest')} theme={theme} onPress={() => onRest(task)} /> : null}
              </View>
            </View>
          ) : null}
        </View>
      </Swipeable>
    </View>
  );
}, (prev, next) => {
  // Changing one task keeps the others' objects, so identity is enough.
  return (
    prev.task === next.task &&
    prev.urgency === next.urgency &&
    prev.late === next.late &&
    prev.inToday === next.inToday &&
    prev.chain?.pos === next.chain?.pos && prev.chain?.total === next.chain?.total && prev.chain?.waitsFor === next.chain?.waitsFor &&
    prev.isExp === next.isExp &&
    prev.isFaint === next.isFaint &&
    prev.isSeed === next.isSeed &&
    prev.inFolder === next.inFolder &&
    prev.theme === next.theme &&
    prev.calSystem === next.calSystem &&
    prev.activeProjects === next.activeProjects
  );
});
