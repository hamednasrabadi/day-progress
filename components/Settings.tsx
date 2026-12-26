/**
 * The app's global settings, as part of the profile sheet (components/ProfileSheet.tsx): appearance,
 * language, end of week, reminders, sounds, notes, backup and the day-30 depth map.
 * They are read straight from the store, so a toggle re-renders nothing behind the sheet.
 */

import React, { useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Text } from '../lib/typography';
import * as Haptics from 'expo-haptics';
import { Feather } from '@expo/vector-icons';
import type { Theme } from '../lib/timelineTheme';
import { flushStore, useAppStore } from '../store/useAppStore';
import { useDaysSinceInstall, DEPTH_MAP_ORDER } from '../lib/unlocks';
import { DepthMap } from './DepthMap';
import { GlidePills } from './motion/GlidePills';
import { TimeInput } from './TimeInput';
import { exportBackup, pickAndReadBackup, applyBackup, ALL_KEYS } from '../lib/backup';
import { videosLeftOutText } from '../lib/noteFiles';
import { playSfx } from '../lib/sounds';
import { LANG, errorText, setLanguage, tr } from '../lib/i18n';
import { dirIcon } from '../lib/rtl';

const THEMES = ['light', 'dark', 'blue', 'sovereign'] as const;
const THEME_FACES: Record<(typeof THEMES)[number], { label: string; icon: keyof typeof Feather.glyphMap }> = {
  light: { label: tr('Light'), icon: 'sun' },
  dark: { label: tr('Dark'), icon: 'moon' },
  blue: { label: tr('Navy'), icon: 'droplet' },
  sovereign: { label: tr('Sovereign'), icon: 'hexagon' },
};
const ON_OFF = ['on', 'off'] as const;

/** One choice out of a few, side by side: the look every such row here shares. */
const segments = (theme: Theme) => ({
  chip: { flex: 1, paddingVertical: 11, borderRadius: 10, alignItems: 'center' as const, borderWidth: 1 },
  off: { backgroundColor: theme.bg, borderColor: theme.border }, on: theme.textMain,
});
const SegmentText = ({ on, theme, children }: { on: boolean; theme: Theme; children: string }) => (
  <Text style={{ color: on ? theme.bg : theme.textSub, fontWeight: '800', fontSize: 12, textTransform: 'capitalize' }}>{children}</Text>
);

/** Export, and import with its question. Held by the sheet, because the question is drawn over all of it. */
export function useBackup() {
  // Transient backup status line + a restore confirmation holding the parsed
  // payload until the user okays the overwrite.
  const [note, setNote] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [pending, setPending] = useState<{ payload: any; exportedAt?: string; finalizeMedia?: (onProgress?: (done: number, total: number) => void) => Promise<void> } | null>(null);
  // Restore-in-progress state: `restoring` gates the dialog into a progress view;
  // `progress` tracks media extraction (done / total files) for the bar.
  const [restoring, setRestoring] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const exportAll = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setNote(null);
    const res = await exportBackup(); // no keys = full backup (the one-tap path)
    if (!res.ok) setNote({ kind: 'err', text: res.reason });
    else if (res.videosLeftOut > 0) setNote({ kind: 'err', text: videosLeftOutText(res.videosLeftOut) });
  };

  const pick = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setNote(null);
    const res = await pickAndReadBackup();
    if (!res.ok) {
      if (!res.cancelled) setNote({ kind: 'err', text: res.reason });
      return;
    }
    // Hold the payload behind a confirm — restoring overwrites current data. Media
    // extraction (finalizeMedia, for a .zip) is deferred to confirm so the dialog
    // appears instantly instead of waiting through it.
    setPending({ payload: res.payload, exportedAt: res.envelope?.exportedAt, finalizeMedia: res.finalizeMedia });
  };

  const restore = async () => {
    if (!pending || restoring) return;
    setRestoring(true);
    setProgress(null);
    try {
      // Extract bundled media now (post-confirm) so a cancelled restore writes
      // nothing and the confirm dialog wasn't held up by it. No-op for a .json.
      // The progress callback drives the bar (done / total media files).
      await pending.finalizeMedia?.((done, total) => setProgress({ done, total }));
      // One-tap full restore: every current slice. (Meta — unlock state, counters
      // — always rides along inside applyBackup regardless of the key list.)
      applyBackup(pending.payload, [...ALL_KEYS]);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setNote({ kind: 'ok', text: tr('Backup restored.') });
    } catch (e: any) {
      setNote({ kind: 'err', text: errorText(e, tr('Restore failed.')) });
    } finally {
      setRestoring(false);
      setProgress(null);
      setPending(null);
    }
  };

  return { note, pending, restoring, progress, exportAll, pick, restore, cancel: () => { if (!restoring) setPending(null); } };
}
type Backup = ReturnType<typeof useBackup>;

/**
 * "Restore this backup?", over the sheet and in the same window: a Modal of its own would stand behind it.
 * No zIndex: on Android it reorders the native views, and that crashed when the question appeared (a
 * null child in dispatchGetDisplayList). Being drawn last is enough.
 */
export function RestoreQuestion({ backup, theme }: { backup: Backup; theme: Theme }) {
  const { restoring, progress } = backup;
  if (!backup.pending) return null;
  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 24 }}>
      <View style={{ backgroundColor: theme.surface, borderRadius: 18, padding: 22, borderWidth: 1, borderColor: theme.border }}>
        <Text style={{ color: theme.textMain, fontSize: 18, fontWeight: '900', letterSpacing: -0.4, marginBottom: 10 }}>
          {tr('Restore this backup?')}
        </Text>
        <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '600', lineHeight: 19, marginBottom: 18 }}>
          {tr('This replaces your current data with everything in the file. Your unlock progress comes along too.')}
        </Text>
        {restoring ? (
          <View style={{ marginBottom: 16 }}>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: theme.border, overflow: 'hidden', marginBottom: 8 }}>
              <View style={{ height: '100%', borderRadius: 4, backgroundColor: theme.textMain, width: `${progress && progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 100}%` }} />
            </View>
            <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', textAlign: 'center' }}>
              {progress && progress.total > 0 ? tr('Restoring media — {done} / {total}', { done: progress.done, total: progress.total }) : tr('Restoring…')}
            </Text>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TouchableOpacity
            onPress={backup.cancel}
            disabled={restoring}
            style={{ flex: 1, paddingVertical: 12, borderRadius: 10, borderWidth: 1, borderColor: theme.border, alignItems: 'center', opacity: restoring ? 0.4 : 1 }}
          >
            <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '900' }}>{tr('Cancel')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={backup.restore}
            disabled={restoring}
            style={{ flex: 1, paddingVertical: 12, borderRadius: 10, backgroundColor: theme.textMain, alignItems: 'center', opacity: restoring ? 0.7 : 1 }}
          >
            <Text style={{ color: theme.bg, fontSize: 12, fontWeight: '900' }}>{restoring ? tr('Restoring…') : tr('Restore')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

export function SettingsRows({ theme, backup }: { theme: Theme; backup: Backup }) {
  // Settings flags + setters — read directly so a toggle re-renders just this
  // sheet, not the whole Habits screen. (Weekly Review moved OUT of Settings —
  // it now surfaces in the Habits tab content during its end-of-week window.)
  const themeMode         = useAppStore(s => s.themeMode);
  const setThemeMode      = useAppStore(s => s.setThemeMode);
  const sovereignAwakened = useAppStore(s => s.sovereignAwakened);
  const endOfWeekDay      = useAppStore(s => s.endOfWeekDay);
  const setEndOfWeekDay   = useAppStore(s => s.setEndOfWeekDay);
  const streakRemindersEnabled    = useAppStore(s => s.streakRemindersEnabled);
  const setStreakRemindersEnabled = useAppStore(s => s.setStreakRemindersEnabled);
  const eveningReminderTime       = useAppStore(s => s.eveningReminderTime);
  const setEveningReminderTime    = useAppStore(s => s.setEveningReminderTime);
  const soundEnabled              = useAppStore(s => s.soundEnabled);
  const setSoundEnabled           = useAppStore(s => s.setSoundEnabled);
  const noteAutoSave              = useAppStore(s => s.noteAutoSave);
  const setNoteAutoSave           = useAppStore(s => s.setNoteAutoSave);
  const autoSweep                 = useAppStore(s => s.autoSweep);
  const setAutoSweep              = useAppStore(s => s.setAutoSweep);

  const daysSinceInstall = useDaysSinceInstall();
  // Whether anything is still locked. The depth-map row hides once there's nothing
  // left to discover — either "show me everything" (allFeaturesUnlocked) or an
  // organically fully-unlocked app. A map of an empty frontier is pointless.
  const allFeaturesUnlocked = useAppStore(s => s.allFeaturesUnlocked);
  const unlockedFeatures = useAppStore(s => s.unlockedFeatures);
  const anyLocked = !allFeaturesUnlocked && DEPTH_MAP_ORDER.some(id => !unlockedFeatures?.[id]);

  const [depthMapOpen, setDepthMapOpen] = useState(false);

  return (
    <>
      {/* APPEARANCE — three themes: Light, Dark (graphite), Navy (deep
          blue). Segmented like End of Week; active = inverted fill. */}
      <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 10 }}>{tr('APPEARANCE')}</Text>
      <GlidePills
        ids={THEMES.filter(id => id !== 'sovereign' || sovereignAwakened)} value={themeMode} onPress={id => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setThemeMode(id); }}
        {...segments(theme)} style={{ gap: 8, marginBottom: 22 }}
      >
        {(id, on) => (
          <>
            <Feather name={THEME_FACES[id].icon} size={15} color={on ? theme.bg : theme.textSub} style={{ marginBottom: 5 }} />
            <SegmentText on={on} theme={theme}>{THEME_FACES[id].label}</SegmentText>
          </>
        )}
      </GlidePills>

      {/* LANGUAGE — each option in its own script, so it can be found from
          either side. Switching restarts the JS bundle, because layout
          direction is fixed when a screen starts (see lib/i18n). */}
      <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 6 }}>{tr('LANGUAGE')}</Text>
      <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '500', marginBottom: 10 }}>{tr('The app restarts for a moment to switch.')}</Text>
      <GlidePills ids={['en', 'fa'] as const} value={LANG} onPress={id => { if (id === LANG) return; Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); flushStore(); setLanguage(id).catch(() => {}); }} {...segments(theme)} style={{ gap: 8, marginBottom: 22 }}>
        {(id, on) => <SegmentText on={on} theme={theme}>{id === 'en' ? 'English' : 'فارسی'}</SegmentText>}
      </GlidePills>

      {/* END OF WEEK — Friday/Sunday. Anchors the weekly progress bar + the
          reflection ritual. Two options on purpose: a weekend bookend
          (Friday for Iranian users, Sunday everywhere else). */}
      <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 10 }}>{tr('END OF WEEK')}</Text>
      <GlidePills ids={['friday', 'sunday'] as const} value={endOfWeekDay} onPress={id => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setEndOfWeekDay(id); }} {...segments(theme)} style={{ gap: 8, marginBottom: 22 }}>
        {(id, on) => <SegmentText on={on} theme={theme}>{tr(id)}</SegmentText>}
      </GlidePills>

      {/* EVENING REMINDER — the optional "before the sun sets" nudge for a
          habit whose run is still open. Off for anyone who'd rather not be
          chased by a streak. */}
      <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 6 }}>{tr('EVENING REMINDER')}</Text>
      <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '500', marginBottom: 10 }}>{tr('A gentle nudge before the day ends if a habit run is still open.')}</Text>
      <GlidePills ids={ON_OFF} value={streakRemindersEnabled ? 'on' : 'off'} onPress={id => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setStreakRemindersEnabled(id === 'on'); }} {...segments(theme)} style={{ gap: 8, marginBottom: streakRemindersEnabled ? 10 : 22 }}>
        {(id, on) => <SegmentText on={on} theme={theme}>{id === 'on' ? tr('On') : tr('Off')}</SegmentText>}
      </GlidePills>
      {streakRemindersEnabled ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 22 }}>
          <Text style={{ color: theme.textSub, fontSize: 13, fontWeight: '600' }}>{tr('Alert time')}</Text>
          <TimeInput required value={eveningReminderTime} onChange={setEveningReminderTime} theme={theme} fill={theme.bg} label={tr('Alert time')} />
        </View>
      ) : null}

      {/* SOUNDS — in-app effect blips (taps, completions, milestones).
          Always respects the phone's silent switch; this is the app-wide
          mute. Toggling On plays a sample so the choice is audible. */}
      <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 6 }}>{tr('SOUNDS')}</Text>
      <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '500', marginBottom: 10 }}>{tr('Soft taps and chimes as you check things off. Respects your silent switch.')}</Text>
      <GlidePills ids={ON_OFF} value={soundEnabled ? 'on' : 'off'} onPress={id => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setSoundEnabled(id === 'on'); if (id === 'on') playSfx('check'); }} {...segments(theme)} style={{ gap: 8, marginBottom: 22 }}>
        {(id, on) => <SegmentText on={on} theme={theme}>{id === 'on' ? tr('On') : tr('Off')}</SegmentText>}
      </GlidePills>

      {/* AUTO-SAVE — what leaving the note editor does. */}
      <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 6 }}>{tr('AUTO-SAVE NOTES')}</Text>
      <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '500', marginBottom: 10 }}>{tr('Leaving a note saves it. When off, the app asks first. The diary is always saved.')}</Text>
      <GlidePills ids={ON_OFF} value={noteAutoSave ? 'on' : 'off'} onPress={id => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setNoteAutoSave(id === 'on'); }} {...segments(theme)} style={{ gap: 8, marginBottom: 22 }}>
        {(id, on) => <SegmentText on={on} theme={theme}>{id === 'on' ? tr('On') : tr('Off')}</SegmentText>}
      </GlidePills>

      {/* AUTO-SWEEP — finished Inbox tasks, once a day. */}
      <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 6 }}>{tr('NIGHTLY SWEEP')}</Text>
      <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '500', marginBottom: 10 }}>{tr('When a new day starts, finished Inbox tasks move to the archive. Projects keep theirs.')}</Text>
      <GlidePills ids={ON_OFF} value={autoSweep ? 'on' : 'off'} onPress={id => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setAutoSweep(id === 'on'); }} {...segments(theme)} style={{ gap: 8, marginBottom: 22 }}>
        {(id, on) => <SegmentText on={on} theme={theme}>{id === 'on' ? tr('On') : tr('Off')}</SegmentText>}
      </GlidePills>

      {/* BACKUP — one-tap full export / import (the per-tab picker is gone). */}
      <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 8 }}>{tr('BACKUP')}</Text>
      <View style={{ backgroundColor: theme.bg, borderRadius: 14, marginBottom: backup.note ? 8 : 24 }}>
        <TouchableOpacity
          onPress={backup.exportAll}
          style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: theme.border }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
            <Feather name="download" size={16} color={theme.textMain} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.textMain, fontWeight: '700', fontSize: 14 }}>{tr('Export everything')}</Text>
              <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '500', marginTop: 2 }}>{tr('Save a .zip backup of all your data — including photos, voice memos and videos.')}</Text>
            </View>
            <Feather name={dirIcon('chevron-right')} size={16} color={theme.textSub} />
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={backup.pick}
          style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16 }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
            <Feather name="upload" size={16} color={theme.textMain} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.textMain, fontWeight: '700', fontSize: 14 }}>{tr('Import from file')}</Text>
              <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '500', marginTop: 2 }}>{tr('Restore everything from a backup file (.zip, or an older .json).')}</Text>
            </View>
            <Feather name={dirIcon('chevron-right')} size={16} color={theme.textSub} />
          </View>
        </TouchableOpacity>
      </View>
      {backup.note && (
        <Text style={{ color: backup.note.kind === 'ok' ? theme.success : theme.danger, fontSize: 12, fontWeight: '700', marginBottom: 22, paddingHorizontal: 4 }}>
          {backup.note.text}
        </Text>
      )}

      {/* The depth map. Appears silently at day 30 — but only while there's
          still something locked to discover (hidden for fully-unlocked apps). */}
      {daysSinceInstall >= 30 && anyLocked ? (
        <TouchableOpacity
          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setDepthMapOpen(true); }}
          style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: theme.bg, borderRadius: 14, padding: 16, marginTop: 4, marginBottom: 8 }}
        >
          <Text style={{ color: theme.textMain, fontWeight: '700', fontSize: 14 }}>{tr('The app grows with you.')}</Text>
          <Feather name={dirIcon('chevron-right')} size={16} color={theme.textSub} />
        </TouchableOpacity>
      ) : null}

      <DepthMap visible={depthMapOpen} onClose={() => setDepthMapOpen(false)} theme={theme} isDarkMode={theme.isDark} />
    </>
  );
}
