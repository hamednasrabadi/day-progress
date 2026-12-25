/** After a session: how it went, and whether it finished its target. Mount it with a new `key` for every session. */
import React, { useState } from 'react';
import { Modal, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import Animated from 'react-native-reanimated';
import { completionsOn } from '../../lib/pactRules';
import { getFormatDateStr } from '../../lib/days';
import { elapsedMs } from '../../lib/deepWork';
import { tr } from '../../lib/i18n';
import { Text, TextInput } from '../../lib/typography';
import { useAppStore, type ActiveDeepWork, type DayRating } from '../../store/useAppStore';
import { hexToRgba, type Theme } from '../tasks/shared';
import { addTime, discard, saveReflection } from './session';
import { useKeyboardBottomPad } from './useKeyboardBottomPad';

/** What "mark done" would do for this session's target, or null when there is nothing left to mark. */
function useMarkable(session: ActiveDeepWork | null): { label: string; icon: keyof typeof Feather.glyphMap } | null {
  const task = useAppStore(s => session?.intent === 'task' ? s.tasks.find(t => t.id === session.targetId) : undefined);
  const habit = useAppStore(s => session?.intent === 'habit' ? s.habits.find(h => h.id === session.targetId) : undefined);
  const challenge = useAppStore(s => session?.intent === 'challenge' ? s.challenges.find(c => c.id === session.targetId) : undefined);
  const today = getFormatDateStr();
  if (task && !task.completed) return { label: tr('Mark task done'), icon: 'check-circle' };
  if (habit) {
    const after = completionsOn(habit, today) + 1;
    if (after > habit.targetCount) return null;
    return { label: habit.targetCount > 1 ? tr('Log habit ({after}/{targetCount})', { after, targetCount: habit.targetCount }) : tr('Log habit for today'), icon: 'repeat' };
  }
  if (challenge && (challenge.deadState === 'active' || challenge.deadState === 'resurrected') && !challenge.logDates?.includes(today) && challenge.current < challenge.target) {
    return { label: tr('+1 progress ({current} / {target}{unit})', { current: challenge.current + 1, target: challenge.target, unit: challenge.unit ? ` ${challenge.unit}` : '' }), icon: 'arrow-up-right' };
  }
  return null;
}

export function ReflectionSheet({ visible, session, theme }: { visible: boolean; session: ActiveDeepWork | null; theme: Theme }) {
  const [rating, setRating] = useState<DayRating | null>(null);
  const [text, setText] = useState('');
  const [markDone, setMarkDone] = useState(false);
  const linkedTarget = useMarkable(session);
  const sheetBottomPadStyle = useKeyboardBottomPad();
  const skip = () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); discard(); };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={skip}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' }}>
        <Animated.View style={[{ backgroundColor: theme.surface, borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: 28, paddingBottom: 0 }, sheetBottomPadStyle]}>
          <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: theme.border, alignSelf: 'center', marginBottom: 24 }} />
          {session ? (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 2 }}>{tr('SESSION COMPLETE')}</Text>
                <TouchableOpacity onPress={() => addTime(10)} hitSlop={12} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, borderWidth: 1, borderColor: theme.border }}>
                  <Feather name="play" size={11} color={theme.textMain} />
                  <Text style={{ color: theme.textMain, fontSize: 12, fontWeight: '800' }}>{session.open ? tr('Keep going') : tr('+10 min')}</Text>
                </TouchableOpacity>
              </View>
              <Text style={{ color: theme.textMain, fontSize: 22, fontWeight: '900', letterSpacing: -0.5, marginBottom: 6 }}>
                {tr('{minutes} minutes on', { minutes: Math.round(elapsedMs(session, Date.now()) / 60000) })}
              </Text>
              <Text style={{ color: theme.textMain, fontSize: 18, fontWeight: '700', marginBottom: linkedTarget ? 16 : 24 }} numberOfLines={2}>
                {session.targetTitle}
              </Text>
            </>
          ) : null}

          {/* Mark Done — only rendered when the session was linked to a
              target that's still actionable. Toggle, not immediate
              action: holds the user's choice and applies on Save so they
              can change their mind. Copy varies by intent (mark task /
              log habit / +1 challenge). */}
          {linkedTarget ? (
            <TouchableOpacity
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setMarkDone(v => !v); }}
              activeOpacity={0.85}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, marginBottom: 22, borderRadius: 12, backgroundColor: markDone ? hexToRgba(theme.success, 0.12) : (theme.isDark ? '#111' : theme.bg), borderWidth: 1, borderColor: markDone ? theme.success : theme.border }}
            >
              <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: markDone ? theme.success : theme.border, backgroundColor: markDone ? theme.success : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                {markDone ? <Feather name="check" size={14} color="#FFF" /> : null}
              </View>
              <Text style={{ flex: 1, color: markDone ? theme.success : theme.textMain, fontSize: 14, fontWeight: '800' }}>
                {linkedTarget.label}
              </Text>
              <Feather name={linkedTarget.icon} size={14} color={markDone ? theme.success : theme.textSub} />
            </TouchableOpacity>
          ) : null}

          <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 10 }}>{tr('HOW WAS IT?')}</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 18 }}>
            {([
              { r: 'rough' as DayRating, label: tr('rating|Off'), color: '#F43F5E' },
              { r: 'ok' as DayRating, label: tr('rating|Steady'), color: '#F59E0B' },
              { r: 'strong' as DayRating, label: tr('rating|Strong'), color: '#10B981' },
            ]).map(({ r, label, color }) => {
              const sel = rating === r;
              return (
                <TouchableOpacity
                  key={r}
                  onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setRating(sel ? null : r); }}
                  activeOpacity={0.75}
                  style={{ flex: 1, paddingVertical: 14, borderRadius: 12, backgroundColor: sel ? color : (theme.isDark ? '#111' : theme.bg), borderWidth: 1, borderColor: sel ? color : theme.border, alignItems: 'center', gap: 8 }}
                >
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: sel ? '#FFF' : color }} />
                  <Text style={{ color: sel ? '#FFF' : theme.textMain, fontSize: 12, fontWeight: '900', letterSpacing: 0.5 }}>{label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 8 }}>{tr('THOUGHTS · OPTIONAL')}</Text>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={tr('Anything worth remembering?')}
            placeholderTextColor={theme.textSub}
            multiline
            style={{ backgroundColor: theme.isDark ? '#111' : theme.bg, color: theme.textMain, padding: 14, borderRadius: 12, minHeight: 64, fontSize: 14, fontWeight: '600', textAlignVertical: 'top', marginBottom: 22 }}
          />

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TouchableOpacity
              onPress={skip}
              style={{ flex: 1, paddingVertical: 16, borderRadius: 14, borderWidth: 1, borderColor: theme.border, alignItems: 'center' }}
            >
              <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '800' }}>{tr('Skip this one')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => saveReflection({ text, rating, markDone })}
              style={{ flex: 2, paddingVertical: 16, borderRadius: 14, backgroundColor: theme.textMain, alignItems: 'center' }}
            >
              <Text style={{ color: theme.bg, fontSize: 13, fontWeight: '900', letterSpacing: 0.3 }}>{tr('Save session')}</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
