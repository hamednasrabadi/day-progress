/** The line at the bottom of the tab: type a task, press enter. */
import React, { useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import { tr } from '../../lib/i18n';
import { useTabBarMetrics } from '../../lib/tabBarMetrics';
import { arriveRows } from '../../lib/rowMotion';
import { addTask } from '../../lib/taskActions';
import { TextInput } from '../../lib/typography';
import { persianSafeInputStyle, rtlInputStyle, type Theme } from './shared';

export function QuickAddBar({ theme, onAdded }: { theme: Theme; onAdded: () => void }) {
  const [text, setText] = useState('');
  // With the keyboard up the bar moves by its height minus `opened`: the tab bar's real
  // height, which already holds the safe area. The hook only fills in until it is measured.
  const measured = useTabBarMetrics(s => s.height);
  const estimate = useBottomTabBarHeight();
  const add = () => {
    const isVoid = text === ' ';
    if (!isVoid && !text.trim()) return;
    Haptics.impactAsync(isVoid ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium);
    arriveRows(() => [addTask({ text: isVoid ? text : text.trim() })]);
    setText('');
    if (!isVoid) onAdded();
  };
  return (
    <KeyboardStickyView offset={{ closed: 0, opened: measured || estimate }}>
      <View style={{ paddingHorizontal: 20, paddingVertical: 12, backgroundColor: theme.surface, borderTopWidth: 1, borderTopColor: theme.border }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: theme.bg, borderRadius: 16, paddingHorizontal: 16, borderWidth: 1, borderColor: theme.border }}>
          <TextInput style={[{ flex: 1, color: theme.textMain, fontSize: 15, paddingVertical: 16, fontWeight: '600' }, persianSafeInputStyle, rtlInputStyle(text)]} placeholder={tr('Quick add to inbox...')} placeholderTextColor={theme.textSub} value={text} onChangeText={setText} onSubmitEditing={add} returnKeyType="done" />
          <TouchableOpacity onPress={add} disabled={!text} hitSlop={15} style={{ opacity: text ? 1 : 0.3, padding: 8 }}>
            <Feather name="arrow-up-circle" size={24} color={theme.textMain} />
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardStickyView>
  );
}
