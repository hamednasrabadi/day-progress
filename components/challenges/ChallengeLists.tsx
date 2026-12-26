/**
 * The Challenges tab: what is running, what was won, what was buried. One tap on a card
 * opens the challenge, whichever list it is in.
 */
import React, { useMemo, useRef, useState } from 'react';
import { ScrollView, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { CalendarSystem, Challenge } from '../../store/useAppStore';
import { num, tr } from '../../lib/i18n';
import { hexToRgba, type Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import { EmptyState } from '../EmptyState';
import { ChallengeCard, isRunning, isWaiting } from './ChallengeCard';

type List = 'running' | 'won' | 'buried';

const Tile = ({ icon, title, sub, theme, onPress }: { icon: React.ComponentProps<typeof Feather>['name']; title: string; sub: string; theme: Theme; onPress: () => void }) => (
  <TouchableOpacity
    onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onPress(); }} activeOpacity={0.85} accessibilityRole="button"
    style={{ flex: 1, paddingVertical: 12, paddingHorizontal: 12, borderRadius: 14, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, flexDirection: 'row', alignItems: 'center', gap: 10 }}
  >
    <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: hexToRgba(theme.textMain, 0.08), alignItems: 'center', justifyContent: 'center' }}>
      <Feather name={icon} size={13} color={theme.textMain} />
    </View>
    <View style={{ flex: 1 }}>
      <Text numberOfLines={1} style={{ color: theme.textMain, fontSize: 13, fontWeight: '800', letterSpacing: -0.2 }}>{title}</Text>
      <Text numberOfLines={1} style={{ color: theme.textSub, fontSize: 11, fontWeight: '600', marginTop: 1 }}>{sub}</Text>
    </View>
  </TouchableOpacity>
);

export function ChallengeLists({ challenges, theme, calSystem, achievements, unsettled, sweep, onOpen, onHold, onLog, onLedger, onAchievements, onTrash, onSeeWon, onPresets, onAdd }: {
  challenges: Challenge[]; theme: Theme; calSystem: CalendarSystem;
  /** How many were earned. */
  achievements: number;
  /** Rewards and punishments still open. */
  unsettled: number;
  /** Changes when the tab is opened: the colours run in again. */
  sweep: number;
  onOpen: (c: Challenge) => void; onHold: (c: Challenge) => void; onLog: (c: Challenge) => void;
  onLedger: () => void; onAchievements: () => void; onTrash: () => void; onSeeWon: () => void; onPresets: () => void; onAdd: () => void;
}) {
  const [picked, setPicked] = useState<List>('running');
  const scroll = useRef<ScrollView>(null);
  const waitingY = useRef(0);
  const by = useMemo(() => ({
    running: challenges.filter(isRunning),
    waiting: challenges.filter(isWaiting),
    won: challenges.filter(c => c.deadState === 'achieved').sort((a, b) => (b.achievedAt ?? 0) - (a.achievedAt ?? 0)),
    buried: challenges.filter(c => c.deadState === 'buried').sort((a, b) => (b.buriedAt ?? 0) - (a.buriedAt ?? 0)),
    trash: challenges.filter(c => c.deadState === 'trash'),
  }), [challenges]);
  // Nothing has ended yet: one list, no need to choose.
  const hasPast = by.won.length + by.buried.length + by.trash.length > 0;
  const list = hasPast ? picked : 'running';

  const pick = (next: List) => {
    if (next === list) { scroll.current?.scrollTo({ y: 0, animated: true }); return; }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setPicked(next);
    scroll.current?.scrollTo({ y: 0, animated: false });
    if (next === 'won') onSeeWon();
  };
  const pill = (id: List, label: string, count: number) => {
    const on = list === id;
    return (
      <TouchableOpacity key={id} onPress={() => pick(id)} accessibilityRole="tab" accessibilityState={{ selected: on }}
        style={{ flexDirection: 'row', gap: 6, paddingHorizontal: 15, paddingVertical: 8, borderRadius: 20, backgroundColor: on ? theme.textMain : theme.surface, borderWidth: 1, borderColor: on ? theme.textMain : theme.border }}>
        <Text style={{ color: on ? theme.bg : theme.textSub, fontSize: 12, fontWeight: '800' }}>{label}</Text>
        {count ? <Text style={{ color: on ? theme.bg : theme.textSub, fontSize: 12, fontWeight: '600', opacity: 0.65 }}>{num(count)}</Text> : null}
      </TouchableOpacity>
    );
  };
  const cards = (items: Challenge[]) => items.map((c, i) => (
    <ChallengeCard key={`${c.id}-${sweep}`} challenge={c} theme={theme} calSystem={calSystem} index={i} onOpen={onOpen} onHold={onHold} onLog={onLog} />
  ));
  const ledger = <Tile icon="book" title={tr('The Ledger')} sub={unsettled ? tr('{ledgerUnsettled} to settle', { ledgerUnsettled: unsettled }) : tr('All settled')} theme={theme} onPress={onLedger} />;
  const tiles = (...shown: React.ReactNode[]) => shown.some(Boolean) ? <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>{shown}</View> : null;

  return (
    <View style={{ flex: 1 }}>
      {hasPast ? (
        <View style={{ paddingBottom: 12 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
            {pill('running', tr('tab|Running'), by.running.length)}
            {pill('won', tr('Achieved'), by.won.length)}
            {pill('buried', tr('tab|Graveyard'), by.buried.length)}
          </ScrollView>
        </View>
      ) : null}
      <ScrollView ref={scroll} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 110 }} showsVerticalScrollIndicator={false}>
        {list === 'running' ? (
          <>
            {tiles(
              by.waiting.length ? <Tile key="waiting" icon="flag" title={tr('Your call')} sub={tr(by.waiting.length === 1 ? '{count} challenge' : '{count} challenges', { count: by.waiting.length })} theme={theme}
                onPress={() => (by.waiting.length === 1 ? onOpen(by.waiting[0]) : scroll.current?.scrollTo({ y: waitingY.current - 8, animated: true }))} /> : null,
              unsettled ? <React.Fragment key="ledger">{ledger}</React.Fragment> : null,
            )}
            {by.running.length ? cards(by.running) : by.waiting.length ? null : (
              <EmptyState scene="flag" title={hasPast ? tr('Nothing is running right now.') : tr('No lines drawn.')} body={tr('A line has a target, a deadline, and a record. You hold it, or you don’t.')} theme={theme}>
                <TouchableOpacity onPress={onPresets} style={{ paddingHorizontal: 24, paddingVertical: 14, borderRadius: 12, backgroundColor: theme.textMain, flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 26, marginBottom: 14 }}>
                  <Feather name="grid" size={14} color={theme.bg} />
                  <Text style={{ color: theme.bg, fontSize: 13, fontWeight: '900', letterSpacing: 1 }}>{tr('BROWSE PRESETS')}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={onAdd} hitSlop={{ top: 10, bottom: 10, left: 20, right: 20 }}>
                  <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '700', letterSpacing: 0.5 }}>{tr('or draw your own →')}</Text>
                </TouchableOpacity>
              </EmptyState>
            )}
            {by.waiting.length ? (
              <View onLayout={e => { waitingY.current = e.nativeEvent.layout.y; }} style={{ marginTop: by.running.length ? 18 : 0 }}>
                <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: '800' }}>{tr('Your call')}</Text>
                <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '500', marginTop: 2, marginBottom: 12 }}>{tr('Their deadline has passed.')}</Text>
                {cards(by.waiting)}
              </View>
            ) : null}
          </>
        ) : list === 'won' ? (
          <>
            {tiles(
              <Tile key="achievements" icon="award" title={tr('Dossier')} sub={tr(achievements === 1 ? '{count} achievement' : '{count} achievements', { count: achievements })} theme={theme} onPress={onAchievements} />,
              <React.Fragment key="ledger">{ledger}</React.Fragment>,
            )}
            {by.won.length ? cards(by.won) : <EmptyState scene="summit" title={tr('Nothing completed yet.')} body={tr('Every challenge you carry to the end stays here.')} theme={theme} />}
          </>
        ) : (
          <>
            {by.buried.length ? cards(by.buried) : <EmptyState scene="headstone" title={tr('The graveyard is empty.')} body={tr('What you bury rests here. Not deleted — remembered.')} theme={theme} />}
            {by.trash.length ? (
              <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onTrash(); }} accessibilityRole="button" style={{ alignSelf: 'center', marginTop: 14, padding: 12 }}>
                <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '700' }}>{tr('Trash · {count}', { count: by.trash.length })}</Text>
              </TouchableOpacity>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}
