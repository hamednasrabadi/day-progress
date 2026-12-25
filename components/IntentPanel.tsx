/**
 * IntentPanel — "what is today for?", the intent surface.
 *
 * Rehomed from the Timeline (app/(tabs)/index.tsx) to the top of Habits home
 * in the calm-pivot: Habits is the calm entry, and the day's intent is the
 * first thing it should ask. Moved, not rewritten — same display, same
 * add / toggle / push / pull / rethink / edit / drop flow, same copy. Only the
 * host changed.
 *
 * Self-contained: reads intents (+ tasks/habits/challenges for the picker) and
 * its mutators straight from the store, and owns its own modal state, so the
 * host just renders <IntentPanel selectedDateStr=… todayStr=… />. (Same
 * read-the-store-directly pattern as SettingsModal — avoids prop-drilling a
 * dozen actions through Habits.)
 *
 * Which day allows what:
 *
 *   Day              Add   Tick   Arrow
 *   2+ days ago      no    no     copy to today
 *   Yesterday        no    yes    copy to today   (ticking it takes the copy back)
 *   Today            yes   yes    move to tomorrow
 *   Any later day    yes   no     move to today
 *
 * What is left open comes to today by itself when the day changes (lib/intentRollover.ts);
 * the arrow is for older days. The past is a record: an intent carried to today stays on its
 * own day, marked "Moved to today" and closed (rules in lib/intentRules.ts). Linked intents still
 * auto-tick when their source is completed from its own tab, even retroactively.
 *
 * One deliberate deviation from the Timeline original: the drop confirmation is
 * a small inline modal here rather than index.tsx's local `CustomConfirmModal`
 * (which isn't exported). Same "Drop this intent?" copy + behavior.
 */

import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Modal, StyleSheet, TouchableOpacity, View, type LayoutChangeEvent } from 'react-native';
import { Text, TextInput } from '../lib/typography';
import { KeyboardAvoidingView, useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Feather } from '@expo/vector-icons';
import type { Theme } from '../lib/timelineTheme';
import { hexToRgba } from '../lib/timelineTheme';
import { rtlInputStyle, rtlTextStyle, persianSafeInputStyle, dirIcon } from '../lib/rtl';
import { useAppStore, type Intent } from '../store/useAppStore';
import { IntentComposer } from './IntentComposer';
import { IntentRow } from './IntentRow';
import { ReorderButton, ReorderSheet } from './ReorderSheet';
import { addDays, dayToDate, diffInDays } from '../lib/days';
import { canCarryIntent, canTickIntent, carriedCopy } from '../lib/intentRules';
import { playSfx } from '../lib/sounds';
import { num, tr } from '../lib/i18n';
import { WEEKDAYS_SHORT, dayLabel } from '../lib/i18n/dates';

// Matches the Timeline original — intent labels stay short and directive.
const INTENT_LABEL_MAX = 200;

export const IntentPanel = React.memo(function IntentPanel({
  theme, isDarkMode, selectedDateStr, todayStr, insetsBottom, onComposerMoved,
}: {
  theme: Theme;
  isDarkMode: boolean;
  selectedDateStr: string;
  todayStr: string;
  insetsBottom: number;
  /** A new intent moved the field below the list down by this much. */
  onComposerMoved: (by: number) => void;
}) {
  // ── Store (read directly — same pattern as SettingsModal) ──
  const intents               = useAppStore(s => s.intents);
  const challenges            = useAppStore(s => s.challenges);
  const toggleIntent          = useAppStore(s => s.toggleIntent);
  const deleteIntent          = useAppStore(s => s.deleteIntent);
  const pushIntentToTomorrow  = useAppStore(s => s.pushIntentToTomorrow);
  const carryIntentToToday    = useAppStore(s => s.carryIntentToToday);
  const shipIntentBackToToday = useAppStore(s => s.shipIntentBackToToday);
  const calendarType          = useAppStore(s => s.calendarType);
  const updateIntentLabel     = useAppStore(s => s.updateIntentLabel);
  const resetIntentPushCount  = useAppStore(s => s.resetIntentPushCount);
  const setChallenges         = useAppStore(s => s.setChallenges);
  const reorderIntents        = useAppStore(s => s.reorderIntents);

  // ── Local sheet/prompt state (encapsulated so Habits never sees it) ──
  // `intentRethink` holds the id whose 3rd-push rethink prompt is open.
  const [intentRethink, setIntentRethink] = useState<string | null>(null);
  // `intentDetailId` holds the id whose detail sheet is open (cancel/edit/delete).
  const [intentDetailId, setIntentDetailId] = useState<string | null>(null);
  const [intentEditId, setIntentEditId] = useState<string | null>(null);
  const [intentEditDraft, setIntentEditDraft] = useState('');
  // Inline drop confirmation (replaces the Timeline's CustomConfirmModal dep).
  const [reordering, setReordering] = useState(false);
  const [confirmDrop, setConfirmDrop] = useState<{ id: string; label: string } | null>(null);

  // Keyboard-aware sheet padding — mirrors index.tsx's sheetBottomPadStyle so
  // the edit sheet rides the keyboard curve instead of jumping.
  const kbAnim = useReanimatedKeyboardAnimation();
  const sheetBottomPadStyle = useAnimatedStyle(() => ({
    paddingBottom: (Math.max(insetsBottom, 16) + 16) * (1 - kbAnim.progress.value),
  }));

  // ── Selected-day classification ── (what each day allows: see the top of the file)
  const isTodaySelected = selectedDateStr === todayStr;
  const isPast          = selectedDateStr < todayStr;
  const isOlderPast     = diffInDays(selectedDateStr, todayStr) > 1;
  // Add days: today and any later one.
  const isActiveDay = !isPast;

  // Intent items pinned to the SELECTED day: open ones first, then the ticked ones,
  // each in the list's own order (new ones land last; ReorderSheet changes it).
  const selectedDayIntents = useMemo(() => {
    const mine = intents.filter(i => i.date === selectedDateStr);
    return [...mine.filter(i => !i.completed), ...mine.filter(i => i.completed)];
  }, [intents, selectedDateStr]);
  const selectedDayIntentsDoneCount = useMemo(() => selectedDayIntents.filter(i => i.completed).length, [selectedDayIntents]);

  // Name of the selected day, for the header and the empty line: a weekday while
  // that is unambiguous, a date from a week ahead.
  const isTomorrowSelected = selectedDateStr === addDays(todayStr, 1);
  const dayName = diffInDays(todayStr, selectedDateStr) < 7
    ? WEEKDAYS_SHORT[dayToDate(selectedDateStr).getDay()]
    : dayLabel(selectedDateStr, calendarType);
  const dayTitle = isTodaySelected ? tr('TODAY') : isTomorrowSelected ? tr('TOMORROW') : dayName.toUpperCase();
  const count = { done: selectedDayIntentsDoneCount, total: selectedDayIntents.length };

  // ── Handlers ──
  // Moving forward counts as a push; at the third the rethink prompt opens. set() is
  // synchronous in Zustand, so reading back gives the just-pushed item, or for a past
  // one its copy.
  const pushForward = useCallback((id: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (isPast) carryIntentToToday(id); else pushIntentToTomorrow(id);
    const { intents: after } = useAppStore.getState();
    const item = after.find(i => i.id === id);
    const pushed = item && (carriedCopy(item, after) ?? item);
    if (pushed && !pushed.completed && pushed.pushCount >= 3) setIntentRethink(pushed.id);
  }, [isPast, carryIntentToToday, pushIntentToTomorrow]);

  const tick = useCallback((item: Intent) => {
    // A day ahead can be planned, not ticked. Same buzz as a habit card there.
    if (!canTickIntent(item, useAppStore.getState().intents, todayStr)) { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error); return; }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    playSfx('check');
    toggleIntent(item.id);
  }, [toggleIntent, todayStr]);

  const composerAt = useRef({ day: '', y: 0 });
  const followComposer = ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    const { day, y } = composerAt.current;
    composerAt.current = { day: selectedDateStr, y: layout.y };
    if (day === selectedDateStr && layout.y > y) onComposerMoved(layout.y - y);
  };

  const requestDrop = useCallback((id: string) => {
    const item = useAppStore.getState().intents.find(i => i.id === id);
    if (!item) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    setConfirmDrop({ id, label: item.label });
  }, []);

  return (
    <>
      {(isActiveDay || selectedDayIntents.length > 0) && (
        <View style={{
          marginBottom: 18, paddingHorizontal: 14, paddingVertical: 12,
          borderRadius: 14, borderWidth: 1, borderColor: theme.border,
          borderStyle: isTodaySelected || (isPast && !isOlderPast) ? 'solid' : 'dashed',
          backgroundColor: theme.surface, opacity: isOlderPast ? 0.85 : 1,
        }}>
          <View style={{ marginBottom: isActiveDay ? 12 : 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.8 }}>
              {isOlderPast ? tr('WAS INTENDED  ·  {done}/{total}', count)
                : isPast ? tr('YESTERDAY  ·  {done}/{total}', count)
                : count.total > 0 ? tr('{day}  ·  {done}/{total}', { day: dayTitle, ...count })
                : dayTitle}
            </Text>
            {isActiveDay && count.total - count.done > 1 && <ReorderButton theme={theme} onPress={() => setReordering(true)} />}
          </View>
          {count.total === 0 && (
            <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '500', fontStyle: 'italic', opacity: 0.7 }}>
              {isTodaySelected ? tr('Nothing set yet.') : tr('Nothing set for {activeDayWord} yet.', { activeDayWord: isTomorrowSelected ? tr('tomorrow') : dayName })}
            </Text>
          )}
          {selectedDayIntents.map((it, idx) => {
            const copy = isPast ? carriedCopy(it, intents) : undefined;
            const arrow = isPast
              ? (canCarryIntent(it, intents, todayStr) ? { icon: dirIcon('arrow-right'), label: tr('Move to today'), onPress: () => pushForward(it.id) } : undefined)
              : it.completed ? undefined
              : isTodaySelected ? { icon: dirIcon('arrow-right'), label: tr('Move to tomorrow'), onPress: () => pushForward(it.id) }
              : { icon: dirIcon('arrow-left'), label: tr('Move to today'), onPress: () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); shipIntentBackToToday(it.id); } };
            return (
              <IntentRow
                key={it.id}
                item={it}
                theme={theme}
                isLast={idx === count.total - 1}
                faded={isOlderPast}
                movedTo={copy && (copy.date === todayStr ? tr('Moved to today') : tr('Moved to {date}', { date: dayLabel(copy.date, calendarType) }))}
                arrow={arrow}
                onPress={isOlderPast || (copy && !canTickIntent(it, intents, todayStr)) ? undefined : () => tick(it)}
                onLongPress={isActiveDay ? () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); setIntentDetailId(it.id); } : undefined}
              />
            );
          })}
          {/* Below the list: near the thumb, and what is already there stays in view while adding. */}
          {isActiveDay && (
            <View style={{ marginTop: count.total > 0 ? 8 : 12 }} onLayout={followComposer}>
              <IntentComposer theme={theme} isDarkMode={isDarkMode} targetDate={selectedDateStr} maxLabelLen={INTENT_LABEL_MAX} />
            </View>
          )}
        </View>
      )}

      {reordering && (
        <ReorderSheet
          title={tr('Change order')}
          items={selectedDayIntents.filter(i => !i.completed).map(i => ({ id: i.id, label: i.label }))}
          theme={theme}
          onReorder={reorderIntents}
          onClose={() => setReordering(false)}
        />
      )}

      {/* Add now happens inline via <IntentComposer> at the bottom of the active
          block — the old IntentAddModal four-tab sheet was retired. */}

      {/* ── INTENT DETAIL SHEET ── long-press a row. Cancel / Edit / Delete. */}
      {intentDetailId && (() => {
        const item = intents.find(i => i.id === intentDetailId);
        if (!item) return null;
        const sourceLabel =
          item.sourceType === 'task' ? tr('TASK')
          : item.sourceType === 'habit' ? tr('HABIT')
          : item.sourceType === 'challenge' ? tr('GOAL')
          : tr('CUSTOM');
        return (
          <Modal visible transparent animationType="fade" onRequestClose={() => setIntentDetailId(null)}>
            <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 24 }}>
              <View style={{ backgroundColor: theme.surface, borderRadius: 18, padding: 22, borderWidth: 1, borderColor: theme.border }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                  <Text style={{ color: theme.textSub, fontSize: 9, fontWeight: '900', letterSpacing: 1.5 }}>{sourceLabel}</Text>
                  {item.completed && (
                    <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: hexToRgba(theme.textMain, 0.1) }}>
                      <Text style={{ color: theme.textSub, fontSize: 9, fontWeight: '900', letterSpacing: 0.5 }}>{tr('DONE')}</Text>
                    </View>
                  )}
                  {item.pushCount > 0 && !item.completed && (
                    <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: hexToRgba('#F59E0B', 0.12) }}>
                      <Text style={{ color: '#F59E0B', fontSize: 9, fontWeight: '900', letterSpacing: 0.5 }}>↑{num(item.pushCount)}</Text>
                    </View>
                  )}
                </View>
                <Text style={[{ color: theme.textMain, fontSize: 16, fontWeight: '700', lineHeight: 22, marginBottom: 18 }, rtlTextStyle(item.label)]}>
                  {item.label}
                </Text>
                {/* Goal-linked intents: edit how much checking this off advances the
                    goal. Writes the linked challenge's per-challenge intentIncrement
                    (0 = off) — same value as the challenge's edit sheet. */}
                {item.sourceType === 'challenge' && (() => {
                  const ch = challenges.find(c => c.id === item.sourceId);
                  if (!ch) return null;
                  const inc = ch.intentIncrement ?? 1;
                  const setInc = (v: number) => setChallenges(challenges.map(c => c.id === ch.id ? { ...c, intentIncrement: Math.max(0, v) } : c));
                  const stepBtn = { width: 32, height: 32, borderRadius: 8, borderWidth: 1, borderColor: theme.border, alignItems: 'center' as const, justifyContent: 'center' as const };
                  return (
                    <View style={{ marginBottom: 18, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: theme.border }}>
                      <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.4, marginBottom: 10 }}>{tr('ADVANCES THIS GOAL BY')}</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                        <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', flex: 1 }}>{tr('when you check it off')}</Text>
                        {inc === 0 ? (
                          <TouchableOpacity onPress={() => setInc(1)} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: theme.border }}>
                            <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '800' }}>{tr('Off')}</Text>
                          </TouchableOpacity>
                        ) : (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                            <TouchableOpacity onPress={() => setInc(inc - 1)} style={stepBtn}><Feather name="minus" size={16} color={theme.textMain} /></TouchableOpacity>
                            <Text style={{ color: theme.textMain, fontSize: 15, fontWeight: '900', minWidth: 34, textAlign: 'center' }}>+{num(inc)}</Text>
                            <TouchableOpacity onPress={() => setInc(inc + 1)} style={stepBtn}><Feather name="plus" size={16} color={theme.textMain} /></TouchableOpacity>
                          </View>
                        )}
                      </View>
                    </View>
                  );
                })()}
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity
                    onPress={() => setIntentDetailId(null)}
                    style={{ flex: 1, paddingVertical: 12, borderRadius: 10, borderWidth: 1, borderColor: theme.border, alignItems: 'center' }}
                  >
                    <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '900' }}>{tr('Cancel')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setIntentEditId(item.id);
                      setIntentEditDraft(item.label);
                      setIntentDetailId(null);
                    }}
                    style={{ flex: 1, paddingVertical: 12, borderRadius: 10, borderWidth: 1, borderColor: theme.border, alignItems: 'center' }}
                  >
                    <Text style={{ color: theme.textMain, fontSize: 12, fontWeight: '900' }}>{tr('Edit')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      const id = item.id;
                      setIntentDetailId(null);
                      // Defer the confirm so the detail sheet's dismiss animation
                      // doesn't race with the new modal.
                      setTimeout(() => requestDrop(id), 50);
                    }}
                    style={{ flex: 1, paddingVertical: 12, borderRadius: 10, borderWidth: 1, borderColor: hexToRgba('#F43F5E', 0.4), alignItems: 'center' }}
                  >
                    <Text style={{ color: '#F43F5E', fontSize: 12, fontWeight: '900' }}>{tr('Delete')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Modal>
        );
      })()}

      {/* ── INTENT EDIT MODAL ── label-only edit launched from the detail sheet.
          Source link is preserved (only the label changes). */}
      {intentEditId && (
        <Modal visible transparent animationType="slide" onRequestClose={() => setIntentEditId(null)}>
          <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' }}>
            <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={() => setIntentEditId(null)} />
            <Animated.View style={[{ backgroundColor: theme.surface, borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingTop: 16, paddingBottom: Math.max(insetsBottom, 12) + 16, paddingHorizontal: 24 }, sheetBottomPadStyle]}>
              <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: theme.border, alignSelf: 'center', marginBottom: 18 }} />
              <Text style={{ color: theme.textMain, fontSize: 22, fontWeight: '900', letterSpacing: -0.5, marginBottom: 4 }}>{tr('Edit intent.')}</Text>
              <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', marginBottom: 18 }}>
                {tr('Keep it short and directive.')}
              </Text>
              {/* Input + overlay counter — counter floats over the input's
                  bottom-right so the keyboard can't hide it. maxHeight caps
                  growth so the input scrolls internally instead of pushing the
                  buttons under the keyboard. */}
              <View style={{ position: 'relative', marginBottom: 14 }}>
                <TextInput
                  value={intentEditDraft}
                  onChangeText={setIntentEditDraft}
                  placeholder={tr("What's the intent?")}
                  placeholderTextColor={theme.textSub}
                  multiline
                  autoFocus
                  maxLength={INTENT_LABEL_MAX}
                  style={[{
                    backgroundColor: isDarkMode ? '#111' : theme.bg,
                    color: theme.textMain, padding: 14, paddingRight: 50, borderRadius: 12,
                    minHeight: 92, maxHeight: 160, fontSize: 15, fontWeight: '500', lineHeight: 21,
                    textAlignVertical: 'top', borderWidth: 1, borderColor: theme.border,
                  }, persianSafeInputStyle, rtlInputStyle(intentEditDraft)]}
                />
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute', bottom: 6, right: 6,
                    paddingHorizontal: 6, paddingVertical: 2,
                    borderRadius: 6,
                    backgroundColor: hexToRgba(theme.surface, 0.92),
                  }}
                >
                  <Text style={{
                    color: INTENT_LABEL_MAX - intentEditDraft.length <= 20 ? '#F43F5E' : theme.textSub,
                    fontSize: 10, fontWeight: '800',
                  }}>
                    {num(INTENT_LABEL_MAX - intentEditDraft.length)}
                  </Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <TouchableOpacity
                  onPress={() => { setIntentEditId(null); setIntentEditDraft(''); }}
                  style={{ flex: 1, paddingVertical: 14, borderRadius: 12, borderWidth: 1, borderColor: theme.border, alignItems: 'center' }}
                >
                  <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '800' }}>{tr('Cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  disabled={!intentEditDraft.trim()}
                  onPress={() => {
                    const text = intentEditDraft.trim();
                    if (!text || !intentEditId) return;
                    updateIntentLabel(intentEditId, text);
                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                    setIntentEditId(null);
                    setIntentEditDraft('');
                  }}
                  style={{ flex: 2, paddingVertical: 14, borderRadius: 12, backgroundColor: theme.textMain, alignItems: 'center', opacity: intentEditDraft.trim() ? 1 : 0.4 }}
                >
                  <Text style={{ color: theme.bg, fontSize: 13, fontWeight: '900', letterSpacing: 0.3 }}>{tr('Save')}</Text>
                </TouchableOpacity>
              </View>
            </Animated.View>
          </KeyboardAvoidingView>
        </Modal>
      )}

      {/* ── INTENT RETHINK PROMPT ── fires after the 3rd consecutive push. Three
          days running deferred — the moment to ask whether the answer is still
          "tomorrow." */}
      {intentRethink && (() => {
        const item = intents.find(i => i.id === intentRethink);
        if (!item) return null;
        return (
          <Modal visible transparent animationType="fade" onRequestClose={() => setIntentRethink(null)}>
            <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 24 }}>
              <View style={{ backgroundColor: theme.surface, borderRadius: 18, padding: 22, borderWidth: 1, borderColor: theme.border }}>
                <Text style={{ color: theme.textMain, fontSize: 18, fontWeight: '900', letterSpacing: -0.4, marginBottom: 10 }}>
                  {tr('Three days running.')}
                </Text>
                <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '600', lineHeight: 19, marginBottom: 18 }}>
                  {tr('"{label}" keeps slipping. Sometimes the answer isn\'t tomorrow — drop it, change it, or do it now.', { label: item.label })}
                </Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity
                    onPress={() => {
                      deleteIntent(item.id);
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setIntentRethink(null);
                    }}
                    style={{ flex: 1, paddingVertical: 12, borderRadius: 10, borderWidth: 1, borderColor: hexToRgba('#F43F5E', 0.4), alignItems: 'center' }}
                  >
                    <Text style={{ color: '#F43F5E', fontSize: 12, fontWeight: '900' }}>{tr('Drop')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      // Acknowledged the slip — reset the chronic-deferral counter
                      // so the prompt only re-fires if the chain hits 3 again.
                      resetIntentPushCount(item.id);
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setIntentRethink(null);
                    }}
                    style={{ flex: 1, paddingVertical: 12, borderRadius: 10, borderWidth: 1, borderColor: theme.border, alignItems: 'center' }}
                  >
                    <Text style={{ color: theme.textMain, fontSize: 12, fontWeight: '900' }}>{tr('Keep')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Modal>
        );
      })()}

      {/* ── DROP CONFIRM ── inline equivalent of the Timeline's CustomConfirmModal. */}
      {confirmDrop && (
        <Modal visible transparent animationType="fade" onRequestClose={() => setConfirmDrop(null)}>
          <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 24 }}>
            <View style={{ backgroundColor: theme.surface, borderRadius: 18, padding: 22, borderWidth: 1, borderColor: theme.border }}>
              <Text style={{ color: theme.textMain, fontSize: 18, fontWeight: '900', letterSpacing: -0.4, marginBottom: 10 }}>
                {tr('Drop this intent?')}
              </Text>
              <Text style={[{ color: theme.textSub, fontSize: 13, fontWeight: '600', lineHeight: 19, marginBottom: 18 }, rtlTextStyle(confirmDrop.label)]}>
                {confirmDrop.label.length > 60 ? confirmDrop.label.slice(0, 60) + '…' : confirmDrop.label}
              </Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity
                  onPress={() => setConfirmDrop(null)}
                  style={{ flex: 1, paddingVertical: 12, borderRadius: 10, borderWidth: 1, borderColor: theme.border, alignItems: 'center' }}
                >
                  <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '900' }}>{tr('Cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    deleteIntent(confirmDrop.id);
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setConfirmDrop(null);
                  }}
                  style={{ flex: 1, paddingVertical: 12, borderRadius: 10, borderWidth: 1, borderColor: hexToRgba('#F43F5E', 0.4), alignItems: 'center' }}
                >
                  <Text style={{ color: '#F43F5E', fontSize: 12, fontWeight: '900' }}>{tr('Drop')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      )}
    </>
  );
});
