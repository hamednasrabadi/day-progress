/**
 * The Ledger: rewards to claim, punishments to pay. Reads and writes the store; stakes are collected from won
 * and buried challenges (see useStakes) and added by hand. Empty sections hide.
 */
import React, { useState } from 'react';
import { Modal, ScrollView, StatusBar, TouchableOpacity, View } from 'react-native';
import { KeyboardAvoidingView, useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Reanimated, { FadeInDown, FadeOut, LinearTransition, useAnimatedStyle } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { tr } from '../../lib/i18n';
import type { Theme } from '../../lib/timelineTheme';
import { Text, TextInput } from '../../lib/typography';
import { useAppStore, type Stake, type StakeKind } from '../../store/useAppStore';
import { EmptyState } from '../EmptyState';
import { GlidePills } from '../motion/GlidePills';

const LEDGER_REWARD = '#F59E0B';
const LEDGER_PUNISH = '#F43F5E';
const stakeColor = (kind: StakeKind) => (kind === 'reward' ? LEDGER_REWARD : LEDGER_PUNISH);
/** `color` at `share` over `ground`, solid: what is under a gliding pill must not show through it. */
const over = (ground: string, color: string, share: number) => {
  const part = (hex: string, at: number) => parseInt(hex.slice(at, at + 2), 16);
  return `rgb(${[1, 3, 5].map(at => Math.round(part(ground, at) * (1 - share) + part(color, at) * share)).join(',')})`;
};

const LEDGER_VOID = '#10B981';  // a punishment forgiven (came back and won)
const LedgerRow = ({ item, theme, note, voided, onToggle, onRemove }: { item: Stake; theme: Theme; note?: string; voided?: boolean; onToggle: () => void; onRemove: () => void }) => {
  const color = item.kind === 'reward' ? LEDGER_REWARD : LEDGER_PUNISH;
  const settled = item.done || !!voided;
  const mark = voided ? LEDGER_VOID : color;
  return (
    <Reanimated.View entering={FadeInDown.duration(220)} exiting={FadeOut.duration(150)} layout={LinearTransition.springify().damping(20)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 }}>
      <TouchableOpacity onPress={onToggle} disabled={!!voided} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} activeOpacity={0.7}
        style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: mark, backgroundColor: settled ? mark : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        {settled ? <Feather name="check" size={14} color="#FFFFFF" /> : null}
      </TouchableOpacity>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, fontWeight: '600', color: settled ? theme.textSub : theme.textMain, textDecorationLine: settled ? 'line-through' : 'none' }}>{item.text}</Text>
        {note ? <Text style={{ fontSize: 11, fontWeight: '600', fontStyle: 'italic', color: voided ? LEDGER_VOID : theme.textSub, marginTop: 2 }}>{note}</Text> : null}
      </View>
      {item.done && !voided ? <Text style={{ fontSize: 9, fontWeight: '900', letterSpacing: 1.5, color }}>{item.kind === 'reward' ? tr('CLAIMED') : tr('PAID')}</Text> : null}
      <TouchableOpacity onPress={onRemove} hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }} activeOpacity={0.6}>
        <Feather name="x" size={16} color={theme.textSub} />
      </TouchableOpacity>
    </Reanimated.View>
  );
};

export const LedgerModal = ({ visible, theme, insets, onClose }: { visible: boolean; theme: Theme; insets: { bottom: number }; onClose: () => void }) => {
  const stakes = useAppStore(s => s.stakes);
  const addStake = useAppStore(s => s.addStake);
  const toggleStake = useAppStore(s => s.toggleStake);
  const removeStake = useAppStore(s => s.removeStake);
  const challenges = useAppStore(s => s.challenges);
  const [kind, setKind] = useState<StakeKind>('reward');
  const [text, setText] = useState('');
  // The footer's safe-area paddingBottom (home-indicator clearance) would stack on
  // top of the keyboard lift, leaving the add-bar floating ~34px above the keyboard.
  // Collapse it toward a flush gap as the keyboard rises (progress 0→1), so the bar
  // sits right on the keyboard top. Same pattern as todo.tsx's sheetBottomPadStyle.
  const restPadBottom = Math.max(insets.bottom, 16);
  const kbAnim = useReanimatedKeyboardAnimation();
  const footerPadStyle = useAnimatedStyle(() => ({
    paddingBottom: restPadBottom - (restPadBottom - 10) * kbAnim.progress.value,
  }));
  const bySettled = (a: Stake, b: Stake) => (a.done ? 1 : 0) - (b.done ? 1 : 0);
  const rewards = stakes.filter(s => s.kind === 'reward').sort(bySettled);
  const punishments = stakes.filter(s => s.kind === 'punishment').sort(bySettled);
  const empty = stakes.length === 0;
  const allSettled = !empty && stakes.every(s => s.done);
  const add = () => { if (!text.trim()) return; Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); addStake(kind, text); setText(''); };
  const onToggle = (id: string) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); toggleStake(id); };

  // A punishment carries its source challenge's fate: resurrected & ongoing →
  // "on trial"; came back and won → voided (no punishment owed).
  const punishNote = (stake: Stake): { note: string; voided: boolean } | null => {
    if (!stake.sourceId) return null;
    const ch = challenges.find(c => c.id === stake.sourceId);
    if (!ch) return null;
    if (ch.deadState === 'achieved') return { note: tr('Came back — no punishment owed.'), voided: true };
    if (ch.deadState === 'active' && ch.resurrectedBefore) return { note: tr('On trial — resurrected, not yet settled.'), voided: false };
    return null;
  };

  const section = (kind: 'reward' | 'punishment', title: string, unsettled: (left: number) => string, color: string, items: Stake[]) => {
    if (!items.length) return null;
    const left = items.filter(i => !i.done).length;
    return (
      <Reanimated.View layout={LinearTransition.springify().damping(20)} style={{ marginBottom: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 14, marginBottom: 2 }}>
          <Feather name={kind === 'reward' ? 'gift' : 'alert-triangle'} size={12} color={color} />
          <Text style={{ fontSize: 10, fontWeight: '900', letterSpacing: 1.5, color: theme.textMain }}>{title}</Text>
          <Text style={{ fontSize: 10, fontWeight: '700', color: theme.textSub }}>· {left ? unsettled(left) : tr('all settled')}</Text>
        </View>
        {items.map(it => {
          const n = it.kind === 'punishment' ? punishNote(it) : null;
          return <LedgerRow key={it.id} item={it} theme={theme} note={n?.note} voided={n?.voided} onToggle={() => onToggle(it.id)} onRemove={() => removeStake(it.id)} />;
        })}
      </Reanimated.View>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top']}>
        <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} />
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <View style={{ paddingHorizontal: 24, paddingTop: 12, paddingBottom: 16, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={{ fontSize: 30, fontWeight: '900', letterSpacing: -1, color: theme.textMain }}>{tr('The Ledger')}</Text>
              <Text style={{ fontSize: 13, fontWeight: '500', color: theme.textSub, marginTop: 4 }}>{tr('Promises to keep, and debts to pay.')}</Text>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}>
              <Feather name="x" size={26} color={theme.textMain} />
            </TouchableOpacity>
          </View>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 16 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {empty ? (
              <EmptyState scene="scales" title={tr('The slate is clean.')} body={tr('Set a stake below.')} theme={theme} />
            ) : (
              <>
                {section('reward', tr('REWARDS'), (left) => tr('{left} to claim', { left }), LEDGER_REWARD, rewards)}
                {section('punishment', tr('PUNISHMENTS'), (left) => tr('{left} to pay', { left }), LEDGER_PUNISH, punishments)}
                {allSettled ? <Text style={{ fontSize: 12, fontWeight: '700', fontStyle: 'italic', color: theme.textSub, textAlign: 'center', marginTop: 20 }}>{tr('Every debt paid, every prize claimed.')}</Text> : null}
              </>
            )}
          </ScrollView>
          <Reanimated.View style={[{ paddingHorizontal: 24, paddingTop: 14, borderTopWidth: 1, borderColor: theme.border, gap: 10 }, footerPadStyle]}>
            <GlidePills
              ids={['reward', 'punishment'] as const} value={kind} onPress={setKind} style={{ gap: 8, alignSelf: 'flex-start' }}
              chip={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1.5 }}
              off={{ borderColor: theme.border }} on={k => over(theme.bg, stakeColor(k), 0.14)} edge={stakeColor}
            >
              {(k, on) => (
                <>
                  <Feather name={k === 'reward' ? 'gift' : 'alert-triangle'} size={13} color={on ? stakeColor(k) : theme.textSub} />
                  <Text style={{ fontSize: 12, fontWeight: '800', color: on ? stakeColor(k) : theme.textSub }}>{k === 'reward' ? tr('Reward') : tr('Punishment')}</Text>
                </>
              )}
            </GlidePills>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <TextInput value={text} onChangeText={setText} onSubmitEditing={add} returnKeyType="done"
                placeholder={kind === 'reward' ? tr('A reward worth earning…') : tr('A debt worth avoiding…')} placeholderTextColor={theme.textSub}
                style={{ flex: 1, fontSize: 15, fontWeight: '600', color: theme.textMain, backgroundColor: theme.surface, borderRadius: 12, borderWidth: 1, borderColor: theme.border, paddingHorizontal: 14, paddingVertical: 12 }} />
              <TouchableOpacity onPress={add} activeOpacity={0.85} disabled={!text.trim()}
                style={{ width: 46, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: text.trim() ? (kind === 'reward' ? LEDGER_REWARD : LEDGER_PUNISH) : theme.border }}>
                <Feather name="plus" size={22} color={text.trim() ? '#FFFFFF' : theme.textSub} />
              </TouchableOpacity>
            </View>
          </Reanimated.View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
};
