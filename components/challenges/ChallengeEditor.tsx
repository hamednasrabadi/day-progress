/**
 * The form of a challenge, to make one or to change it. It owns what is typed: the lists behind it rest
 * meanwhile. Mount it with a new `key` for every opening.
 */
import React, { useMemo, useState } from 'react';
import { LayoutAnimation, Pressable, ScrollView, StyleSheet, Switch, TouchableOpacity, View } from 'react-native';
import { ScrollView as GHScrollView } from 'react-native-gesture-handler';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import Reanimated, { FadeIn } from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { settleChallenge } from '../../lib/challengeState';
import { dayToDate, getFormatDateStr } from '../../lib/days';
import { DOT, IS_RTL, num, ratio, toLatinDigits, tr } from '../../lib/i18n';
import { CHALLENGE_DEFAULT, CHALLENGE_PALETTE } from '../../lib/palette';
import { dirIcon, inputAlignFor, inputIsRtl, isRtl, rowFor, textAlignFor } from '../../lib/rtl';
import type { Theme } from '../../lib/timelineTheme';
import { Text, TextInput } from '../../lib/typography';
import { FEATURE_IDS, useIsNew, useIsUnlocked } from '../../lib/unlocks';
import { inferChallengeCadence, useAppStore, type CalendarSystem, type Challenge, type Milestone, type Note } from '../../store/useAppStore';
import { CalendarPicker } from '../CalendarPicker';
import { ColorPicker } from '../ColorPicker';
import { GlidePills } from '../motion/GlidePills';
import { Sheet, useTallSheetTop } from '../motion/Sheet';
import { ChallengeCard } from './ChallengeCard';
import { saveChallenges } from './saveChallenges';
import { L1_COLOR, dateOf, rosterDeadline } from './text';

// Expanded icon set — picked to span the kinds of challenges users
// actually create (movement, reading, writing, focus, social, sleep,
// money, exploration). Rendered in a horizontal scroll using the
// gesture-handler-aware ScrollView so the side-swipe doesn't fight
// the bottom-sheet's vertical pan handler.
const ICONS: (keyof typeof Feather.glyphMap)[] = [
  'activity', 'navigation-2', 'zap', 'target',
  'crosshair', 'shield', 'book-open', 'edit-3',
  'pen-tool', 'feather', 'code', 'headphones',
  'heart', 'users', 'map', 'compass',
  'moon', 'sunrise',
];

const DEADLINE_QUICK_PICKS: { label: string; days: number }[] = [
  { label: tr('1 week'),   days: 7 },
  { label: tr('2 weeks'),  days: 14 },
  { label: tr('30 days'),  days: 30 },
  { label: tr('60 days'),  days: 60 },
  { label: tr('90 days'),  days: 90 },
];
/** The last moment of a day: it is the last day, not the moment the deadline fires. */
const endOf = (day: string) => dayToDate(day).setHours(23, 59, 59, 999);
/** The last minute of the day `days` from now. */
const endOfDayIn = (days: number) => { const d = new Date(); d.setHours(23, 59, 0, 0); d.setDate(d.getDate() + days); return d.getTime(); };
const HALF_DAY = 86400000 / 2;
/** Compared by day, so a quick pick stays selected even after a tweak on top of it. */
const quickPickOf = (ts: number) => DEADLINE_QUICK_PICKS.find(({ days }) => Math.abs(ts - endOfDayIn(days)) < HALF_DAY);
const nothing = () => {};

/** Its dated notes. One from before those existed has a single text, which becomes the first of them. */
const notesOf = (c: Challenge) => (c.noteEntries?.length ? c.noteEntries
  : c.note?.trim() ? [{ id: 'legacy_' + c.id, text: c.note.trim(), createdAt: c.createdAt }] : []);

export function ChallengeEditor({ visible, challenge, theme, calSystem, bottom, onClose, onPresets, onLinkHabits, onTrash, onMade }: {
  visible: boolean;
  /** Undefined makes a new one. */
  challenge?: Challenge;
  theme: Theme; calSystem: CalendarSystem; bottom: number;
  onClose: () => void;
  /** To the catalogue, one step away when making a new one. */
  onPresets: () => void;
  onLinkHabits: (c: Challenge) => void;
  onTrash: (c: Challenge) => void;
  /** A new one was made; `count` is how many there are with it. */
  onMade: (count: number) => void;
}) {
  // The keyboard is measured against the window, the form against its sheet.
  const editorTop = useTallSheetTop();
  const markDotSeen = useAppStore(s => s.markDotSeen);
  const milestonesUnlocked = useIsUnlocked(FEATURE_IDS.MILESTONES);
  const linkedHabitsUnlocked = useIsUnlocked(FEATURE_IDS.LINKED_HABITS);
  const linkedHabitsIsNew = useIsNew(FEATURE_IDS.LINKED_HABITS);
  const capsuleLockUnlocked = useIsUnlocked(FEATURE_IDS.CAPSULE_LOCK);

  const [title, setTitle] = useState(challenge?.title ?? '');
  const [targetV, setTargetV] = useState(challenge ? challenge.target.toString() : '');
  const [unit, setUnit] = useState(challenge?.unit ?? '');
  const [description, setDescription] = useState(challenge?.description || '');
  const [reward, setReward] = useState(challenge?.reward || '');
  const [punishment, setPunishment] = useState(challenge?.punishment || '');
  const [milestones, setMilestones] = useState<Milestone[]>(challenge?.milestones || []);
  const [newMs, setNewMs] = useState('');
  const [color, setColor] = useState(challenge?.color ?? CHALLENGE_DEFAULT);
  const [icon, setIcon] = useState<keyof typeof Feather.glyphMap>(challenge?.icon ?? 'target');
  const [deadlineTs, setDeadlineTs] = useState(challenge?.deadlineTs);
  const [calOpen, setCalOpen] = useState(false);
  // The rest of the form (description, stakes, milestones, colour and icon) is folded away when creating.
  const [moreOpen, setMoreOpen] = useState(!!challenge);
  // A note sealed until this challenge is achieved. Set once: one that was sealed before is not shown here again.
  const [capsuleEnabled, setCapsuleEnabled] = useState(false);
  const [capsuleMessage, setCapsuleMessage] = useState('');

  // What the sheet is making, drawn as the card it will be.
  const [madeAt] = useState(Date.now);
  const preview = useMemo(() => ({
    id: 'preview', title: title.trim() || tr('Name your challenge'), icon, color, current: 0, target: Math.max(1, parseInt(targetV, 10) || 1), unit: unit.trim() || tr('Units'),
    deadlineTs, createdAt: madeAt, links: [], ledger: [], logDates: [], deadState: 'active',
  } as Challenge), [title, icon, color, targetV, unit, deadlineTs, madeAt]);
  const previewMeta = useMemo(() => {
    const n = parseInt(targetV, 10) || 0;
    return `${n ? ratio(0, n) : '?'} ${unit.trim() || tr('Units')}${DOT}${deadlineTs ? rosterDeadline(preview, calSystem) : tr('No deadline')}`;
  }, [targetV, unit, deadlineTs, preview, calSystem]);
  const quickPick = deadlineTs ? quickPickOf(deadlineTs) : undefined;

  const addMs = () => { if (!newMs.trim()) return; Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setMilestones(p => [...p, { id: Date.now().toString(), text: newMs.trim(), completed: false }]); setNewMs(''); };

  /** Seals the letter to the finish line, if there is one to seal, and returns its note. */
  const sealCapsule = (challengeId: string): string | undefined => {
    if (challenge?.linkedCapsuleNoteId) return challenge.linkedCapsuleNoteId;
    if (!capsuleEnabled || !capsuleMessage.trim()) return undefined;
    const { notes, addOrUpdateNote } = useAppStore.getState();
    const id = `cap_${challengeId}`;
    const before = notes.find(n => n.id === id);
    const letter: Note = {
      id, title: tr('Finish line — {title}', { title: title.trim() }), group: 'capsules', content: capsuleMessage.trim(), color,
      createdAt: before?.createdAt ?? Date.now(), isPinned: false, isLocked: false, order: before?.order ?? -Date.now(), status: 'active', isSealed: true,
      // No date — it unlocks on the challenge event, not the calendar.
      unlockOnChallengeId: challengeId,
    };
    addOrUpdateNote(letter);
    return id;
  };

  const canSave = !!(title.trim() && targetV.trim());
  const save = () => {
    if (!canSave) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const id = challenge?.id ?? Date.now().toString();
    const data = {
      title, description, target: parseInt(targetV) || 100, unit: unit || tr('Units'), note: undefined, deadlineTs,
      urgencyStyle: challenge?.urgencyStyle || 'auto', reward, punishment, milestones, color, icon, linkedCapsuleNoteId: sealCapsule(id),
    } as const;
    const all = useAppStore.getState().challenges;
    if (challenge) saveChallenges(all.map(c => (c.id === id ? settleChallenge({ ...c, ...data, noteEntries: notesOf(c) }, Date.now()) : c)));
    else {
      saveChallenges([...all, { id, current: 0, createdAt: Date.now(), links: [], ledger: [], cadence: inferChallengeCadence(data.target, data.unit), deadState: 'active', logDates: [], noteEntries: [], ...data }], true);
      // Monotonic unlock counter — first challenge unlocks MILESTONES.
      useAppStore.getState().incrementTotalChallengesCreated();
      onMade(all.length + 1);
    }
    onClose();
  };

  return (
    <Sheet
      visible={visible} onClose={onClose} theme={theme} tall
      header={
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: theme.border }}>
        <Pressable onPress={onClose} hitSlop={15}>
          <Text style={{ color: theme.textSub, fontSize: 14, fontWeight: '700' }}>{tr('Cancel')}</Text>
        </Pressable>
        {/* The catalogue is one step away, only when making a new one. */}
        {!challenge ? (
          <Pressable onPress={onPresets} hitSlop={15} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: '800' }}>{tr('Presets')}</Text>
            <Feather name={dirIcon('chevron-right')} size={16} color={theme.textMain} />
          </Pressable>
        ) : null}
      </View>
      }
    >
      <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={editorTop} style={{ flex: 1 }}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 20, paddingBottom: 80 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          <TextInput
            style={[styles.inputTitle, { color: theme.textMain, textAlign: inputAlignFor(inputIsRtl(title)), writingDirection: isRtl(title) ? 'rtl' : 'ltr' }]}
            placeholder={tr('Name your challenge')}
            placeholderTextColor={theme.isDark ? theme.textSub : theme.border}
            value={title}
            onChangeText={setTitle}
          />

          {/* The card it will be, as it is typed. */}
          <View pointerEvents="none" style={{ marginBottom: 6 }}>
            <ChallengeCard still challenge={preview} theme={theme} calSystem={calSystem} index={0} metaOverride={previewMeta} titleDim={!title.trim()} onOpen={nothing} onHold={nothing} onLog={nothing} />
          </View>

          <View style={{ flexDirection: 'row', gap: 12, marginTop: 8, marginBottom: 8 }}>
            <TextInput style={[styles.inputSub, { color: theme.textMain, flex: 1 }]} placeholder={tr('Target (e.g. 100)')} placeholderTextColor={theme.isDark ? theme.textSub : theme.border} value={num(targetV)} onChangeText={(v) => setTargetV(toLatinDigits(v))} keyboardType="numeric" />
            <TextInput
              style={[styles.inputSub, { color: theme.textMain, flex: 1, textAlign: inputAlignFor(inputIsRtl(unit)), writingDirection: isRtl(unit) ? 'rtl' : 'ltr' }]}
              placeholder={tr('Unit (e.g. Hours)')}
              placeholderTextColor={theme.isDark ? theme.textSub : theme.border}
              value={unit}
              onChangeText={setUnit}
            />
          </View>

          <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginTop: 14, marginBottom: 12 }}>{tr('SCHEDULE')}</Text>
          {/* Deadline: the usual lengths, or an exact date. Everything it means shows on the card above.
              The horizontal strip is a gesture-handler ScrollView so the sheet's vertical pan does not take side swipes. */}
          <GHScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingVertical: 2, marginBottom: calOpen ? 12 : 4 }}>
            <GlidePills
              ids={['none', ...DEADLINE_QUICK_PICKS.map(({ days }) => String(days)), 'exact']}
              value={calOpen ? 'exact' : !deadlineTs ? 'none' : quickPick ? String(quickPick.days) : 'exact'}
              onPress={id => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                if (id === 'exact') { setCalOpen(o => !o); return; }
                setCalOpen(false);
                setDeadlineTs(id === 'none' ? undefined : endOfDayIn(Number(id)));
              }}
              style={{ gap: 8 }} chip={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, borderWidth: 1 }} off={{ borderColor: theme.border }} on={theme.textMain}
            >
              {(id, on) => id === 'exact' ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Feather name="calendar" size={13} color={on ? theme.bg : theme.textMain} />
                  <Text style={{ color: on ? theme.bg : theme.textMain, fontSize: 12, fontWeight: '700' }}>
                    {deadlineTs && !quickPick ? dateOf(deadlineTs, calSystem) : tr('Exact date')}
                  </Text>
                </View>
              ) : <Text style={{ color: on ? theme.bg : theme.textMain, fontSize: 12, fontWeight: '700' }}>{id === 'none' ? tr('No deadline') : DEADLINE_QUICK_PICKS.find(({ days }) => String(days) === id)?.label}</Text>}
            </GlidePills>
          </GHScrollView>
          {calOpen ? (
            <View style={{ backgroundColor: theme.bg, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: theme.border, marginBottom: 8 }}>
              <CalendarPicker value={deadlineTs ? getFormatDateStr(new Date(deadlineTs)) : ''} onChange={day => setDeadlineTs(day ? endOf(day) : undefined)} theme={theme} calSystem={calSystem} markToday />
            </View>
          ) : null}

          <TouchableOpacity
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); setMoreOpen(o => !o); }}
            accessibilityRole="button" accessibilityState={{ expanded: moreOpen }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 18, marginBottom: moreOpen ? 6 : 0, alignSelf: 'flex-start' }}
          >
            <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '800' }}>{tr('More')}</Text>
            <Feather name={moreOpen ? 'chevron-up' : 'chevron-down'} size={15} color={theme.textSub} />
          </TouchableOpacity>

          {moreOpen ? (
          <>
          {/* Description: what this challenge is about. Notes, the dated entries, are written on its page. */}
          <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 10, marginTop: 14 }}>{tr('DESCRIPTION')}</Text>
          <TextInput
            style={{
              color: theme.textMain, fontSize: 15, fontWeight: '500', lineHeight: 22, paddingVertical: 12, paddingHorizontal: 0, minHeight: 60, textAlignVertical: 'top', marginBottom: 12,
              borderBottomWidth: 1, borderBottomColor: theme.border, textAlign: inputAlignFor(inputIsRtl(description)), writingDirection: isRtl(description) ? 'rtl' : 'ltr',
            }}
            placeholder={tr('What is this challenge about?')}
            placeholderTextColor={theme.isDark ? theme.textSub : theme.border}
            value={description}
            onChangeText={setDescription}
            multiline
          />

          <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 10, marginTop: 20 }}>{tr('STAKES')}</Text>
          <View style={{ flexDirection: 'row', gap: 12, marginBottom: 24 }}>
            <TextInput
              style={[styles.inputSub, { color: theme.textMain, flex: 1, textAlign: inputAlignFor(inputIsRtl(reward)), writingDirection: isRtl(reward) ? 'rtl' : 'ltr' }]}
              placeholder={tr('Reward')} placeholderTextColor={theme.isDark ? theme.textSub : theme.border} value={reward} onChangeText={setReward}
            />
            <TextInput
              style={[styles.inputSub, { color: theme.textMain, flex: 1, textAlign: inputAlignFor(inputIsRtl(punishment)), writingDirection: isRtl(punishment) ? 'rtl' : 'ltr' }]}
              placeholder={tr('Consequence')} placeholderTextColor={theme.isDark ? theme.textSub : theme.border} value={punishment} onChangeText={setPunishment}
            />
          </View>

          {/* MILESTONES — gated on the first-challenge unlock. Absent when
              locked (i.e. while creating the very first challenge); appears
              for every challenge created after one exists. */}
          {milestonesUnlocked ? (
          <Reanimated.View entering={FadeIn.duration(300)}>
          <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 12 }}>{tr('MILESTONES')}</Text>
          {milestones.map((m, i) => {
            const mRtl = isRtl(m.text);
            return (
            <View key={m.id} style={{ flexDirection: rowFor(mRtl), alignItems: 'center', paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: theme.border }}>
              {/* Tap the row body to toggle completion. The X
                  stays as a separate hit target for removal so a
                  user can't accidentally trash a milestone while
                  ticking it. */}
              <TouchableOpacity
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setMilestones(p => p.map((x, j) => j === i ? { ...x, completed: !x.completed } : x));
                }}
                style={{ flexDirection: rowFor(mRtl), alignItems: 'center', flex: 1, paddingVertical: 4 }}
              >
                <View style={{ width: 18, height: 18, borderRadius: 5, borderWidth: 2, justifyContent: 'center', alignItems: 'center', borderColor: m.completed ? color : theme.border, backgroundColor: m.completed ? color : 'transparent', marginRight: mRtl !== IS_RTL ? 0 : 12, marginLeft: mRtl !== IS_RTL ? 12 : 0 }}>
                  {m.completed && <Feather name="check" size={10} color="#FFF" />}
                </View>
                <Text
                  style={{
                    color: m.completed ? theme.textSub : theme.textMain,
                    fontWeight: '700', flex: 1, fontSize: 13,
                    textDecorationLine: m.completed ? 'line-through' : 'none',
                    textAlign: textAlignFor(mRtl),
                    writingDirection: mRtl ? 'rtl' : 'ltr',
                  }}
                >
                  {m.text}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setMilestones(p => p.filter((_, j) => j !== i))} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <Feather name="x" size={13} color={theme.textSub} />
              </TouchableOpacity>
            </View>
            );
          })}
          {milestones.length > 0 && <View style={{ height: 14 }} />}
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 24 }}>
            <TextInput
              style={[styles.inputSub, { color: theme.textMain, flex: 1, textAlign: inputAlignFor(inputIsRtl(newMs)), writingDirection: isRtl(newMs) ? 'rtl' : 'ltr' }]}
              placeholder={tr('Add milestone...')} placeholderTextColor={theme.isDark ? theme.textSub : theme.border}
              value={newMs} onChangeText={setNewMs} onSubmitEditing={addMs} returnKeyType="done"
            />
            <TouchableOpacity onPress={addMs} style={{ backgroundColor: theme.textMain, borderRadius: 10, paddingHorizontal: 14, justifyContent: 'center' }}><Feather name="plus" size={16} color={theme.bg} /></TouchableOpacity>
          </View>
          </Reanimated.View>
          ) : null}

          {/* ── CAPSULE-LOCKED FINISH ──
              Seal a message for the moment this challenge is achieved. The note
              lives in Notes (capsules group) and unlocks automatically on completion.
              Once a capsule HAS been sealed, the entire section is hidden — the
              user shouldn't be reminded that a future-self message is waiting,
              which is part of the surprise. They can't edit or remove it from
              here either; the seal is set-once. */}
          {/* Capsule-locked finish — gated on CAPSULE_LOCK, which only
              unlocks for users who discovered Sealing in Notes first
              (day 10+). Absent otherwise. Also hidden once a capsule is
              already sealed on this challenge (preserve the surprise). */}
          {(challenge?.linkedCapsuleNoteId || !capsuleLockUnlocked) ? null : (
            <Reanimated.View entering={FadeIn.duration(300)}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, marginTop: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5 }}>{tr('SEAL A MESSAGE FOR THE FINISH LINE')}</Text>
                </View>
                <Switch value={capsuleEnabled} onValueChange={(v) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setCapsuleEnabled(v); }} trackColor={{ true: theme.textMain }} thumbColor="#FFF" />
              </View>
              {capsuleEnabled && (
                <View style={{ marginBottom: 24 }}>
                  <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '600', lineHeight: 16, marginBottom: 10, fontStyle: 'italic' }}>{tr('From past you to future you. Opens the moment you cross the line.')}</Text>
                  <TextInput
                    style={[styles.inputSub, { color: theme.textMain, minHeight: 96, textAlignVertical: 'top', fontStyle: 'normal' }]}
                    placeholder={tr('A letter to yourself, for the finish line')}
                    placeholderTextColor={theme.isDark ? theme.textSub : theme.border}
                    value={capsuleMessage}
                    onChangeText={setCapsuleMessage}
                    multiline
                  />
                </View>
              )}
            </Reanimated.View>
          )}

          <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 12, marginTop: 8 }}>{tr('AESTHETICS')}</Text>
          {/* Color picker — shared component (components/ColorPicker), premium palette. */}
          <ColorPicker colors={CHALLENGE_PALETTE} value={color} onChange={setColor} ringColor={theme.textMain} borderColor={theme.border} style={{ marginBottom: 16 }} />
          {/* Icon picker — horizontal scroll. Uses the gesture-handler-
              aware ScrollView so the inner horizontal pan doesn't
              fight the bottom sheet's vertical pan handler. */}
          <GHScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 10, paddingVertical: 2, marginBottom: 32 }}
          >
            {ICONS.map(ic => (
              <TouchableOpacity
                key={ic}
                onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setIcon(ic); }}
                style={{
                  width: 44, height: 44,
                  justifyContent: 'center', alignItems: 'center',
                  backgroundColor: icon === ic ? theme.textMain : theme.bg,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: icon === ic ? theme.textMain : theme.border,
                }}
              >
                <Feather name={ic as any} size={18} color={icon === ic ? theme.bg : theme.textSub} />
              </TouchableOpacity>
            ))}
          </GHScrollView>

          {/* Manage row — only for existing challenges. Link Habits
              and Move to Trash were previously their own surfaces;
              they live here now that the inline-expand pattern
              replaced the full-screen detail modal. */}
          {challenge ? (
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 8, marginBottom: 4 }}>
              {/* Link Habits gated on LINKED_HABITS (2+ active challenges).
                  Absent before unlock; the dot sits on it until tapped.
                  Move to Trash stays regardless and takes the row when
                  Link Habits is hidden. */}
              {linkedHabitsUnlocked ? (
              <Reanimated.View entering={FadeIn.duration(300)} style={{ flex: 1 }}>
              <TouchableOpacity
                onPress={() => {
                  // Open habit-link modal ON TOP of the edit sheet
                  // — don't dismiss the sheet first. RN Modal stacks
                  // above the gorhom bottom sheet, so the user can
                  // close the link modal and land back in the same
                  // edit context with their form state intact.
                  markDotSeen(FEATURE_IDS.LINKED_HABITS);
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  onLinkHabits(challenge);
                }}
                style={{ paddingVertical: 13, borderRadius: 12, borderWidth: 1, borderColor: linkedHabitsIsNew ? '#3B82F6' : theme.border, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 }}
              >
                <Feather name="link-2" size={14} color={theme.textSub} />
                <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '700' }}>{tr('Link Habits')}</Text>
                {linkedHabitsIsNew ? (
                  <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: '#3B82F6' }} />
                ) : null}
              </TouchableOpacity>
              </Reanimated.View>
              ) : null}
              <TouchableOpacity
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
                  onClose();
                  onTrash(challenge);
                }}
                style={{ flex: 1, paddingVertical: 13, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(244,63,94,0.3)', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 }}
              >
                <Feather name="trash-2" size={14} color={L1_COLOR} />
                <Text style={{ color: L1_COLOR, fontSize: 12, fontWeight: '700' }}>{tr('Move to Trash')}</Text>
              </TouchableOpacity>
            </View>
          ) : null}
          </>
          ) : null}
        </ScrollView>
        {/* The one action, within reach. */}
        <View style={{ paddingHorizontal: 24, paddingTop: 10, paddingBottom: Math.max(bottom, 12) + 4 }}>
          <Pressable
            onPress={save} disabled={!canSave} accessibilityRole="button"
            style={{ height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: canSave ? theme.textMain : theme.border }}
          >
            <Text style={{ color: canSave ? theme.bg : theme.textSub, fontSize: 15, fontWeight: '800' }}>{challenge ? tr('Save') : tr('Create')}</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  inputTitle: { fontSize: 24, fontWeight: '900', marginBottom: 15 },
  inputSub: { fontSize: 15, fontWeight: '700', paddingVertical: 12, paddingHorizontal: 14, borderRadius: 12, backgroundColor: 'rgba(150,150,150,0.1)' },
});
