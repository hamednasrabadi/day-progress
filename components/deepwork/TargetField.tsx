/**
 * What a session is for: one box that searches tasks, habits and goals at once, with
 * today's tasks and the latest targets on top. Typing something new names a free session.
 */
import React, { useMemo } from 'react';
import { ScrollView, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { getFormatDateStr } from '../../lib/days';
import { targetGroups, type Target, type TargetGroup } from '../../lib/deepWorkTargets';
import { ratio, tr } from '../../lib/i18n';
import { Text, TextInput } from '../../lib/typography';
import { useAppStore } from '../../store/useAppStore';
import { formatDisplayDate, persianSafeInputStyle, rtlInputStyle, rtlTextStyle, type Theme } from '../tasks/shared';

const GROUP_TITLES: Record<TargetGroup['key'], string> = { today: tr('TODAY'), recent: tr('RECENT'), tasks: tr('TASKS'), habits: tr('HABITS'), goals: tr('GOALS') };
/** Enough to scroll through; past this, typing is quicker, and the list says so. */
const MAX_PER_GROUP = 40;

export function TargetField({ theme, target, query, onQuery, onPick }: {
  theme: Theme; target: Target | null; query: string; onQuery: (text: string) => void; onPick: (target: Target | null) => void;
}) {
  const tasks = useAppStore(s => s.tasks);
  const habits = useAppStore(s => s.habits);
  const challenges = useAppStore(s => s.challenges);
  const sessions = useAppStore(s => s.deepWorkSessions);
  const calSystem = useAppStore(s => s.calendarType);
  const groups = useMemo(
    () => targetGroups({ tasks, habits, challenges, sessions, today: getFormatDateStr(), now: Date.now(), query }),
    [tasks, habits, challenges, sessions, query]);
  const fill = theme.isDark ? '#111' : theme.bg;
  const pick = (t: Target | null) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onPick(t); };

  if (target) return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14, borderRadius: 12, marginBottom: 22, backgroundColor: fill, borderWidth: 1, borderColor: target.color ?? theme.border }}>
      <View style={{ width: 4, height: 24, borderRadius: 2, backgroundColor: target.color ?? theme.textSub }} />
      <Text numberOfLines={2} style={[{ flex: 1, color: theme.textMain, fontSize: 15, fontWeight: '700', paddingVertical: 14 }, rtlTextStyle(target.title)]}>{target.title}</Text>
      <TouchableOpacity onPress={() => pick(null)} accessibilityRole="button" accessibilityLabel={tr('Change target')} style={{ padding: 14 }}>
        <Feather name="x" size={17} color={theme.textSub} />
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={{ marginBottom: 22 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: fill, borderRadius: 12, paddingHorizontal: 14, marginBottom: 8 }}>
        <Feather name="search" size={15} color={theme.textSub} />
        <TextInput
          value={query}
          onChangeText={onQuery}
          placeholder={tr('Find a target, or name your own')}
          placeholderTextColor={theme.textSub}
          style={[{ flex: 1, color: theme.textMain, paddingVertical: 14, fontSize: 15, fontWeight: '600' }, persianSafeInputStyle, rtlInputStyle(query)]}
        />
      </View>
      <ScrollView style={{ maxHeight: 232 }} showsVerticalScrollIndicator={false} nestedScrollEnabled keyboardShouldPersistTaps="handled">
        {query.trim() ? <Row theme={theme} target={{ intent: 'free', title: query.trim() }} sub={tr('Free focus')} onPress={pick} /> : null}
        {groups.map(({ key, items }) => (
          <View key={key}>
            <Text style={{ color: theme.textSub, fontSize: 9, fontWeight: '900', letterSpacing: 1.3, marginTop: 12, marginBottom: 4, marginHorizontal: 4 }}>{GROUP_TITLES[key]}</Text>
            {items.slice(0, MAX_PER_GROUP).map(t => (
              <Row
                key={t.id} theme={theme} target={t} onPress={pick}
                sub={t.progress ? `${ratio(t.progress.current, t.progress.target)} ${t.progress.unit}` : t.day ? formatDisplayDate(t.day, calSystem) : undefined}
              />
            ))}
            {items.length > MAX_PER_GROUP ? <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '600', margin: 8 }}>{tr('{count} more. Type to find one.', { count: items.length - MAX_PER_GROUP })}</Text> : null}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

function Row({ theme, target, sub, onPress }: { theme: Theme; target: Target; sub?: string; onPress: (t: Target) => void }) {
  return (
    <TouchableOpacity onPress={() => onPress(target)} activeOpacity={0.7} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: theme.border }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: target.color ?? theme.textSub }} />
      <Text numberOfLines={1} style={[{ flex: 1, color: theme.textMain, fontSize: 14, fontWeight: '600' }, rtlTextStyle(target.title)]}>{target.title}</Text>
      {sub ? <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '600' }}>{sub}</Text> : null}
    </TouchableOpacity>
  );
}
