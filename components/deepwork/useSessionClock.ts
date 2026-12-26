import { useEffect, useState } from 'react';
import type { ActiveDeepWork } from '../../store/useAppStore';

/** The time now, moving only while the session does. */
export function useSessionClock(session: ActiveDeepWork, visible = true): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!visible) return;
    setNow(Date.now());
    if (session.pausedAt || session.endedAt) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [session, visible]);
  return now;
}
