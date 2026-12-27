/**
 * What the strength sheet shows: the last 30 days as bars, then every habit. A component of its
 * own so that it is worked out only while the sheet is open: 30 days of every habit's score is
 * by far the heaviest thing on the Habits tab.
 */
import React, { useMemo, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import Feather from '@expo/vector-icons/Feather';
import { addDays, getFormatDateStr } from '../../lib/days';
import { calculateGlobalStrength, MAX_EXTRA, calculateStrengthScore, strengthLines } from '../../lib/habitScore';
import { decimal, percentText, signed, tr } from '../../lib/i18n';
import { dirIcon } from '../../lib/rtl';
import { strengthColor, type Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import type { Habit } from '../../store/useAppStore';
import { EmptyState } from '../EmptyState';
import { SheetPull, SheetScroll } from '../motion/Sheet';
import { StrengthGuide } from './StrengthGuide';

export function StrengthHistory({ habits, theme, ascending, onSort, onClose }: {
  habits: Habit[]; theme: Theme; ascending: boolean; onSort: () => void; onClose: () => void;
}) {
  const [guide, setGuide] = useState(false);
  // Global strength as of each day.
  const points = useMemo(() => {
    const today = getFormatDateStr();
    return Array.from({ length: 30 }, (_, day) => ({ day, score: calculateGlobalStrength(habits, addDays(today, day - 29)) }));
  }, [habits]);

  // Same set as calculateGlobalStrength: active + kept retired;
  // vanished retired and archived (long-paused) are excluded.
  const active = habits.filter(h => h.status === 'active');
  const retired = habits.filter(h => h.status === 'retired' && !h.vanished);
  if (active.length + retired.length === 0) {
    return <EmptyState compact scene="sprout" title={tr('No habits yet.')} body={tr('Strength starts counting with the first one.')} theme={theme} />;
  }

  const current = points[points.length - 1].score;
  const past = points[0].score;
  const diff = current - past;
  const diffLabel = signed(diff);
  const diffColor = diff > 0 ? theme.success : diff < 0 ? theme.danger : theme.textSub;

  const max = Math.max(100, ...points.map(p => p.score));

  if (guide) return <StrengthGuide habits={habits} total={current} theme={theme} onBack={() => setGuide(false)} />;

  return (
    <>
      <SheetPull>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
          <View>
            <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 2, textTransform: 'uppercase', marginBottom: 6 }}>{tr('Strength')}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
              <Text style={{ color: strengthColor(current, theme, theme.success), fontSize: 56, fontWeight: '900', letterSpacing: -3 }}>{percentText(current)}</Text>
              <Text style={{ color: diffColor, fontSize: 14, fontWeight: '800' }}>{diffLabel} <Text style={{ color: theme.textSub, fontWeight: '600' }}>{tr('in 30 days')}</Text></Text>
            </View>
          </View>
          <TouchableOpacity onPress={onClose} hitSlop={15}>
            <Feather name="x" size={22} color={theme.textSub} />
          </TouchableOpacity>
        </View>

        {/* Sparkline — vertical bars */}
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 140, gap: 2, marginBottom: 10 }}>
          {points.map(p => {
            const color = strengthColor(p.score, theme, theme.success);
            return <View key={p.day} style={{ flex: 1, height: `${Math.max(2, (p.score / max) * 100)}%`, backgroundColor: color, opacity: 0.75, borderRadius: 1 }} />;
          })}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 20 }}>
          <Text style={{ fontSize: 10, color: theme.textSub, opacity: 0.5, fontWeight: '700' }}>{tr('30 days ago')}</Text>
          <Text style={{ fontSize: 10, color: theme.textSub, opacity: 0.5, fontWeight: '700' }}>{tr('today')}</Text>
        </View>
      </SheetPull>
      <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setGuide(true); }} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 14, marginBottom: 20, borderRadius: 12, borderWidth: 1, borderColor: theme.border }}>
        <Feather name="help-circle" size={15} color={theme.textSub} />
        <Text style={{ flex: 1, color: theme.textMain, fontSize: 13, fontWeight: '700' }}>{tr('How it is counted')}</Text>
        <Feather name={dirIcon('chevron-right')} size={15} color={theme.textSub} />
      </TouchableOpacity>

      {/* Per-habit breakdown — sortable, so weak habits surface
          on their own (this replaced the nagging weekly review). */}
      {(() => {
        const scoredHabits = strengthLines(active, getFormatDateStr())
          .map(({ habit: h, score: s, extra, share }) => ({ h, s, extra, share }))
          .sort((a, b) => ascending ? a.s - b.s : b.s - a.s);
        return (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 2, textTransform: 'uppercase' }}>{tr('By habit')}</Text>
              <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onSort(); }} hitSlop={10} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Feather name={ascending ? 'arrow-up' : 'arrow-down'} size={11} color={theme.textSub} />
                <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '800', letterSpacing: 0.3 }}>{ascending ? tr('Lowest first') : tr('Highest first')}</Text>
              </TouchableOpacity>
            </View>
            {/* Only the habit list scrolls — score + sparkline above stay
                fixed. flexShrink lets it shrink to fit inside the sheet's
                bounded (maxHeight) height, giving it a definite frame to
                scroll within instead of overflowing off-screen. */}
            <SheetScroll style={{ flexShrink: 1 }} showsVerticalScrollIndicator nestedScrollEnabled contentContainerStyle={{ gap: 10 }}>
              {scoredHabits.map(({ h, s, extra, share }) => {
                const c = strengthColor(s, theme, h.color);
                return (
                  <View key={h.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <Feather name={h.icon} size={14} color={h.color} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: theme.textMain, fontSize: 13, fontWeight: '700' }} numberOfLines={1}>{h.title}</Text>
                      {/* Only where its part in the total isn't the usual one. */}
                      {extra > 0 || share < 0.95 ? (
                        <Text style={{ color: theme.textSub, fontSize: 10.5, fontWeight: '600', marginTop: 1 }}>
                          {extra > 0 ? tr('Counts {share} times', { share: decimal(1 + extra / MAX_EXTRA) }) : tr('New: {percent} for now', { percent: percentText(Math.round(share * 100)) })}
                        </Text>
                      ) : null}
                    </View>
                    <View style={{ width: 80, height: 4, borderRadius: 2, backgroundColor: theme.border, overflow: 'hidden' }}>
                      <View style={{ width: `${s}%`, height: '100%', backgroundColor: c }} />
                    </View>
                    <Text style={{ color: c, fontSize: 12, fontWeight: '900', minWidth: 36, textAlign: 'right' }}>{percentText(s)}</Text>
                  </View>
                );
              })}
              {/* All retired habits collapse into ONE muted row —
                  their earned score can lift the grade (never lower it),
                  but they're a single "done" line, not clutter. */}
              {retired.length > 0 && (() => {
                const rScores = retired.map(h => calculateStrengthScore(h, getFormatDateStr()));
                const rAvg = rScores.length ? Math.round(rScores.reduce((a, b) => a + b, 0) / rScores.length) : 0;
                return (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4, paddingTop: 12, borderTopWidth: 1, borderTopColor: theme.border }}>
                    <Feather name="award" size={14} color={theme.textSub} />
                    <Text style={{ flex: 1, color: theme.textSub, fontSize: 13, fontWeight: '800', fontStyle: 'italic' }} numberOfLines={1}>{tr('Retired · {count}', { count: retired.length })}</Text>
                    <View style={{ width: 80, height: 4, borderRadius: 2, backgroundColor: theme.border, overflow: 'hidden' }}>
                      <View style={{ width: `${rAvg}%`, height: '100%', backgroundColor: theme.textSub }} />
                    </View>
                    <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '900', minWidth: 36, textAlign: 'right' }}>{percentText(rAvg)}</Text>
                  </View>
                );
              })()}
            </SheetScroll>
          </>
        );
      })()}
    </>
  );
}
