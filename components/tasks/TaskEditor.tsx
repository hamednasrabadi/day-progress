/**
 * The add / edit page for a task. It owns the form; the Tasks tab only opens it.
 * Mount it with a new `key` for every opening.
 */
import React, { useEffect, useRef, useState } from 'react';
import { LayoutAnimation, Modal, Pressable, Switch, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { ScrollView as GHScrollView } from 'react-native-gesture-handler';
import { KeyboardAwareScrollView, KeyboardProvider } from 'react-native-keyboard-controller';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { readTime } from '../../lib/clockTime';
import { num, toLatinDigits, tr } from '../../lib/i18n';
import { WEEKDAYS_SHORT, gregorianDate, withWeekday } from '../../lib/i18n/dates';
import { DEFAULT_COLOR, PALETTE } from '../../lib/palette';
import { JS_DAY_SHORT, calculateNextOccurrence } from '../../lib/recurrence';
import { addTask, saveTask } from '../../lib/taskActions';
import { Text, TextInput } from '../../lib/typography';
import { FEATURE_IDS, useIsNew, useIsUnlocked } from '../../lib/unlocks';
import { useAppStore, type CalendarSystem, type Priority, type Project, type RecurType, type SubTask, type Task } from '../../store/useAppStore';
import { CalendarPicker } from '../CalendarPicker';
import { ColorPicker } from '../ColorPicker';
import { FolderIcon } from './FolderMark';
import { formatDisplayDate, persianSafeInputStyle, rtlInputStyle, type Theme } from './shared';

const REPEAT_OPTIONS = ['none', 'daily', 'weekly', 'monthly', 'custom'] as RecurType[];

// ─── HELPER FUNCTIONS ───
const handleTimeChange = (t: string, setter: (s: string) => void) => {
  let raw = toLatinDigits(t).replace(/[^0-9]/g, ''); if (raw.length > 4) raw = raw.slice(0,4);
  if (raw.length >= 3) setter(`${raw.slice(0,2)}:${raw.slice(2,4)}`); else setter(raw);
};
export function TaskEditor({ visible, task, projectId: startIn, sectionId, projects, theme, calSystem, onClose, onAdded }: {
  visible: boolean;
  /** Undefined writes a new task into `projectId` (under `sectionId`), or into the Inbox. */
  task?: Task;
  projectId?: string;
  sectionId?: string;
  projects: Project[];
  theme: Theme;
  calSystem: CalendarSystem;
  onClose: () => void;
  onAdded: () => void;
}) {
  const insets = useSafeAreaInsets();
  const subtasksUnlocked = useIsUnlocked(FEATURE_IDS.SUBTASKS);
  const subtasksIsNew = useIsNew(FEATURE_IDS.SUBTASKS);
  const promiseUnlocked = useIsUnlocked(FEATURE_IDS.PROMISE);
  const promiseIsNew = useIsNew(FEATURE_IDS.PROMISE);
  const recurringUnlocked = useIsUnlocked(FEATURE_IDS.RECURRING);
  const recurringIsNew = useIsNew(FEATURE_IDS.RECURRING);
  const projectsUnlocked = useIsUnlocked(FEATURE_IDS.PROJECTS);
  const projectsIsNew = useIsNew(FEATURE_IDS.PROJECTS);
  const markDotSeen = useAppStore(s => s.markDotSeen);

  const [txt, setTxt] = useState(task?.text ?? '');
  const [notes, setNotes] = useState(task?.notes ?? '');
  const [color, setColor] = useState(task?.color ?? DEFAULT_COLOR);
  const [priority, setPriority] = useState<Priority>(task?.priority ?? 'Medium');
  const [projectId, setProjectId] = useState(task ? task.projectId : startIn);
  const [startDate, setStartDate] = useState(task?.startDate ?? '');
  const [deadlineDate, setDeadlineDate] = useState(task?.deadlineDate ?? '');
  const [deadlineTime, setDeadlineTime] = useState(task?.deadlineTime ?? '');
  const [hasReminder, setHasReminder] = useState(!!task?.hasReminder);
  const [reminderTime, setReminderTime] = useState(task?.reminderTime ?? '');
  const [reminderOffsetDays, setReminderOffsetDays] = useState(task?.reminderOffsetDays ?? 0);
  const [calOpen, setCalOpen] = useState(!!(task?.startDate || task?.deadlineDate || task?.hasReminder));
  const [dateTab, setDateTab] = useState<'start' | 'due'>(task?.startDate && !task.deadlineDate ? 'start' : 'due');
  const [recurType, setRecurType] = useState<RecurType>(task?.recurType ?? 'none');
  const [recurDays, setRecurDays] = useState<string[]>(task?.recurDays ?? []);
  const [recurDayOfMonth, setRecurDayOfMonth] = useState(task?.recurDayOfMonth);
  const [subTasks, setSubTasks] = useState<SubTask[]>(task?.subTasks ?? []);
  const [newSubTxt, setNewSubTxt] = useState('');
  const newSubInput = useRef<React.ComponentRef<typeof TextInput>>(null);
  const addSubTask = () => {
    markDotSeen(FEATURE_IDS.SUBTASKS);
    if (!newSubTxt.trim()) return;
    setSubTasks(p => [...p, { id: Date.now().toString(), text: newSubTxt.trim(), completed: false }]);
    setNewSubTxt('');
  };
  const [promised, setPromised] = useState(!!task?.promised);
  const [err, setErr] = useState('');
  const [scheduleNotice, setScheduleNotice] = useState<string | null>(null);
  const flashScheduleNotice = (message: string) => { setScheduleNotice(message); setTimeout(() => setScheduleNotice(null), 3000); };
  // Shown after a blocked save until it is put right: a deadline is set, or Promise is off.
  const [promiseDeadlineErr, setPromiseDeadlineErr] = useState(false);
  useEffect(() => {
    if (promiseDeadlineErr && (!promised || (calOpen && deadlineDate))) setPromiseDeadlineErr(false);
  }, [promiseDeadlineErr, promised, calOpen, deadlineDate]);

  const save = () => {
    if (txt === ' ' && !task) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      addTask({ text: ' ' });
      onClose();
      return;
    }
    if (!txt.trim()) { setErr(tr('Task name is required.')); return; }
    // A closed schedule saves no dates, so it can't carry a promise either.
    if (promised && !(calOpen && deadlineDate)) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setCalOpen(true); setDateTab('due'); setPromiseDeadlineErr(true);
      return;
    }
    // Without a day and a time it would never ring.
    if (calOpen && hasReminder && !(deadlineDate && readTime(reminderTime))) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setDateTab('due'); flashScheduleNotice(tr('A reminder needs a deadline and a time.'));
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const fields = {
      text: txt.trim(), notes: notes.trim(), color, priority, projectId, promised, recurType, recurDays, recurDayOfMonth,
      startDate: calOpen ? startDate : '', deadlineDate: calOpen ? deadlineDate : '', deadlineTime: calOpen ? readTime(deadlineTime) : '',
      hasReminder: calOpen && hasReminder, reminderTime: calOpen ? readTime(reminderTime) : '', reminderOffsetDays: calOpen && hasReminder ? reminderOffsetDays : 0,
      // A step still in its box counts too.
      subTasks: newSubTxt.trim() ? [...subTasks, { id: Date.now().toString(), text: newSubTxt.trim(), completed: false }] : subTasks,
    };
    if (task) saveTask(task.id, fields); else { addTask({ ...fields, sectionId: projectId === startIn ? sectionId : undefined }); onAdded(); }
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => onClose()}>
      <KeyboardProvider statusBarTranslucent navigationBarTranslucent>
      <View style={{ flex: 1, backgroundColor: theme.surface }}>
        <SafeAreaView style={{ flex: 1 }} edges={['top']}>
          {/* ── TOP BAR: Cancel | Commit ── */}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: theme.border, backgroundColor: theme.bg }}>
            <Pressable hitSlop={15} onPress={() => onClose()}>
              <Text style={{ color: theme.textSub, fontWeight: '800', fontSize: 16 }}>{tr('Cancel')}</Text>
            </Pressable>
            <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '900', letterSpacing: 2 }}>{task ? tr('EDIT TASK') : tr('NEW TASK')}</Text>
            <Pressable onPress={save} style={{ backgroundColor: theme.textMain, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 100 }}>
              <Text style={{ color: theme.bg, fontWeight: '900', fontSize: 13 }}>{tr('Commit')}</Text>
            </Pressable>
          </View>
          <KeyboardAwareScrollView bottomOffset={24} style={{ flex: 1 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: 18, paddingBottom: insets.bottom + 40, paddingHorizontal: 20 }} keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled">
        {/* ── HEAVY TIER — title + notes (content being written) ── */}
        <View style={{ backgroundColor: theme.bg, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 12, borderWidth: 1, borderColor: theme.border }}>
          <TextInput style={[{ fontSize: 18, fontWeight: '800', color: theme.textMain, padding: 0 }, persianSafeInputStyle, rtlInputStyle(txt)]} placeholder={tr('Task name...')} placeholderTextColor={theme.textSub} value={txt} onChangeText={t => { setTxt(t); if (err) setErr(''); }} />
          {err ? <Text style={{ color: theme.danger, fontSize: 12, fontWeight: '800', marginTop: 8 }}>{err}</Text> : null}
        </View>
        <View style={{ backgroundColor: theme.bg, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 26, borderWidth: 1, borderColor: theme.border, minHeight: 72 }}>
          <TextInput style={[{ fontSize: 14, fontWeight: '500', color: theme.textMain, padding: 0, textAlignVertical: 'top', lineHeight: 20 }, persianSafeInputStyle, rtlInputStyle(notes)]} placeholder={tr('Add details or notes...')} placeholderTextColor={theme.textSub} multiline value={notes} onChangeText={setNotes} />
        </View>

        {/* ── QUICK TIER — priority, color, project (tight, visual pickers, 9pt labels) ── */}
        <Text style={{ color: theme.textSub, fontSize: 9, fontWeight: '900', letterSpacing: 1.3, marginBottom: 8 }}>{tr('PRIORITY')}</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
          {(['Low', 'Medium', 'High'] as Priority[]).map(p => (
            <TouchableOpacity key={p} onPress={() => setPriority(p)} style={{ flex: 1, paddingVertical: 11, borderRadius: 10, backgroundColor: theme.bg, borderWidth: 1, borderColor: priority === p ? theme.textMain : theme.border, alignItems: 'center' }}>
              <Text style={{ color: priority === p ? theme.textMain : theme.textSub, fontSize: 12, fontWeight: '800' }}>{tr(p)}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={{ color: theme.textSub, fontSize: 9, fontWeight: '900', letterSpacing: 1.3, marginBottom: 8 }}>{tr('COLOR')}</Text>
        <ColorPicker colors={PALETTE} value={color} onChange={setColor} ringColor={theme.textMain} borderColor={theme.border} style={{ marginBottom: 14 }} />

        {/* PROJECT picker — gated on the PROJECTS unlock (8 total
            tasks). Hides if no projects exist yet (user creates one
            via the folder-plus button in the tab header). The new-dot
            on the PROJECT label is this feature's only announcement —
            the unlock fires no whisper. FadeIn plays on first open
            after unlock (projectsIsNew), then settles once the user
            taps a chip (markDotSeen clears both dot and fade). */}
        {projectsUnlocked && projects.length > 0 ? (
          <Animated.View entering={projectsIsNew ? FadeIn.duration(300) : undefined} style={{ marginBottom: 26 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
              <Text style={{ color: theme.textSub, fontSize: 9, fontWeight: '900', letterSpacing: 1.3 }}>{tr('PROJECT')}</Text>
              {projectsIsNew ? (
                <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#3B82F6', marginLeft: 6 }} />
              ) : null}
            </View>
            <GHScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              <TouchableOpacity onPress={() => { markDotSeen(FEATURE_IDS.PROJECTS); setProjectId(undefined); }} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, backgroundColor: !projectId ? theme.textMain : theme.bg, borderWidth: 1, borderColor: !projectId ? theme.textMain : theme.border, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: !projectId ? theme.bg : theme.textSub }} />
                <Text style={{ color: !projectId ? theme.bg : theme.textSub, fontSize: 12, fontWeight: '800' }}>{tr('Inbox')}</Text>
              </TouchableOpacity>
              {projects.map((p: Project) => (
                <TouchableOpacity key={p.id} onPress={() => { markDotSeen(FEATURE_IDS.PROJECTS); setProjectId(p.id); }} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, backgroundColor: projectId === p.id ? p.color : theme.bg, borderWidth: 1, borderColor: projectId === p.id ? p.color : theme.border, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <FolderIcon icon={p.icon} color={projectId === p.id ? '#FFF' : p.color} size={13} dot={6} />
                  <Text style={{ color: projectId === p.id ? '#FFF' : theme.textSub, fontSize: 12, fontWeight: '800' }}>{p.name}</Text>
                </TouchableOpacity>
              ))}
            </GHScrollView>
          </Animated.View>
        ) : <View style={{ marginBottom: 14 }} />}

        {/* ── DEFERRED TIER — schedule, repeat, subtasks (spacious, 10pt labels) ── */}
        <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 12 }}>{tr('SCHEDULE')}</Text>
        <TouchableOpacity onPress={() => { LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); setCalOpen(!calOpen); }} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, backgroundColor: theme.bg, borderRadius: 12, borderWidth: 1, borderColor: theme.border, borderStyle: 'dashed', marginBottom: 24 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Feather name="calendar" size={16} color={calOpen ? theme.accent : theme.textSub} /><Text style={{ color: calOpen ? theme.accent : theme.textSub, fontSize: 14, fontWeight: '800' }}>{calOpen ? tr('Hide Schedule') : tr('Set Start Date, Deadline & Reminders')}</Text></View>
          <Feather name={calOpen ? "chevron-up" : "chevron-down"} size={16} color={calOpen ? theme.accent : theme.textSub} />
        </TouchableOpacity>

        {calOpen ? (
          <View style={{ backgroundColor: theme.bg, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: theme.border, marginBottom: 24, marginTop: -12 }}>
            {/* Start / Due tab switch */}
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
              <TouchableOpacity onPress={() => setDateTab('start')} style={{ flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center', backgroundColor: dateTab === 'start' ? theme.textMain : theme.surface, borderWidth: 1, borderColor: dateTab === 'start' ? theme.textMain : theme.border }}>
                <Text style={{ color: dateTab === 'start' ? theme.bg : theme.textSub, fontSize: 11, fontWeight: '900', letterSpacing: 0.5 }}>{startDate ? tr('START · {date}', { date: formatDisplayDate(startDate, calSystem) }) : tr('START')}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setDateTab('due')} style={{ flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center', backgroundColor: dateTab === 'due' ? theme.textMain : theme.surface, borderWidth: 1, borderColor: dateTab === 'due' ? theme.textMain : theme.border }}>
                <Text style={{ color: dateTab === 'due' ? theme.bg : theme.textSub, fontSize: 11, fontWeight: '900', letterSpacing: 0.5 }}>{deadlineDate ? tr('DUE · {date}', { date: formatDisplayDate(deadlineDate, calSystem) }) : tr('DUE')}</Text>
              </TouchableOpacity>
            </View>

            {dateTab === 'start' ? (
              <>
                <CalendarPicker value={startDate} onChange={(s) => {
                  setStartDate(s);
                  if (s && deadlineDate && deadlineDate < s) {
                    setDeadlineDate(''); setDeadlineTime(''); setHasReminder(false); setReminderTime('');
                    flashScheduleNotice(tr('Deadline cleared — it was before the new start date.'));
                  }
                }} theme={theme} calSystem={calSystem} />
                {startDate ? (
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
                    <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '700', opacity: 0.7 }}>{tr('Hidden from feed until this date')}</Text>
                    <TouchableOpacity onPress={() => setStartDate('')} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}><Text style={{ color: theme.danger, fontSize: 12, fontWeight: '800' }}>{tr('Clear Start')}</Text></TouchableOpacity>
                  </View>
                ) : null}
              </>
            ) : (
              <>
                <CalendarPicker value={deadlineDate} onChange={setDeadlineDate} theme={theme} calSystem={calSystem} minDate={startDate || undefined} />
                {deadlineDate ? (
                  <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 12 }}>
                    <TouchableOpacity onPress={() => { setDeadlineDate(''); setDeadlineTime(''); setHasReminder(false); setReminderTime(''); }} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}><Text style={{ color: theme.danger, fontSize: 12, fontWeight: '800' }}>{tr('Clear Deadline')}</Text></TouchableOpacity>
                  </View>
                ) : null}
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
                  <TextInput style={{ flex: 1, backgroundColor: theme.surface, color: theme.textMain, padding: 12, borderRadius: 10, textAlign: 'center', fontWeight: '700', fontSize: 13, borderWidth: 1, borderColor: theme.border }} placeholder={tr('Due time (HH:MM)')} placeholderTextColor={theme.textSub} value={num(deadlineTime)} onChangeText={(t) => handleTimeChange(t, setDeadlineTime)} onBlur={() => setDeadlineTime(readTime(deadlineTime))} keyboardType="numeric" />
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16, paddingHorizontal: 4 }}>
                  <Text style={{ color: theme.textMain, fontWeight: '800', fontSize: 14 }}>{tr('Remind Me')}</Text>
                  <Switch value={hasReminder} onValueChange={(on) => { setHasReminder(on); if (on && !reminderTime) setReminderTime(readTime(deadlineTime) || '09:00'); }} trackColor={{ true: theme.textMain }} thumbColor="#FFF" />
                </View>
                {hasReminder ? (
                  <View style={{ marginTop: 12 }}>
                    <Text style={{ color: theme.textSub, fontSize: 9, fontWeight: '900', letterSpacing: 1.5, marginBottom: 8 }}>{tr('WHEN')}</Text>
                    <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
                      {([{ v: 0, l: tr('Same day') }, { v: 1, l: tr('1 day before') }, { v: 2, l: tr('2 days before') }, { v: 7, l: tr('1 week before') }]).map(o => (
                        <TouchableOpacity key={o.v} onPress={() => setReminderOffsetDays(o.v)} style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, backgroundColor: reminderOffsetDays === o.v ? theme.textMain : theme.surface, borderWidth: 1, borderColor: reminderOffsetDays === o.v ? theme.textMain : theme.border }}>
                          <Text style={{ color: reminderOffsetDays === o.v ? theme.bg : theme.textSub, fontWeight: '800', fontSize: 11 }}>{o.l}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    <TextInput style={{ backgroundColor: theme.surface, color: theme.textMain, padding: 12, borderRadius: 10, textAlign: 'center', fontWeight: '700', fontSize: 13, borderWidth: 1, borderColor: theme.border }} placeholder={tr('Alert time (HH:MM)')} placeholderTextColor={theme.textSub} value={num(reminderTime)} onChangeText={(t) => handleTimeChange(t, setReminderTime)} onBlur={() => setReminderTime(readTime(reminderTime))} keyboardType="numeric" />
                  </View>
                ) : null}
              </>
            )}
            {scheduleNotice ? (
              <Text style={{ color: theme.warning, fontSize: 11, fontWeight: '700', marginTop: 12, textAlign: 'center' }}>{scheduleNotice}</Text>
            ) : null}
          </View>
        ) : null}

        {/* ── PROMISE ── opt-in commitment that adds a "kept" or
             "broken" mark to the permanent record at the deadline.
             Only meaningful with a deadline set; we surface it here
             (right after the schedule block) so users see it in
             context. When no deadline is set, the toggle still
             works but the dim sub-label tells them it won't track
             until they add a date — better than hiding the toggle
             entirely (would feel arbitrary). Gated on the commitment
             unlock (4 active tasks); same threshold also unlocks
             Deep Work, but they're surfaced in different places. */}
        {promiseUnlocked ? (
          <Animated.View entering={promiseIsNew ? FadeIn.duration(300) : undefined}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
              <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5 }}>{tr('PROMISE')}</Text>
              {promiseIsNew ? (
                <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#3B82F6', marginLeft: 8 }} />
              ) : null}
            </View>
            <TouchableOpacity
              onPress={() => { markDotSeen(FEATURE_IDS.PROMISE); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setPromised(p => !p); }}
              activeOpacity={0.85}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, backgroundColor: theme.bg, borderRadius: 12, borderWidth: 1, borderColor: promised ? color : theme.border, borderLeftWidth: promised ? 4 : 1, borderLeftColor: promised ? color : theme.border, marginBottom: 24 }}
            >
              <Feather name={promised ? 'shield' : 'shield-off'} size={18} color={promised ? color : theme.textSub} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: promised ? theme.textMain : theme.textSub, fontSize: 14, fontWeight: '900', letterSpacing: -0.2 }}>
                  {promised ? tr('Promised') : tr('Promise this?')}
                </Text>
                <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '600', marginTop: 3, opacity: 0.8 }}>
                  {promised
                    ? (deadlineDate ? tr('Kept by deadline = mark. Missed = scar.') : tr('Set a deadline to lock the promise in.'))
                    : tr('Track it on your record. No pressure.')}
                </Text>
              </View>
              <Switch value={promised} onValueChange={(v) => { markDotSeen(FEATURE_IDS.PROMISE); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setPromised(v); }} trackColor={{ true: color }} thumbColor="#FFF" />
            </TouchableOpacity>
            {promiseDeadlineErr ? (
              <Text style={{ color: theme.danger, fontSize: 12, fontWeight: '800', marginTop: -16, marginBottom: 20, paddingHorizontal: 2, lineHeight: 17 }}>{tr('A promise needs a deadline — set one above, or turn off Promise.')}</Text>
            ) : null}
          </Animated.View>
        ) : null}

        {/* REPEAT ROUTINE — gated on the recurring unlock (5 total
            tasks). Once unlocked, this block carries the repeat type
            selector, the weekly/custom day picker, the monthly day
            input, and the next-instance preview below. Dot on the
            label acknowledges on any recur option tap. */}
        {recurringUnlocked ? (
          <Animated.View entering={recurringIsNew ? FadeIn.duration(300) : undefined}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
              <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5 }}>{tr('REPEAT ROUTINE')}</Text>
              {recurringIsNew ? (
                <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#3B82F6', marginLeft: 8 }} />
              ) : null}
            </View>
            <GHScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 24 }}>
              {REPEAT_OPTIONS.map(rt => (
                <TouchableOpacity key={rt} onPress={() => { markDotSeen(FEATURE_IDS.RECURRING); setRecurType(rt); if (rt !== 'weekly' && rt !== 'custom') setRecurDays([]); if (rt !== 'monthly') setRecurDayOfMonth(undefined); }} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: theme.bg, borderWidth: 1, borderColor: recurType === rt ? theme.textMain : theme.border }}>
                  <Text style={{ color: recurType === rt ? theme.textMain : theme.textSub, fontSize: 11, fontWeight: '800', textTransform: 'capitalize' }}>{tr(rt)}</Text>
                </TouchableOpacity>
              ))}
            </GHScrollView>

            {recurType === 'weekly' || recurType === 'custom' ? (
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginBottom: 24 }}>
                {JS_DAY_SHORT.map(d => {
                  const isSel = recurDays.includes(d);
                  return (
                    <TouchableOpacity key={d} onPress={() => { if (recurType === 'custom') { setRecurDays(p => isSel ? p.filter(x => x !== d) : [...p, d]); } else { setRecurDays([d]); } }} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: theme.bg, borderWidth: 1, borderColor: isSel ? theme.textMain : theme.border }}>
                      <Text style={{ color: isSel ? theme.textMain : theme.textSub, fontWeight: '800', fontSize: 11 }}>{WEEKDAYS_SHORT[JS_DAY_SHORT.indexOf(d)]}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}

            {recurType === 'monthly' ? (
              <View style={{ marginBottom: 24 }}>
                <TextInput style={{ backgroundColor: theme.bg, color: theme.textMain, padding: 12, borderRadius: 10, fontSize: 13, borderWidth: 1, borderColor: theme.border }} placeholder={tr('Day of the month (1-31)')} placeholderTextColor={theme.textSub} keyboardType="numeric" value={num(recurDayOfMonth)} onChangeText={t => { let val = parseInt(toLatinDigits(t).replace(/[^0-9]/g, '')); if (val > 31) val = 31; if (val < 1) val = 1; setRecurDayOfMonth(isNaN(val) ? undefined : val); }} />
              </View>
            ) : null}
          </Animated.View>
        ) : null}

        {/* Next-instance preview — closes the gap between "I picked a
            schedule" and "what does that mean?" Reuses the same
            calculateNextOccurrence helper that the recurrence engine
            uses at runtime, so the preview is exactly what the user
            will see after they save and complete the current
            instance. Hidden when the schedule needs more input
            (weekly/custom with no day picked, monthly with no day). */}
        {(() => {
          if (recurType === 'none') return null;
          if ((recurType === 'weekly' || recurType === 'custom') && recurDays.length === 0) return null;
          if (recurType === 'monthly' && !recurDayOfMonth) return null;
          const previewTask: Task = {
            id: 'preview', text: '', notes: '', completed: false, createdAt: 0,
            deadlineDate: '', deadlineTime: '', hasReminder: false,
            priority: 'Low', color: '#000', subTasks: [], hasProgress: false,
            progress: 0, recurType, recurDays, recurDayOfMonth,
          };
          const next = calculateNextOccurrence(previewTask);
          // Format as "Mon, May 13" for clarity. Falls back to ISO
          // date if the parse fails defensively.
          const [yy, mm, dd] = next.split('-').map(Number);
          const d = new Date(yy, (mm || 1) - 1, dd || 1);
          const label = isNaN(d.getTime()) ? next : withWeekday(WEEKDAYS_SHORT[d.getDay()], gregorianDate(d));
          return (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 24, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: theme.bg, borderRadius: 10, borderWidth: 1, borderColor: theme.border }}>
              <Feather name="calendar" size={13} color={theme.textSub} />
              <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '900', letterSpacing: 0.5 }}>{tr('NEXT')}</Text>
              <Text style={{ color: theme.textMain, fontSize: 13, fontWeight: '700' }}>{label}</Text>
            </View>
          );
        })()}

        {/* SUB-TASKS — gated on the subtasks unlock (3 total tasks).
            Dot on the label acknowledges on first interaction with
            either an existing subtask input, the add-step input, or
            the plus button. */}
        {subtasksUnlocked ? (
          <Animated.View entering={subtasksIsNew ? FadeIn.duration(300) : undefined}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
              <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5 }}>{tr('SUB-TASKS')}</Text>
              {subtasksIsNew ? (
                <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#3B82F6', marginLeft: 8 }} />
              ) : null}
            </View>
            {subTasks.map((s, i) => (
              <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8, gap: 8 }}>
                <TextInput style={[{ flex: 1, backgroundColor: theme.bg, color: theme.textMain, padding: 12, borderRadius: 10, fontSize: 14 }, persianSafeInputStyle, rtlInputStyle(s.text)]} value={s.text} onChangeText={t => { markDotSeen(FEATURE_IDS.SUBTASKS); setSubTasks(prev => prev.map((x, j) => j === i ? { ...x, text: t } : x)); }} placeholder={tr('Step...')} placeholderTextColor={theme.textSub} />
                <TouchableOpacity onPress={() => setSubTasks(p => p.filter(x => x.id !== s.id))} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }} style={{ padding: 4 }}><Feather name="x" size={16} color={theme.danger} /></TouchableOpacity>
              </View>
            ))}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput ref={newSubInput} style={[{ flex: 1, backgroundColor: theme.bg, color: theme.textMain, padding: 12, borderRadius: 10, fontSize: 14 }, persianSafeInputStyle, rtlInputStyle(newSubTxt)]} placeholder={tr('Add step...')} placeholderTextColor={theme.textSub} value={newSubTxt} onChangeText={(t) => { markDotSeen(FEATURE_IDS.SUBTASKS); setNewSubTxt(t); }} onSubmitEditing={addSubTask} submitBehavior="submit" returnKeyType="done" />
              <TouchableOpacity onPress={() => { addSubTask(); newSubInput.current?.focus(); }} accessibilityRole="button" accessibilityLabel={tr('Add step...')} style={{ backgroundColor: theme.textMain, borderRadius: 10, paddingHorizontal: 16, justifyContent: 'center' }}><Feather name="plus" size={16} color={theme.bg} /></TouchableOpacity>
            </View>
          </Animated.View>
        ) : null}

          </KeyboardAwareScrollView>
        </SafeAreaView>
      </View>
      </KeyboardProvider>
    </Modal>
  );
}
