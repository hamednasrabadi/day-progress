/**
 * The form of a habit: a new one, by hand or from the ready-made ones, or one that is edited. A
 * component of its own, so a letter typed here draws this form and not the whole Habits tab.
 * Key it by opening: what stands in its fields is read once, when it opens.
 */
import React, { useEffect, useState } from 'react';
import { Keyboard, Pressable, ScrollView, TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { ScrollView as GHScrollView } from 'react-native-gesture-handler';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { readTime } from '../../lib/clockTime';
import { addDays, dayToDate, getFormatDateStr } from '../../lib/days';
import { calculateStrength } from '../../lib/habitScore';
import { habitFromTemplate, type HabitTemplate } from '../../lib/habitTemplates';
import { IS_FA, num, toLatinDigits, tr } from '../../lib/i18n';
import { WEEKDAYS, WEEKDAYS_MIN, WEEKDAYS_SHORT, dayParts } from '../../lib/i18n/dates';
import { DEFAULT_COLOR, PALETTE } from '../../lib/palette';
import { persianSafeInputStyle } from '../../lib/rtl';
import type { Theme } from '../../lib/timelineTheme';
import { Text, TextInput } from '../../lib/typography';
import { whisperOnce } from '../../lib/whisper';
import { useAppStore, type Habit, type TimeBlock } from '../../store/useAppStore';
import { ColorPicker } from '../ColorPicker';
import { GlidePills } from '../motion/GlidePills';
import { Sheet, useTallSheetTop } from '../motion/Sheet';
import { ReminderType } from '../ReminderType';
import { TimeInput } from '../TimeInput';
import { HabitTemplates } from './HabitTemplates';

// Ordered by expected usage frequency — most-used habits first
const ICONS: (keyof typeof Feather.glyphMap)[] = [
  // tier 1 — the usual suspects (water, exercise, read, sleep, morning)
  'droplet',      // water
  'activity',     // exercise / run
  'book-open',    // read
  'sun',          // morning / wake
  'moon',         // sleep / night
  'heart',        // health
  'coffee',       // morning routine
  'zap',          // energy / workout

  // tier 2 — common but less universal
  'edit-3',       // journal / write
  'wind',         // meditate / breath
  'code',         // study / work
  'clock',        // timer / focus
  'target',       // goal / aim
  'check-circle', // generic "done"
  'star',         // priority
  'feather',      // gentle writing

  // tier 3 — specialized
  'music',        // practice instrument
  'headphones',   // listen / podcast
  'cpu',          // deep work / tech
  'terminal',     // code / build
  'briefcase',    // work
  'calendar',     // plan / schedule
  'eye',          // review / observe
  'camera',       // photo / art

  // tier 4 — thematic, rare
  'crosshair',    // focus / aim
  'anchor',       // grounding
  'sunrise',      // early
  'sunset',       // evening routine
  'compass',      // direction
  'map-pin',      // place-based
  'tool',         // maintenance
  'user',         // self-care
  'award',        // achievement
  'flag',         // milestone
  'shield',       // discipline
];

export const TIME_BLOCKS = [
  { id: 'morning', label: tr('Morning'), icon: 'sunrise' },
  { id: 'afternoon', label: tr('Afternoon'), icon: 'sun' },
  { id: 'evening', label: tr('Evening'), icon: 'moon' },
  { id: 'anytime', label: tr('Anytime'), icon: 'clock' },
] as const;

/** Filled in when a reminder is turned on: without a time it would never ring. */
const USUAL_TIME: Record<TimeBlock, string> = { morning: '08:30', afternoon: '14:00', evening: '20:00', anytime: '10:00' };

const JS_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const UI_DAYS = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

const lastButton = { marginTop: 20, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1 } as const;

/** A new habit starts with the colour and the icon that were in the form last. */
let lastLook: { color: string; icon: Habit['icon'] } = { color: DEFAULT_COLOR, icon: 'activity' };

/** What follows a habit that was just made, by hand or from a template. */
function welcomeHabit() {
  const store = useAppStore.getState();
  // Monotonic unlock counter (PACT + STORAGE at >=3).
  store.incrementTotalHabitsCreated();
  // First-habit whisper, once ever.
  if (store.habits.length <= 1) whisperOnce('first_habit', tr("One habit. That's how everything starts."), 800);
}

function addTemplate(template: HabitTemplate) {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  useAppStore.getState().addOrUpdateHabit(habitFromTemplate(template, `${Date.now()}_${template.id}`, getFormatDateStr(), Date.now()));
  welcomeHabit();
}

/** The ready-made ones. Only they need to know which habits there are. */
function Templates({ theme, onEdit }: { theme: Theme; onEdit: (habit: Habit) => void }) {
  const habits = useAppStore(s => s.habits);
  return <HabitTemplates habits={habits} theme={theme} onAdd={addTemplate} onEdit={t => onEdit(habitFromTemplate(t, '', getFormatDateStr(), Date.now()))} />;
}

export function HabitEditor({ visible, habit, templates = false, theme, onClose, onRetire, onRemove }: {
  visible: boolean;
  /** The one that is edited; without it a new one is made. */
  habit?: Habit;
  /** Opens on the ready-made ones. */
  templates?: boolean;
  theme: Theme;
  onClose: () => void;
  onRetire: (habit: Habit) => void;
  onRemove: (habit: Habit) => void;
}) {
  const calendarType = useAppStore(s => s.calendarType);
  // The keyboard is measured against the window, the form against its sheet.
  const editorTop = useTallSheetTop();
  const editingId = habit?.id ?? null;
  const [showTemplates, setShowTemplates] = useState(templates);
  const [newTitle, setNewTitle] = useState(habit?.title ?? '');
  const [newDescription, setNewDescription] = useState(habit?.description ?? '');
  const [newTargetCount, setNewTargetCount] = useState(String(habit?.targetCount ?? 1));
  const [newUnit, setNewUnit] = useState(habit?.unit ?? '');
  const [newTimeBlock, setNewTimeBlock] = useState<TimeBlock>(habit?.timeBlock ?? 'morning');
  const [newColor, setNewColor] = useState(habit?.color ?? lastLook.color);
  const [newIcon, setNewIcon] = useState<Habit['icon']>(habit?.icon ?? lastLook.icon);
  const [newScheduleType, setNewScheduleType] = useState<'days' | 'interval'>(habit?.scheduleType ?? 'days');
  const [newFrequency, setNewFrequency] = useState<string[]>(habit ? habit.frequency ?? [] : UI_DAYS);
  const [newIntervalDays, setNewIntervalDays] = useState(String(habit?.intervalDays ?? 2));
  const [newStartDate, setNewStartDate] = useState(() => habit?.startDate || getFormatDateStr());
  const [newHasReminder, setNewHasReminder] = useState(!!habit?.hasReminder);
  const [newReminderTime, setNewReminderTime] = useState(habit?.reminderTime ?? '');
  const [newReminderAlarm, setNewReminderAlarm] = useState(!!habit?.reminderAlarm);
  useEffect(() => { lastLook = { color: newColor, icon: newIcon }; }, [newColor, newIcon]);
  // An interval can start today or in the two weeks after.
  const [startDays] = useState(() => Array.from({ length: 14 }, (_, i) => addDays(getFormatDateStr(), i)));

  /** A ready-made one, to change before it is added. */
  const fill = (made: Habit) => {
    Keyboard.dismiss();
    setShowTemplates(false);
    setNewTitle(made.title); setNewDescription(made.description || ''); setNewColor(made.color); setNewIcon(made.icon);
    setNewTargetCount(made.targetCount.toString()); setNewUnit(made.unit || ''); setNewTimeBlock(made.timeBlock);
    setNewScheduleType(made.scheduleType || 'days'); setNewFrequency(made.frequency || []);
    setNewIntervalDays(made.intervalDays?.toString() || '2'); setNewStartDate(made.startDate || getFormatDateStr());
    setNewHasReminder(made.hasReminder || false); setNewReminderTime(made.reminderTime || ''); setNewReminderAlarm(!!made.reminderAlarm);
  };

  const toggleDay = (day: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setNewFrequency(prev => prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day]);
  };

  const save = () => {
    if (!newTitle.trim()) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    // Always read the current snapshot from the store — avoids stale closure bug
    const existing = editingId ? useAppStore.getState().habits.find(h => h.id === editingId) : null;
    const newHabit: Habit = {
      // addOrUpdateHabit replaces the whole record: whatever the editor doesn't show
      // (completion notes, pauses, its chain, the score before an edit) stays as it was.
      ...existing,
      id: editingId || Date.now().toString(),
      title: newTitle.trim(), color: newColor, icon: newIcon, timeBlock: newTimeBlock,
      description: newDescription.trim() || undefined,
      targetCount: Math.max(1, parseInt(newTargetCount) || 1),
      unit: newUnit.trim(),
      scheduleType: newScheduleType,
      frequency: newScheduleType === 'days' ? newFrequency : [],
      intervalDays: newScheduleType === 'interval' ? Math.max(1, parseInt(newIntervalDays) || 1) : undefined,
      startDate: newScheduleType === 'interval' ? newStartDate : undefined,
      hasReminder: newHasReminder && !!readTime(newReminderTime),
      reminderTime: newHasReminder ? readTime(newReminderTime) : '',
      reminderAlarm: newHasReminder && newReminderAlarm,
      history: existing?.history || [],
      restDays: existing?.restDays || [],
      skippedDays: existing?.skippedDays || [],
      createdAt: existing?.createdAt || Date.now(),
      status: 'active',
    };
    // Forward-freeze: if the schedule or target changed on an existing habit, the live
    // score would re-grade the whole past under the new rules. Snapshot the pre-edit
    // score as a baseline so the walk resumes from today's value forward.
    if (existing) {
      const freqKey = (f?: string[]) => [...(f ?? [])].sort().join(',');
      const scheduleOrTargetChanged =
        existing.scheduleType !== newHabit.scheduleType ||
        existing.targetCount !== newHabit.targetCount ||
        (existing.intervalDays ?? null) !== (newHabit.intervalDays ?? null) ||
        (existing.startDate ?? null) !== (newHabit.startDate ?? null) ||
        freqKey(existing.frequency) !== freqKey(newHabit.frequency);
      if (scheduleOrTargetChanged) {
        const today = getFormatDateStr();
        const { score, extra } = calculateStrength(existing, today);
        newHabit.scoreBaseline = { date: today, value: score, extra };
      }
    }
    useAppStore.getState().addOrUpdateHabit(newHabit);
    if (!editingId) welcomeHabit();
    onClose();
  };

  const formLabel = { fontSize: 11, fontWeight: '600' as const, color: theme.textSub, marginBottom: 7 };
  const formField = { height: 42, borderRadius: 12, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.bg };

  return (
    <Sheet
      visible={visible} theme={theme} tall onClose={onClose}
      header={
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 6, paddingBottom: 9, borderBottomWidth: 1, borderBottomColor: theme.border }}>
        {/* With ready-made ones there is nothing to cancel, only Done: the space stays. */}
        <Pressable hitSlop={15} onPress={onClose} disabled={!editingId && showTemplates} style={{ opacity: !editingId && showTemplates ? 0 : 1 }}>
          <Text style={{ color: theme.textSub, fontWeight: '600', fontSize: 14 }}>{tr('Cancel')}</Text>
        </Pressable>
        <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '900', letterSpacing: 2 }}>{editingId ? tr('EDIT HABIT') : tr('NEW HABIT')}</Text>
        {/* Ready-made ones are saved by their own +. */}
        <Pressable onPress={!editingId && showTemplates ? onClose : save} style={{ backgroundColor: theme.textMain, paddingHorizontal: 15, paddingVertical: 7, borderRadius: 100 }}>
          <Text style={{ color: theme.bg, fontWeight: '700', fontSize: 13 }}>{!editingId && showTemplates ? tr('Done') : tr('Commit')}</Text>
        </Pressable>
      </View>
      }
    >
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={editorTop} style={{ flex: 1 }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: 14, paddingBottom: 40, paddingHorizontal: 20 }} keyboardShouldPersistTaps="handled">

      {!editingId && (
        <View style={{ backgroundColor: theme.bg, padding: 4, borderRadius: 12, borderWidth: 1, borderColor: theme.border, marginBottom: 16 }}>
          <GlidePills
            ids={['own', 'ready'] as const} value={showTemplates ? 'ready' : 'own'} onPress={id => { Haptics.selectionAsync(); Keyboard.dismiss(); setShowTemplates(id === 'ready'); }}
            chip={{ flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 9 }} off={{}} on={theme.surface}
          >
            {(id, on) => <Text style={{ color: on ? theme.textMain : theme.textSub, fontWeight: '800', fontSize: 13 }}>{id === 'ready' ? tr('Ready-made') : tr('Your own')}</Text>}
          </GlidePills>
        </View>
      )}

      {!editingId && showTemplates ? (
        <Templates theme={theme} onEdit={fill} />
      ) : (<>
      <TextInput style={[{ fontSize: 22, fontWeight: '800', padding: 0, marginBottom: 6, color: theme.textMain }, persianSafeInputStyle]} placeholder={tr("What's the habit?")} placeholderTextColor={theme.textSub} value={newTitle} onChangeText={setNewTitle} />

      <TextInput style={[{ fontSize: 14, fontWeight: '400', lineHeight: 21, padding: 0, marginBottom: 18, color: theme.textSub }, persianSafeInputStyle]} placeholder={tr('Why it matters (optional)')} placeholderTextColor={theme.textSub} value={newDescription} onChangeText={setNewDescription} multiline maxLength={200} />

      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 20 }}>
        <View style={{ flex: 1 }}>
          <Text style={formLabel}>{tr('Daily Target')}</Text>
          <View style={[formField, { flexDirection: 'row', alignItems: 'center' }]}>
            <Pressable onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setNewTargetCount(prev => Math.max(1, parseInt(prev||'1') - 1).toString()); }} hitSlop={4} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}><Feather name="minus" size={16} color={theme.textMain} /></Pressable>
            <TextInput style={{ flex: 1, padding: 0, color: theme.textMain, fontSize: 16, fontWeight: '700', textAlign: 'center' }} value={num(newTargetCount)} onChangeText={(val) => setNewTargetCount(toLatinDigits(val).replace(/[^0-9]/g, ''))} keyboardType="numeric" />
            <Pressable onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setNewTargetCount(prev => (parseInt(prev||'1') + 1).toString()); }} hitSlop={4} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}><Feather name="plus" size={16} color={theme.textMain} /></Pressable>
          </View>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={formLabel}>{tr('Unit')}</Text>
          <TextInput style={[formField, { fontSize: 14, fontWeight: '600', paddingHorizontal: 12, paddingVertical: 0, color: theme.textMain }, persianSafeInputStyle]} placeholder={tr('e.g. ml')} placeholderTextColor={theme.textSub} value={newUnit} onChangeText={setNewUnit} />
        </View>
      </View>

      <View style={{ marginBottom: 20 }}>
        <Text style={formLabel}>{tr('Time Block')}</Text>
        <GlidePills
          ids={TIME_BLOCKS.map(block => block.id)} value={newTimeBlock} onPress={id => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setNewTimeBlock(id); }} style={{ gap: 6 }}
          chip={{ flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 12, borderWidth: 1 }} off={{ backgroundColor: theme.bg, borderColor: theme.border }} on={theme.textMain}
        >
          {(id, on) => {
            const block = TIME_BLOCKS.find(b => b.id === id)!;
            return (
              <>
                <Feather name={block.icon} size={16} color={on ? theme.bg : theme.textSub} style={{ marginBottom: 5 }} />
                <Text numberOfLines={1} style={{ color: on ? theme.bg : theme.textMain, fontSize: 12, fontWeight: '600' }}>{block.label}</Text>
              </>
            );
          }}
        </GlidePills>
      </View>

      <View style={{ marginBottom: 20 }}>
        <Text style={formLabel}>{tr('How Often?')}</Text>
        <View style={{ backgroundColor: theme.bg, padding: 3, borderRadius: 12, borderWidth: 1, borderColor: theme.border, marginBottom: 8 }}>
          <GlidePills
            ids={['days', 'interval'] as const} value={newScheduleType} onPress={type => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setNewScheduleType(type); }}
            chip={{ flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 9 }} off={{}} on={theme.surface}
          >
            {(type, on) => <Text style={{ color: on ? theme.textMain : theme.textSub, fontWeight: '600', fontSize: 13 }}>{type === 'days' ? tr('Specific Days') : tr('Intervals')}</Text>}
          </GlidePills>
        </View>

        {newScheduleType === 'days' ? (
          // The whole week on one line. Persian day names only fit as their first letter.
          <View style={{ flexDirection: 'row', gap: 5 }}>
            {UI_DAYS.map(day => {
              const isSelected = newFrequency.includes(day);
              const at = JS_DAYS.indexOf(day);
              return (
                <Pressable key={day} onPress={() => toggleDay(day)} accessibilityRole="checkbox" accessibilityLabel={WEEKDAYS[at]} accessibilityState={{ checked: isSelected }} style={{ flex: 1, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1, backgroundColor: isSelected ? theme.textMain : theme.bg, borderColor: isSelected ? theme.textMain : theme.border }}>
                  <Text style={{ color: isSelected ? theme.bg : theme.textSub, fontWeight: '600', fontSize: 12.5 }}>{(IS_FA ? WEEKDAYS_MIN : WEEKDAYS_SHORT)[at]}</Text>
                </Pressable>
              )
            })}
          </View>
        ) : (
          <View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: theme.bg, borderRadius: 12, borderWidth: 1, borderColor: theme.border, paddingHorizontal: 14, paddingVertical: 8 }}>
              <Text style={{ color: theme.textMain, fontWeight: '600', fontSize: 14 }}>{tr('Every')}</Text>
              <TextInput style={{ width: 52, height: 34, padding: 0, borderRadius: 9, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface, color: theme.textMain, fontSize: 15, fontWeight: '600', textAlign: 'center' }} value={num(newIntervalDays)} onChangeText={(val) => setNewIntervalDays(toLatinDigits(val))} keyboardType="numeric" />
              <Text style={{ color: theme.textMain, fontWeight: '600', fontSize: 14 }}>{tr('Days')}</Text>
            </View>
            <Text style={[formLabel, { marginTop: 14 }]}>{tr('Starting From:')}</Text>
            <GHScrollView horizontal showsHorizontalScrollIndicator={false}>
              <GlidePills
                ids={startDays} value={newStartDate} onPress={day => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setNewStartDate(day); }} style={{ gap: 6 }}
                chip={{ minWidth: 48, paddingVertical: 7, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, alignItems: 'center' }} off={{ backgroundColor: theme.bg, borderColor: theme.border }} on={theme.textMain}
              >
                {(day, on) => {
                  const date = dayToDate(day);
                  return (
                    <>
                      <Text style={{ color: on ? theme.bg : theme.textSub, fontWeight: '600', fontSize: 10 }}>{day === startDays[0] ? tr('Today') : WEEKDAYS_SHORT[date.getDay()]}</Text>
                      <Text style={{ color: on ? theme.bg : theme.textMain, fontWeight: '700', fontSize: 15 }}>{num(dayParts(day, calendarType).day)}</Text>
                    </>
                  );
                }}
              </GlidePills>
            </GHScrollView>
          </View>
        )}
      </View>

      <View style={{ marginBottom: 20 }}>
        <Text style={formLabel}>{tr('Appearance')}</Text>
        <ColorPicker colors={PALETTE} value={newColor} onChange={setNewColor} ringColor={theme.textMain} borderColor={theme.border} gap={12} maxSize={34} style={{ marginBottom: 14 }} />
        <GHScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {ICONS.map(i => (
            <Pressable key={i} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setNewIcon(i); }} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: newIcon === i ? theme.textMain : theme.bg, borderRadius: 11, borderWidth: 1, borderColor: newIcon === i ? theme.textMain : theme.border }}>
              <Feather name={i} size={17} color={newIcon === i ? theme.bg : theme.textSub} />
            </Pressable>
          ))}
        </GHScrollView>
      </View>

      <View>
        <Text style={formLabel}>{tr('Alert')}</Text>
        <View style={{ backgroundColor: theme.bg, borderRadius: 12, borderWidth: 1, borderColor: theme.border, paddingHorizontal: 14 }}>
          <Pressable onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setNewHasReminder(!newHasReminder); if (!newHasReminder && !newReminderTime) setNewReminderTime(USUAL_TIME[newTimeBlock]); }} accessibilityRole="switch" accessibilityState={{ checked: newHasReminder }} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', height: 48 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Feather name="bell" size={16} color={newHasReminder ? theme.textMain : theme.textSub} /><Text style={{ color: theme.textMain, fontSize: 14, fontWeight: '600' }}>{tr('Remind Me')}</Text></View>
            <View style={{ width: 40, height: 22, borderRadius: 11, backgroundColor: newHasReminder ? theme.textMain : theme.surface, borderWidth: 1, borderColor: newHasReminder ? theme.textMain : theme.border, justifyContent: 'center', paddingHorizontal: 2 }}>
              <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: newHasReminder ? theme.bg : theme.textSub, alignSelf: newHasReminder ? 'flex-end' : 'flex-start' }} />
            </View>
          </Pressable>
          {newHasReminder && (
            <View style={{ gap: 9, paddingVertical: 9, borderTopWidth: 1, borderTopColor: theme.border }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '600' }}>{tr('Alert time')}</Text>
                <TimeInput value={newReminderTime} onChange={setNewReminderTime} theme={theme} fill={theme.surface} label={tr('Alert time')} />
              </View>
              <ReminderType alarm={newReminderAlarm} onChange={setNewReminderAlarm} theme={theme} />
            </View>
          )}
        </View>
      </View>

      {/* Habits with real history can only be retired (progress is respected); a blank, never
          completed one can be removed. */}
      {habit && editingId ? (habit.history.length > 0 ? (
        <TouchableOpacity style={[lastButton, { backgroundColor: theme.surface, borderColor: theme.border }]} onPress={() => { onClose(); onRetire(habit); }}>
          <Text style={{ color: theme.textMain, fontWeight: '600', fontSize: 14 }}>{tr('Retire Habit')}</Text>
        </TouchableOpacity>
      ) : (
        <TouchableOpacity style={[lastButton, { backgroundColor: theme.danger + '15', borderColor: theme.danger + '30' }]} onPress={() => onRemove(habit)}>
          <Text style={{ color: theme.danger, fontWeight: '600', fontSize: 14 }}>{tr('Remove Habit')}</Text>
        </TouchableOpacity>
      )) : null}

      </>)}
      </ScrollView>
    </KeyboardAvoidingView>
    </Sheet>
  );
}
