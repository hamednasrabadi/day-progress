/**
 * The page of one habit: its strength, streak and last month, what it is linked to and what was
 * noted. It opens out of its card. The habit is read live, so an edit or a tick shows here at once.
 */
import React from 'react';
import { Pressable, StyleSheet, TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { SafeAreaView } from 'react-native-safe-area-context';
import { addDays, diffInDays, getFormatDateStr } from '../../lib/days';
import { scheduleText } from '../../lib/habitText';
import { MAX_EXTRA, calculateStreak, calculateStrength } from '../../lib/habitScore';
import { IS_RTL, num, percentText, ratio, tr } from '../../lib/i18n';
import { fullDay } from '../../lib/i18n/dates';
import { completionsOn } from '../../lib/pactRules';
import { dirIcon, textAlignFor } from '../../lib/rtl';
import { LEAVE } from '../../lib/springs';
import { hexToRgba, strengthColor, type Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import { putHabitAway } from '../../lib/undo';
import { FEATURE_IDS, useIsUnlocked } from '../../lib/unlocks';
import { useAppStore, type Habit } from '../../store/useAppStore';
import { Expand, PagePart, PageScroll, Travels, type ExpandHandle, type Place } from '../motion/Expand';
import { CARD_SPOTS, HabitCard } from './HabitCard';
import { ChainSection } from './HabitChainSheet';

/** A habit card as it stood when it was tapped: its own props, `currentStatus` among them. */
export type CardFace = { currentStatus: string };
const nothing = () => {};

export function HabitDetail({ habit, from, page, today, theme, onClosed, onEdit, onRetire, onRemove, onNote, onDeleteNote }: {
  habit: Habit;
  /** The card the page opened from, and goes back into. */
  from: { place: Place; face: CardFace } | null;
  page: React.RefObject<ExpandHandle | null>;
  today: string;
  theme: Theme;
  onClosed: () => void;
  onEdit: (habit: Habit) => void;
  onRetire: (habit: Habit) => void;
  onRemove: (habit: Habit) => void;
  onNote: (habitId: string, day: string) => void;
  onDeleteNote: (habitId: string, day: string) => void;
}) {
  // Deleted, it stands here as it was until the page is gone.
  const dh = useAppStore(s => s.habits.find(h => h.id === habit.id)) ?? habit;
  const challenges = useAppStore(s => s.challenges);
  const calendarType = useAppStore(s => s.calendarType);
  const strengthScoreUnlocked = useIsUnlocked(FEATURE_IDS.STRENGTH_SCORE);

  const { score: dhStrength, extra: dhExtra } = calculateStrength(dh, today);
  const dhStreak = calculateStreak(dh, today);
  const dhDaysActive = diffInDays(getFormatDateStr(new Date(dh.createdAt)), today);
  const dhTotalCompletions = dh.history.length;
  const dhNotes = Object.entries(dh.completionNotes || {}).sort(([a], [b]) => b.localeCompare(a));
  const lastDays = Array.from({ length: 30 }, (_, i) => {
    const day = addDays(today, i - 29);
    return { day, done: completionsOn(dh, day) >= dh.targetCount, rest: dh.restDays?.includes(day), skipped: dh.skippedDays?.includes(day) };
  });
  // Active challenges this habit feeds: by `links`, or by the older flat list where that is still there.
  const linkedChallenges = challenges.filter(c => (c.links?.some(l => l.habitId === dh.id) || c.linkedHabitIds?.includes(dh.id)) && c.deadState === 'active');

  const cardHeight = from?.place.height ?? 0;
  const detailLabel = { fontSize: 11, lineHeight: 16, fontWeight: '600' as const, color: theme.textSub };

  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 50 }]}>
      <Expand
        ref={page} from={from?.place ?? null} ground={theme.bg} onClosed={onClosed}
        face={from && <HabitCard untitled {...from.face} habit={dh} theme={theme} onAction={nothing} onOpen={nothing} onLocked={nothing} onArchive={nothing} />}
      >
        <SafeAreaView style={{ flex: 1 }} edges={['top']}>
          {/* Header */}
          <PagePart style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: theme.border }}>
            <TouchableOpacity onPress={() => page.current?.close()} hitSlop={15} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Feather name={dirIcon('chevron-left')} size={20} color={theme.textMain} />
              <Text style={{ color: theme.textSub, fontSize: 14, fontWeight: '600' }}>{tr('Habits')}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => onEdit(dh)} style={{ backgroundColor: theme.surface, paddingHorizontal: 15, paddingVertical: 6, borderRadius: 100, borderWidth: 1, borderColor: theme.border }}>
              <Text style={{ color: theme.textMain, fontWeight: '600', fontSize: 13 }}>{tr('Edit')}</Text>
            </TouchableOpacity>
          </PagePart>

          <PageScroll contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 32 }}>
            {/* Title + icon: the two parts the card has too, so they travel from their places in it. */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 }}>
              <Travels rtl={IS_RTL} spot={{ start: CARD_SPOTS.icon.start, middle: cardHeight / 2 }} size={CARD_SPOTS.icon.size / 44} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: hexToRgba(dh.color, 0.15), justifyContent: 'center', alignItems: 'center' }}>
                <Feather name={dh.icon} size={19} color={dh.color} />
              </Travels>
              <View style={{ flex: 1 }}>
                <Travels rtl={IS_RTL} spot={{ start: CARD_SPOTS.title.start, middle: CARD_SPOTS.title.top + 11 }} size={CARD_SPOTS.title.fontSize / 21} seen={from?.face.currentStatus === 'pending' ? 1 : 0.35}>
                  <Text style={{ color: theme.textMain, fontSize: 21, lineHeight: 29, fontWeight: '800' }}>{dh.title}</Text>
                </Travels>
                <PagePart><Text style={{ color: theme.textSub, fontSize: 12, lineHeight: 18, fontWeight: '500' }}>{tr('{targetCount} {unit} • {timeBlock} • {dhDaysActive}d active', { targetCount: dh.targetCount, unit: dh.unit, timeBlock: tr(dh.timeBlock), dhDaysActive })}</Text></PagePart>
              </View>
            </View>

            <PagePart>

            {/* Description — the "why", shown only when set */}
            {dh.description ? (
              <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: '400', lineHeight: 21, marginBottom: 14, opacity: 0.85 }}>{dh.description}</Text>
            ) : null}

            {/* Strength, streak and total: one card, three columns. */}
            <View style={{ flexDirection: 'row', backgroundColor: theme.surface, borderRadius: 14, paddingVertical: 11, borderWidth: 1, borderColor: theme.border, marginBottom: 14 }}>
              {([
                [tr('Strength'), percentText(dhStrength), strengthColor(dhStrength, theme, dh.color)],
                [tr('Streak'), num(dhStreak), dhStreak > 0 ? '#FF8C00' : theme.textSub],
                [tr('Total'), num(dhTotalCompletions), theme.textMain],
              ] as const).map(([label, value, color], i) => (
                <View key={label} style={{ flex: 1, alignItems: 'center', paddingHorizontal: 6, borderLeftWidth: i ? 1 : 0, borderLeftColor: theme.border }}>
                  <Text numberOfLines={1} style={{ fontSize: 22, lineHeight: 30, fontWeight: '800', color }}>{value}</Text>
                  <Text numberOfLines={1} style={{ fontSize: 11, lineHeight: 16, fontWeight: '500', color: theme.textSub }}>{label}</Text>
                </View>
              ))}
            </View>

            {/* A full score has nowhere to go: say what doing it still brings. */}
            {strengthScoreUnlocked && dhStrength === 100 && dh.status === 'active' && (
              <View style={{ marginTop: -4, marginBottom: 14 }}>
                <View style={{ height: 3, borderRadius: 2, backgroundColor: theme.border, overflow: 'hidden', marginBottom: 6 }}>
                  <View style={{ width: `${(dhExtra / MAX_EXTRA) * 100}%`, height: '100%', backgroundColor: dh.color }} />
                </View>
                <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '500', lineHeight: 18 }}>
                  {dhExtra >= MAX_EXTRA ? tr('It counts twice in your total. Going on keeps it there.') : tr('At 100, every completion makes this habit count for more in your total, up to twice.')}
                </Text>
              </View>
            )}

            {/* 30-day strip — larger version */}
            <View style={{ marginBottom: 14 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 7 }}>
                <Text style={detailLabel}>{tr('Last 30 days')}</Text>
                <Text style={{ fontSize: 10, fontWeight: '500', color: theme.textSub }}>{tr('Today')}</Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 3, flexWrap: 'nowrap' }}>
                {lastDays.map(({ day, done, rest, skipped }) => (
                    <View key={day} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: done ? dh.color : rest ? theme.freeze + '60' : skipped ? theme.danger + '60' : theme.border }} />
                  ))}
              </View>
            </View>

            {/* Schedule info */}
            <View style={{ backgroundColor: theme.surface, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, borderWidth: 1, borderColor: theme.border, marginBottom: 10 }}>
              <Text style={[detailLabel, { marginBottom: 3 }]}>{tr('Schedule')}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 12 }}>
                <Text style={{ flexShrink: 1, color: theme.textMain, fontSize: 14, lineHeight: 21, fontWeight: '600' }}>
                  {scheduleText(dh, dh.scheduleType === 'interval')}
                </Text>
                {dh.hasReminder && <Text style={{ color: theme.textSub, fontSize: 12, lineHeight: 18, fontWeight: '500' }}>{tr(dh.reminderAlarm ? 'Alarm at {reminderTime}' : 'Reminder at {reminderTime}', { reminderTime: num(dh.reminderTime) })}</Text>}
              </View>
            </View>

            <ChainSection habit={dh} theme={theme} />

            {/* Linked challenges — cross-tab reference */}
            {linkedChallenges.length > 0 && (
              <View style={{ marginTop: 6, marginBottom: 14 }}>
                <Text style={[detailLabel, { marginBottom: 7 }]}>{tr('Powers')}</Text>
                {linkedChallenges.map(c => (
                  <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: theme.surface, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1, borderColor: theme.border, borderLeftWidth: 3, borderLeftColor: c.color, marginBottom: 6 }}>
                  <Feather name="award" size={16} color={c.color} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: theme.textMain, fontSize: 13, fontWeight: '600' }} numberOfLines={1}>{c.title}</Text>
                    <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '600', marginTop: 2 }}>{ratio(c.current, c.target)} {c.unit}</Text>
                  </View>
                  <View style={{ width: 60, height: 3, backgroundColor: theme.border, borderRadius: 2, overflow: 'hidden' }}>
                    <View style={{ width: `${Math.min(100, (c.current / c.target) * 100)}%`, height: '100%', backgroundColor: c.color }} />
                  </View>
                </View>
                ))}
              </View>
            )}

            {/* Completion notes */}
            {dhNotes.length > 0 && (
              <View style={{ marginTop: 6, marginBottom: 14 }}>
                <Text style={[detailLabel, { marginBottom: 7 }]}>{tr('Notes')}</Text>
                {dhNotes.slice(0, 10).map(([date, note]) => {
                  const noteIsRtl = /[\u0600-\u06FF]/.test(note);
                  const daysSince = diffInDays(date, today);
                  const isEditable = daysSince <= 3;
                  return (
                    <Pressable
                      key={date}
                      onPress={() => {
                        if (!isEditable) { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error); return; }
                        page.current?.leave();
                        setTimeout(() => onNote(dh.id, date), LEAVE + 40);
                      }}
                      onLongPress={() => {
                        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                        onDeleteNote(dh.id, date);
                      }}
                      delayLongPress={1500}
                      style={{ backgroundColor: theme.surface, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1, borderColor: theme.border, marginBottom: 8, opacity: isEditable ? 1 : 0.75 }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                        <Text style={{ fontSize: 11, fontWeight: '500', color: theme.textSub }}>{fullDay(date, calendarType)}</Text>
                        {!isEditable && <Feather name="lock" size={9} color={theme.textSub} style={{ opacity: 0.5 }} />}
                      </View>
                      <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: '400', lineHeight: 21, textAlign: textAlignFor(noteIsRtl), writingDirection: noteIsRtl ? 'rtl' : 'ltr' }}>{note}</Text>
                    </Pressable>
                  );
                })}
                <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '400', marginTop: 2 }}>{tr('Tap within 3 days to edit. Hold to delete.')}</Text>
              </View>
            )}
            </PagePart>
          </PageScroll>

          {/* Bottom bar — sits on the scene's bottom; tab layout already handles home indicator */}
          <PagePart style={{ borderTopWidth: 1, borderTopColor: theme.border, paddingHorizontal: 20, paddingVertical: 10, flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', backgroundColor: theme.bg }}>
            {/* Archive = long-pause: set it aside, comes back later. */}
            <TouchableOpacity onPress={() => { putHabitAway(dh.id); page.current?.leave(); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning); }} hitSlop={15} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Feather name="archive" size={16} color={theme.textSub} />
              <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '600' }}>{tr('Archive')}</Text>
            </TouchableOpacity>
            {dh.history.length === 0 ? (
              // No track record yet → a clean Remove is allowed (mistake scrub).
              <TouchableOpacity onPress={() => onRemove(dh)} hitSlop={15} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Feather name="trash-2" size={16} color={theme.danger} />
                <Text style={{ color: theme.danger, fontSize: 13, fontWeight: '600' }}>{tr('Remove')}</Text>
              </TouchableOpacity>
            ) : (
              // Has history → honor it: Retire keeps the trophy + frozen score.
              <TouchableOpacity onPress={() => onRetire(dh)} hitSlop={15} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Feather name="award" size={16} color={theme.textMain} />
                <Text style={{ color: theme.textMain, fontSize: 13, fontWeight: '600' }}>{tr('Retire')}</Text>
              </TouchableOpacity>
            )}
          </PagePart>
        </SafeAreaView>
      </Expand>
    </View>
  );
}
