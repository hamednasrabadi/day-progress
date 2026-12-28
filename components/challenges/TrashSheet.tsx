/** The trash of the Challenges tab: restore one, or delete it for good. Its link is at the end of the graveyard. */
import React, { useCallback } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { BottomSheetBackdrop, BottomSheetModal, BottomSheetScrollView } from '@gorhom/bottom-sheet';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { trashDaysLeft } from '../../lib/challengeState';
import { IS_FA, tr } from '../../lib/i18n';
import { isRtl, textAlignFor } from '../../lib/rtl';
import { SHEET } from '../../lib/springs';
import { hexToRgba, type Theme } from '../../lib/timelineTheme';
import { Text } from '../../lib/typography';
import { useAppStore, type Challenge } from '../../store/useAppStore';
import { EmptyState } from '../EmptyState';
import { L1_COLOR } from './text';

const SLOP = { top: 15, bottom: 15, left: 15, right: 15 };
const SNAPS = ['85%'];

type Props = { theme: Theme; onClose: () => void; onRestore: (id: string) => void; onDelete: (c: Challenge) => void; onPurge: () => void };

export function TrashSheet({ ref, onOpenChange, ...about }: Props & { ref: React.Ref<BottomSheetModal>; onOpenChange: (open: boolean) => void }) {
  const { theme } = about;
  const renderBackdrop = useCallback((props: any) => <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} opacity={0.6} />, []);
  return (
    <BottomSheetModal ref={ref} animationConfigs={SHEET} onChange={index => onOpenChange(index >= 0)} snapPoints={SNAPS} backdropComponent={renderBackdrop} backgroundStyle={{ backgroundColor: theme.bg, borderRadius: 32 }} handleIndicatorStyle={{ backgroundColor: theme.border, width: 40, height: 5 }}>
      <Trash {...about} />
    </BottomSheetModal>
  );
}

/** What is in it. Only there while the sheet is open. */
function Trash({ theme, onClose, onRestore, onDelete, onPurge }: Props) {
  const challenges = useAppStore(s => s.challenges);
  const removed = challenges.filter(c => c.deadState === 'trash');
  return (
    <>
      <View style={{ paddingHorizontal: 24, paddingTop: 10, paddingBottom: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View>
          <Text style={{ fontSize: 28, fontWeight: '900', color: theme.textMain, letterSpacing: -1 }}>{tr('Trash.')}</Text>
          <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '700', letterSpacing: 0.5, marginTop: 4, opacity: 0.8 }}>
            {tr('AUTO-PURGE AFTER 30 DAYS')}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
          {removed.length > 0 && (
            <TouchableOpacity onPress={() => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning); onPurge(); }} hitSlop={SLOP}><Text style={{ color: L1_COLOR, fontWeight: '800', fontSize: 14 }}>{tr('Purge all')}</Text></TouchableOpacity>
          )}
          <TouchableOpacity onPress={onClose} hitSlop={SLOP}><Feather name="x" size={24} color={theme.textMain} /></TouchableOpacity>
        </View>
      </View>
      <BottomSheetScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        {removed.length === 0 ? <EmptyState scene="bin" title={tr('Trash is empty.')} body={tr('A challenge you remove waits here for 30 days.')} theme={theme} /> : null}
      {removed.map(c => {
        const dl = trashDaysLeft(c, Date.now());
        return (
          <View key={c.id} style={{ padding: 16, borderRadius: 14, borderWidth: 1, borderColor: hexToRgba('#F59E0B', 0.15), backgroundColor: theme.surface, marginBottom: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: c.color }} />
              <Text
                style={{
                  color: theme.textSub, fontSize: 13, fontWeight: '800', flex: 1,
                  textAlign: textAlignFor(isRtl(c.title)),
                  writingDirection: isRtl(c.title) ? 'rtl' : 'ltr',
                }}
                numberOfLines={1}
              >
                {c.title}
              </Text>
              <Text style={{ color: '#F59E0B', fontSize: 9, fontWeight: '900', letterSpacing: 1 }}>{IS_FA ? tr('{sealingDaysLeft}d', { sealingDaysLeft: dl }) : dl + 'D'}</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity onPress={() => onRestore(c.id)} style={{ flex: 1, paddingVertical: 9, borderRadius: 9, borderWidth: 1, borderColor: theme.border, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 5 }}><Feather name="corner-up-left" size={12} color={theme.textSub} /><Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '800' }}>{tr('Restore')}</Text></TouchableOpacity>
              <TouchableOpacity onPress={() => onDelete(c)} style={{ flex: 1, paddingVertical: 9, borderRadius: 9, borderWidth: 1, borderColor: 'rgba(244,63,94,0.25)', backgroundColor: 'rgba(244,63,94,0.05)', alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 5 }}><Feather name="x" size={12} color={L1_COLOR} /><Text style={{ color: L1_COLOR, fontSize: 11, fontWeight: '800' }}>{tr('Delete Forever')}</Text></TouchableOpacity>
            </View>
          </View>
        );
      })}
      </BottomSheetScrollView>
    </>
  );
}
