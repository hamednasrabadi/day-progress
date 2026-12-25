/**
 * One task on the list: tap to open, hold to edit, the circle ticks it. Swiping right
 * adds it to Today or takes it out, swiping left offers Archive and Trash. Dates and lateness are worked out by the list.
 */
import React, { useMemo, useRef } from 'react';
import { Animated as RNAnimated, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Swipeable } from 'react-native-gesture-handler';
import { DOT, LIST_SEPARATOR, num, tr } from '../../lib/i18n';
import { Text } from '../../lib/typography';
import type { CalendarSystem, Project, SubTask, Task, UrgencyLevel } from '../../store/useAppStore';
import { formatDisplayDate, hexToRgba, isPressing, rtlTextStyle, type Theme } from './shared';

export type TaskCardProps = {
  task: Task;
  urgency: UrgencyLevel;
  late: string | null;
  inToday: boolean;
  isExp: boolean;
  isSeed: boolean;
  isFirstInFolder: boolean;
  indentInFolder: boolean;
  theme: Theme;
  calSystem: CalendarSystem;
  activeProjects: Project[];
  onCheck: (id: string) => void;
  onSubCheck: (id: string, subId: string) => void;
  onToday: (id: string) => void;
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

export const TaskCard = React.memo(function TaskCard({
  task, urgency, late, inToday, isExp, isSeed, isFirstInFolder, indentInFolder, theme, calSystem, activeProjects,
  onCheck, onSubCheck, onToday, onTrash, onArchive, onEdit, onExpand, onReclaim, onRest
}: TaskCardProps) {
  const isUrgent = isPressing(urgency);

  const swipe = useRef<Swipeable>(null);
  const renderLeftActions = useMemo(() => makeTodayPanel(theme, inToday), [theme, inToday]);
  const renderRightActions = useMemo(() => makeRemovePanel(theme, () => onArchive(task), () => onTrash(task)), [theme, task, onArchive, onTrash]);

  // Lifeless state — deadline passed, task not completed. Colors drain to grey;
  // only the red date pill retains its alarm-color. The card still reads as a task,
  // just one that the world has moved past.
  const isDead = urgency === 'overdue' && !task.completed;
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

  if (isSeed && !isExp && !task.completed) {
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
    <View
      style={{ paddingHorizontal: indentInFolder ? 16 : 0, paddingBottom: indentInFolder && !isExp && task.completed ? 8 : 0, marginTop: isFirstInFolder ? 16 : 0 }}
    >
      <Swipeable
        key={task.id}
        ref={swipe}
        renderLeftActions={task.completed ? undefined : renderLeftActions}
        renderRightActions={renderRightActions}
        leftThreshold={TODAY_SWIPE}
        rightThreshold={50}
        overshootRight={false}
        onSwipeableWillOpen={(side) => { if (side === 'left') { swipe.current?.close(); onToday(task.id); } }}
      >
        <View style={{ marginBottom: 12, backgroundColor: theme.surface, borderRadius: 16, borderWidth: 1, borderLeftWidth: promiseStripeWidth, borderColor: theme.border, borderLeftColor: isBroken ? theme.textSub : (isDead ? deadColor : task.color), overflow: 'hidden', opacity: task.completed ? 0.65 : 1 }}>
          <TouchableOpacity activeOpacity={0.85} onLongPress={() => onEdit(task)} delayLongPress={250} onPress={() => onExpand(task.id)} style={{ flexDirection: 'row', alignItems: 'center', padding: 18 }}>
            <TouchableOpacity onPress={() => onCheck(task.id)} hitSlop={{ top: 20, bottom: 20, left: 20, right: 20 }} style={{ marginRight: 16 }}>
              {(task.subTasks || []).length > 0 ? (
                <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: isDead ? deadColor : task.color, overflow: 'hidden', justifyContent: 'flex-end' }}>
                  <View style={{ height: `${task.progress}%`, backgroundColor: isDead ? deadColor : task.color, width: '100%' }} />
                </View>
              ) : (
                <Feather name={task.completed ? "check-circle" : "circle"} size={26} color={isDead ? deadColor : task.color} />
              )}
            </TouchableOpacity>

            <View style={{ flex: 1 }}>
              <Text style={[{ color: isDead ? theme.textSub : theme.textMain, fontSize: 17, fontWeight: isDead ? '600' : '800', marginBottom: 6, textDecorationLine: task.completed ? 'line-through' : 'none' }, rtlTextStyle(task.text)]} numberOfLines={isExp ? undefined : 2}>{task.text}</Text>

              {isDead ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: hexToRgba(theme.danger, 0.1) }}>
                    <Feather name="clock" size={10} color={theme.danger} />
                    <Text style={{ color: theme.danger, fontSize: 11, fontWeight: '800' }}>{late}</Text>
                  </View>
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
                    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: task.priority === 'High' ? theme.warning : '#3B82F6' }} />
                    <Text style={{ fontSize: 10, fontWeight: '900', color: task.priority === 'High' ? theme.warning : '#3B82F6', letterSpacing: 0.5 }}>{tr(task.priority).toUpperCase()}</Text>
                  </View>
                ) : null}

                {/* In a folder, a task that is also in Today says so. */}
                {inToday && indentInFolder ? <Feather name="sun" size={12} color={theme.warning} /> : null}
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
            <View style={{ paddingHorizontal: 18, paddingBottom: 18, paddingTop: 6 }}>
              {/* Metadata strip — shows fields that are set but not already on the collapsed card */}
              {(() => {
                const proj = task.projectId && activeProjects ? activeProjects.find(p => p.id === task.projectId) : null;
                const hasStart = !!task.startDate;
                const hasRecur = task.recurType && task.recurType !== 'none';
                const offsetLabel = task.reminderOffsetDays === 1 ? tr('1 day before') : task.reminderOffsetDays === 2 ? tr('2 days before') : task.reminderOffsetDays === 7 ? tr('1 week before') : task.hasReminder ? tr('same day') : null;
                const showStrip = proj || hasStart || hasRecur || (task.hasReminder && offsetLabel);
                if (!showStrip) return null;
                return (
                  <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
                    {proj ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: proj.color }} />
                        <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '700' }}>{proj.name}</Text>
                      </View>
                    ) : null}
                    {hasStart ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Feather name="play" size={10} color={theme.textSub} />
                        <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '700' }}>{tr('Start {date}', { date: formatDisplayDate(task.startDate, calSystem) })}</Text>
                      </View>
                    ) : null}
                    {task.hasReminder && offsetLabel ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Feather name="bell" size={10} color={theme.textSub} />
                        <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '700' }}>{offsetLabel}{task.reminderTime ? `${DOT}${num(task.reminderTime)}` : ''}</Text>
                      </View>
                    ) : null}
                    {hasRecur ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Feather name="repeat" size={10} color={theme.textSub} />
                        <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '700', textTransform: 'capitalize' }}>{tr(task.recurType)}</Text>
                      </View>
                    ) : null}
                  </View>
                );
              })()}
              {task.notes ? <Text style={[{ color: theme.textSub, fontSize: 14, marginBottom: 16 }, rtlTextStyle(task.notes)]}>{task.notes}</Text> : null}

              {(task.subTasks || []).length > 0 ? (
                <View style={{ marginBottom: 4, paddingLeft: 8 }}>
                  {(task.subTasks || []).map((sub: SubTask, index: number) => (
                    <View key={sub.id} style={{ flexDirection: 'row', alignItems: 'center', height: 32, gap: 12 }}>
                      <View style={{ position: 'absolute', left: 4, top: 0, bottom: index === task.subTasks.length - 1 ? '50%' : 0, width: 1.5, backgroundColor: theme.border }} />
                      <TouchableOpacity onPress={() => onSubCheck(task.id, sub.id)} hitSlop={{ top: 20, bottom: 20, left: 20, right: 20 }} style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: sub.completed ? theme.border : task.color, zIndex: 2 }} />
                      <Text style={[{ flex: 1, color: sub.completed ? theme.textSub : theme.textMain, fontSize: 14, fontWeight: sub.completed ? '500' : '600', textDecorationLine: sub.completed ? 'line-through' : 'none', opacity: sub.completed ? 0.5 : 1 }, rtlTextStyle(sub.text)]}>{sub.text}</Text>
                    </View>
                  ))}
                </View>
              ) : null}

              {/* Action row. Overdue tasks swap Archive → Rest because that's
                  the actually-useful move when a deadline has passed: snooze
                  it forward and bring it back when the user can engage. Edit
                  (lets them change the deadline) and Trash (lets it go) stay
                  on both variants. */}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 16 }}>
                <TouchableOpacity onPress={() => onEdit(task)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.bg }}><Feather name="edit-3" size={14} color={theme.textSub} /><Text style={{ fontSize: 12, fontWeight: '800', color: theme.textSub }}>{tr('Edit')}</Text></TouchableOpacity>
                {isDead && onRest ? (
                  <TouchableOpacity onPress={() => onRest(task)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.bg }}><Feather name="moon" size={14} color={theme.textSub} /><Text style={{ fontSize: 12, fontWeight: '800', color: theme.textSub }}>{tr('Rest')}</Text></TouchableOpacity>
                ) : (
                  <TouchableOpacity onPress={() => onArchive(task)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.bg }}><Feather name="archive" size={14} color={theme.textSub} /><Text style={{ fontSize: 12, fontWeight: '800', color: theme.textSub }}>{tr('Archive')}</Text></TouchableOpacity>
                )}
                <TouchableOpacity onPress={() => onTrash(task)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: hexToRgba(theme.danger, 0.2), backgroundColor: theme.bg }}><Feather name="trash-2" size={14} color={theme.danger} /><Text style={{ fontSize: 12, fontWeight: '800', color: theme.danger }}>{tr('Trash')}</Text></TouchableOpacity>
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
    prev.isExp === next.isExp &&
    prev.isSeed === next.isSeed &&
    prev.indentInFolder === next.indentInFolder &&
    prev.isFirstInFolder === next.isFirstInFolder &&
    prev.theme === next.theme &&
    prev.calSystem === next.calSystem &&
    prev.activeProjects === next.activeProjects
  );
});
