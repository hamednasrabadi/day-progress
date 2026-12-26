/**
 * SettingsSheet — the app's global settings, rehomed onto Habits home.
 *
 * The calm-pivot cuts the Timeline, which is where Settings used to live
 * (components/timeline/SettingsModal.tsx). This is the surface that survives:
 * it carries only the GLOBAL settings — Appearance, End of Week, Weekly
 * Reflection, Backup, and the day-30 depth map — and deliberately drops the
 * Timeline-only rows (block alerts, now-playing, pre-alert offset) that die
 * with that tab.
 *
 * It also gives a home to two things the plan parked here: the Weekly Reflection
 * ritual (low-priority, on-demand — no auto-prompt), and the Phase-0-deferred
 * one-tap Export / Import (the per-tab backup picker is gone — Export writes a
 * full backup, Import restores a full backup after a confirm).
 *
 * Reads settings + actions straight from the store (same pattern as the old
 * SettingsModal) so a toggle doesn't bubble a re-render up through Habits.
 */

import React, { useState } from 'react';
import { Modal, ScrollView, TouchableOpacity, View } from 'react-native';
import { Text } from '../lib/typography';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Feather } from '@expo/vector-icons';
import type { Theme } from '../lib/timelineTheme';
import { flushStore, useAppStore } from '../store/useAppStore';
import { useDaysSinceInstall, DEPTH_MAP_ORDER } from '../lib/unlocks';
import { DepthMap } from './DepthMap';
import { TimeInput } from './TimeInput';
import { exportBackup, pickAndReadBackup, applyBackup, ALL_KEYS } from '../lib/backup';
import { videosLeftOutText } from '../lib/noteFiles';
import { playSfx } from '../lib/sounds';
import { LANG, errorText, setLanguage, tr } from '../lib/i18n';
import { dirIcon } from '../lib/rtl';
import { supabase } from '../lib/supabase';
import { useSyncStatus } from '../lib/sync';
import { useSyncLine } from '../lib/sync/line';

export function SettingsSheet({
  visible, onClose, theme, insetsBottom,
}: {
  visible: boolean;
  onClose: () => void;
  theme: Theme;
  insetsBottom: number;
}) {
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

  const user = useSyncStatus(s => s.user);
  const syncLine = useSyncLine();

  const daysSinceInstall = useDaysSinceInstall();
  // Whether anything is still locked. The depth-map row hides once there's nothing
  // left to discover — either "show me everything" (allFeaturesUnlocked) or an
  // organically fully-unlocked app. A map of an empty frontier is pointless.
  const allFeaturesUnlocked = useAppStore(s => s.allFeaturesUnlocked);
  const unlockedFeatures = useAppStore(s => s.unlockedFeatures);
  const anyLocked = !allFeaturesUnlocked && DEPTH_MAP_ORDER.some(id => !unlockedFeatures?.[id]);

  const [depthMapOpen, setDepthMapOpen] = useState(false);
  // Transient backup status line + a restore confirmation holding the parsed
  // payload until the user okays the overwrite.
  const [backupNote, setBackupNote] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [pendingRestore, setPendingRestore] = useState<{ payload: any; exportedAt?: string; finalizeMedia?: (onProgress?: (done: number, total: number) => void) => Promise<void> } | null>(null);
  // Restore-in-progress state: `restoring` gates the dialog into a progress view;
  // `restoreProgress` tracks media extraction (done / total files) for the bar.
  const [restoring, setRestoring] = useState(false);
  const [restoreProgress, setRestoreProgress] = useState<{ done: number; total: number } | null>(null);

  // ── Backup ──
  const handleExport = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setBackupNote(null);
    const res = await exportBackup(); // no keys = full backup (the one-tap path)
    if (!res.ok) setBackupNote({ kind: 'err', text: res.reason });
    else if (res.videosLeftOut > 0) setBackupNote({ kind: 'err', text: videosLeftOutText(res.videosLeftOut) });
  };

  const handleImport = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setBackupNote(null);
    const res = await pickAndReadBackup();
    if (!res.ok) {
      if (!res.cancelled) setBackupNote({ kind: 'err', text: res.reason });
      return;
    }
    // Hold the payload behind a confirm — restoring overwrites current data. Media
    // extraction (finalizeMedia, for a .zip) is deferred to confirm so the dialog
    // appears instantly instead of waiting through it.
    setPendingRestore({ payload: res.payload, exportedAt: res.envelope?.exportedAt, finalizeMedia: res.finalizeMedia });
  };

  const confirmRestore = async () => {
    if (!pendingRestore || restoring) return;
    setRestoring(true);
    setRestoreProgress(null);
    try {
      // Extract bundled media now (post-confirm) so a cancelled restore writes
      // nothing and the confirm dialog wasn't held up by it. No-op for a .json.
      // The progress callback drives the bar (done / total media files).
      await pendingRestore.finalizeMedia?.((done, total) => setRestoreProgress({ done, total }));
      // One-tap full restore: every current slice. (Meta — unlock state, counters
      // — always rides along inside applyBackup regardless of the key list.)
      applyBackup(pendingRestore.payload, [...ALL_KEYS]);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setBackupNote({ kind: 'ok', text: tr('Backup restored.') });
    } catch (e: any) {
      setBackupNote({ kind: 'err', text: errorText(e, tr('Restore failed.')) });
    } finally {
      setRestoring(false);
      setRestoreProgress(null);
      setPendingRestore(null);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' }}>
        <TouchableOpacity style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} activeOpacity={1} onPress={onClose} />
        <View style={{ backgroundColor: theme.surface, borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: 24, paddingBottom: Math.max(insetsBottom, 16) + 12, maxHeight: '92%' }}>
          <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: theme.border, alignSelf: 'center', marginBottom: 20 }} />
          <Text style={{ color: theme.textMain, fontSize: 20, fontWeight: '900', marginBottom: 24 }}>{tr('Settings')}</Text>

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {/* APPEARANCE — three themes: Light, Dark (graphite), Navy (deep
                blue). Segmented like End of Week; active = inverted fill. */}
            <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 10 }}>{tr('APPEARANCE')}</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 22 }}>
              {([
                { key: 'light', label: tr('Light'), icon: 'sun' },
                { key: 'dark',  label: tr('Dark'),  icon: 'moon' },
                { key: 'blue',  label: tr('Navy'),  icon: 'droplet' },
                { key: 'sovereign', label: tr('Sovereign'), icon: 'hexagon' },
              ] as const).filter(opt => opt.key !== 'sovereign' || sovereignAwakened).map(opt => {
                const active = themeMode === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setThemeMode(opt.key); }}
                    style={{ flex: 1, paddingVertical: 12, borderRadius: 10, backgroundColor: active ? theme.textMain : theme.bg, alignItems: 'center', gap: 5, borderWidth: 1, borderColor: active ? theme.textMain : theme.border }}
                  >
                    <Feather name={opt.icon as any} size={15} color={active ? theme.bg : theme.textSub} />
                    <Text style={{ color: active ? theme.bg : theme.textSub, fontWeight: '800', fontSize: 12 }}>{opt.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* LANGUAGE — each option in its own script, so it can be found from
                either side. Switching restarts the JS bundle, because layout
                direction is fixed when a screen starts (see lib/i18n). */}
            <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 6 }}>{tr('LANGUAGE')}</Text>
            <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '500', marginBottom: 10 }}>{tr('The app restarts for a moment to switch.')}</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 22 }}>
              {([{ key: 'en', label: 'English' }, { key: 'fa', label: 'فارسی' }] as const).map(opt => {
                const active = LANG === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    disabled={active}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); flushStore(); setLanguage(opt.key).catch(() => {}); }}
                    style={{ flex: 1, paddingVertical: 11, borderRadius: 10, backgroundColor: active ? theme.textMain : theme.bg, alignItems: 'center', borderWidth: 1, borderColor: active ? theme.textMain : theme.border }}
                  >
                    <Text style={{ color: active ? theme.bg : theme.textSub, fontWeight: '800', fontSize: 12 }}>{opt.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* END OF WEEK — Friday/Sunday. Anchors the weekly progress bar + the
                reflection ritual. Two options on purpose: a weekend bookend
                (Friday for Iranian users, Sunday everywhere else). */}
            <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 10 }}>{tr('END OF WEEK')}</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 22 }}>
              {(['friday', 'sunday'] as const).map(d => (
                <TouchableOpacity
                  key={d}
                  onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setEndOfWeekDay(d); }}
                  style={{ flex: 1, paddingVertical: 11, borderRadius: 10, backgroundColor: endOfWeekDay === d ? theme.textMain : theme.bg, alignItems: 'center', borderWidth: 1, borderColor: endOfWeekDay === d ? theme.textMain : theme.border }}
                >
                  <Text style={{ color: endOfWeekDay === d ? theme.bg : theme.textSub, fontWeight: '800', fontSize: 12, textTransform: 'capitalize' }}>{tr(d)}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* EVENING REMINDER — the optional "before the sun sets" nudge for a
                habit whose run is still open. Off for anyone who'd rather not be
                chased by a streak. */}
            <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 6 }}>{tr('EVENING REMINDER')}</Text>
            <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '500', marginBottom: 10 }}>{tr('A gentle nudge before the day ends if a habit run is still open.')}</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: streakRemindersEnabled ? 10 : 22 }}>
              {([{ on: true, label: tr('On') }, { on: false, label: tr('Off') }] as const).map(opt => {
                const active = streakRemindersEnabled === opt.on;
                return (
                  <TouchableOpacity
                    key={opt.label}
                    onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setStreakRemindersEnabled(opt.on); }}
                    style={{ flex: 1, paddingVertical: 11, borderRadius: 10, backgroundColor: active ? theme.textMain : theme.bg, alignItems: 'center', borderWidth: 1, borderColor: active ? theme.textMain : theme.border }}
                  >
                    <Text style={{ color: active ? theme.bg : theme.textSub, fontWeight: '800', fontSize: 12 }}>{opt.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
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
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 22 }}>
              {([{ on: true, label: tr('On') }, { on: false, label: tr('Off') }] as const).map(opt => {
                const active = soundEnabled === opt.on;
                return (
                  <TouchableOpacity
                    key={opt.label}
                    onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setSoundEnabled(opt.on); if (opt.on) playSfx('check'); }}
                    style={{ flex: 1, paddingVertical: 11, borderRadius: 10, backgroundColor: active ? theme.textMain : theme.bg, alignItems: 'center', borderWidth: 1, borderColor: active ? theme.textMain : theme.border }}
                  >
                    <Text style={{ color: active ? theme.bg : theme.textSub, fontWeight: '800', fontSize: 12 }}>{opt.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* AUTO-SAVE — what leaving the note editor does. */}
            <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 6 }}>{tr('AUTO-SAVE NOTES')}</Text>
            <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '500', marginBottom: 10 }}>{tr('Leaving a note saves it. When off, the app asks first. The diary is always saved.')}</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 22 }}>
              {([{ on: true, label: tr('On') }, { on: false, label: tr('Off') }] as const).map(opt => {
                const active = noteAutoSave === opt.on;
                return (
                  <TouchableOpacity
                    key={opt.label}
                    onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setNoteAutoSave(opt.on); }}
                    style={{ flex: 1, paddingVertical: 11, borderRadius: 10, backgroundColor: active ? theme.textMain : theme.bg, alignItems: 'center', borderWidth: 1, borderColor: active ? theme.textMain : theme.border }}
                  >
                    <Text style={{ color: active ? theme.bg : theme.textSub, fontWeight: '800', fontSize: 12 }}>{opt.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* AUTO-SWEEP — finished Inbox tasks, once a day. */}
            <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 6 }}>{tr('NIGHTLY SWEEP')}</Text>
            <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '500', marginBottom: 10 }}>{tr('When a new day starts, finished Inbox tasks move to the archive. Projects keep theirs.')}</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 22 }}>
              {([{ on: true, label: tr('On') }, { on: false, label: tr('Off') }] as const).map(opt => {
                const active = autoSweep === opt.on;
                return (
                  <TouchableOpacity
                    key={opt.label}
                    onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setAutoSweep(opt.on); }}
                    style={{ flex: 1, paddingVertical: 11, borderRadius: 10, backgroundColor: active ? theme.textMain : theme.bg, alignItems: 'center', borderWidth: 1, borderColor: active ? theme.textMain : theme.border }}
                  >
                    <Text style={{ color: active ? theme.bg : theme.textSub, fontWeight: '800', fontSize: 12 }}>{opt.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* ACCOUNT — a screen of its own (app/account.tsx): a form does not fit in this sheet. */}
            {supabase ? (
              <>
                <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 8 }}>{tr('ACCOUNT')}</Text>
                <TouchableOpacity
                  onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onClose(); router.push('/account'); }}
                  accessibilityRole="button"
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: theme.bg, borderRadius: 14, padding: 16, marginBottom: 24 }}
                >
                  <Feather name="user" size={16} color={theme.textMain} />
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={{ color: theme.textMain, fontWeight: '700', fontSize: 14 }}>{user ? user.email : tr('Sign in or create an account')}</Text>
                    <Text style={{ color: theme.textSub, fontSize: 11, fontWeight: '500', marginTop: 2 }}>{user ? syncLine : tr('Keeps your data in your account and brings it to a new phone.')}</Text>
                  </View>
                  <Feather name={dirIcon('chevron-right')} size={16} color={theme.textSub} />
                </TouchableOpacity>
              </>
            ) : null}

            {/* BACKUP — one-tap full export / import (the per-tab picker is gone). */}
            <Text style={{ color: theme.textSub, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 8 }}>{tr('BACKUP')}</Text>
            <View style={{ backgroundColor: theme.bg, borderRadius: 14, marginBottom: backupNote ? 8 : 24 }}>
              <TouchableOpacity
                onPress={handleExport}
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
                onPress={handleImport}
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
            {backupNote && (
              <Text style={{ color: backupNote.kind === 'ok' ? theme.success : theme.danger, fontSize: 12, fontWeight: '700', marginBottom: 22, paddingHorizontal: 4 }}>
                {backupNote.text}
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
          </ScrollView>

          <TouchableOpacity onPress={onClose} style={{ backgroundColor: theme.textMain, borderRadius: 14, padding: 16, alignItems: 'center', marginTop: 8 }}>
            <Text style={{ color: theme.bg, fontWeight: '900', fontSize: 15 }}>{tr('Done')}</Text>
          </TouchableOpacity>
        </View>

        {/* Depth map — full-screen, opened from the day-30 row. */}
        <DepthMap visible={depthMapOpen} onClose={() => setDepthMapOpen(false)} theme={theme} isDarkMode={theme.isDark} />

        {/* ── RESTORE CONFIRM ── an absolute overlay INSIDE the settings Modal, not a
            nested <Modal> (which renders behind the sheet and can't be tapped). It's the
            LAST child here, so it already paints on top by draw order — deliberately NO
            zIndex: zIndex makes RN reorder native views on Android, and that reorder
            raced the draw when the overlay popped in on import, crashing with a null-child
            NPE in dispatchGetDisplayList. Draw order alone is enough and is crash-safe. */}
        {pendingRestore && (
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
                    <View style={{ height: '100%', borderRadius: 4, backgroundColor: theme.textMain, width: `${restoreProgress && restoreProgress.total > 0 ? Math.round((restoreProgress.done / restoreProgress.total) * 100) : 100}%` }} />
                  </View>
                  <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '600', textAlign: 'center' }}>
                    {restoreProgress && restoreProgress.total > 0 ? tr('Restoring media — {done} / {total}', { done: restoreProgress.done, total: restoreProgress.total }) : tr('Restoring…')}
                  </Text>
                </View>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity
                  onPress={() => setPendingRestore(null)}
                  disabled={restoring}
                  style={{ flex: 1, paddingVertical: 12, borderRadius: 10, borderWidth: 1, borderColor: theme.border, alignItems: 'center', opacity: restoring ? 0.4 : 1 }}
                >
                  <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '900' }}>{tr('Cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={confirmRestore}
                  disabled={restoring}
                  style={{ flex: 1, paddingVertical: 12, borderRadius: 10, backgroundColor: theme.textMain, alignItems: 'center', opacity: restoring ? 0.7 : 1 }}
                >
                  <Text style={{ color: theme.bg, fontSize: 12, fontWeight: '900' }}>{restoring ? tr('Restoring…') : tr('Restore')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}
      </KeyboardAvoidingView>
    </Modal>
  );
}
