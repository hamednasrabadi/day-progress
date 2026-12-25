/** Before a session: what it is for and how long. Mount it with a new `key` for every opening. */
import React, { useState } from 'react';
import { Modal, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import Animated from 'react-native-reanimated';
import type { Target } from '../../lib/deepWorkTargets';
import { num, toLatinDigits, tr } from '../../lib/i18n';
import { Text, TextInput } from '../../lib/typography';
import { useAppStore } from '../../store/useAppStore';
import type { Theme } from '../tasks/shared';
import { HistorySheet } from './HistorySheet';
import { TargetField } from './TargetField';
import { begin, closeDeepWork } from './session';
import { useKeyboardBottomPad } from './useKeyboardBottomPad';

export function DeepWorkPicker({ visible, preset, theme }: { visible: boolean; preset?: Target; theme: Theme }) {
  const sessionCount = useAppStore(s => s.deepWorkSessions.length);
  const [target, setTarget] = useState<Target | null>(preset ?? null);
  const [query, setQuery] = useState('');
  const [durationMin, setDurationMin] = useState(45);
  const [customMin, setCustomMin] = useState('');
  const [openMode, setOpenMode] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const sheetBottomPadStyle = useKeyboardBottomPad();

  // With nothing chosen, what was typed is the target; with nothing typed, free focus.
  const start = () => begin(
    target ?? { intent: 'free', title: query.trim() || tr('Free focus') },
    openMode ? null : Math.min(Number(customMin) || durationMin, 600));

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
            <TargetField theme={theme} target={target} query={query} onQuery={setQuery} onPick={setTarget} />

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
              activeOpacity={0.85}
              style={{ paddingVertical: 17, borderRadius: 16, backgroundColor: theme.textMain, alignItems: 'center' }}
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
