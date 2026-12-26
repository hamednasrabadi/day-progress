/**
 * Root layout — app entry point.
 *
 * Responsibilities:
 *   - Set up the expo-notifications foreground handler (single registration point).
 *   - Render the Stack navigator underneath everything.
 *
 * What does NOT belong here:
 *   - Notifee's background handler  →  lib/notificationBackground.ts, loaded by index.js
 *   - Tab bar config  →  (tabs)/_layout.tsx
 *   - Per-screen headers  →  individual screen files
 *   - Any AsyncStorage migration  →  timeline.tsx (runs once on first focus)
 */

import { useEffect, useMemo, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { Stack, router, useRootNavigationState } from 'expo-router';
import { ThemeProvider, DarkTheme, DefaultTheme } from '@react-navigation/native';
import * as Notifications from 'expo-notifications';
import * as SystemUI from 'expo-system-ui';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { preloadSounds } from '../lib/sounds';
import { ensureAppChannels } from '../lib/notifChannels';
import { nightLine } from '../lib/easterEggs';
import { whisper } from '../lib/whisper';
import { flushStore, storage, useAppStore } from '../store/useAppStore';
import { Whisper } from '../components/Whisper';
import { DeepWorkHost } from '../components/deepwork/DeepWorkHost';
import { closeDeepWork, openSession } from '../components/deepwork/session';
import { GrowthIntro } from '../components/GrowthIntro';
import { UpdateBanner } from '../components/UpdateBanner';
import { getTheme } from '../lib/timelineTheme';
import { todayStr, EMPTY_APP_STATE_FOR_UNLOCKS, useDaysSinceInstall, useIsUnlocked, FEATURE_IDS } from '../lib/unlocks';
import { useUnlockTriggers } from '../lib/unlockTriggers';
import { listenForTaps, openTapsWith } from '../lib/notificationTaps';
import { showTapped } from '../lib/tappedItem';
import { autoSweep, wakeRestingTasks } from '../lib/taskActions';
import { watchChallenges } from '../lib/challengeActions';
import { watchIntents } from '../lib/intentRollover';
import { watchReminders } from '../lib/reminders';
import { watchSync } from '../lib/sync';
import { syncLayoutDirection } from '../lib/i18n';

// ── Notification foreground behaviour ──────────────────────────────────────
// Registered once at the module level so it applies for the lifetime of the app.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/** The night the app last said something about being opened so late. */
const NIGHT_KEY = 'dawn-night-said';

export default function RootLayout() {
  // ── Layout direction ── bring RTL/LTR in line with the chosen language. In an
  // effect, not at module scope: this file also loads headless for background
  // notification events, where a reload would be wrong.
  useEffect(() => { syncLayoutDirection(); }, []);

  // Tapping a notification opens what it is about, once there is a navigator to open it in.
  const canNavigate = !!useRootNavigationState()?.key;
  useEffect(() => listenForTaps(), []);
  useEffect(() => {
    if (!canNavigate) return;
    return openTapsWith(({ target, item }) => {
      if (target === 'deep-work') { openSession(); return; }
      // The full-screen timer would hide the tab; it goes on in its strip.
      closeDeepWork();
      router.navigate(target);
      if (item) showTapped({ target, item });
    });
  }, [canNavigate]);

  // Reminders and overdue challenges follow the data, whichever screen changed it.
  useEffect(() => watchReminders(), []);
  useEffect(() => watchChallenges(), []);
  useEffect(() => watchIntents(), []);
  // Last, so it sees what the ones above make of the data.
  useEffect(() => watchSync(), []);

  // Android may end the app as soon as it is out of sight: nothing may be left to save.
  useEffect(() => {
    const app = AppState.addEventListener('change', (state) => { if (state !== 'active') flushStore(); });
    return () => app.remove();
  }, []);

  // ── First-launch growth intro ───────────────────────────────────────────
  // Gated on hydration so a returning user (introSeen restored from backup)
  // never sees a flash of the intro before persisted state loads. On a true
  // fresh install introSeen is false from the start, so it shows immediately.
  const [hydrated, setHydrated] = useState<boolean>(() => useAppStore.persist?.hasHydrated?.() ?? false);
  useEffect(() => {
    if (useAppStore.persist?.hasHydrated?.()) { setHydrated(true); return; }
    const unsub = useAppStore.persist?.onFinishHydration?.(() => setHydrated(true));
    return () => { unsub?.(); };
  }, []);
  const introSeen = useAppStore(s => s.introSeen);
  const setIntroSeen = useAppStore(s => s.setIntroSeen);
  const themeMode = useAppStore(s => s.themeMode);
  const theme = getTheme(themeMode);
  // expo-router sets no navigation theme, so React Navigation and the native
  // react-native-screens containers fall back to the light DefaultTheme — its
  // white `background` is what flashes through during the native screen
  // attach/detach on every tab switch. Hand the navigators a theme whose
  // background/card match the app's own bg per mode, so there's no light layer
  // left to show through.
  const navTheme = useMemo(() => {
    const base = theme.isDark ? DarkTheme : DefaultTheme;
    return { ...base, colors: { ...base.colors, background: theme.bg, card: theme.bg } };
  }, [theme.isDark, theme.bg]);
  // navTheme above only recolors React Navigation's JS-level views. The NATIVE
  // root view sitting beneath the whole navigator keeps its default white, and
  // that's the sliver that still flashes through during the native screen
  // attach/detach on a tab switch (most visible now that freezeOnBlur detaches
  // off-screen tabs). Paint that native layer to match the active theme bg —
  // keyed on theme.bg so it tracks light/dark/blue switches.
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(theme.bg);
  }, [theme.bg]);
  const showIntro = hydrated && !introSeen;

  // Opened in the middle of the night: one line, once, when the screen has settled.
  const settled = hydrated && introSeen;
  useEffect(() => {
    if (!settled) return;
    let saying: ReturnType<typeof setTimeout> | undefined;
    const look = () => {
      const today = todayStr();
      const line = nightLine(new Date(), storage.getString(NIGHT_KEY), today);
      if (!line) return;
      storage.set(NIGHT_KEY, today);
      saying = setTimeout(() => whisper(line, { now: true, mark: 'moon' }), 1800);
    };
    look();
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') look(); });
    return () => { clearTimeout(saying); sub.remove(); };
  }, [settled]);

  // ── Progressive-unlock plumbing ─────────────────────────────────────────
  // installDate stamps once (first launch ever, action is idempotent so
  // subsequent calls are no-ops). lastKnownDate advances on every foreground
  // event but only forward — the store's setLastKnownDate clamps against
  // backward clock manipulation. Both run on mount + each AppState.active
  // transition so the day counter stays honest across launches and
  // foreground-from-background cycles within the same calendar day.
  useEffect(() => {
    const stamp = () => {
      const today = todayStr();
      const s = useAppStore.getState();
      s.setInstallDate(today);
      s.setLastKnownDate(today);
      autoSweep();
      wakeRestingTasks(today);
    };
    stamp();
    const sub = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state === 'active') stamp();
    });
    return () => sub.remove();
  }, []);

  // Trigger evaluator snapshot. Counters come from per-tab stores via narrow
  // selectors that return primitives — Zustand's shallow comparison means
  // root-layout re-renders only fire when a counter actually moves, not on
  // every unrelated store edit. As more tabs land their triggers, add their
  // counters here.
  const daysSinceInstall = useDaysSinceInstall();
  const totalTasksCreated = useAppStore(s => s.totalTasksCreated ?? 0);
  // Active = not completed and not archived (per the Tasks prompt's spec).
  // Intentionally broader than the in-tab `baseActiveTasks` which also drops
  // trash/resting — the gating is about "things demanding attention," not
  // the precise feed filter.
  const activeTaskCount = useAppStore(
    s => s.tasks.filter(t => !t.completed && t.status !== 'archived').length
  );
  // Timeline counters — primitives, so root only re-renders on actual change.
  const totalBlocksCreated = useAppStore(s => s.totalBlocksCreated ?? 0);
  const dayRatingsCount = useAppStore(s => s.dayRatingsCount ?? 0);
  const activeDaysWithBlock = useAppStore(s => s.activeDaysWithBlock ?? 0);
  // Notes counters + the derived sealingUnlocked flag (NOT a stored field —
  // derived from the SEALING unlock so it can't drift). CAPSULE_LOCK in the
  // Challenges tab reads sealingUnlocked from this snapshot.
  const totalNotesCreated = useAppStore(s => s.totalNotesCreated ?? 0);
  const diaryEntriesCreated = useAppStore(s => s.diaryEntriesCreated ?? 0);
  const sealingUnlocked = useIsUnlocked(FEATURE_IDS.SEALING);
  // Challenges + Habits counters. activeChallengesCount derived (active or
  // resurrected, not dead/buried/achieved/trash) — a primitive so root only
  // re-renders when the count moves.
  const totalChallengesCreated = useAppStore(s => s.totalChallengesCreated ?? 0);
  const activeChallengesCount = useAppStore(
    s => s.challenges.filter(c => c.deadState === 'active' || c.deadState === 'resurrected').length
  );
  const totalHabitsCreated = useAppStore(s => s.totalHabitsCreated ?? 0);
  const maxSingleHabitCompletions = useAppStore(s => s.maxSingleHabitCompletions ?? 0);
  const dayConqueredEver = useAppStore(s => s.dayConqueredEver ?? false);
  const unlockSnapshot = useMemo(() => ({
    ...EMPTY_APP_STATE_FOR_UNLOCKS,
    daysSinceInstall,
    totalTasksCreated,
    activeTaskCount,
    totalBlocksCreated,
    dayRatingsCount,
    activeDaysWithBlock,
    totalNotesCreated,
    diaryEntriesCreated,
    sealingUnlocked,
    totalChallengesCreated,
    activeChallengesCount,
    totalHabitsCreated,
    maxSingleHabitCompletions,
    dayConqueredEver,
  }), [daysSinceInstall, totalTasksCreated, activeTaskCount, totalBlocksCreated, dayRatingsCount, activeDaysWithBlock, totalNotesCreated, diaryEntriesCreated, sealingUnlocked, totalChallengesCreated, activeChallengesCount, totalHabitsCreated, maxSingleHabitCompletions, dayConqueredEver]);
  useUnlockTriggers(unlockSnapshot);

  // (The Challenges reveal is now anchored to installDate directly — see the gate
  // in app/(tabs)/challenges.tsx — so there's no first-appearance stamp to set.)

  useEffect(() => {
    // Create Android channels for habits / tasks / time-capsule reminders. All
    // are HIGH/MAX importance so they pop up as heads-up banners over whatever
    // the user is doing. Idempotent — safe to call on every mount. Timeline has
    // its own channels and creates them lazily on first sync.
    ensureAppChannels();
    // Preload UI sound effects so the first tap / completion plays with no lag.
    preloadSounds();
  }, []);

  return (
    <KeyboardProvider>
      {/* Normal app renders underneath. ThemeProvider hands React Navigation
          and the native react-native-screens containers a dark `background`
          (per mode) so no white DefaultTheme layer flashes through on switches. */}
      <ThemeProvider value={navTheme}>
        <Stack screenOptions={{ headerShown: false }} />
      </ThemeProvider>

      {/* Deep Work goes on over every tab: its screens open from here, its strip sits
          on the tab bar (components/AnimatedTabBar). */}
      <DeepWorkHost />

      {/* Global unlock toast — drops from the top on every screen when a feature
          unlocks; auto-dismisses. Reads the whisperQueue. */}
      <Whisper />

      {/* First-launch growth intro — sets the "this app reveals itself" frame
          and offers the power-user "show me everything" fork. One-shot. */}
      <GrowthIntro
        visible={showIntro}
        theme={theme}
        onBegin={() => setIntroSeen(true)}
      />

      {/* "A new version is out" check — best-effort GitHub manifest fetch on launch.
          Renders nothing when up to date or offline; see lib/updateCheck. */}
      <UpdateBanner theme={theme} />
    </KeyboardProvider>
  );
}
