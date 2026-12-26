/**
 * Watches the running session and shows whichever Deep Work screen is open. Mounted
 * once, at the root, so a session goes on over every tab.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { isTimeUp, remainingMs } from '../../lib/deepWork';
import { cancelDeepWorkAlerts, restoreDeepWorkAlerts, scheduleDeepWorkAlerts } from '../../lib/deepWorkNotifications';
import { useAppStore } from '../../store/useAppStore';
import { getTheme } from '../tasks/shared';
import { DeepWorkPicker } from './DeepWorkPicker';
import { FocusScreen } from './FocusScreen';
import { ReflectionSheet } from './ReflectionSheet';
import { openSession, timeUp, useDeepWorkUi } from './session';

export function DeepWorkHost() {
  const themeMode = useAppStore(s => s.themeMode);
  const theme = useMemo(() => getTheme(themeMode), [themeMode]);
  const session = useAppStore(s => s.activeDeepWork);
  const { view, celebrating, opened, target } = useDeepWorkUi();
  // The session asked about last: its sheet is still leaving when the session is already gone.
  const [asked, setAsked] = useState(session?.startedAt);
  if (session && session.startedAt !== asked) setAsked(session.startedAt);

  useEffect(() => {
    // Ended while the app was closed: ask about it now. Still running: the strip shows it.
    const left = useAppStore.getState().activeDeepWork;
    if (left && (left.endedAt || isTimeUp(left, Date.now()))) openSession(); else restoreDeepWorkAlerts(left);
    // A session can also go away without its own buttons, as in "Start fresh".
    return useAppStore.subscribe((s, { activeDeepWork: before }) => {
      if (before && s.activeDeepWork?.startedAt !== before.startedAt) cancelDeepWorkAlerts(before);
    });
  }, []);

  useEffect(() => {
    if (!session || session.open || session.endedAt || session.pausedAt) return;
    // The alert is for when the timer is out of sight. With the timer on screen it is
    // dropped just before zero, and set again if the user leaves in those last seconds.
    let muted = false;
    const unmute = () => { if (muted) { muted = false; const s = useAppStore.getState().activeDeepWork; if (s) scheduleDeepWorkAlerts(s); } };
    const timer = setInterval(() => {
      // Out of sight, the alert does the talking; ending the session here would take it back.
      if (AppState.currentState !== 'active') return;
      const now = Date.now();
      if (isTimeUp(session, now)) { muted = false; clearInterval(timer); timeUp(); return; }
      if (!muted && view === 'focus' && remainingMs(session, now) <= 4000) { muted = true; cancelDeepWorkAlerts(session); }
    }, 500);
    const app = AppState.addEventListener('change', (state) => { if (state === 'background') unmute(); });
    return () => { clearInterval(timer); app.remove(); unmute(); };
  }, [view, session]);

  return (
    <>
      <DeepWorkPicker key={opened} visible={view === 'picker'} preset={target} theme={theme} />
      {session ? <FocusScreen visible={view === 'focus'} session={session} celebrating={celebrating} /> : null}
      <ReflectionSheet key={asked ?? 'none'} visible={view === 'reflection'} session={session} theme={theme} />
    </>
  );
}
