/** Before a session: what it is for and how long. Mount it with a new `key` for every opening. */
import React, { useState } from 'react';
import { Modal, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import Animated from 'react-native-reanimated';
import { num, ratio, toLatinDigits, tr } from '../../lib/i18n';
import { Text, TextInput } from '../../lib/typography';
import { useAppStore, type DeepWorkIntent } from '../../store/useAppStore';
import { hexToRgba, type Theme } from '../tasks/shared';
import { HistorySheet } from './HistorySheet';
import { begin, closeDeepWork } from './session';
import { useKeyboardBottomPad } from './useKeyboardBottomPad';

export function DeepWorkPicker({ visible, theme }: { visible: boolean; theme: Theme }) {
  const tasks = useAppStore(s => s.tasks);
  const habits = useAppStore(s => s.habits);
  const challenges = useAppStore(s => s.challenges);
  const sessionCount = useAppStore(s => s.deepWorkSessions.length);
  const [intent, setIntent] = useState<DeepWorkIntent>('free');
  const [targetId, setTargetId] = useState<string | undefined>();
  const [freeLabel, setFreeLabel] = useState('');
  const [durationMin, setDurationMin] = useState(45);
  const [customMin, setCustomMin] = useState('');
  const [openMode, setOpenMode] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const sheetBottomPadStyle = useKeyboardBottomPad();

  const start = () => {
    const title = intent === 'task' ? tasks.find(t => t.id === targetId)?.text
      : intent === 'habit' ? habits.find(h => h.id === targetId)?.title
        : intent === 'challenge' ? challenges.find(c => c.id === targetId)?.title
          : freeLabel.trim() || tr('Free focus');
    if (!title) { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning); return; }
    begin({ intent, id: targetId, title }, openMode ? null : Math.min(Number(customMin) || durationMin, 600));
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={() => closeDeepWork()}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' }}>
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={() => closeDeepWork()} />
        <Animated.View style={[{ backgroundColor: theme.surface, borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingHorizontal: 24, paddingTop: 16, maxHeight: '88%' }, sheetBottomPadStyle]}>
          <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: theme.border, alignSelf: 'center', marginBottom: 16 }} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 }}>
            <Text style={{ color: theme.textMain, fontSize: 26, fontWeight: '900', letterSpacing: -0.8 }}>{tr('Deep Work.')}</Text>
            {sessionCount > 0 ? (
              <TouchableOpacity
                onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setHistoryOpen(true); }}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 }}
              >
                <Feather name="clock" size={12} color={theme.textSub} />
                <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '800' }}>{tr('History · {count}', { count: sessionCount })}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '600', marginBottom: 22 }}>{tr('Pick a target. Pick a length. Begin.')}</Text>

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" automaticallyAdjustKeyboardInsets={false} contentContainerStyle={{ paddingBottom: 8 }}>
            <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 10 }}>{tr('TOWARD WHAT')}</Text>
            <View style={{ flexDirection: 'row', gap: 6, marginBottom: 18, backgroundColor: theme.isDark ? '#111' : theme.bg, borderRadius: 12, padding: 4 }}>
              {([
                { key: 'free' as DeepWorkIntent, label: tr('Free') },
                { key: 'task' as DeepWorkIntent, label: tr('Task') },
                { key: 'habit' as DeepWorkIntent, label: tr('Habit') },
                { key: 'challenge' as DeepWorkIntent, label: tr('Goal') },
              ]).map(opt => {
                const active = intent === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setIntent(opt.key); setTargetId(undefined); }}
                    style={{ flex: 1, paddingVertical: 10, borderRadius: 10, backgroundColor: active ? theme.textMain : 'transparent', alignItems: 'center' }}
                  >
                    <Text style={{ color: active ? theme.bg : theme.textSub, fontSize: 12, fontWeight: '900', letterSpacing: 0.3 }}>{opt.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {intent === 'free' ? (
              <View style={{ marginBottom: 22 }}>
                <TextInput
                  value={freeLabel}
                  onChangeText={setFreeLabel}
                  placeholder={tr('What are you focusing on? (optional)')}
                  placeholderTextColor={theme.textSub}
                  style={{ backgroundColor: theme.isDark ? '#111' : theme.bg, color: theme.textMain, padding: 14, borderRadius: 12, fontSize: 15, fontWeight: '600' }}
                />
              </View>
            ) : (
              <View style={{ marginBottom: 22, maxHeight: 220 }}>
                <ScrollView showsVerticalScrollIndicator={false} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                  {(() => {
                    let rows: { id: string; title: string; sub?: string; color?: string }[] = [];
                    if (intent === 'task') {
                      rows = tasks
                        .filter(t => !t.completed && (t.status ?? 'active') === 'active')
                        .slice(0, 30)
                        .map(t => ({ id: t.id, title: t.text, sub: num(t.deadlineDate) || undefined, color: t.color }));
                    } else if (intent === 'habit') {
                      rows = habits
                        .filter(h => h.status === 'active')
                        .map(h => ({ id: h.id, title: h.title, color: h.color }));
                    } else if (intent === 'challenge') {
                      rows = challenges
                        .filter(c => c.deadState === 'active' || c.deadState === 'resurrected')
                        .map(c => ({ id: c.id, title: c.title, sub: `${ratio(c.current, c.target)} ${c.unit}`, color: c.color }));
                    }
                    if (rows.length === 0) {
                      return <Text style={{ color: theme.textSub, fontSize: 13, fontStyle: 'italic', paddingVertical: 18, textAlign: 'center' }}>{tr('Nothing here yet.')}</Text>;
                    }
                    return rows.map(row => {
                      const sel = targetId === row.id;
                      return (
                        <TouchableOpacity
                          key={row.id}
                          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setTargetId(row.id); }}
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 12, marginBottom: 6, backgroundColor: sel ? hexToRgba(row.color || theme.textMain, 0.12) : (theme.isDark ? '#111' : theme.bg), borderWidth: 1, borderColor: sel ? (row.color || theme.textMain) : 'transparent' }}
                        >
                          {row.color ? <View style={{ width: 4, height: 28, borderRadius: 2, backgroundColor: row.color }} /> : null}
                          <View style={{ flex: 1 }}>
                            <Text numberOfLines={1} style={{ color: theme.textMain, fontSize: 14, fontWeight: '700' }}>{row.title}</Text>
                            {row.sub ? <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '600', marginTop: 2 }}>{row.sub}</Text> : null}
                          </View>
                          {sel ? <Feather name="check" size={16} color={row.color || theme.textMain} /> : null}
                        </TouchableOpacity>
                      );
                    });
                  })()}
                </ScrollView>
              </View>
            )}

            <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 10 }}>{tr('DURATION')}</Text>
            <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
              {[15, 25, 45, 60, 90].map(min => {
                const active = !openMode && !customMin && durationMin === min;
                return (
                  <TouchableOpacity
                    key={min}
                    onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setOpenMode(false); setDurationMin(min); setCustomMin(''); }}
                    style={{ flex: 1, paddingVertical: 12, borderRadius: 10, backgroundColor: active ? theme.textMain : (theme.isDark ? '#111' : theme.bg), alignItems: 'center', borderWidth: 1, borderColor: active ? theme.textMain : theme.border, opacity: openMode ? 0.4 : 1 }}
                  >
                    <Text style={{ color: active ? theme.bg : theme.textMain, fontSize: 13, fontWeight: '900' }}>{tr('{min}m', { min })}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '700', opacity: openMode ? 0.4 : 1 }}>{tr('or custom')}</Text>
              <TextInput
                value={num(customMin)}
                onChangeText={t => { setOpenMode(false); setCustomMin(toLatinDigits(t).replace(/[^0-9]/g, '').slice(0, 3)); }}
                placeholder={tr('min')}
                placeholderTextColor={theme.textSub}
                keyboardType="number-pad"
                editable={!openMode}
                style={{ flex: 1, backgroundColor: theme.isDark ? '#111' : theme.bg, color: theme.textMain, padding: 10, borderRadius: 10, fontSize: 13, fontWeight: '700', textAlign: 'center', borderWidth: 1, borderColor: customMin && !openMode ? theme.textMain : 'transparent', opacity: openMode ? 0.4 : 1 }}
              />
            </View>
            <TouchableOpacity
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setOpenMode(o => !o); }}
              activeOpacity={0.85}
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, paddingHorizontal: 14, borderRadius: 12, marginBottom: 24, backgroundColor: openMode ? theme.textMain : (theme.isDark ? '#111' : theme.bg), borderWidth: 1, borderColor: openMode ? theme.textMain : theme.border }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Text style={{ color: openMode ? theme.bg : theme.textMain, fontSize: 18, fontWeight: '900' }}>∞</Text>
                <View>
                  <Text style={{ color: openMode ? theme.bg : theme.textMain, fontSize: 13, fontWeight: '900' }}>{tr('Open · no limit')}</Text>
                  <Text style={{ color: openMode ? theme.bg : theme.textSub, fontSize: 10, fontWeight: '600', opacity: openMode ? 0.7 : 1, marginTop: 2 }}>{tr('Stopwatch. End whenever.')}</Text>
                </View>
              </View>
              <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: openMode ? theme.bg : theme.border, alignItems: 'center', justifyContent: 'center' }}>
                {openMode ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: theme.bg }} /> : null}
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={start}
              disabled={intent !== 'free' && !targetId}
              activeOpacity={0.85}
              style={{ paddingVertical: 17, borderRadius: 16, backgroundColor: theme.textMain, alignItems: 'center', opacity: intent !== 'free' && !targetId ? 0.4 : 1 }}
            >
              <Text style={{ color: theme.bg, fontSize: 15, fontWeight: '900', letterSpacing: 0.3 }}>{tr('Begin Deep Work')}</Text>
            </TouchableOpacity>
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
      {historyOpen ? <HistorySheet theme={theme} onClose={() => setHistoryOpen(false)} /> : null}
    </Modal>
  );
}
