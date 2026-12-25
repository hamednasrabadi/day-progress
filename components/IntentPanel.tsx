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
 * Today + tomorrow are editable; past days render a read-only mirror — the past
 * is a record. Linked intents still auto-tick when their source (task / habit /
 * challenge) is completed from its own tab, even retroactively.
 *
 * One deliberate deviation from the Timeline original: the drop confirmation is
 * a small inline modal here rather than index.tsx's local `CustomConfirmModal`
 * (which isn't exported). Same "Drop this intent?" copy + behavior.
 */

import React, { useCallback, useMemo, useState } from 'react';
import { Modal, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text, TextInput } from '../lib/typography';
import { KeyboardAvoidingView, useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Feather } from '@expo/vector-icons';
import type { Theme } from '../lib/timelineTheme';
import { hexToRgba } from '../lib/timelineTheme';
import { rtlInputStyle, rtlTextStyle, persianSafeInputStyle, dirIcon } from '../lib/rtl';
import { useAppStore } from '../store/useAppStore';
import { IntentComposer } from './IntentComposer';
import { canTickIntent } from '../lib/intentRules';
import { playSfx } from '../lib/sounds';
import { num, tr } from '../lib/i18n';
import { WEEKDAYS_SHORT } from '../lib/i18n/dates';

// Matches the Timeline original — intent labels stay short and directive.
const INTENT_LABEL_MAX = 200;

// Add N days to a YYYY-MM-DD string, returning YYYY-MM-DD. Used to derive
// "real tomorrow" from today so the editable window is keyed to the actual
// next day, not a selection artifact. Runs on UTC day-numbers (the same trick
// as getFormatDateStr / diffInDays in the habits tab) so a DST-shortened
// local day can never skip or repeat a date.
function addDaysStr(dateStr: string, n: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

// Weekday labels for a YYYY-MM-DD string, used to title the +2 / +3 day chips
// (e.g. "WED") and the add-modal copy (e.g. "Wed"). They follow the UI language, so
// the label is predictable regardless of device locale — the Habits day strip
// renders Gregorian weekday abbreviations the same way. UTC construction for
// the same DST-proofing as addDaysStr above.
function weekdayAbbr(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  return WEEKDAYS_SHORT[new Date(Date.UTC(y, m - 1, d)).getUTCDay()].toUpperCase();
}
function weekdayTitle(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  return WEEKDAYS_SHORT[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

export function IntentPanel({
  theme, isDarkMode, selectedDateStr, todayStr, insetsBottom,
}: {
  theme: Theme;
  isDarkMode: boolean;
  selectedDateStr: string;
  todayStr: string;
  insetsBottom: number;
}) {
  // ── Store (read directly — same pattern as SettingsModal) ──
  const intents               = useAppStore(s => s.intents);
  const challenges            = useAppStore(s => s.challenges);
  const toggleIntent          = useAppStore(s => s.toggleIntent);
  const deleteIntent          = useAppStore(s => s.deleteIntent);
  const pushIntentToTomorrow  = useAppStore(s => s.pushIntentToTomorrow);
  const shipIntentBackToToday = useAppStore(s => s.shipIntentBackToToday);
  const updateIntentLabel     = useAppStore(s => s.updateIntentLabel);
  const resetIntentPushCount  = useAppStore(s => s.resetIntentPushCount);
  const setChallenges         = useAppStore(s => s.setChallenges);

  // ── Local sheet/prompt state (encapsulated so Habits never sees it) ──
  // `intentRethink` holds the id whose 3rd-push rethink prompt is open.
  const [intentRethink, setIntentRethink] = useState<string | null>(null);
  // `intentDetailId` holds the id whose detail sheet is open (cancel/edit/delete).
  const [intentDetailId, setIntentDetailId] = useState<string | null>(null);
  const [intentEditId, setIntentEditId] = useState<string | null>(null);
  const [intentEditDraft, setIntentEditDraft] = useState('');
  // Inline drop confirmation (replaces the Timeline's CustomConfirmModal dep).
  const [confirmDrop, setConfirmDrop] = useState<{ id: string; label: string } | null>(null);

  // Keyboard-aware sheet padding — mirrors index.tsx's sheetBottomPadStyle so
  // the edit sheet rides the keyboard curve instead of jumping.
  const kbAnim = useReanimatedKeyboardAnimation();
  const sheetBottomPadStyle = useAnimatedStyle(() => ({
    paddingBottom: (Math.max(insetsBottom, 16) + 16) * (1 - kbAnim.progress.value),
  }));

  // ── Selected-day classification ──
  // Editable window = TODAY + the next 3 days (4 total). Each zone has its own
  // capabilities:
  //
  //   Zone            Add   Check   Move
  //   2+ days ago      no    no     none            (frozen record)
  //   Yesterday        no    yes    push -> today   (one-day grace)
  //   Today            yes   yes    push -> tomorrow
  //   +1 / +2 / +3     yes   yes    pull <- today
  //
  // Yesterday is checkable (you may have just forgotten to tick it — the same
  // grace the Habits grid gives) and pushable into today, but you can't ADD to
  // it. Push is always a single "+1 day" hop (yesterday->today, today->tomorrow);
  // pull always lands on today. Anything older than yesterday is frozen history.
  const yesterdayDateStr = useMemo(() => addDaysStr(todayStr, -1), [todayStr]);
  const tomorrowDateStr  = useMemo(() => addDaysStr(todayStr, 1), [todayStr]);
  const windowEndStr     = useMemo(() => addDaysStr(todayStr, 3), [todayStr]);

  const isTodaySelected     = selectedDateStr === todayStr;
  const isFutureInWindow    = selectedDateStr > todayStr && selectedDateStr <= windowEndStr;
  const isYesterdaySelected = selectedDateStr === yesterdayDateStr;
  const isOlderPast         = selectedDateStr < yesterdayDateStr;
  // "Active" = the add + check + move days (today and the 3 future days).
  const isActiveDay = isTodaySelected || isFutureInWindow;

  // Intent items pinned to the SELECTED day — same filter + sort for every zone
  // (incomplete first, then completed; oldest-first within each group).
  const selectedDayIntents = useMemo(() => {
    const mine = intents.filter(i => i.date === selectedDateStr);
    return [...mine].sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      return a.createdAt - b.createdAt;
    });
  }, [intents, selectedDateStr]);
  const selectedDayIntentsDoneCount = useMemo(() => selectedDayIntents.filter(i => i.completed).length, [selectedDayIntents]);

  // Header label / empty-state word for the active block.
  const activeDayLabel = isTodaySelected ? tr('TODAY')
    : selectedDateStr === tomorrowDateStr ? tr('TOMORROW')
    : weekdayAbbr(selectedDateStr);
  const activeDayWord = isTodaySelected ? tr('today')
    : selectedDateStr === tomorrowDateStr ? tr('tomorrow')
    : weekdayTitle(selectedDateStr);

  // ── Handlers ──
  // Push wraps the store action with the rethink-prompt check. set() is
  // synchronous in Zustand, so reading back gives the just-pushed value.
  const handlePushIntent = useCallback((id: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    pushIntentToTomorrow(id);
    const updated = useAppStore.getState().intents.find(i => i.id === id);
    if (updated && updated.pushCount >= 3) setIntentRethink(id);
  }, [pushIntentToTomorrow]);

  const requestDrop = useCallback((id: string) => {
    const item = useAppStore.getState().intents.find(i => i.id === id);
    if (!item) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    setConfirmDrop({ id, label: item.label });
  }, []);

  return (
    <>
      {/* ── INTENT (today + next 3 days) ── the calm entry's first question.
           Each row is a checkbox + label + (optional) source-type icon.
           Long-press → detail/drop. Today's un-done items push to tomorrow;
           future items pull back to today; 3rd push fires the rethink prompt. */}
      {isActiveDay && (
        <View style={{
          marginBottom: 18, paddingHorizontal: 14, paddingVertical: 12,
          borderRadius: 14, borderWidth: 1, borderColor: theme.border,
          borderStyle: isTodaySelected ? 'solid' : 'dashed',
          backgroundColor: theme.surface,
        }}>
          <View style={{ marginBottom: 12 }}>
            <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.8 }}>
              {selectedDayIntents.length > 0
                ? tr('{day}  ·  {done}/{total}', { day: activeDayLabel, done: selectedDayIntentsDoneCount, total: selectedDayIntents.length })
                : activeDayLabel}
            </Text>
          </View>
          {/* Inline composer — the always-on add surface (promoted from the Lab
              "Inline composer" study). Pick a category, then type or tap. */}
          <View style={{ marginBottom: selectedDayIntents.length > 0 ? 14 : 0 }}>
            <IntentComposer theme={theme} isDarkMode={isDarkMode} targetDate={selectedDateStr} maxLabelLen={INTENT_LABEL_MAX} />
          </View>
          {selectedDayIntents.length === 0 ? (
            <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '500', fontStyle: 'italic', opacity: 0.7, marginTop: 2 }}>
              {isTodaySelected ? tr('Nothing set yet.') : tr('Nothing set for {activeDayWord} yet.', { activeDayWord })}
            </Text>
          ) : (
            selectedDayIntents.map((it, idx) => {
              const sourceIcon: keyof typeof Feather.glyphMap | null =
                it.sourceType === 'task' ? 'check-square'
                : it.sourceType === 'habit' ? 'target'
                : it.sourceType === 'challenge' ? 'flag'
                : null;
              const isLast = idx === selectedDayIntents.length - 1;
              return (
                <TouchableOpacity
                  key={it.id}
                  activeOpacity={0.7}
                  onLongPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    setIntentDetailId(it.id);
                  }}
                  delayLongPress={400}
                  onPress={() => {
                    // A day ahead can be planned, not ticked. Same buzz as a habit card there.
                    if (!canTickIntent(it, todayStr)) { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error); return; }
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); playSfx('check'); toggleIntent(it.id);
                  }}
                  style={{
                    flexDirection: 'row', alignItems: 'center', gap: 10,
                    paddingVertical: 9,
                    borderBottomWidth: isLast ? 0 : 1,
                    borderBottomColor: theme.border,
                  }}
                >
                  {/* Checkbox — square so it visually contrasts the round dots used elsewhere */}
                  <View style={{
                    width: 18, height: 18, borderRadius: 5,
                    borderWidth: 1.5, borderColor: it.completed ? theme.textMain : theme.border,
                    backgroundColor: it.completed ? theme.textMain : 'transparent',
                    alignItems: 'center', justifyContent: 'center',
                  }}>
                    {it.completed && <Feather name="check" size={11} color={theme.bg} />}
                  </View>
                  {/* Label — strikethrough + dimmed once done. */}
                  <Text
                    numberOfLines={2}
                    style={[{
                      flex: 1, color: it.completed ? theme.textSub : theme.textMain,
                      fontSize: 13.5, fontWeight: '600', lineHeight: 18,
                      textDecorationLine: it.completed ? 'line-through' : 'none',
                      opacity: it.completed ? 0.55 : 1,
                    }, rtlTextStyle(it.label)]}
                  >
                    {it.label}
                  </Text>
                  {/* Carried-over chip — only when this item has been pushed at least once. */}
                  {it.pushCount > 0 && !it.completed && (
                    <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: hexToRgba('#F59E0B', 0.12) }}>
                      <Text style={{ color: '#F59E0B', fontSize: 9, fontWeight: '900', letterSpacing: 0.5 }}>
                        ↑{num(it.pushCount)}
                      </Text>
                    </View>
                  )}
                  {/* Source-type icon — quiet textSub, only when linked. */}
                  {sourceIcon && (
                    <Feather name={sourceIcon} size={11} color={theme.textSub} style={{ opacity: 0.65 }} />
                  )}
                  {/* Push / pull — icon-only (the day context is in the header).
                      Today's un-done items: arrow-right pushes to tomorrow.
                      Future un-done items: arrow-left pulls back to today (the
                      store rewinds one push when an item is pulled forward). */}
                  {!it.completed && it.date === todayStr && (
                    <TouchableOpacity
                      onPress={(e) => { e.stopPropagation?.(); handlePushIntent(it.id); }}
                      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                      style={{ paddingHorizontal: 4, paddingVertical: 2 }}
                    >
                      <Feather name={dirIcon('arrow-right')} size={15} color={theme.textSub} style={{ opacity: 0.75 }} />
                    </TouchableOpacity>
                  )}
                  {!it.completed && isFutureInWindow && (
                    <TouchableOpacity
                      onPress={(e) => { e.stopPropagation?.(); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); shipIntentBackToToday(it.id); }}
                      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                      style={{ paddingHorizontal: 4, paddingVertical: 2 }}
                    >
                      <Feather name={dirIcon('arrow-left')} size={15} color={theme.textSub} style={{ opacity: 0.75 }} />
                    </TouchableOpacity>
                  )}
                </TouchableOpacity>
              );
            })
          )}
        </View>
      )}

      {/* ── YESTERDAY (grace) ── one-day window to tick a forgotten intent or
           push an unfinished one into today. Check-off + push only — no add, no
           edit. Mirrors the back-fill grace the Habits grid gives yesterday. */}
      {isYesterdaySelected && selectedDayIntents.length > 0 && (
        <View style={{
          marginBottom: 18, paddingHorizontal: 14, paddingVertical: 12,
          borderRadius: 14, borderWidth: 1, borderColor: theme.border,
          backgroundColor: theme.surface,
        }}>
          <View style={{ marginBottom: 10 }}>
            <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.8 }}>
              {tr('YESTERDAY  ·  {done}/{total}', { done: selectedDayIntentsDoneCount, total: selectedDayIntents.length })}
            </Text>
          </View>
          {selectedDayIntents.map((it, idx) => {
            const sourceIcon: keyof typeof Feather.glyphMap | null =
              it.sourceType === 'task' ? 'check-square'
              : it.sourceType === 'habit' ? 'target'
              : it.sourceType === 'challenge' ? 'flag'
              : null;
            const isLast = idx === selectedDayIntents.length - 1;
            return (
              <TouchableOpacity
                key={it.id}
                activeOpacity={0.7}
                onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); playSfx('check'); toggleIntent(it.id); }}
                style={{
                  flexDirection: 'row', alignItems: 'center', gap: 10,
                  paddingVertical: 9,
                  borderBottomWidth: isLast ? 0 : 1,
                  borderBottomColor: theme.border,
                }}
              >
                {/* Checkbox — tappable: yesterday's grace lets you tick a day you
                    forgot to close, same as the Habits grid. */}
                <View style={{
                  width: 18, height: 18, borderRadius: 5,
                  borderWidth: 1.5, borderColor: it.completed ? theme.textMain : theme.border,
                  backgroundColor: it.completed ? theme.textMain : 'transparent',
                  alignItems: 'center', justifyContent: 'center',
                }}>
                  {it.completed && <Feather name="check" size={11} color={theme.bg} />}
                </View>
                <Text
                  numberOfLines={2}
                  style={[{
                    flex: 1, color: it.completed ? theme.textSub : theme.textMain,
                    fontSize: 13.5, fontWeight: '600', lineHeight: 18,
                    textDecorationLine: it.completed ? 'line-through' : 'none',
                    opacity: it.completed ? 0.55 : 1,
                  }, rtlTextStyle(it.label)]}
                >
                  {it.label}
                </Text>
                {it.pushCount > 0 && !it.completed && (
                  <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: hexToRgba('#F59E0B', 0.12) }}>
                    <Text style={{ color: '#F59E0B', fontSize: 9, fontWeight: '900', letterSpacing: 0.5 }}>↑{num(it.pushCount)}</Text>
                  </View>
                )}
                {sourceIcon && (
                  <Feather name={sourceIcon} size={11} color={theme.textSub} style={{ opacity: 0.65 }} />
                )}
                {/* Push yesterday's unfinished intent into today (a single +1-day
                    hop). No check-off-after-the-fact for the date itself — the
                    discipline rule — but you can still carry the work forward. */}
                {!it.completed && (
                  <TouchableOpacity
                    onPress={(e) => { e.stopPropagation?.(); handlePushIntent(it.id); }}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                    style={{ paddingHorizontal: 4, paddingVertical: 2 }}
                  >
                    <Feather name={dirIcon('arrow-right')} size={15} color={theme.textSub} style={{ opacity: 0.75 }} />
                  </TouchableOpacity>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {/* ── PAST INTENTS (read-only) ── 2+ days ago: mirror what was intended.
           Visible only — no toggle, no push, no edit, no delete. The past is a
           record. Linked intents can still be retroactively ticked by completing
           the underlying source from its own tab. */}
      {isOlderPast && selectedDayIntents.length > 0 && (
        <View style={{
          marginBottom: 18, paddingHorizontal: 14, paddingVertical: 12,
          borderRadius: 14, borderWidth: 1, borderColor: theme.border,
          borderStyle: 'dashed', backgroundColor: theme.surface,
          opacity: 0.85,
        }}>
          <View style={{ marginBottom: 10 }}>
            <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.8 }}>
              {tr('WAS INTENDED  ·  {done}/{total}', { done: selectedDayIntentsDoneCount, total: selectedDayIntents.length })}
            </Text>
          </View>
          {selectedDayIntents.map((it, idx) => {
            const sourceIcon: keyof typeof Feather.glyphMap | null =
              it.sourceType === 'task' ? 'check-square'
              : it.sourceType === 'habit' ? 'target'
              : it.sourceType === 'challenge' ? 'flag'
              : null;
            const isLast = idx === selectedDayIntents.length - 1;
            return (
              <View
                key={it.id}
                style={{
                  flexDirection: 'row', alignItems: 'center', gap: 10,
                  paddingVertical: 9,
                  borderBottomWidth: isLast ? 0 : 1,
                  borderBottomColor: theme.border,
                }}
              >
                {/* Static checkbox visual — same shape as today's, no tap target.
                    2+ days old is a frozen record: no toggle, no push. */}
                <View style={{
                  width: 18, height: 18, borderRadius: 5,
                  borderWidth: 1.5, borderColor: it.completed ? theme.textMain : theme.border,
                  backgroundColor: it.completed ? theme.textMain : 'transparent',
                  alignItems: 'center', justifyContent: 'center',
                  opacity: 0.85,
                }}>
                  {it.completed && <Feather name="check" size={11} color={theme.bg} />}
                </View>
                <Text
                  numberOfLines={2}
                  style={[{
                    flex: 1, color: it.completed ? theme.textSub : theme.textMain,
                    fontSize: 13.5, fontWeight: '600', lineHeight: 18,
                    textDecorationLine: it.completed ? 'line-through' : 'none',
                    opacity: it.completed ? 0.55 : 0.85,
                  }, rtlTextStyle(it.label)]}
                >
                  {it.label}
                </Text>
                {sourceIcon && (
                  <Feather name={sourceIcon} size={11} color={theme.textSub} style={{ opacity: 0.5 }} />
                )}
              </View>
            );
          })}
        </View>
      )}

      {/* Add now happens inline via <IntentComposer> at the top of the active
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
}
