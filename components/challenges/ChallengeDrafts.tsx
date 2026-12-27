/**
 * Challenges drafted from the person's own work (lib/challengeDrafts.ts): a dashed card with the
 * work already on its bar and one button. Pressing it makes a real challenge that starts there.
 */
import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { IS_RTL, tr } from '../../lib/i18n';
import { CHALLENGE_PALETTE } from '../../lib/palette';
import type { Draft, DraftKind } from '../../lib/challengeDrafts';
import { hexToRgba, type Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import Feather from '@expo/vector-icons/Feather';

/** Teal, indigo and green of the challenge palette. */
const COLOR: Record<DraftKind, string> = { focus: CHALLENGE_PALETTE[5], tasks: CHALLENGE_PALETTE[8], chain: CHALLENGE_PALETTE[3] };
export const DRAFT_ICON: Record<DraftKind, React.ComponentProps<typeof Feather>['name']> = { focus: 'clock', tasks: 'check-square', chain: 'repeat' };

export const draftColor = (d: Draft) => COLOR[d.kind];
export const draftUnit = (d: Draft) => (d.kind === 'focus' ? tr('hours') : d.kind === 'tasks' ? tr('tasks') : tr('days'));
export const draftTitle = (d: Draft) => (
  d.kind === 'focus' ? tr('{target} hours of deep work', { target: d.target })
    : d.kind === 'tasks' ? tr('{target} tasks done', { target: d.target })
      : tr('{target} days of {habit} in a row', { target: d.target, habit: d.habit ?? '' })
);
export const draftWhy = (d: Draft) => (
  d.kind === 'focus' ? tr('In the last 7 days you did {n} hours', { n: d.current })
    : d.kind === 'tasks' ? tr('{n} tasks done in the last 7 days', { n: d.current })
      : tr('Your streak is {n} days', { n: d.current })
);

function DraftCard({ draft, theme, onStart }: { draft: Draft; theme: Theme; onStart: (d: Draft) => void }) {
  const color = draftColor(draft);
  const pct = Math.min(1, draft.current / draft.target);
  return (
    <View style={{ minHeight: 88, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderStyle: 'dashed', borderColor: theme.border, flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingLeft: 14, paddingRight: 18, gap: 12, marginBottom: 10 }}>
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, width: `${pct * 100}%`, ...(IS_RTL ? { right: 0 } : { left: 0 }) }}>
        <LinearGradient
          colors={[hexToRgba(color, 0.05), hexToRgba(color, theme.isDark ? 0.24 : 0.19)] as [string, string]}
          start={{ x: IS_RTL ? 1 : 0, y: 0 }} end={{ x: IS_RTL ? 0 : 1, y: 0 }} style={StyleSheet.absoluteFill}
        />
      </View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={2} style={{ color: theme.textMain, fontSize: 16, fontWeight: '800', letterSpacing: -0.2 }}>{draftTitle(draft)}</Text>
        <Text numberOfLines={2} style={{ color: hexToRgba(theme.textMain, 0.7), fontSize: 12, fontWeight: '600', marginTop: 4 }}>{draftWhy(draft)}</Text>
      </View>
      <TouchableOpacity
        onPress={() => onStart(draft)} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={`${tr('Start')}: ${draftTitle(draft)}`}
        style={{ paddingHorizontal: 20, paddingVertical: 11, borderRadius: 22, backgroundColor: theme.textMain }}
      >
        <Text style={{ color: theme.bg, fontSize: 14, fontWeight: '800' }}>{tr('Start')}</Text>
      </TouchableOpacity>
    </View>
  );
}

export function Drafts({ drafts, theme, onStart, first }: { drafts: Draft[]; theme: Theme; onStart: (d: Draft) => void; first?: boolean }) {
  if (!drafts.length) return null;
  return (
    <View style={{ marginTop: first ? 4 : 8 }}>
      <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '800', marginTop: first ? 0 : 10, marginBottom: 9, marginHorizontal: 2 }}>{tr('Ideas from your own work')}</Text>
      {drafts.map(d => <DraftCard key={d.kind} draft={d} theme={theme} onStart={onStart} />)}
    </View>
  );
}
