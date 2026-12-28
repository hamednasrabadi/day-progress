/** What a challenge says about itself: its status, its deadline, its pace, and why it ended. */
import type { CalendarSystem, Challenge } from '../../store/useAppStore';
import type { ChallengeChain } from '../../lib/challengeChain';
import { getFormatDateStr } from '../../lib/days';
import { tr } from '../../lib/i18n';
import { dayLabel } from '../../lib/i18n/dates';

/** What cannot be taken back is said in this red, in every theme. */
export const L1_COLOR = '#F43F5E';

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
