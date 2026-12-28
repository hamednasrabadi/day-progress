/** What belongs to the diary alone: its lock, and taking it along. */
import React from 'react';
import { Switch, TouchableOpacity, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { tr } from '../../lib/i18n';
import { videosLeftOutText } from '../../lib/noteFiles';
import { exportNotesAsMarkdown } from '../../lib/notesExport';
import { dirIcon } from '../../lib/rtl';
import { Text } from '../../lib/typography';
import { useAppStore } from '../../store/useAppStore';
import { Sheet, SheetPull } from '../motion/Sheet';
import { hasPhoneLock } from './diaryLock';
import type { Theme } from './shared';

export function DiarySettingsSheet({ visible, theme, bottom, onClose, onUnlocked, onSay }: {
  visible: boolean; theme: Theme; bottom: number; onClose: () => void;
  /** The lock was taken off: whoever opened the diary before has to prove it again next time. */
  onUnlocked: () => void;
  /** Something to tell, with one button. */
  onSay: (notice: { title: string; message: string; label: string }) => void;
}) {
  const diaryLocked = useAppStore(s => s.diaryLocked);
  const setDiaryLocked = useAppStore(s => s.setDiaryLocked);
  return (
    <Sheet visible={visible} onClose={onClose} theme={theme} dim={0.65} gripGap={18} style={{ paddingHorizontal: 24, paddingBottom: Math.max(bottom, 16) + 16 }}>
      <SheetPull>
        <Text style={{ color: theme.textMain, fontSize: 20, fontWeight: '900', letterSpacing: -0.4, marginBottom: 4 }}>{tr('Diary settings')}</Text>
        <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', marginBottom: 20 }}>
          {tr("Tied to this device. Defers all auth to your phone's lock system.")}
        </Text>
        <View style={{ backgroundColor: theme.bg, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: theme.surface, alignItems: 'center', justifyContent: 'center' }}>
            <Feather name={diaryLocked ? 'lock' : 'unlock'} size={16} color={theme.textMain} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: theme.textMain, fontWeight: '800', fontSize: 14, marginBottom: 2 }}>{tr('Lock diary')}</Text>
            <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '600' }}>
              {tr('Biometric or device PIN required to enter diary mode.')}
            </Text>
          </View>
          <Switch
            value={diaryLocked}
            onValueChange={async (next) => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              // Turning lock ON: confirm hardware/enrollment so users
              // don't enable a setting they can't satisfy. If their
              // device has no biometrics enrolled, leave the toggle
              // off and surface a one-line explanation.
              if (next && !await hasPhoneLock().catch(() => true)) {
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                onSay({
                  title: tr('No biometric set up'),
                  message: tr('Set up Face ID, Touch ID, or a device PIN in your phone settings first, then come back to enable this.'),
                  label: tr('OK'),
                });
                return;
              }
              // Turning lock OFF: clear the cached auth so a
              // re-enable doesn't silently inherit the existing
              // session's auth — make the user re-prove next time.
              if (!next) onUnlocked();
              setDiaryLocked(next);
            }}
            trackColor={{ true: theme.textMain }}
            thumbColor="#FFF"
          />
        </View>
        {/* Export diary — single markdown bundle with YAML
            frontmatter per entry. Anti-lock-in trust feature. The
            OS share sheet appears so the user can save to Files,
            Drive, or send themselves. */}
        <TouchableOpacity
          onPress={async () => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            const all = useAppStore.getState().notes;
            const res = await exportNotesAsMarkdown(all, 'diary');
            if (res.ok && res.videosLeftOut > 0) {
              onSay({ title: tr('Export diary'), message: videosLeftOutText(res.videosLeftOut), label: tr('OK') });
            }
            if (!res.ok) {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
              onSay({
                title: tr('Export failed'),
                message: res.reason,
                label: tr('OK'),
              });
            }
          }}
          style={{ backgroundColor: theme.bg, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10 }}
        >
          <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: theme.surface, alignItems: 'center', justifyContent: 'center' }}>
            <Feather name="download" size={16} color={theme.textMain} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: theme.textMain, fontWeight: '800', fontSize: 14, marginBottom: 2 }}>{tr('Export diary')}</Text>
            <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '600' }}>
              {tr('ZIP with all entries, photos, voice memos and videos.')}
            </Text>
          </View>
          <Feather name={dirIcon('chevron-right')} size={16} color={theme.textSub} />
        </TouchableOpacity>
        <TouchableOpacity onPress={onClose} style={{ alignItems: 'center', paddingVertical: 14, marginTop: 12 }}>
          <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '700' }}>{tr('Done')}</Text>
        </TouchableOpacity>
      </SheetPull>
    </Sheet>
  );
}
