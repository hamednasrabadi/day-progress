import { useEffect, useState } from 'react';
import type { ActiveDeepWork } from '../../store/useAppStore';

/** The time now, moving only while the session does. */
export function useSessionClock(session: ActiveDeepWork): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    setNow(Date.now());
    if (session.pausedAt || session.endedAt) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [session]);
  return now;
}
