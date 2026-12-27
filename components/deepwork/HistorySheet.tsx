/** Every kept session, newest first. Mount it only while it is open. */
import React, { useRef, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DOT, IS_FA, num, tr } from '../../lib/i18n';
import { gregorianDate } from '../../lib/i18n/dates';
import { Text } from '../../lib/typography';
import { useAppStore } from '../../store/useAppStore';
import { EmptyState } from '../EmptyState';
import { SheetPull, SheetScroll, type SheetHandle } from '../motion/Sheet';
import { ConfirmModal, SheetModal, hexToRgba, type ConfirmRequest, type Theme } from '../tasks/shared';

export function HistorySheet({ theme, onClose }: { theme: Theme; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const sheet = useRef<SheetHandle>(null);
  const deepWorkSessions = useAppStore(s => s.deepWorkSessions);
  const deleteDeepWorkSession = useAppStore(s => s.deleteDeepWorkSession);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [question, setQuestion] = useState<ConfirmRequest | null>(null);
  const sorted = [...deepWorkSessions].sort((a, b) => b.startedAt - a.startedAt);
  const totalMs = sorted.reduce((acc, s) => acc + s.durationMs, 0);
  const totalH = Math.floor(totalMs / 3600000);
  const totalM = Math.floor((totalMs % 3600000) / 60000);
  const totalLabel = totalH > 0 ? tr('{totalH}h {totalM}m', { totalH, totalM }) : tr('{totalM}m', { totalM });
  return (
    <SheetModal ref={sheet} visible onClose={onClose} theme={theme} maxHeight="88%" bottom={insets.bottom}>
      <SheetPull>
        <View style={{ paddingHorizontal: 24, marginBottom: 18, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View>
            <Text style={{ color: theme.textMain, fontSize: 24, fontWeight: '900', letterSpacing: -0.6 }}>{tr('History')}</Text>
            <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', marginTop: 2 }}>
              {tr(sorted.length === 1 ? '{count} session · {totalLabel} total' : '{count} sessions · {totalLabel} total', { count: sorted.length, totalLabel })}
            </Text>
          </View>
          <TouchableOpacity onPress={() => sheet.current?.close()} hitSlop={15}><Feather name="x" size={22} color={theme.textSub} /></TouchableOpacity>
        </View>
      </SheetPull>
      <SheetScroll contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        {sorted.length === 0 ? (
          <EmptyState scene="hourglass" title={tr('No sessions yet.')} body={tr('Finish a Deep Work session and it is kept here.')} theme={theme} />
        ) : sorted.map(s => {
          const expanded = expandedId === s.id;
          const d = new Date(s.startedAt);
          const today = new Date(); today.setHours(0, 0, 0, 0);
          const sd = new Date(s.startedAt); sd.setHours(0, 0, 0, 0);
          const dayDiff = Math.round((today.getTime() - sd.getTime()) / 86400000);
          const dayLabel = dayDiff === 0 ? tr('Today') : dayDiff === 1 ? tr('Yesterday') : dayDiff < 7 ? tr('{dayDiff}d ago', { dayDiff }) : IS_FA ? gregorianDate(d) : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
          const hh = String(d.getHours()).padStart(2, '0');
          const mm = String(d.getMinutes()).padStart(2, '0');
          const sessH = Math.floor(s.durationMs / 3600000);
          const sessM = Math.floor((s.durationMs % 3600000) / 60000);
          const durLabel = sessH > 0 ? tr('{sessH}h {sessM}m', { sessH, sessM }) : sessM > 0 ? tr('{sessM}m', { sessM }) : tr('{durationMs}s', { durationMs: Math.max(1, Math.round(s.durationMs / 1000)) });
          const ratingMeta = s.rating === 'strong' ? { label: tr('rating|Strong'), c: '#10B981' } : s.rating === 'ok' ? { label: tr('rating|Steady'), c: '#F59E0B' } : s.rating === 'rough' ? { label: tr('rating|Off'), c: '#F43F5E' } : null;
          const intentChip = s.intent === 'task' ? tr('TASK') : s.intent === 'habit' ? tr('HABIT') : s.intent === 'challenge' ? tr('GOAL') : tr('FREE');
          return (
            <TouchableOpacity
              key={s.id}
              activeOpacity={0.85}
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setExpandedId(expanded ? null : s.id); }}
              style={{ marginBottom: 10, padding: 14, borderRadius: 14, backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5 }}>{dayLabel.toUpperCase()}{DOT}{num(`${hh}:${mm}`)}</Text>
                <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: hexToRgba(theme.textMain, 0.08) }}>
                  <Text style={{ color: theme.textSub, fontSize: 9, fontWeight: '900', letterSpacing: 1 }}>{intentChip}</Text>
                </View>
                <View style={{ flex: 1 }} />
                {ratingMeta ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 5, backgroundColor: hexToRgba(ratingMeta.c, 0.12) }}>
                    <View style={{ width: 5, height: 5, borderRadius: 2.5, backgroundColor: ratingMeta.c }} />
                    <Text style={{ color: ratingMeta.c, fontSize: 9, fontWeight: '900', letterSpacing: 0.5 }}>{ratingMeta.label.toUpperCase()}</Text>
                  </View>
                ) : null}
                <Text style={{ color: theme.textMain, fontSize: 13, fontWeight: '900' }}>{durLabel}</Text>
              </View>
              <Text style={{ color: theme.textMain, fontSize: 14, fontWeight: '700' }} numberOfLines={expanded ? undefined : 1}>{s.intentTargetTitle || tr('Free focus')}</Text>
              {expanded && s.reflection ? (
                <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '500', lineHeight: 19, marginTop: 10, fontStyle: 'italic' }}>&quot;{s.reflection}&quot;</Text>
              ) : null}
              {expanded ? (
                <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 12 }}>
                  <TouchableOpacity
                    onPress={() => {
                      setQuestion({
                          title: tr('Delete this session?'), message: tr('It will be removed from your history permanently.'), label: tr('Delete'),
                          onConfirm: () => { deleteDeepWorkSession(s.id); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setExpandedId(null); },
                        });
                    }}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: hexToRgba(theme.danger, 0.3) }}
                  >
                    <Feather name="trash-2" size={12} color={theme.danger} />
                    <Text style={{ color: theme.danger, fontSize: 12, fontWeight: '800' }}>{tr('Delete')}</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </TouchableOpacity>
          );
        })}
      </SheetScroll>
      {question ? <ConfirmModal {...question} theme={theme} onCancel={() => setQuestion(null)} /> : null}
    </SheetModal>
  );
}
