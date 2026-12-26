/** What a challenge says about itself: its status, its deadline, its pace, and why it ended. */
import type { CalendarSystem, Challenge } from '../../store/useAppStore';
import type { ChallengeChain } from '../../lib/challengeChain';
import { getFormatDateStr } from '../../lib/days';
import { tr } from '../../lib/i18n';
import { dayLabel } from '../../lib/i18n/dates';

/** "Dec 24" / "۴ دی", in the user's calendar. */
export const dateOf = (ts: number, calSystem: CalendarSystem) => dayLabel(getFormatDateStr(new Date(ts)), calSystem);

// Quiet, human copy for a line that didn't hold — no surveillance theatre, no
// "OPERATOR INACTION". A single honest sentence and a short cause. `label` is
// kept (sentence case now) for surfaces that still show a heading.
const DEAD_MESSAGES: { label: string; text: string; cause: string }[] = [
  { label: tr('This one slipped'), text: tr('The deadline came. The work didn’t. It happens — the day just gets away.'), cause: tr('Deadline passed') },
  { label: tr('It got away'), text: tr('You meant to. The days ran out before you got back to it.'), cause: tr('Ran out of time') },
  { label: tr('Set down'), text: tr('Somewhere along the way this stopped being the thing. That’s allowed.'), cause: tr('Let go') },
];
export function getDeadMessage(c: Challenge) {
  if (c.current === 0) return { label: tr('Never started'), text: tr('You drew this line and never stepped to it. Not once.'), cause: tr('Never started') };
  const idx = Math.floor(Math.abs(c.createdAt % DEAD_MESSAGES.length));
  return { ...DEAD_MESSAGES[idx] };
}

// Pace projection — extracted so both the card's deadline subtitle and the
// full-screen detail view can share the same formatting. Cadence-aware: what
// "on pace" means differs by how the challenge is meant to be worked.
export function computePace(challenge: Challenge, theme: { success: string; danger: string; textSub: string }) {
  if (challenge.current >= challenge.target) return { text: tr('Target reached.'), color: theme.success };
  const cadence = challenge.cadence ?? 'cumulative';
  const daysLeft = challenge.deadlineTs
    ? Math.max(0, Math.ceil((challenge.deadlineTs - Date.now()) / 86400000))
    : null;

  // One-shot — there's no rate to project; it's done in a single act.
  if (cadence === 'oneshot') {
    if (daysLeft === null) return { text: tr('Do it once.'), color: theme.textSub };
    if (daysLeft === 0) return { text: tr('Last day to do it.'), color: theme.danger };
    return { text: tr('{daysLeft}d to do it.', { daysLeft }), color: theme.textSub };
  }

  // Daily — the target IS a day count; pace is "can you still log every
  // remaining day to the line?" rather than an extrapolated rate.
  if (cadence === 'daily') {
    const remaining = Math.max(0, challenge.target - challenge.current);
    if (daysLeft === null) return { text: tr(remaining === 1 ? '{remaining} day to go.' : '{remaining} days to go.', { remaining }), color: theme.textSub };
    if (remaining > daysLeft) return { text: tr('Behind · {remaining}d short at one a day.', { remaining: remaining - daysLeft }), color: theme.danger };
    const slack = daysLeft - remaining;
    if (slack === 0) return { text: tr('On track · every remaining day counts.'), color: theme.textSub };
    return { text: tr('On track · {slack}d of slack.', { slack }), color: theme.success };
  }

  // Cumulative — extrapolate the current rate (the original projection).
  if (challenge.current === 0) return { text: tr('Awaiting first log.'), color: theme.textSub };
  const elapsedDays = Math.max(1, (Date.now() - challenge.createdAt) / 86400000);
  const ratePerDay = challenge.current / elapsedDays;
  const remaining = challenge.target - challenge.current;
  const projectedDays = Math.ceil(remaining / ratePerDay);
  if (daysLeft === null) return { text: tr('~{projectedDays}d remaining at current rate.', { projectedDays }), color: theme.textSub };
  const buffer = daysLeft - projectedDays;
  if (buffer >= 0) return { text: tr('Pace optimal · {buffer}d buffer.', { buffer }), color: theme.success };
  return { text: tr('Off pace · projected {buffer}d late.', { buffer: Math.abs(buffer) }), color: theme.danger };
}

// ── ROSTER: shared bits ──────────────────────────────────────────────────
// Short deadline label for the Roster (sentence case, calendar-aware).
export function rosterDeadline(c: Challenge, calSystem: CalendarSystem): string {
  if (!c.deadlineTs) return tr('No deadline');
  const d = Math.ceil((c.deadlineTs - Date.now()) / 86400000);
  if (d < 0) return tr('{d}d over', { d: Math.abs(d) });
  if (d === 0) return tr('Today');
  if (d === 1) return tr('Tomorrow');
  if (d <= 14) return tr('{d}d left', { d });
  return dateOf(c.deadlineTs, calSystem);
}
// Cadence-aware one-liner — what this challenge's progress MEANS right now.
export function rosterStatus(c: Challenge, chain: ChallengeChain): string {
  if (c.current >= c.target) return tr('Line held.');
  const cadence = c.cadence ?? 'cumulative';
  if (cadence === 'daily') return chain.current > 0 ? tr('{current}-day chain', { current: chain.current }) : (c.current > 0 ? tr('Chain broken') : tr('Start the chain'));
  if (cadence === 'oneshot') return tr('One and done');
  return tr('{current} of {target} {unit}', { current: c.current, target: c.target, unit: c.unit });
}
