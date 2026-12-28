/**
 * The Challenges tab: what is running, what was won, what was buried. One tap on a card
 * opens the challenge, whichever list it is in.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, TouchableOpacity, View } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import type { CalendarSystem, Challenge } from '../../store/useAppStore';
import { num, tr } from '../../lib/i18n';
import { hexToRgba, type Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import { EmptyState } from '../EmptyState';
import type { Place } from '../motion/Expand';
import { GlidePills } from '../motion/GlidePills';
import { ChallengeCard, isRunning, isWaiting } from './ChallengeCard';
import { Drafts } from './ChallengeDrafts';
import type { Draft } from '../../lib/challengeDrafts';

type List = 'running' | 'won' | 'buried';
const LISTS: List[] = ['running', 'won', 'buried'];
const LABEL: Record<List, string> = { running: tr('tab|Running'), won: tr('Achieved'), buried: tr('tab|Graveyard') };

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

export const ChallengeLists = React.memo(function ChallengeLists({ challenges, theme, calSystem, achievements, ledger, unsettled, sweep, onOpen, onHold, onLog, onLedger, onAchievements, onTrash, onSeeWon, onPresets, onAdd, drafts, onStartDraft, jump }: {
  challenges: Challenge[]; theme: Theme; calSystem: CalendarSystem;
  /** How many were earned. */
  achievements: number;
  /** What the Ledger's tile says; null until the Ledger opens, with the first challenge that ends. */
  ledger: string | null;
  /** Rewards or punishments are still open. */
  unsettled: boolean;
  /** Counts the openings of the tab: the colours run in again at each. */
  sweep: SharedValue<number>;
  onOpen: (c: Challenge, place: Place | null) => void; onHold: (c: Challenge) => void; onLog: (c: Challenge) => void;
  onLedger: () => void; onAchievements: () => void; onTrash: () => void; onSeeWon: () => void; onPresets: () => void; onAdd: () => void;
  /** Started from the person's own work; shown while little is running. */
  drafts: Draft[]; onStartDraft: (d: Draft) => void;
  /** Changes when something has just been started: the list shows Running. */
  jump: number;
}) {
  const [picked, setPicked] = useState<List>('running');
  const scroll = useRef<ScrollView>(null);
  const waitingY = useRef(0);
  useEffect(() => { if (jump) { setPicked('running'); scroll.current?.scrollTo({ y: 0, animated: false }); } }, [jump]);
  const by = useMemo(() => ({
    running: challenges.filter(isRunning),
    waiting: challenges.filter(isWaiting),
    won: challenges.filter(c => c.deadState === 'achieved').sort((a, b) => (b.achievedAt ?? 0) - (a.achievedAt ?? 0)),
    buried: challenges.filter(c => c.deadState === 'buried').sort((a, b) => (b.buriedAt ?? 0) - (a.buriedAt ?? 0)),
    trash: challenges.filter(c => c.deadState === 'trash'),
  }), [challenges]);
  // A tab nobody has used yet is only an invitation.
  const used = challenges.length > 0 || achievements > 0 || ledger !== null;
  const list = used ? picked : 'running';
  const offered = by.running.length < 3 ? drafts : [];

  const pick = (next: List) => {
    if (next === list) { scroll.current?.scrollTo({ y: 0, animated: true }); return; }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setPicked(next);
    scroll.current?.scrollTo({ y: 0, animated: false });
    if (next === 'won') onSeeWon();
  };
  // Held: Achieved opens the report on what was earned, Graveyard opens the trash.
  const hold = (id: List) => {
    if (id === 'won') { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); onAchievements(); }
    else if (id === 'buried') { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); onTrash(); }
  };
  const cards = (items: Challenge[]) => items.map((c, i) => (
    <ChallengeCard key={c.id} sweep={sweep} challenge={c} theme={theme} calSystem={calSystem} index={i} onOpen={onOpen} onHold={onHold} onLog={onLog} />
  ));
  const ledgerTile = <Tile icon="book" title={tr('The Ledger')} sub={ledger ?? ''} theme={theme} onPress={onLedger} />;
  const tiles = (...shown: React.ReactNode[]) => shown.some(Boolean) ? <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>{shown}</View> : null;

  return (
    <View style={{ flex: 1 }}>
      {used ? (
        <View style={{ paddingHorizontal: 20, paddingBottom: 12 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <GlidePills
              ids={LISTS} value={list} onPress={pick} onLongPress={hold} label={id => LABEL[id]}
              style={{ gap: 8 }} chip={{ paddingHorizontal: 15, paddingVertical: 8, borderRadius: 20, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}
              off={{ backgroundColor: theme.surface, borderColor: theme.border }} on={theme.textMain}
            >
              {(id, on) => (
                <>
                  <Text style={{ color: on ? theme.bg : theme.textSub, fontSize: 12, fontWeight: '800' }}>{LABEL[id]}</Text>
                  {by[id].length ? <Text style={{ color: on ? theme.bg : theme.textSub, fontSize: 12, fontWeight: '600', opacity: 0.65 }}>{num(by[id].length)}</Text> : null}
                </>
              )}
            </GlidePills>
          </ScrollView>
        </View>
      ) : null}
      <ScrollView ref={scroll} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 110 }} showsVerticalScrollIndicator={false}>
        {list === 'running' ? (
          <>
            {tiles(
              by.waiting.length ? <Tile key="waiting" icon="flag" title={tr('Your call')} sub={tr(by.waiting.length === 1 ? '{count} challenge' : '{count} challenges', { count: by.waiting.length })} theme={theme}
                onPress={() => (by.waiting.length === 1 ? onOpen(by.waiting[0], null) : scroll.current?.scrollTo({ y: waitingY.current - 8, animated: true }))} /> : null,
              unsettled ? <React.Fragment key="ledger">{ledgerTile}</React.Fragment> : null,
            )}
            {by.running.length ? cards(by.running) : by.waiting.length || offered.length ? null : (
              <EmptyState scene="flag" title={used ? tr('Nothing is running right now.') : tr('No lines drawn.')} body={tr('A line has a target, a deadline, and a record. You hold it, or you don’t.')} theme={theme}>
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
            <Drafts drafts={offered} theme={theme} onStart={onStartDraft} first={!by.running.length && !by.waiting.length} />
            {offered.length && !by.running.length && !by.waiting.length ? (
              <View style={{ alignItems: 'center', gap: 14, marginTop: 14 }}>
                <TouchableOpacity onPress={onPresets} hitSlop={{ top: 8, bottom: 8, left: 16, right: 16 }}>
                  <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '700' }}>{tr('BROWSE PRESETS')}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={onAdd} hitSlop={{ top: 8, bottom: 8, left: 16, right: 16 }}>
                  <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '700', letterSpacing: 0.5 }}>{tr('or draw your own →')}</Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </>
        ) : list === 'won' ? (
          <>
            {tiles(
              <Tile key="achievements" icon="award" title={tr('Dossier')} sub={tr(achievements === 1 ? '{count} achievement' : '{count} achievements', { count: achievements })} theme={theme} onPress={onAchievements} />,
              ledger ? <React.Fragment key="ledger">{ledgerTile}</React.Fragment> : null,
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
});
