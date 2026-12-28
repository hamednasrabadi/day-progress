/** Which habits move a challenge forward, and by how much. */
import React, { useEffect, useState } from 'react';
import { StyleSheet, Switch, TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { num, tr } from '../../lib/i18n';
import type { Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import type { Challenge, ChallengeLink, Habit } from '../../store/useAppStore';
import { EmptyState } from '../EmptyState';
import { Sheet, SheetPull, SheetScroll } from '../motion/Sheet';

const LINK_INCREMENT_MAX = 99;

export const HabitLinkModal = ({ visible, challenge, habits, theme, insets, onSave, onClose }: { visible: boolean; challenge: Challenge | null; habits: Habit[]; theme: Theme; insets: { bottom: number }; onSave: (id: string, links: ChallengeLink[]) => void; onClose: () => void; }) => {
  // Full link config now, not just a set of ids: each linked habit carries
  // whether it auto-advances the challenge and by how much.
  const [links, setLinks] = useState<ChallengeLink[]>([]);
  useEffect(() => { if (challenge) setLinks((challenge.links || []).map(l => ({ ...l }))); }, [challenge?.id]);
  const active = habits.filter(h => h.status === 'active');
  const linkFor = (id: string) => links.find(l => l.habitId === id);
  const toggleLink = (id: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLinks(p => p.some(l => l.habitId === id)
      ? p.filter(l => l.habitId !== id)
      : [...p, { habitId: id, autoAdvance: true, increment: 1 }]);
  };
  const setAuto = (id: string, v: boolean) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLinks(p => p.map(l => l.habitId === id ? { ...l, autoAdvance: v } : l));
  };
  const bumpIncrement = (id: string, delta: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLinks(p => p.map(l => l.habitId === id
      ? { ...l, increment: Math.max(1, Math.min(LINK_INCREMENT_MAX, l.increment + delta)) }
      : l));
  };
  return (
    <Sheet visible={visible} onClose={onClose} theme={theme} gripGap={20} style={{ paddingHorizontal: 24, maxHeight: '100%', paddingBottom: Math.max(insets.bottom, 20) + 16 }}>
      <SheetPull>
        <Text style={[styles.modalSectionTitle, { color: theme.textMain }]}>{tr('Link Habits')}</Text>
        <Text style={{ color: theme.textSub, fontSize: 13, marginBottom: 20, lineHeight: 19 }}>{tr('Completing a linked habit can advance this challenge. Choose whether it does, and by how much.')}</Text>
      </SheetPull>
      <SheetScroll showsVerticalScrollIndicator={false} style={{ flexShrink: 1 }}>
        {active.length === 0 ? (
          <EmptyState compact scene="links" title={tr('No active habits yet.')} body={tr('Add a habit first, then link it here.')} theme={theme} />
        ) : active.map(h => {
          const link = linkFor(h.id);
          const isLinked = !!link;
          return (
            <View key={h.id} style={{ borderRadius: 12, borderWidth: 1, marginBottom: 8, backgroundColor: isLinked ? h.color + '18' : theme.bg, borderColor: isLinked ? h.color : theme.border, overflow: 'hidden' }}>
              {/* Header — tap to link / unlink the habit. */}
              <TouchableOpacity onPress={() => toggleLink(h.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}>
                <View style={{ width: 30, height: 30, borderRadius: 9, backgroundColor: h.color + '25', justifyContent: 'center', alignItems: 'center' }}>
                  <Feather name={h.icon as any} size={15} color={h.color} />
                </View>
                <Text style={{ color: isLinked ? theme.textMain : theme.textSub, fontWeight: '700', flex: 1, fontSize: 14 }}>{h.title}</Text>
                <View style={[styles.linkCheckbox, { borderColor: isLinked ? h.color : theme.border, backgroundColor: isLinked ? h.color : 'transparent' }]}>
                  {isLinked && <Feather name="check" size={10} color="#FFF" />}
                </View>
              </TouchableOpacity>
              {/* Config — only for linked habits. Auto-advance toggle, then an
                  increment stepper when auto-advance is on. */}
              {isLinked && link ? (
                <View style={{ paddingHorizontal: 12, paddingBottom: 12, gap: 10 }}>
                  <View style={{ height: 1, backgroundColor: theme.border, opacity: 0.6 }} />
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text style={{ color: theme.textMain, fontSize: 13, fontWeight: '600' }}>{tr('Auto-advance on completion')}</Text>
                    <Switch value={link.autoAdvance} onValueChange={(v) => setAuto(h.id, v)} trackColor={{ true: h.color }} thumbColor="#FFF" />
                  </View>
                  {link.autoAdvance ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '600' }}>{tr('Advances by')}</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                        <TouchableOpacity onPress={() => bumpIncrement(h.id, -1)} disabled={link.increment <= 1} style={{ width: 30, height: 30, borderRadius: 8, borderWidth: 1, borderColor: theme.border, justifyContent: 'center', alignItems: 'center', opacity: link.increment <= 1 ? 0.4 : 1 }}>
                          <Feather name="minus" size={14} color={theme.textMain} />
                        </TouchableOpacity>
                        <Text style={{ color: theme.textMain, fontSize: 16, fontWeight: '900', minWidth: 28, textAlign: 'center' }}>{num(link.increment)}</Text>
                        <TouchableOpacity onPress={() => bumpIncrement(h.id, 1)} disabled={link.increment >= LINK_INCREMENT_MAX} style={{ width: 30, height: 30, borderRadius: 8, borderWidth: 1, borderColor: theme.border, justifyContent: 'center', alignItems: 'center', opacity: link.increment >= LINK_INCREMENT_MAX ? 0.4 : 1 }}>
                          <Feather name="plus" size={14} color={theme.textMain} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  ) : (
                    <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '500', opacity: 0.8, fontStyle: 'italic' }}>{tr('Linked for reference — won’t move this challenge.')}</Text>
                  )}
                </View>
              ) : null}
            </View>
          );
        })}
        <View style={{ height: 20 }} />
      </SheetScroll>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10 }}>
        <TouchableOpacity onPress={onClose} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}><Text style={{ color: theme.textSub, fontWeight: '800' }}>{tr('Cancel')}</Text></TouchableOpacity>
        <TouchableOpacity onPress={() => { if (challenge) { onSave(challenge.id, links); onClose(); } }} style={[styles.saveBtn, { backgroundColor: theme.textMain }]}><Text style={[styles.saveBtnText, { color: theme.bg }]}>{tr('Save Links')}</Text></TouchableOpacity>
      </View>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  modalSectionTitle: { fontSize: 22, fontWeight: '900', marginBottom: 8 },
  saveBtn: { paddingHorizontal: 28, paddingVertical: 13, borderRadius: 100 },
  saveBtnText: { fontWeight: '900', fontSize: 15 },
  linkCheckbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, justifyContent: 'center', alignItems: 'center' },
});
