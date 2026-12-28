/** What happened in a project, newest first: a line each, folded away until asked for. */
import React, { useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { ACTIVITY_SHOWN, activityOf, type Activity, type Circle, type GroupProject } from '../../lib/circles/rules';
import { getFormatDateStr } from '../../lib/days';
import { tr } from '../../lib/i18n';
import { clockTime, dayLabel } from '../../lib/i18n/dates';
import { Text } from '../../lib/typography';
import { useAppStore } from '../../store/useAppStore';
import type { Theme } from '../tasks/shared';
import { START, isolate } from './shared';

/** One line in words. Without the name of a person who has left it says "someone". */
export function activityText(a: Activity, circle: Circle, me: string): string {
  const named = (id: string | null) => (id === me ? tr('You') : isolate(circle.members.find((m) => m.id === id)?.name ?? tr('Someone')));
  const name = named(a.userId);
  const task = isolate(a.body);
  switch (a.kind) {
    case 'added': return tr('{name} added “{task}”', { name, task });
    case 'done': return tr('{name} ticked “{task}”', { name, task });
    case 'reopened': return tr('{name} reopened “{task}”', { name, task });
    case 'assigned':
      if (a.otherId && a.otherId === a.userId) return tr('{name} took “{task}”', { name, task });
      return a.otherId === me ? tr('{name} gave “{task}” to you', { name, task }) : tr('{name} gave “{task}” to {other}', { name, task, other: named(a.otherId) });
    case 'blocked': return tr('{name} marked “{task}” as blocked', { name, task });
    case 'commented': return tr('{name} commented on “{task}”', { name, task });
    case 'archived': return tr('{name} archived the project', { name });
    case 'restored': return tr('{name} brought the project back', { name });
  }
}

export function ProjectActivity({ circle, project, me, theme }: { circle: Circle; project: GroupProject; me: string; theme: Theme }) {
  const calendar = useAppStore((s) => s.calendarType);
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const entries = activityOf(project, all ? 30 : ACTIVITY_SHOWN);
  if (!(project.activity ?? []).length) return null;
  const when = (at: number) => {
    const date = new Date(at);
    const day = getFormatDateStr(date);
    return day === getFormatDateStr() ? clockTime(date, undefined, { hour: 'numeric', minute: '2-digit' }) : dayLabel(day, calendar);
  };
  return (
    <View style={{ paddingHorizontal: 6 }}>
      <TouchableOpacity onPress={() => { Haptics.selectionAsync(); setOpen(!open); }} activeOpacity={0.7} accessibilityRole="button" accessibilityState={{ expanded: open }} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40 }}>
        <Feather name={open ? 'chevron-down' : 'chevron-right'} size={14} color={theme.textSub} />
        <Text style={{ color: theme.textSub, fontSize: 12.5, fontWeight: '700' }}>{tr('Activity')}</Text>
      </TouchableOpacity>
      {open ? (
        <View style={{ paddingBottom: 8 }}>
          {entries.map((a) => (
            <View key={a.id} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 5 }}>
              <Text style={{ flex: 1, color: theme.textSub, fontSize: 13, fontWeight: '600', lineHeight: 19, textAlign: 'left' }}>{START + activityText(a, circle, me)}</Text>
              <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '600', marginTop: 2 }}>{when(a.at)}</Text>
            </View>
          ))}
          {!all && (project.activity ?? []).length > ACTIVITY_SHOWN ? (
            <TouchableOpacity onPress={() => setAll(true)} hitSlop={8} accessibilityRole="button" style={{ alignSelf: 'flex-start', paddingVertical: 6 }}>
              <Text style={{ color: theme.textMain, fontSize: 12.5, fontWeight: '700' }}>{tr('Show more')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
