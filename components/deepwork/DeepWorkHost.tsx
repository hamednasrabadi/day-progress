/** Runs the Deep Work clock and shows whichever of its screens is open. Mounted once. */
import React, { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { isTimeUp, remainingMs } from '../../lib/deepWork';
import { cancelDeepWorkAlerts, scheduleDeepWorkAlerts } from '../../lib/deepWorkNotifications';
import { useAppStore } from '../../store/useAppStore';
import { getTheme } from '../tasks/shared';
import { DeepWorkPicker } from './DeepWorkPicker';
import { FocusScreen } from './FocusScreen';
import { ReflectionSheet } from './ReflectionSheet';
import { finish, resumeAfterRestart, useDeepWorkUi } from './session';

export function DeepWorkHost() {
  const themeMode = useAppStore(s => s.themeMode);
  const theme = useMemo(() => getTheme(themeMode), [themeMode]);
  const session = useAppStore(s => s.activeDeepWork);
  const { view, celebrating, opened } = useDeepWorkUi();
  const [now, setNow] = useState(Date.now);

  useEffect(resumeAfterRestart, []);

  useEffect(() => {
    if (view !== 'focus' || !session || session.endedAt) return;
    // The alert is for when nobody is looking. With the timer on screen it is dropped
    // just before zero, and set again if the app is left in those last seconds.
    let muted = false;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      if (session.open) return;
      if (isTimeUp(session, time)) { clearInterval(timer); finish(true); return; }
      if (!muted && remainingMs(session, time) <= 4000 && AppState.currentState === 'active') { muted = true; cancelDeepWorkAlerts(session); }
    };
    const timer = setInterval(tick, 500);
    tick();
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'background' && muted) { muted = false; scheduleDeepWorkAlerts(session); }
    });
    return () => { clearInterval(timer); app.remove(); };
  }, [view, session]);

  return (
    <>
      <DeepWorkPicker key={opened} visible={view === 'picker'} theme={theme} />
      {session ? <FocusScreen visible={view === 'focus'} session={session} now={now} celebrating={celebrating} /> : null}
      <ReflectionSheet key={session?.startedAt ?? 'none'} visible={view === 'reflection'} session={session} theme={theme} />
    </>
  );
}
