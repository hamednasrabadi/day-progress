/**
 * Running a Deep Work session: begin, end, save. The session itself lives in the
 * store as timestamps (lib/deepWork.ts); here is which of its screens is open.
 */
import * as Haptics from 'expo-haptics';
import { create } from 'zustand';
import { elapsedMs, endSession, extendSession, isTimeUp, pauseSession, resumeSession } from '../../lib/deepWork';
import { cancelDeepWorkAlerts, scheduleDeepWorkAlerts } from '../../lib/deepWorkNotifications';
import { getFormatDateStr } from '../../lib/days';
import type { Target } from '../../lib/deepWorkTargets';
import { playSfx } from '../../lib/sounds';
import { makeLedgerEntry, useAppStore, type ActiveDeepWork, type DayRating, type DeepWorkIntent } from '../../store/useAppStore';

/** With no screen open, a session that is on shows as a strip above the tab bar. */
type View = 'picker' | 'focus' | 'reflection' | null;
/** `celebrating` covers the timer for a moment between the end and the reflection. */
export const useDeepWorkUi = create<{ view: View; celebrating: boolean; opened: number; target?: Target }>(() => ({ view: null, celebrating: false, opened: 0 }));

const ui = useDeepWorkUi.setState;
const current = () => useAppStore.getState().activeDeepWork;
const keep = (s: ActiveDeepWork | null) => useAppStore.getState().setActiveDeepWork(s);

/** Opens the picker, with a target already chosen when it comes from one. A session that is on comes first. */
export function openPicker(target?: Target) {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  if (current()) { openSession(); return; }
  // `opened` gives the picker a clean form every time.
  ui(s => ({ view: 'picker', opened: s.opened + 1, target }));
}
/** Leaves whichever screen is open. The session, if there is one, goes on. */
export const closeDeepWork = () => ui({ view: null });

/** Back to the session: its timer, or its reflection once it has ended. */
export function openSession() {
  const session = current();
  if (!session) return;
  if (session.endedAt || isTimeUp(session, Date.now())) finish(false); else ui({ view: 'focus' });
}

function change(session: ActiveDeepWork) {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  keep(session);
  scheduleDeepWorkAlerts(session);
}
export function togglePause() {
  const session = current();
  if (session && !session.endedAt) change((session.pausedAt ? resumeSession : pauseSession)(session, Date.now()));
}
/** More time, or simply carrying on for an open session. Also from the reflection. */
export function addTime(minutes: number) {
  const session = current();
  if (!session || useDeepWorkUi.getState().celebrating) return;
  change(extendSession(session, minutes, Date.now()));
  ui({ view: 'focus' });
}

export function begin(target: Target, minutes: number | null) {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
  // A session that was never resolved must not ring over this one.
  const before = current();
  if (before) cancelDeepWorkAlerts(before);
  const session: ActiveDeepWork = {
    startedAt: Date.now(), durationMs: (minutes ?? 0) * 60000, open: minutes === null,
    intent: target.intent, targetId: target.id, targetTitle: target.title,
  };
  keep(session);
  scheduleDeepWorkAlerts(session);
  ui({ view: 'focus' });
}

/** Goes to the reflection. The screen says "time's up" by itself, so the alerts go first. */
export function finish(celebrate: boolean) {
  const session = current();
  if (!session) return;
  cancelDeepWorkAlerts(session);
  keep(endSession(session, Date.now()));
  if (!celebrate) { ui({ view: 'reflection', celebrating: false }); return; }
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy), 200);
  playSfx('success');
  ui({ celebrating: true });
  setTimeout(() => ui({ view: 'reflection', celebrating: false }), 1800);
}

/**
 * The "end" button. Ending an open session is finishing it. A timed one ended early
 * keeps the time spent, unless it was under a minute: that was a mistap.
 */
export function endNow() {
  const session = current();
  if (!session) { closeDeepWork(); return; }
  if (useDeepWorkUi.getState().celebrating) return;
  if (session.open || elapsedMs(session, Date.now()) >= 60000) { finish(session.open); return; }
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  discard();
}

export function discard() {
  const session = current();
  if (session) cancelDeepWorkAlerts(session);
  keep(null);
  closeDeepWork();
}

/** Time ran out. On the timer that is the finish screen; anywhere else the alert says it and the strip waits. */
export function timeUp() {
  const session = current();
  if (!session) return;
  if (useDeepWorkUi.getState().view === 'focus') finish(true); else keep(endSession(session, Date.now()));
}

/** Keeps the session. `markDone` also ticks what it was for. */
export function saveReflection({ text, rating, markDone }: { text: string; rating: DayRating | null; markDone: boolean }) {
  const session = current();
  if (!session) { closeDeepWork(); return; }
  const now = Date.now();
  const store = useAppStore.getState();
  store.addDeepWorkSession({
    id: `dw_${session.startedAt}`, startedAt: session.startedAt, endedAt: session.endedAt ?? now, durationMs: elapsedMs(session, now),
    intent: session.intent, intentTargetId: session.targetId, intentTargetTitle: session.targetTitle,
    reflection: text.trim() || undefined, rating: rating || undefined,
  });
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  playSfx('success');
  if (markDone && session.targetId) tickTarget(session.intent, session.targetId);
  keep(null);
  closeDeepWork();
}

// Each of these does nothing when the target is already done.
function tickTarget(intent: DeepWorkIntent, id: string) {
  const store = useAppStore.getState();
  const today = getFormatDateStr();
  if (intent === 'task') store.completeTask(id);
  if (intent === 'habit') {
    store.toggleHabitAction(id, 'done', today);
    store.autoCheckIntentsForHabit(id, today);
    store.advanceLinkedChallengesForHabit(id, today);
  }
  const challenge = intent === 'challenge' ? store.challenges.find(c => c.id === id) : undefined;
  if (!challenge || challenge.logDates?.includes(today)) return;
  const reached = Math.min(challenge.target, challenge.current + 1);
  const achieved = reached >= challenge.target && challenge.deadState === 'active';
  store.setChallenges(store.challenges.map(c => c.id === id ? {
    ...c, current: reached, lastLoggedAt: Date.now(), logDates: [...(c.logDates || []), today],
    ledger: [...(c.ledger || []), makeLedgerEntry(reached - c.current, 'deepwork')],
    ...(achieved ? { deadState: 'achieved' as const, achievedAt: Date.now() } : {}),
  } : c));
  store.autoCheckIntentsForChallenge(id, today);
}
