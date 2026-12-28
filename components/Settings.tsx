/**
 * The app's global settings, as part of the profile sheet (components/ProfileSheet.tsx), in five groups:
 * appearance, language and week, notifications and sound, notes and tasks, backup and data; then the
 * day-30 depth map.
 * They are read straight from the store, so a toggle re-renders nothing behind the sheet.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { AppState, TouchableOpacity, View } from 'react-native';
import { Text } from '../lib/typography';
import * as Haptics from 'expo-haptics';
import Feather from '@expo/vector-icons/Feather';
import type { Theme } from '../lib/timelineTheme';
import { flushStore, useAppStore } from '../store/useAppStore';
import { useDaysSinceInstall, DEPTH_MAP_ORDER } from '../lib/unlocks';
import { DepthMap } from './DepthMap';
import { GlidePills } from './motion/GlidePills';
import { accessText, missingAccess } from './ReminderType';
import { ChoiceRow, Group, GroupLabel, Row, SwitchRow } from './SettingRows';
import { TimeInput } from './TimeInput';
import { WIDGETS } from '../lib/dayWidget';
import { ALARMS, alarmAccess, openAlarmSettings, type AlarmAccess } from '../lib/alarms';
import { exportBackup, pickAndReadBackup, applyBackup, ALL_KEYS } from '../lib/backup';
import { videosLeftOutText } from '../lib/noteFiles';
import { notificationsAllowed, turnOnNotifications } from '../lib/reminders';
import { playSfx } from '../lib/sounds';
import { LANG, errorText, num, setLanguage, tr } from '../lib/i18n';
import { dirIcon } from '../lib/rtl';

const THEMES = ['light', 'dark', 'blue', 'sovereign'] as const;
const THEME_FACES: Record<(typeof THEMES)[number], { label: string; icon: keyof typeof Feather.glyphMap }> = {
  light: { label: tr('Light'), icon: 'sun' },
  dark: { label: tr('Dark'), icon: 'moon' },
  blue: { label: tr('Navy'), icon: 'droplet' },
  sovereign: { label: tr('Sovereign'), icon: 'hexagon' },
};

/** The evening for the diary's question, half an hour at a time, from six to half past eleven. */
const DIARY_TIMES = Array.from({ length: 12 }, (_, n) => `${18 + Math.floor(n / 2)}:${n % 2 ? '30' : '00'}`);

function DiaryTimeStepper({ theme, value, onChange }: { theme: Theme; value: string; onChange: (time: string) => void }) {
  const at = Math.max(0, DIARY_TIMES.indexOf(value));
  const step = (by: -1 | 1) => { Haptics.selectionAsync(); onChange(DIARY_TIMES[Math.max(0, Math.min(DIARY_TIMES.length - 1, at + by))]); };
  const button = (by: -1 | 1, icon: 'chevron-left' | 'chevron-right', enabled: boolean) => (
    <TouchableOpacity onPress={() => step(by)} disabled={!enabled} hitSlop={6} accessibilityRole="button" accessibilityLabel={by < 0 ? tr('days|Earlier') : tr('days|Later')}
      style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.surface, opacity: enabled ? 1 : 0.35 }}>
      <Feather name={dirIcon(icon)} size={18} color={theme.textMain} />
    </TouchableOpacity>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      {button(-1, 'chevron-left', at > 0)}
      <Text style={{ color: theme.textMain, fontSize: 16, fontWeight: '700', minWidth: 52, textAlign: 'center' }}>{num(DIARY_TIMES[at].padStart(5, '0'))}</Text>
      {button(1, 'chevron-right', at < DIARY_TIMES.length - 1)}
    </View>
  );
}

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

  const exportAll = useCallback(async () => {
    setNote(null);
    const res = await exportBackup(); // no keys = full backup (the one-tap path)
    if (!res.ok) setNote({ kind: 'err', text: res.reason });
    else if (res.videosLeftOut > 0) setNote({ kind: 'err', text: videosLeftOutText(res.videosLeftOut) });
  }, []);

  const pick = useCallback(async () => {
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
  }, []);

  const restore = async () => {
    if (!pending || restoring) return;
    const extract = pending.finalizeMedia ?? (async () => {});
    setRestoring(true);
    setProgress(null);
    try {
      // Extract bundled media now (post-confirm) so a cancelled restore writes
      // nothing and the confirm dialog wasn't held up by it. No-op for a .json.
      // The progress callback drives the bar (done / total media files).
      await extract((done, total) => setProgress({ done, total }));
      // One-tap full restore: every current slice. (Meta — unlock state, counters
      // — always rides along inside applyBackup regardless of the key list.)
      applyBackup(pending.payload, [...ALL_KEYS]);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setNote({ kind: 'ok', text: tr('Backup restored.') });
    } catch (e: any) {
      setNote({ kind: 'err', text: errorText(e, tr('Restore failed.')) });
    }
    setRestoring(false);
    setProgress(null);
    setPending(null);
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

/** What the phone holds back: every reminder, or the alarms if there are any. Null when all is well. */
function useMissingAccess(): [keyof AlarmAccess | null, () => void] {
  const usesAlarms = useAppStore(s => s.habits.some(h => h.reminderAlarm) || s.tasks.some(t => t.reminderAlarm));
  const [lacks, setLacks] = useState<keyof AlarmAccess | null>(null);
  const look = React.useCallback(async () => {
    setLacks(!await notificationsAllowed() ? 'notifications' : ALARMS && usesAlarms ? missingAccess(alarmAccess()) : null);
  }, [usesAlarms]);
  useEffect(() => {
    const again = () => { look().catch(() => {}); };
    again();
    // Back from the phone's settings.
    const app = AppState.addEventListener('change', (state) => { if (state === 'active') again(); });
    return () => app.remove();
  }, [look]);
  const allow = () => {
    if (lacks === 'notifications') turnOnNotifications().then(look).catch(() => {});
    else if (lacks) openAlarmSettings(lacks);
  };
  return [lacks, allow];
}

export const SettingsRows = React.memo(function SettingsRows({ theme, exportAll, pick, note }: Pick<Backup, 'exportAll' | 'pick' | 'note'> & { theme: Theme }) {
  // Read one by one, so a toggle re-renders just this sheet, not the whole Habits screen.
  const themeMode         = useAppStore(s => s.themeMode);
  const setThemeMode      = useAppStore(s => s.setThemeMode);
  const sovereignAwakened = useAppStore(s => s.sovereignAwakened);
  const endOfWeekDay      = useAppStore(s => s.endOfWeekDay);
  const setEndOfWeekDay   = useAppStore(s => s.setEndOfWeekDay);
  const streakRemindersEnabled    = useAppStore(s => s.streakRemindersEnabled);
  const setStreakRemindersEnabled = useAppStore(s => s.setStreakRemindersEnabled);
  const eveningReminderTime       = useAppStore(s => s.eveningReminderTime);
  const diaryReminder             = useAppStore(s => s.diaryReminder);
  const setDiaryReminder          = useAppStore(s => s.setDiaryReminder);
  const diaryReminderTime         = useAppStore(s => s.diaryReminderTime);
  const setDiaryReminderTime      = useAppStore(s => s.setDiaryReminderTime);
  const diaryReminderPlan         = useAppStore(s => s.diaryReminderPlan);
  const setDiaryReminderPlan      = useAppStore(s => s.setDiaryReminderPlan);
  const setEveningReminderTime    = useAppStore(s => s.setEveningReminderTime);
  const soundEnabled              = useAppStore(s => s.soundEnabled);
  const setSoundEnabled           = useAppStore(s => s.setSoundEnabled);
  const challengePace             = useAppStore(s => s.challengePace);
  const setChallengePace          = useAppStore(s => s.setChallengePace);
  const challengesUnlocked        = useAppStore(s => s.challengesUnlocked);
  const noteAutoSave              = useAppStore(s => s.noteAutoSave);
  const setNoteAutoSave           = useAppStore(s => s.setNoteAutoSave);
  const autoSweep                 = useAppStore(s => s.autoSweep);
  const setAutoSweep              = useAppStore(s => s.setAutoSweep);
  const widgetNames               = useAppStore(s => s.widgetNames);
  const setWidgetNames            = useAppStore(s => s.setWidgetNames);

  const daysSinceInstall = useDaysSinceInstall();
  // Whether anything is still locked. The depth-map row hides once there's nothing
  // left to discover — either "show me everything" (allFeaturesUnlocked) or an
  // organically fully-unlocked app. A map of an empty frontier is pointless.
  const allFeaturesUnlocked = useAppStore(s => s.allFeaturesUnlocked);
  const unlockedFeatures = useAppStore(s => s.unlockedFeatures);
  const anyLocked = !allFeaturesUnlocked && DEPTH_MAP_ORDER.some(id => !unlockedFeatures?.[id]);

  const [depthMapOpen, setDepthMapOpen] = useState(false);
  const [lacks, allow] = useMissingAccess();
  const more = <Feather name={dirIcon('chevron-right')} size={16} color={theme.textSub} />;

  return (
    <>
      <GroupLabel theme={theme}>{tr('APPEARANCE')}</GroupLabel>
      <View style={{ backgroundColor: theme.bg, borderRadius: 14, padding: 4, marginBottom: 24 }}>
        <GlidePills
          ids={THEMES.filter(id => id !== 'sovereign' || sovereignAwakened)} value={themeMode} onPress={id => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setThemeMode(id); }}
          chip={{ flex: 1, paddingVertical: 10, borderRadius: 11, alignItems: 'center' }} off={{}} on={theme.textMain}
        >
          {(id, on) => (
            <>
              <Feather name={THEME_FACES[id].icon} size={16} color={on ? theme.bg : theme.textSub} style={{ marginBottom: 5 }} />
              <Text numberOfLines={1} style={{ color: on ? theme.bg : theme.textSub, fontWeight: '700', fontSize: 13 }}>{THEME_FACES[id].label}</Text>
            </>
          )}
        </GlidePills>
      </View>

      <Group label={tr('LANGUAGE AND WEEK')} theme={theme}>
        {/* Each language in its own script, so it can be found from either side. Switching restarts the JS
            bundle, because layout direction is fixed when a screen starts (see lib/i18n). */}
        <ChoiceRow
          theme={theme} title={tr('Language')} note={tr('The app restarts for a moment to switch.')}
          ids={['en', 'fa'] as const} value={LANG} label={id => (id === 'en' ? 'English' : 'فارسی')} onChange={id => { flushStore(); setLanguage(id).catch(() => {}); }}
        />
        {/* The weekly bar and the reflection close on this day: Friday in Iran, Sunday elsewhere. */}
        <ChoiceRow theme={theme} title={tr('End of week')} ids={['friday', 'sunday'] as const} value={endOfWeekDay} label={id => tr(id === 'friday' ? 'Friday' : 'Sunday')} onChange={setEndOfWeekDay} />
      </Group>

      <Group label={tr('NOTIFICATIONS AND SOUND')} theme={theme}>
        {lacks ? (
          <Row
            theme={theme} icon="alert-circle" iconColor={theme.freeze} onPress={allow}
            title={lacks === 'notifications' ? tr('Notifications are off') : tr('Alarms')}
            note={lacks === 'notifications' ? tr('No reminder or alarm can reach you. Tap to turn them on.') : accessText(lacks)}
          >{more}</Row>
        ) : null}
        <SwitchRow theme={theme} title={tr('Evening reminder')} note={tr('A gentle nudge before the day ends if a habit run is still open.')} on={streakRemindersEnabled} onChange={setStreakRemindersEnabled} />
        {streakRemindersEnabled ? (
          <Row theme={theme} title={tr('Alert time')}>
            <TimeInput required value={eveningReminderTime} onChange={setEveningReminderTime} theme={theme} fill={theme.surface} label={tr('Alert time')} />
          </Row>
        ) : null}
        <SwitchRow theme={theme} title={tr('Diary reminder')} note={tr('Asks how the day was, only on days you have not kept a mood.')} on={diaryReminder} onChange={setDiaryReminder} />
        {diaryReminder ? (
          <>
            <Row theme={theme} title={tr('Alert time')}>
              <DiaryTimeStepper theme={theme} value={diaryReminderTime} onChange={setDiaryReminderTime} />
            </Row>
            <SwitchRow theme={theme} title={tr('Show my plan on the lock screen')} note={tr('Off: the lock screen only asks how it was. On: it also names the first open item of your plan.')} on={diaryReminderPlan} onChange={setDiaryReminderPlan} />
          </>
        ) : null}
        {/* Turning it on plays a sample, so the choice can be heard. */}
        <SwitchRow theme={theme} title={tr('Sounds')} note={tr('Soft taps and chimes as you check things off. Respects your silent switch.')} on={soundEnabled} onChange={on => { setSoundEnabled(on); if (on) playSfx('check'); }} />
        {challengesUnlocked ? <SwitchRow theme={theme} title={tr('Show when a challenge is behind')} note={tr('A faint patch of the card’s colour between the bar and where it should be today.')} on={challengePace} onChange={setChallengePace} /> : null}
      </Group>

      <Group label={tr('NOTES AND TASKS')} theme={theme}>
        <SwitchRow theme={theme} title={tr('Auto-save notes')} note={tr('Leaving a note saves it. When off, the app asks first. The diary is always saved.')} on={noteAutoSave} onChange={setNoteAutoSave} />
        <SwitchRow theme={theme} title={tr('Nightly sweep')} note={tr('When a new day starts, finished Inbox tasks move to the archive. Projects keep theirs.')} on={autoSweep} onChange={setAutoSweep} />
        {WIDGETS ? <SwitchRow theme={theme} title={tr('Names on widgets')} note={tr('Widgets show your tasks, habits and plan by name. When off, anyone who sees the home screen gets only colors, icons and counts.')} on={widgetNames} onChange={setWidgetNames} /> : null}
      </Group>

      <Group label={tr('BACKUP AND DATA')} theme={theme}>
        <Row theme={theme} icon="download" title={tr('Export everything')} note={tr('Save a .zip backup of all your data — including photos, voice memos and videos.')} onPress={exportAll}>{more}</Row>
        <Row theme={theme} icon="upload" title={tr('Import from file')} note={tr('Restore everything from a backup file (.zip, or an older .json).')} onPress={pick}>{more}</Row>
      </Group>
      {note ? (
        <Text accessibilityLiveRegion="polite" style={{ color: note.kind === 'ok' ? theme.success : theme.danger, fontSize: 13, fontWeight: '600', lineHeight: 20, marginTop: -12, marginBottom: 20, paddingHorizontal: 4 }}>
          {note.text}
        </Text>
      ) : null}

      {/* The depth map. Appears silently at day 30 — but only while there's
          still something locked to discover (hidden for fully-unlocked apps). */}
      {daysSinceInstall >= 30 && anyLocked ? (
        <Group theme={theme}><Row theme={theme} title={tr('The app grows with you.')} onPress={() => setDepthMapOpen(true)}>{more}</Row></Group>
      ) : null}

      <DepthMap visible={depthMapOpen} onClose={() => setDepthMapOpen(false)} theme={theme} isDarkMode={theme.isDark} />
    </>
  );
});
