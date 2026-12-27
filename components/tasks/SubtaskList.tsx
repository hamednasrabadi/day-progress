/** The steps of an open task: tap a step to tick it, write the next one in place. */
import React, { useRef, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { inkOn } from '../../lib/color';
import { tr } from '../../lib/i18n';
import { Text, TextInput } from '../../lib/typography';
import { FEATURE_IDS, useIsUnlocked } from '../../lib/unlocks';
import type { SubTask } from '../../store/useAppStore';
import { persianSafeInputStyle, rtlInputStyle, rtlTextStyle, type Theme } from './shared';

const ROW = { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46, paddingHorizontal: 14 } as const;

export function SubtaskList({ steps, color, theme, onToggle, onAdd }: {
  steps: SubTask[]; color: string; theme: Theme; onToggle: (id: string) => void; onAdd: (text: string) => void;
}) {
  const canAdd = useIsUnlocked(FEATURE_IDS.SUBTASKS);
  const [text, setText] = useState('');
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  // Also when the line is left, so a step typed without pressing enter isn't lost.
  const add = () => { if (text.trim()) { onAdd(text.trim()); setText(''); } };
  if (!canAdd && steps.length === 0) return null;
  return (
    <View style={{ borderRadius: 14, backgroundColor: theme.bg, overflow: 'hidden' }}>
      {steps.map((step, i) => (
        <TouchableOpacity
          key={step.id}
          onPress={() => onToggle(step.id)}
          activeOpacity={0.6}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: step.completed }}
          style={[ROW, { borderTopWidth: i ? 1 : 0, borderTopColor: theme.border }]}
        >
          <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: color, backgroundColor: step.completed ? color : 'transparent', alignItems: 'center', justifyContent: 'center', opacity: step.completed ? 0.55 : 1 }}>
            {step.completed ? <Feather name="check" size={12} color="#FFF" /> : null}
          </View>
          <Text style={[{ flex: 1, paddingVertical: 12, color: step.completed ? theme.textSub : theme.textMain, fontSize: 14.5, lineHeight: 21, fontWeight: step.completed ? '500' : '600', textDecorationLine: step.completed ? 'line-through' : 'none' }, rtlTextStyle(step.text)]}>{step.text}</Text>
        </TouchableOpacity>
      ))}
      {canAdd ? (
        <View style={[ROW, { borderTopWidth: steps.length ? 1 : 0, borderTopColor: theme.border }]}>
          {/* The same as enter: adds the step, and the keyboard stays for the next one. */}
          <TouchableOpacity onPress={() => { add(); input.current?.focus(); }} hitSlop={14} accessibilityRole="button" accessibilityLabel={tr('Add step...')} style={{ width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: text.trim() ? color : 'transparent' }}>
            <Feather name="plus" size={text.trim() ? 13 : 16} color={text.trim() ? inkOn(color) : theme.textSub} />
          </TouchableOpacity>
          <TextInput
            ref={input}
            value={text}
            onChangeText={setText}
            onSubmitEditing={add}
            onBlur={add}
            submitBehavior="submit"
            returnKeyType="done"
            placeholder={tr('Add step...')}
            placeholderTextColor={theme.textSub}
            style={[{ flex: 1, paddingVertical: 12, color: theme.textMain, fontSize: 14.5, fontWeight: '600' }, persianSafeInputStyle, rtlInputStyle(text)]}
          />
        </View>
      ) : null}
    </View>
  );
}
