/** The words people leave on a task: oldest first, and a line to write the next. Everyone in the circle can write here, also those who only look. */
import React, { useRef, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { circles } from '../../lib/circles';
import { COMMENT_LENGTH, commentsOf, type Circle, type GroupProject, type GroupTask } from '../../lib/circles/rules';
import { getFormatDateStr } from '../../lib/days';
import { tr } from '../../lib/i18n';
import { clockTime, dayLabel } from '../../lib/i18n/dates';
import { inputAlignFor, inputIsRtl, isRtl, persianSafeInputStyle } from '../../lib/rtl';
import { Text, TextInput } from '../../lib/typography';
import { useAppStore } from '../../store/useAppStore';
import { Avatar } from '../Avatar';
import type { Theme } from '../tasks/shared';
import { colorOf, isolate } from './shared';

export function TaskComments({ circle, project, task, me, theme }: { circle: Circle; project: GroupProject; task: GroupTask; me: string; theme: Theme }) {
  const calendar = useAppStore((s) => s.calendarType);
  const [text, setText] = useState('');
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const list = commentsOf(task);
  const ready = !!text.trim();
  const send = () => {
    if (!ready) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    circles.addComment(circle.id, project.id, task.id, text);
    setText('');
  };
  const when = (at: number) => {
    const date = new Date(at);
    const day = getFormatDateStr(date);
    return day === getFormatDateStr() ? clockTime(date, undefined, { hour: 'numeric', minute: '2-digit' }) : dayLabel(day, calendar);
  };
  return (
    <View style={{ borderRadius: 14, backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border, overflow: 'hidden' }}>
      {list.map((c, i) => {
        const who = circle.members.find((m) => m.id === c.userId);
        const mine = c.userId === me;
        return (
          <View key={c.id} style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: theme.border, opacity: c.waiting ? 0.6 : 1 }}>
            {who ? <Avatar name={who.name} color={colorOf(circle, who)} size={24} theme={theme} /> : <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: theme.border }} />}
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text numberOfLines={1} style={{ flexShrink: 1, color: theme.textSub, fontSize: 12, fontWeight: '700', textAlign: 'left' }}>{mine ? tr('You') : who ? isolate(who.name) : tr('Someone')}</Text>
                {c.waiting ? <Feather name="clock" size={11} color={theme.textSub} accessibilityLabel={tr('Not sent yet')} /> : <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '600' }}>{when(c.at)}</Text>}
              </View>
              <Text selectable style={{ color: theme.textMain, fontSize: 14, fontWeight: '500', lineHeight: 20, marginTop: 2, textAlign: 'left', writingDirection: isRtl(c.body) ? 'rtl' : 'ltr' }}>{c.body}</Text>
            </View>
            {mine ? (
              <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); circles.removeComment(circle.id, project.id, task.id, c.id); }} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr('Delete comment')} style={{ paddingTop: 2 }}>
                <Feather name="x" size={15} color={theme.textSub} />
              </TouchableOpacity>
            ) : null}
          </View>
        );
      })}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, paddingHorizontal: 12, borderTopWidth: list.length ? 1 : 0, borderTopColor: theme.border }}>
        <TextInput
          ref={input} value={text} onChangeText={setText} onSubmitEditing={() => { send(); input.current?.focus(); }} submitBehavior="submit" returnKeyType="send" maxLength={COMMENT_LENGTH}
          placeholder={tr('Write a comment...')} placeholderTextColor={theme.textSub} accessibilityLabel={tr('Write a comment...')}
          style={[persianSafeInputStyle, { flex: 1, minWidth: 0, height: 44, paddingVertical: 0, color: theme.textMain, fontSize: 14, fontWeight: '600', textAlign: inputAlignFor(inputIsRtl(text)), writingDirection: inputIsRtl(text) ? 'rtl' : 'ltr' }]}
        />
        {ready ? (
          <TouchableOpacity onPress={() => { send(); input.current?.focus(); }} hitSlop={12} accessibilityRole="button" accessibilityLabel={tr('Send')}>
            <Feather name="send" size={17} color={theme.textMain} />
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}
