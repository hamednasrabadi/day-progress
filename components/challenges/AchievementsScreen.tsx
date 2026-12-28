/** The dossier: what was earned, newest first. A tap tells it again. */
import React from 'react';
import { Modal, ScrollView, StatusBar, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { num, tr } from '../../lib/i18n';
import { gregorianDate } from '../../lib/i18n/dates';
import type { Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import type { Achievement, AchievementId } from '../../store/useAppStore';
import { EmptyState } from '../EmptyState';
import { ACHIEVEMENT_DEFS, ACHIEVEMENT_NARRATION } from './achievements';

export const AchievementsScreen = ({ visible, achievements, theme, onClose, onTrigger }: { visible: boolean; achievements: Achievement[]; theme: Theme; onClose: () => void; onTrigger: (id: AchievementId, firstTime: boolean) => void; }) => {
  // Locked achievements stay HIDDEN entirely. The user's spec is that
  // achievements should appear only after they're earned — discovery
  // by surprise, not a checklist. We show a single quiet line at the
  // bottom acknowledging more exist, without naming or hinting at them.
  const unlocked = achievements.filter(a => a.unlockedAt).sort((a, b) => (b.unlockedAt || 0) - (a.unlockedAt || 0));
  const lockedCount = ACHIEVEMENT_DEFS.length - unlocked.length;
  const isDark = theme.isDark;
  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
        <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 24, paddingBottom: 16 }}>
          <Text style={{ color: theme.textMain, fontSize: 22, fontWeight: '900', letterSpacing: -0.5 }}>{tr('Dossier')}</Text>
          <TouchableOpacity onPress={onClose} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}><Feather name="x" size={22} color={theme.textSub} /></TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 60 }} showsVerticalScrollIndicator={false}>
          {unlocked.length === 0 ? (
            <EmptyState scene="medal" title={tr('Empty so far.')} body={tr('Achievements appear here as you earn them. Their names won’t be shown until you do.')} theme={theme} />
          ) : (
            <>
              {/* Trophy-room summary header — large numeral + small
                  caption, anchoring the screen as a destination rather
                  than a settings list. */}
              <View style={{ alignItems: 'center', paddingVertical: 12, marginBottom: 22 }}>
                <Text style={{ fontSize: 56, fontWeight: '900', color: theme.textMain, letterSpacing: -2, fontVariant: ['tabular-nums'] }}>{num(unlocked.length)}</Text>
                <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 2, marginTop: 4, opacity: 0.7 }}>
                  {tr('OF {count} EARNED', { count: ACHIEVEMENT_DEFS.length })}
                </Text>
              </View>
              {/* Surface-card rows with 44×44 monogram tiles. Tap to
                  replay narration. */}
              {unlocked.map(a => {
                const unlockedDate = a.unlockedAt
                  ? gregorianDate(new Date(a.unlockedAt), { year: true }).toUpperCase()
                  : '';
                return (
                  <TouchableOpacity
                    key={a.id}
                    onPress={() => onTrigger(a.id, false)}
                    activeOpacity={0.85}
                    style={{ flexDirection: 'row', alignItems: 'center', padding: 14, marginBottom: 8, borderRadius: 14, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border }}
                  >
                    <View style={{ width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center', backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border }}>
                      <Text style={{ fontSize: 22, color: theme.textMain }}>{a.sym}</Text>
                    </View>
                    <View style={{ flex: 1, marginLeft: 14 }}>
                      <Text style={{ color: theme.textMain, fontSize: 13, fontWeight: '900', letterSpacing: 0.5 }}>{a.name}</Text>
                      {/* Trigger hint — what the user did to earn this.
                          Sourced from ACHIEVEMENT_NARRATION's `hint`
                          field so each row tells a clear story without
                          opening the narration. */}
                      <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '500', marginTop: 4, lineHeight: 17 }}>
                        {ACHIEVEMENT_NARRATION[a.id]?.hint || ''}
                      </Text>
                      {unlockedDate ? (
                        <Text style={{ color: theme.textSub, fontSize: 9, fontWeight: '800', letterSpacing: 1.5, marginTop: 6, opacity: 0.6 }}>
                          {unlockedDate}
                        </Text>
                      ) : null}
                    </View>
                    <Feather name="play" size={11} color={theme.textSub} style={{ opacity: 0.4 }} />
                  </TouchableOpacity>
                );
              })}
              {lockedCount > 0 ? (
                <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '700', textAlign: 'center', marginTop: 24, opacity: 0.4, letterSpacing: 0.5 }}>
                  {tr('{lockedCount} more, hidden until earned.', { lockedCount })}
                </Text>
              ) : null}
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};
