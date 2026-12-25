/**
 * The Deep Work clock. A session is only timestamps, so it survives the app being
 * closed: everything here is worked out from them and the time now. Pure, so
 * scripts/verify-tasks.mjs can load it from plain Node.
 */
import type { ActiveDeepWork } from '../store/useAppStore';

export const HOUR_MS = 3600000;
/** An open session stops announcing hours after this many: it was probably forgotten. */
export const MAX_HOURLY_ALERTS = 12;

/** Focused time so far, pauses left out. Stops at the end of a finished session. */
export const elapsedMs = (s: ActiveDeepWork, now: number) =>
  Math.max(0, (s.endedAt ?? s.pausedAt ?? now) - s.startedAt - (s.pausedMs ?? 0));

export const remainingMs = (s: ActiveDeepWork, now: number) => Math.max(0, s.durationMs - elapsedMs(s, now));

/** When a running timed session reaches zero. */
export const endsAt = (s: ActiveDeepWork) => s.startedAt + (s.pausedMs ?? 0) + s.durationMs;

/** A timed session that has reached zero and still waits for its reflection. */
export const isTimeUp = (s: ActiveDeepWork, now: number) => !s.open && remainingMs(s, now) === 0;

/** Ends a session. One that ran out while the app was closed ended at zero, not now. */
export const endSession = (s: ActiveDeepWork, now: number): ActiveDeepWork =>
  s.endedAt ? s : { ...s, endedAt: s.pausedAt ?? (s.open ? now : Math.min(now, endsAt(s))) };

/** The alerts a running session still owes, soonest first. */
export function pendingAlerts(s: ActiveDeepWork, now: number): { id: string; at: number; hours?: number }[] {
  if (s.endedAt || s.pausedAt) return [];
  const soon = now + 1000;
  if (!s.open) return endsAt(s) > soon ? [{ id: endAlertId(s), at: endsAt(s) }] : [];
  return Array.from({ length: MAX_HOURLY_ALERTS }, (_, i) => i + 1)
    .map(hours => ({ id: hourAlertId(s, hours), at: s.startedAt + (s.pausedMs ?? 0) + hours * HOUR_MS, hours }))
    .filter(alert => alert.at > soon);
}

export const endAlertId = (s: ActiveDeepWork) => `dw_end_${s.startedAt}`;
export const hourAlertId = (s: ActiveDeepWork, hours: number) => `dw_hour_${s.startedAt}_${hours}`;
export const allAlertIds = (s: ActiveDeepWork) => [endAlertId(s), ...Array.from({ length: MAX_HOURLY_ALERTS }, (_, i) => hourAlertId(s, i + 1))];

const two = (n: number) => String(n).padStart(2, '0');

/** "45:00", "01:30:00". A countdown rounds up, so it starts on the full time and ends on 00:00. */
export function clockFace(s: ActiveDeepWork, now: number): string {
  const total = s.open ? Math.floor(elapsedMs(s, now) / 1000) : Math.ceil(remainingMs(s, now) / 1000);
  const hours = Math.floor(total / 3600);
  const rest = `${two(Math.floor((total % 3600) / 60))}:${two(total % 60)}`;
  return hours ? `${two(hours)}:${rest}` : rest;
}
