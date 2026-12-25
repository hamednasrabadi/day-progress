/**
 * MoodDiaryComposer — the Diary's "Mood door" entry experience.
 *
 * Feeling first, words second. A NEW entry opens on "How are you, right now?" —
 * five moods + a quiet "or just write" escape + a strip of your recent moods.
 * Picking one washes its color into a warm page with a prompt shaped to that
 * feeling. EDITING an existing entry skips straight to the page (mood pill is
 * tap-to-change). Saving lands on a brief "Kept." before it closes.
 *
 * It saves the entry itself. Every way out keeps the words: Close and Back save
 * quietly, and a draft covers the app being closed mid-sentence. Mount it with a new
 * `key` for every opening.
 *
 * Built against ui-ux-pro-max rules: one primary action, progressive disclosure,
 * 44pt targets, vector icons, ease-out motion, success feedback, safe areas, and
 * 4.5:1 contrast on the warm surface (light + dark variants).
 */
import React, { useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, TouchableOpacity, View } from 'react-native';
import { SERIF, Text, TextInput } from '../../lib/typography';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Feather } from '@expo/vector-icons';
import Animated, { FadeIn, FadeInUp } from 'react-native-reanimated';
import { persianSafeInputStyle } from '../../lib/rtl';
import { tr } from '../../lib/i18n';
import { DEFAULT_COLOR } from '../../lib/palette';
import { daysSince, entryDateOf } from '../../lib/diaryDate';
import { emptyFields, fieldsOf, isEmpty, sameFields, type NoteFields, type NoteTarget } from '../../lib/noteFields';
import { saveNote } from '../../lib/noteSave';
import type { CalendarSystem, Note } from '../../store/useAppStore';
import { DiaryDatePicker } from './DiaryDatePicker';
import { MOOD_OPTIONS, dayLabel, moodById } from './shared';
import { useDraft } from './useDraft';

// 2–3 prompts per mood — rotated (tap the prompt / "ask me something else") so the
// daily ritual never goes stale. `_none` covers the "just write" path.
const PROMPTS: Record<string, string[]> = {
  sun:          [tr('A bright day. What made it good?'), tr('What lifted you today?'), tr('What do you want to remember about this one?')],
  heart:        [tr('Loved. Who or what brought that?'), tr('What felt warm today?'), tr('Who are you grateful for tonight?')],
  cloud:        [tr('Calm. What settled you today?'), tr('What gave you a moment of quiet?'), tr('What felt steady today?')],
  'cloud-rain': [tr('A rough one. What happened?'), tr('What weighed on today?'), tr('What do you want to set down?')],
  moon:         [tr('Heavy. What’s sitting on you tonight?'), tr('What’s taking up space?'), tr('What might help, even a little?')],
  _none:        [tr('What’s on your mind?'), tr('How was today?'), tr('Anything you want to keep from today?'), tr('What did you learn today?')],
};

export function MoodDiaryComposer({ visible, note, isDark, calSystem, recentMoods, onClosed }: {
  visible: boolean;
  note: Note | null;       // null = new entry
  isDark: boolean;
  calSystem: CalendarSystem;
  recentMoods: string[];   // mood ids, most-recent first — the "lately" strip
  onClosed: () => void;
}) {
  const [target] = useState<NoteTarget>(() => ({ id: note?.id ?? Date.now().toString(), diary: true, locked: false }));
  const [initial] = useState<NoteFields>(() =>
    note ? { ...fieldsOf(note), entryDate: entryDateOf(note) } : { ...emptyFields(DEFAULT_COLOR), entryDate: Date.now() });
  const [fields, setFields] = useState(initial);
  const { mood, content } = fields;
  const set = (patch: Partial<NoteFields>) => setFields((prev) => ({ ...prev, ...patch }));
  const { finish: finishDraft } = useDraft(target, fields, !sameFields(initial, fields));

  // New → the doorway; edit → straight to the page.
  const [phase, setPhase] = useState<'pick' | 'write'>(note ? 'write' : 'pick');
  const [saved, setSaved] = useState(false);
  const [promptBump, setPromptBump] = useState(0);
  const [pickingDate, setPickingDate] = useState(false);
  const day = fields.entryDate ?? initial.entryDate ?? 0;
  // A ref, so a second tap in the same frame already sees it.
  const kept = useRef(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Warm "Paper" skin — cream by day, candle-lit by night.
  const C = isDark
    ? { bg: '#17130E', raised: '#221B13', ink: '#EAE1D2', sub: '#9A8E7B', faint: '#6E6453', line: '#2E2619' }
    : { bg: '#F4EEE1', raised: '#FBF7EE', ink: '#2A2420', sub: '#6F6555', faint: '#A89D8B', line: '#E4DBC9' };
  const moodObj = moodById(mood);
  const accent = moodObj ? moodObj.color : (isDark ? '#D9913F' : '#A6552B');
  const promptList = PROMPTS[mood ?? '_none'] ?? PROMPTS._none;
  const prompt = promptList[promptBump % promptList.length];

  const close = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    onClosed();
  };

  // Done celebrates with "Kept."; Close exits quietly. Both keep the words.
  const commit = (celebrate: boolean) => {
    // Already kept: "Kept." is on screen, and this tap only closes it sooner.
    if (kept.current) { close(); return; }
    kept.current = true;
    saveNote(target, fields);
    finishDraft();
    if (celebrate && !isEmpty(fields)) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setSaved(true);
      closeTimer.current = setTimeout(close, 780);
    } else {
      close();
    }
  };

  const pickMood = (id: string) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); set({ mood: id }); setPromptBump(0); setPhase('write'); };
  const justWrite = () => { set({ mood: null }); setPromptBump(0); setPhase('write'); };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={() => commit(false)} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        {phase === 'write' && moodObj ? (
          <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 220, backgroundColor: moodObj.color, opacity: isDark ? 0.14 : 0.1 }} />
        ) : null}
        <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
          {phase === 'pick' ? (
            /* ── THE DOORWAY ── feeling first */
            <View style={{ flex: 1, paddingHorizontal: 26 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', paddingTop: 8, minHeight: 44 }}>
                {/* Also reached from the mood pill mid-entry, so it keeps the words too. */}
                <TouchableOpacity onPress={() => commit(false)} hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}>
                  <Text style={{ color: C.sub, fontSize: 12, fontWeight: '800', letterSpacing: 1 }}>{tr('CLOSE')}</Text>
                </TouchableOpacity>
              </View>
              <View style={{ flex: 1, justifyContent: 'center', paddingBottom: 24 }}>
                <Text style={{ fontFamily: SERIF, color: C.ink, fontSize: 27, lineHeight: 34 }}>{tr('How are you,')}</Text>
                <Text style={{ fontFamily: SERIF, color: C.ink, fontSize: 27, lineHeight: 34, marginBottom: 22 }}>{tr('right now?')}</Text>
                {MOOD_OPTIONS.map((m, i) => (
                  <Animated.View key={m.id} entering={FadeInUp.delay(i * 45).duration(300)}>
                    <TouchableOpacity onPress={() => pickMood(m.id)} activeOpacity={0.85}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingHorizontal: 16, marginBottom: 10, borderRadius: 16, borderWidth: 1, borderColor: C.line, backgroundColor: C.raised }}>
                      <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: m.color + '24' }}>
                        <Feather name={m.icon} size={17} color={m.color} />
                      </View>
                      <Text style={{ fontFamily: SERIF, color: C.ink, fontSize: 19 }}>{m.label}</Text>
                    </TouchableOpacity>
                  </Animated.View>
                ))}
                {/* escape hatch — never force a label */}
                <TouchableOpacity onPress={justWrite} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} style={{ alignSelf: 'flex-start', marginTop: 6, paddingVertical: 8 }}>
                  <Text style={{ color: C.sub, fontSize: 15, fontWeight: '600' }}>{tr('or just write  →')}</Text>
                </TouchableOpacity>
                {/* mood pays off — your recent weather */}
                {recentMoods.length > 0 ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 26 }}>
                    <Text style={{ color: C.faint, fontSize: 11, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase', marginRight: 4 }}>{tr('Lately')}</Text>
                    {recentMoods.slice(0, 12).map((id, i) => {
                      const mm = moodById(id);
                      return <View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: mm ? mm.color : C.line }} />;
                    })}
                  </View>
                ) : null}
              </View>
            </View>
          ) : (
            /* ── THE PAGE ── words second */
            <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24, paddingTop: 12, minHeight: 44 }}>
                <TouchableOpacity onPress={() => commit(false)} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
                  <Text style={{ color: C.sub, fontSize: 14, fontWeight: '600' }}>{tr('Close')}</Text>
                </TouchableOpacity>
                {saved
                  ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Feather name="check" size={16} color={accent} /><Text style={{ color: accent, fontSize: 15, fontWeight: '800' }}>{tr('Kept')}</Text></View>
                  : <TouchableOpacity onPress={() => commit(true)} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}><Text style={{ color: accent, fontSize: 15, fontWeight: '800' }}>{tr('Done')}</Text></TouchableOpacity>}
              </View>
              <Animated.View key={mood ?? 'none'} entering={FadeIn.duration(300)} style={{ flex: 1 }}>
                <ScrollView contentContainerStyle={{ paddingHorizontal: 30, paddingTop: 18, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 }}>
                    {moodObj ? (
                      <TouchableOpacity onPress={() => setPhase('pick')} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 5, paddingHorizontal: 11, borderRadius: 100, backgroundColor: moodObj.color + '22' }}>
                        <Feather name={moodObj.icon} size={13} color={moodObj.color} />
                        <Text style={{ color: C.sub, fontSize: 12, fontWeight: '700' }}>{moodObj.label}</Text>
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity onPress={() => setPhase('pick')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}><Text style={{ color: C.faint, fontSize: 12, fontWeight: '700' }}>{tr('add a feeling')}</Text></TouchableOpacity>
                    )}
                    {/* The day this is about. Any day up to today, for new and old entries alike. */}
                    <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setPickingDate(true); }} hitSlop={{ top: 10, bottom: 10, left: 6, right: 10 }} accessibilityRole="button" accessibilityLabel={`${tr('Date for this entry')}: ${dayLabel(day, calSystem)}`}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 5, paddingHorizontal: 11, borderRadius: 100, borderWidth: 1, borderColor: C.line, backgroundColor: C.raised }}>
                      <Feather name="calendar" size={13} color={C.sub} />
                      <Text style={{ color: C.sub, fontSize: 12, fontWeight: '700' }}>{dayLabel(day, calSystem)}</Text>
                      <Feather name="chevron-down" size={12} color={C.faint} />
                    </TouchableOpacity>
                  </View>
                  <TouchableOpacity activeOpacity={0.7} onPress={() => setPromptBump(b => b + 1)}>
                    <Text style={{ fontFamily: SERIF, color: C.ink, fontSize: 23, lineHeight: 31, marginBottom: 18 }}>{prompt}</Text>
                  </TouchableOpacity>
                  {/* Direction stays NEUTRAL on purpose — the same call as the
                      Notes body editor (see the comment on its TextInput in
                      notes.tsx): forcing one direction on a multiline input
                      mis-anchors every opposite-direction paragraph, while
                      neutral keeps Unicode BiDi flowing each paragraph's
                      characters correctly. Per-paragraph ALIGNMENT happens on
                      the reading surfaces (the DiaryView timeline + search's
                      MarkdownContent) the moment the entry is kept. */}
                  <TextInput value={content} onChangeText={(text) => set({ content: text })} placeholder={tr('Start where you are…')} placeholderTextColor={C.faint}
                    multiline autoFocus selectionColor={accent}
                    style={[{ fontFamily: SERIF, color: C.ink, fontSize: 19, lineHeight: 31, minHeight: 240, textAlignVertical: 'top' }, persianSafeInputStyle]} />
                  <TouchableOpacity onPress={() => setPromptBump(b => b + 1)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={{ alignSelf: 'flex-start', marginTop: 10 }}>
                    <Text style={{ color: C.sub, fontSize: 13, fontWeight: '600' }}>{tr('ask me something else')}</Text>
                  </TouchableOpacity>
                </ScrollView>
              </Animated.View>
              {saved ? (
                <Animated.View entering={FadeIn.duration(220)} pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' }}>
                  <Feather name="check" size={26} color={accent} />
                  <Text style={{ fontFamily: SERIF, color: C.ink, fontSize: 24, marginTop: 12 }}>{tr('Kept.')}</Text>
                  <Text style={{ color: C.sub, fontSize: 14, marginTop: 6 }}>{daysSince(day) === 0 ? tr('That’s today.') : dayLabel(day, calSystem)}</Text>
                </Animated.View>
              ) : null}
            </KeyboardAvoidingView>
          )}
        </SafeAreaView>
      </View>
      <DiaryDatePicker
        visible={pickingDate} value={day} calSystem={calSystem}
        theme={{ bg: C.bg, surface: C.raised, border: C.line, textMain: C.ink, textSub: C.sub }}
        onClose={() => setPickingDate(false)} onPick={(entryDate) => { set({ entryDate }); setPickingDate(false); }}
      />
    </Modal>
  );
}
