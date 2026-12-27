/** How the strength numbers come about (lib/habitScore), and what helps right now. A page of the strength sheet. */
import React, { useMemo } from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { getFormatDateStr } from '../../lib/days';
import { strengthLines, strengthTips, type StrengthTip } from '../../lib/habitScore';
import { num, percentText, tr } from '../../lib/i18n';
import { dirIcon } from '../../lib/rtl';
import { hexToRgba, type Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import type { Habit } from '../../store/useAppStore';
import { SheetPull, SheetScroll } from '../motion/Sheet';

const tipText = (tip: StrengthTip): string =>
  tip.kind === 'graceUsed' ? tr("This week's free miss is used. Another one takes 6 points.")
    : tip.kind === 'nearFull' ? tr(tip.completions === 1 ? 'One more completion to 100.' : '{count} more completions to 100.', { count: tip.completions })
      : tr('Picking this one up again would raise the total most.');

const Part = ({ title, theme, children }: { title: string; theme: Theme; children: React.ReactNode }) => (
  <View style={{ marginBottom: 22 }}>
    <Text style={{ color: theme.textMain, fontSize: 15, fontWeight: '800', marginBottom: 4 }}>{title}</Text>
    {children}
  </View>
);

export function StrengthGuide({ habits, total, theme, onBack }: { habits: Habit[]; total: number; theme: Theme; onBack: () => void }) {
  const tips = useMemo(() => strengthTips(strengthLines(habits, getFormatDateStr())), [habits]);
  const body = { color: theme.textSub, fontSize: 13.5, fontWeight: '500', lineHeight: 21 } as const;
  return (
    <>
      <SheetPull>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 20 }}>
          <TouchableOpacity onPress={onBack} hitSlop={15} accessibilityRole="button" accessibilityLabel={tr('Back')}>
            <Feather name={dirIcon('chevron-left')} size={22} color={theme.textMain} />
          </TouchableOpacity>
          <Text style={{ flex: 1, color: theme.textMain, fontSize: 20, fontWeight: '900', letterSpacing: -0.4 }}>{tr('How strength is counted')}</Text>
          <Text style={{ color: theme.textSub, fontSize: 15, fontWeight: '800' }}>{percentText(total)}</Text>
        </View>
      </SheetPull>
      <SheetScroll style={{ flexShrink: 1 }} showsVerticalScrollIndicator={false}>
        {tips.length > 0 && (
          <View style={{ marginBottom: 24, paddingHorizontal: 14, borderRadius: 14, backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border }}>
            {tips.map((tip, i) => (
              <View key={tip.kind} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: theme.border }}>
                <Feather name={tip.habit.icon} size={16} color={tip.habit.color} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ color: theme.textMain, fontSize: 13.5, fontWeight: '800' }}>{tip.habit.title}</Text>
                  <Text style={{ color: theme.textSub, fontSize: 12.5, fontWeight: '600', lineHeight: 19 }}>{tipText(tip)}</Text>
                </View>
              </View>
            ))}
          </View>
        )}
        <Part theme={theme} title={tr('One habit')}>
          <Text style={body}>{tr('Every completion adds points until 100: 5 for a daily habit, up to 12 for one you do three times a week or less.')}</Text>
        </Part>
        <Part theme={theme} title={tr('A missed day')}>
          <Text style={body}>{tr('The first miss or skip of each week is free. Every other one takes 6 points. The week starts on Sunday.')}</Text>
        </Part>
        <Part theme={theme} title={tr('After 100')}>
          <Text style={body}>{tr("The habit's own score stays at 100, but going on still lifts the total, at a quarter of the usual pace. Each completion makes the habit count for more, up to twice. Misses take that extra away just as slowly, so it softens a bad week.")}</Text>
          <View style={{ flexDirection: 'row', height: 10, gap: 3, marginTop: 14 }}>
            <View style={{ flex: 4, borderRadius: 5, backgroundColor: theme.success }} />
            <View style={{ flex: 2, borderRadius: 5, backgroundColor: hexToRgba(theme.success, 0.18), overflow: 'hidden' }}>
              <View style={{ width: '55%', height: '100%', borderRadius: 5, backgroundColor: hexToRgba(theme.success, 0.5) }} />
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 3, marginTop: 5 }}>
            <View style={{ flex: 4, flexDirection: 'row', justifyContent: 'space-between' }}>
              {['0', '100'].map(n => <Text key={n} style={{ color: theme.textSub, fontSize: 11, fontWeight: '700' }}>{num(n)}</Text>)}
            </View>
            <Text style={{ flex: 2, color: theme.textSub, fontSize: 11, fontWeight: '700', textAlign: 'right' }}>{tr('counts twice')}</Text>
          </View>
        </Part>
        <Part theme={theme} title={tr('The total')}>
          <Text style={body}>{tr('The average of your active habits. A new habit counts a little more each day for its first weeks, so starting one does not pull the total down.')}</Text>
        </Part>
        <Part theme={theme} title={tr('Keeping it')}>
          {[
            tr("Can't do it today? One rest day costs nothing. Several in a row do."),
            tr('Going away for a while? Archive the habit and its score waits for you.'),
            tr('Too much? Fewer days or a smaller target keep the score you have.'),
          ].map(line => (
            <View key={line} style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
              <View style={{ width: 4, height: 4, borderRadius: 2, marginTop: 9, backgroundColor: theme.textSub }} />
              <Text style={[body, { flex: 1 }]}>{line}</Text>
            </View>
          ))}
        </Part>
      </SheetScroll>
    </>
  );
}
