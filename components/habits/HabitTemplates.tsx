/** Ready-made habits: + adds one as it is, a tap on its text opens it in the editor first. */
import React, { useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Feather } from '@expo/vector-icons';
import { ScrollView } from 'react-native-gesture-handler';
import { DOT, num, tr } from '../../lib/i18n';
import { scheduleText } from '../../lib/habitText';
import { HABIT_TEMPLATES, TEMPLATE_CATEGORIES, type HabitTemplate, type TemplateCategory } from '../../lib/habitTemplates';
import { hexToRgba, type Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import type { Habit } from '../../store/useAppStore';

/** Morning templates in the morning, evening ones at night. */
const categoryNow = (hour: number): TemplateCategory => (hour < 11 ? 'morning' : hour < 18 ? 'focus' : 'evening');

export function HabitTemplates({ habits, theme, onAdd, onEdit }: {
  habits: Habit[]; theme: Theme; onAdd: (template: HabitTemplate) => void; onEdit: (template: HabitTemplate) => void;
}) {
  const [category, setCategory] = useState(() => categoryNow(new Date().getHours()));
  const has = (t: HabitTemplate) => habits.some(h => h.status === 'active' && h.title === t.title);
  return (
    <View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 24 }} style={{ marginHorizontal: -24, marginBottom: 14, flexGrow: 0 }}>
        {TEMPLATE_CATEGORIES.map(({ id, label }) => {
          const on = id === category;
          return (
            <TouchableOpacity key={id} onPress={() => { Haptics.selectionAsync(); setCategory(id); }} accessibilityRole="tab" accessibilityState={{ selected: on }}
              style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 100, borderWidth: 1, borderColor: on ? theme.textMain : theme.border, backgroundColor: on ? theme.textMain : 'transparent' }}>
              <Text style={{ color: on ? theme.bg : theme.textSub, fontSize: 13, fontWeight: '800' }}>{label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
      {HABIT_TEMPLATES.filter(t => t.category === category).map((t, i) => {
        const added = has(t);
        const facts = [scheduleText(t, !!t.intervalDays), tr(t.timeBlock), ...(t.targetCount > 1 ? [`${num(t.targetCount)} ${t.unit}`] : [])].join(DOT);
        return (
          <View key={t.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderTopColor: theme.border }}>
            <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: hexToRgba(t.color, 0.14) }}>
              <Feather name={t.icon} size={17} color={t.color} />
            </View>
            <TouchableOpacity onPress={() => onEdit(t)} disabled={added} activeOpacity={0.7} accessibilityRole="button" accessibilityHint={tr('Opens it to change before adding')} style={{ flex: 1 }}>
              <Text style={{ color: theme.textMain, fontSize: 15, fontWeight: '800' }}>{t.title}</Text>
              <Text style={{ color: theme.textSub, fontSize: 12.5, fontWeight: '500', lineHeight: 19, marginTop: 2 }}>{t.description}</Text>
              <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '700', marginTop: 4 }}>{facts}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => onAdd(t)} disabled={added} hitSlop={8} accessibilityRole="button" accessibilityLabel={added ? tr('{title}, added', { title: t.title }) : tr('Add {title}', { title: t.title })}
              style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', borderWidth: added ? 0 : 1, borderColor: theme.border, backgroundColor: added ? hexToRgba(theme.success, 0.14) : theme.bg }}>
              <Feather name={added ? 'check' : 'plus'} size={17} color={added ? theme.success : theme.textMain} />
            </TouchableOpacity>
          </View>
        );
      })}
    </View>
  );
}
