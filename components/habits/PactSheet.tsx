/**
 * Everything about the Pact in one sheet: how it stands, what to do when it is over, picking a
 * habit, the past, ending it. Going from one to the other changes the page of the sheet, never
 * the window. The rules are lib/pactRules. Mount it only while it is open.
 */
import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import Feather from '@expo/vector-icons/Feather';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { diffInDays } from '../../lib/days';
import { DOT, ratio, tr } from '../../lib/i18n';
import { dayLabel } from '../../lib/i18n/dates';
import {
  easeHabit, getPactStatus, nextPact, pactChoices, pactDays, pactRequirement, timeUsed, withHabit,
  type Pact, type PactChoice, type PactSnapshot,
} from '../../lib/pactRules';
import { dirIcon, rtlTextStyle } from '../../lib/rtl';
import { hexToRgba, type Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import { useAppStore, type Habit } from '../../store/useAppStore';
import { EmptyState } from '../EmptyState';
import { SheetPull, SheetScroll, type SheetHandle } from '../motion/Sheet';
import { SheetModal } from '../tasks/shared';
import { timeLeftText, type PactStatus } from './PactCard';

type Page = 'home' | 'pick' | 'past' | 'end';

/** How much of a habit's schedule a step asks for. */
const TIER_TEXT = ['', tr('about half of its days'), tr('most of its days'), tr('all of its days')];

/** What the numbers suggest, only when they say something clearly. */
function advice(pact: Pact, status: PactStatus, today: string): string | null {
  if (status.allDone) {
    const used = timeUsed(pact, today);
    return used < 0.4 ? tr('Finished well ahead of schedule. Going deeper is on the table.')
      : used < 0.65 && pact.habits.length < 4 ? tr('Room was managed well. Adding another directive is reasonable.') : null;
  }
  const required = status.habitProgress.reduce((n, h) => n + h.required, 0);
  const completed = status.habitProgress.reduce((n, h) => n + Math.min(h.completed, h.required), 0);
  const short = required ? 1 - completed / required : 1;
  return short < 0.2 ? tr('Close. Same target is worth another attempt.')
    : short > 0.5 && pactChoices(pact, false).includes('lighter') ? tr('The gap was significant. Scaling back is the wise call.') : null;
}

export function PactSheet({ theme, today, onWhisper, onClose }: { theme: Theme; today: string; onWhisper: (text: string) => void; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const sheet = useRef<SheetHandle>(null);
  const habits = useAppStore(s => s.habits);
  const pact = useAppStore(s => s.pact);
  const pactHistory = useAppStore(s => s.pactHistory);
  const setPact = useAppStore(s => s.setPact);
  const calendar = useAppStore(s => s.calendarType);
  const first: Page = pact ? 'home' : 'pick';
  const [page, setPage] = useState<Page>(first);
  const past = pact?.history ?? pactHistory ?? [];
  const dateOf = (day: string) => dayLabel(day, calendar, { weekday: true });

  const go = (to: Page) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setPage(to); };
  const back = page === first ? null : () => go(first);
  useEffect(() => {
    if (page === first) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { setPage(first); return true; });
    return () => sub.remove();
  }, [page, first]);

  /** Every change of the Pact ends here: save, say it in one line, close. */
  const commit = (next: Pact | undefined, line: string) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    sheet.current?.close();
    setPact(next);
    onWhisper(line);
  };

  const title = page === 'past' ? tr('Pact History') : page === 'end' ? tr('Dissolve The Pact') : page === 'pick' ? (pact ? tr('Add to The Pact') : tr('Start The Pact')) : tr('The Pact');
  return (
    <SheetModal ref={sheet} visible onClose={onClose} onBack={back ?? undefined} theme={theme} maxHeight="88%" bottom={insets.bottom}>
      <SheetPull>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 24, marginBottom: 6 }}>
          {back && (
            <TouchableOpacity onPress={back} hitSlop={14} accessibilityRole="button" accessibilityLabel={tr('Back')}>
              <Feather name={dirIcon('chevron-left')} size={22} color={theme.textMain} />
            </TouchableOpacity>
          )}
          <Text style={{ flex: 1, color: theme.textMain, fontSize: 22, fontWeight: '900', letterSpacing: -0.5 }}>{title}</Text>
          <TouchableOpacity onPress={() => sheet.current?.close()} hitSlop={14} accessibilityRole="button" accessibilityLabel={tr('Close')}>
            <Feather name="x" size={20} color={theme.textSub} />
          </TouchableOpacity>
        </View>
      </SheetPull>
      {page === 'past' ? <PastPage past={past} theme={theme} dateOf={dateOf} />
        : page === 'end' ? (
          <View style={{ paddingHorizontal: 24 }}>
            <Text style={{ color: theme.textSub, fontSize: 14, fontWeight: '600', lineHeight: 22, marginBottom: 20 }}>{tr('It ends without a result. Your habits stay, and so does the history.')}</Text>
            <Button label={tr('Dissolve')} color={theme.danger} ink="#FFF" onPress={() => commit(undefined, tr('Pact dissolved. The record remains.'))} />
            <Button label={tr('Cancel')} ink={theme.textMain} onPress={() => go('home')} />
          </View>
        )
        : page === 'pick' ? (
          <PickPage
            theme={theme} habits={habits} pact={pact} today={today} dateOf={dateOf}
            onPick={(id) => {
              const next = withHabit(pact, id, habits, today, past);
              commit(next, !pact ? tr('Pact initiated. The deadline is real.')
                : timeUsed(pact, today) < 0.6 ? tr('Level {level}. Tiers held. You earned that.', { level: next.level }) : tr('Level {level}. New directive added.', { level: next.level }));
            }}
          />
        )
        : pact ? (
          <HomePage
            theme={theme} habits={habits} pact={pact} today={today} dateOf={dateOf} onAdd={() => go('pick')}
            onEase={(id) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); setPact(easeHabit(pact, id, habits, today)); }}
            onChoose={(choice) => commit(nextPact(pact, choice, habits, today), choice === 'deeper' ? tr('Requirements escalated. Deadline tightened.')
              : choice === 'again' ? tr('Same directive. New window.') : pact.habits.length > 1 ? tr('Scope reduced. Focus narrowed.') : tr('Difficulty lowered. The system accepts this.'))}
          />
        ) : null}
      {(page === 'home' || (page === 'pick' && !pact)) && (past.length > 0 || pact) ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: 24, marginTop: 8, paddingTop: 14, borderTopWidth: 1, borderTopColor: theme.border }}>
          {past.length > 0 ? <Quiet icon="clock" label={tr('History ({count})', { count: past.length })} theme={theme} onPress={() => go('past')} /> : <View />}
          {pact ? <Quiet label={tr('Dissolve The Pact')} theme={theme} onPress={() => go('end')} /> : null}
        </View>
      ) : null}
    </SheetModal>
  );
}

const Button = ({ label, color, ink, onPress, disabled }: { label: string; color?: string; ink: string; onPress: () => void; disabled?: boolean }) => (
  <TouchableOpacity onPress={onPress} disabled={disabled} activeOpacity={0.85} accessibilityRole="button" style={{ paddingVertical: 15, borderRadius: 14, alignItems: 'center', backgroundColor: color, opacity: disabled ? 0.35 : 1 }}>
    <Text style={{ color: ink, fontSize: 14, fontWeight: '900' }}>{label}</Text>
  </TouchableOpacity>
);

const Quiet = ({ icon, label, theme, onPress }: { icon?: keyof typeof Feather.glyphMap; label: string; theme: Theme; onPress: () => void }) => (
  <TouchableOpacity onPress={onPress} hitSlop={10} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
    {icon ? <Feather name={icon} size={13} color={theme.textSub} /> : null}
    <Text style={{ color: theme.textSub, fontSize: 12.5, fontWeight: '700' }}>{label}</Text>
  </TouchableOpacity>
);

// ─── How it stands ───
function HomePage({ theme, habits, pact, today, dateOf, onAdd, onEase, onChoose }: {
  theme: Theme; habits: Habit[]; pact: Pact; today: string; dateOf: (day: string) => string;
  onAdd: () => void; onEase: (id: string) => void; onChoose: (choice: PactChoice) => void;
}) {
  const status = getPactStatus(pact, habits, today);
  const over = status.allDone || status.isExpired;
  const said = over ? advice(pact, status, today) : null;
  const canAdd = habits.some(h => h.status === 'active' && !pact.habits.some(ph => ph.id === h.id));
  const until = (choice: PactChoice) => tr('until {date}', { date: dateOf(nextPact(pact, choice, habits, today).deadline) });
  const CHOICES: Record<PactChoice, { icon: keyof typeof Feather.glyphMap; label: string; body: string }> = {
    deeper: { icon: 'trending-up', label: tr('Go Deeper'), body: tr('More of each habit') },
    again: { icon: 'repeat', label: status.allDone ? tr('Hold') : tr('Try Again'), body: tr('The same again') },
    lighter: { icon: 'trending-down', label: tr('Scale Back'), body: pact.habits.length > 1 ? tr('Drop the last habit') : tr('Lower difficulty') },
  };
  return (
    <SheetScroll style={{ flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 8 }} showsVerticalScrollIndicator={false}>
      <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '600', lineHeight: 20, marginBottom: 16 }}>
        {[tr('Level {level}', { level: pact.level }), ...(over ? [] : [timeLeftText(status), tr('until {date}', { date: dateOf(pact.deadline) })])].join(DOT)}
      </Text>
      {over && (
        <View style={{ marginBottom: 18 }}>
          <Text style={{ color: status.allDone ? theme.success : theme.textMain, fontSize: 18, fontWeight: '900' }}>{status.allDone ? tr('Pact Kept.') : tr('Pact Expired.')}</Text>
          <Text style={{ color: theme.textMain, fontSize: 13.5, fontWeight: '600', lineHeight: 21, marginTop: 4 }}>{said ?? (status.allDone ? tr("You delivered. What's next?") : tr("The deadline passed. That's data, not failure."))}</Text>
        </View>
      )}

      {status.habitProgress.map(({ id, tier, title, color, icon, completed, required }) => {
        const habit = habits.find(h => h.id === id);
        const days = habit ? pactDays(pact, habit, today) : [];
        const left = Math.max(0, required - completed);
        const chances = days.filter(d => d.state === 'open').length;
        return (
          <View key={id} style={{ marginBottom: 14, padding: 14, borderRadius: 14, backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Feather name={icon} size={16} color={color} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={[{ color: theme.textMain, fontSize: 15, fontWeight: '800' }, rtlTextStyle(title)]}>{title}</Text>
                <Text style={{ color: theme.textSub, fontSize: 11.5, fontWeight: '600', marginTop: 1 }}>{TIER_TEXT[tier] ?? TIER_TEXT[3]}</Text>
              </View>
              <Text style={{ color: left ? theme.textMain : theme.success, fontSize: 15, fontWeight: '900' }}>{ratio(Math.min(completed, required), required)}</Text>
            </View>
            {/* Each due day until the deadline: done, gone by, or still a chance. */}
            <View style={{ flexDirection: 'row', gap: 4, marginTop: 12 }}>
              {days.map(({ day, state }) => (
                <View key={day} style={{ flex: 1, maxWidth: 34, height: 8, borderRadius: 4, borderWidth: state === 'open' ? 1.5 : 0, borderColor: hexToRgba(color, 0.55), backgroundColor: state === 'done' ? color : state === 'open' ? 'transparent' : theme.border }} />
              ))}
            </View>
            {!over && (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10, marginTop: 9 }}>
                <Text style={{ flexShrink: 1, color: theme.textSub, fontSize: 12, fontWeight: '600' }}>
                  {left === 0 ? tr('Its part is done') : tr('{left} to go, {chances} days left for it', { left, chances })}
                </Text>
                {tier > 1 && left > 0 && (
                  <TouchableOpacity onPress={() => onEase(id)} hitSlop={10} accessibilityRole="button">
                    <Text style={{ color: theme.textMain, fontSize: 12, fontWeight: '800' }}>{tr('Make it easier')}</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </View>
        );
      })}

      {over && (
        <View style={{ borderRadius: 14, borderWidth: 1, borderColor: theme.border, overflow: 'hidden', marginTop: 4 }}>
          {status.allDone && canAdd && <Choice icon="plus" label={tr('+1 Habit')} body={tr('Pick another habit to commit to.')} theme={theme} onPress={onAdd} />}
          {pactChoices(pact, status.allDone).map((choice, i) => (
            <Choice key={choice} {...CHOICES[choice]} body={`${CHOICES[choice].body}${DOT}${until(choice)}`} theme={theme} line={i > 0 || (status.allDone && canAdd)} onPress={() => onChoose(choice)} />
          ))}
        </View>
      )}
    </SheetScroll>
  );
}

const Choice = ({ icon, label, body, theme, line, onPress }: { icon: keyof typeof Feather.glyphMap; label: string; body: string; theme: Theme; line?: boolean; onPress: () => void }) => (
  <TouchableOpacity onPress={onPress} activeOpacity={0.7} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 16, borderTopWidth: line ? 1 : 0, borderTopColor: theme.border }}>
    <Feather name={icon} size={17} color={theme.textMain} />
    <View style={{ flex: 1 }}>
      <Text style={{ color: theme.textMain, fontSize: 14.5, fontWeight: '800' }}>{label}</Text>
      <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', marginTop: 2 }}>{body}</Text>
    </View>
    <Feather name={dirIcon('chevron-right')} size={16} color={theme.textSub} />
  </TouchableOpacity>
);

// ─── Picking a habit ───
function PickPage({ theme, habits, pact, today, dateOf, onPick }: {
  theme: Theme; habits: Habit[]; pact: Pact | undefined; today: string; dateOf: (day: string) => string; onPick: (id: string) => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const choices = habits.filter(h => h.status === 'active' && !pact?.habits.some(ph => ph.id === h.id));
  const plan = picked ? withHabit(pact, picked, habits, today) : null;
  const eased = !!pact && !!plan && pact.habits.some((ph, i) => ph.tier !== plan.habits[i].tier);
  return (
    <>
      <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '600', lineHeight: 20, paddingHorizontal: 24, marginBottom: 10 }}>{pact ? tr('Pick another habit to commit to.') : tr('Pick one habit. Prove you can sustain it.')}</Text>
      <SheetScroll style={{ flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 8 }} showsVerticalScrollIndicator={false}>
        {choices.map((h) => {
          const on = picked === h.id;
          return (
            <TouchableOpacity key={h.id} onPress={() => { Haptics.selectionAsync(); setPicked(h.id); }} activeOpacity={0.8} accessibilityRole="radio" accessibilityState={{ checked: on }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, paddingVertical: 10, paddingHorizontal: 14, marginBottom: 8, borderRadius: 14, backgroundColor: theme.bg, borderWidth: 1.5, borderColor: on ? h.color : theme.border }}>
              <Feather name={h.icon} size={16} color={h.color} />
              <Text numberOfLines={1} style={[{ flex: 1, color: theme.textMain, fontSize: 15, fontWeight: '700' }, rtlTextStyle(h.title)]}>{h.title}</Text>
              {on ? <Feather name="check" size={16} color={h.color} /> : null}
            </TouchableOpacity>
          );
        })}
      </SheetScroll>
      <View style={{ paddingHorizontal: 20, paddingTop: 10 }}>
        <Text style={{ minHeight: 40, color: theme.textMain, fontSize: 13, fontWeight: '700', lineHeight: 20, textAlign: 'center', marginBottom: 10 }}>
          {plan ? [
            tr('{count} times by {date}.', { count: pactRequirement(habits.find(h => h.id === picked), 1), date: dateOf(plan.deadline) }),
            eased ? tr('The others get a step easier.') : '',
          ].filter(Boolean).join(' ') : ''}
        </Text>
        <Button label={pact ? tr('Add') : tr('Start')} color={theme.textMain} ink={theme.bg} disabled={!picked} onPress={() => picked && onPick(picked)} />
      </View>
    </>
  );
}

// ─── The past ───
function PastPage({ past, theme, dateOf }: { past: PactSnapshot[]; theme: Theme; dateOf: (day: string) => string }) {
  const kept = past.filter(p => p.outcome === 'completed').length;
  if (!past.length) return <EmptyState compact scene="steps" title={tr('No past levels yet.')} body={tr('When a Pact ends, how it went is written here.')} theme={theme} />;
  return (
    <SheetScroll style={{ flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 12 }} showsVerticalScrollIndicator={false}>
      <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '600', marginBottom: 16 }}>
        {[tr('{kept} of {all} kept', { kept, all: past.length }), tr('highest level {level}', { level: Math.max(...past.map(p => p.level)) })].join(DOT)}
      </Text>
      {[...past].reverse().map((p, i) => {
        const won = p.outcome === 'completed';
        return (
          <View key={`${p.endedAt}-${i}`} style={{ flexDirection: 'row', gap: 14 }}>
            <View style={{ alignItems: 'center', width: 18 }}>
              <View style={{ width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: won ? theme.success : 'transparent', borderWidth: won ? 0 : 1.5, borderColor: theme.border }}>
                {won ? <Feather name="check" size={11} color="#FFF" /> : null}
              </View>
              {i < past.length - 1 ? <View style={{ flex: 1, width: 1.5, marginVertical: 4, backgroundColor: theme.border }} /> : null}
            </View>
            <View style={{ flex: 1, paddingBottom: 20 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10, marginBottom: 6 }}>
                <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: '800' }}>{[tr('Level {level}', { level: p.level }), won ? tr('pact|Kept') : tr('pact|Not kept')].join(DOT)}</Text>
                <Text style={{ color: theme.textSub, fontSize: 11.5, fontWeight: '600' }}>{[dateOf(p.endedAt), tr('{n} days', { n: diffInDays(p.startedAt, p.endedAt) + 1 })].join(DOT)}</Text>
              </View>
              {p.habits.map((h, j) => (
                <View key={j} style={{ flexDirection: 'row', gap: 10, paddingVertical: 2 }}>
                  <Text numberOfLines={1} style={[{ flex: 1, color: theme.textSub, fontSize: 12.5, fontWeight: '600' }, rtlTextStyle(h.title)]}>{h.title}</Text>
                  <Text style={{ color: h.completed >= h.required ? theme.success : theme.textSub, fontSize: 12, fontWeight: '800' }}>{ratio(Math.min(h.completed, h.required), h.required)}</Text>
                </View>
              ))}
            </View>
          </View>
        );
      })}
    </SheetScroll>
  );
}
