/**
 * Two small finds. Nothing in the app points to them.
 *   Five quick taps on the day's ring (components/habits/DayRing) answer with a line.
 *   Opening the app between 2 and 5 at night gets a line too, once a night.
 */
import { tr } from './i18n';

const RING_LINES = [
  tr('Five taps. The ring is fine. And you?'),
  tr('Better to walk the desert than to sit and do nothing.\nSaadi'),
  tr('Tapping doesn\'t fill it. Nice try, though.'),
  tr('Set foot on the road and ask nothing. The road itself will tell you how to go.\nAttar'),
  tr('Nobody told you to look here. You did anyway.'),
  tr('Begin at once to live, and count each separate day as a separate life.\nSeneca'),
];
const FULL_RING_LINE = tr('It\'s full. There is nothing left to press.');

let next = Math.floor(Math.random() * RING_LINES.length);
/** Another line each time; a full ring says its own the first time. */
let saidFull = false;
export function ringLine(share: number): string {
  if (share >= 1 && !saidFull) { saidFull = true; return FULL_RING_LINE; }
  next = (next + 1) % RING_LINES.length;
  return RING_LINES[next];
}

const THREE_AM_LINES = [
  tr('3 AM. Even the streaks are asleep.'),
  tr('Only you and the moon are up. One of you has work tomorrow.'),
];
const NIGHT_LINES = [
  tr('Nothing on this list needs you at this hour.'),
  tr('Close one eye. Then the other. That is today\'s first habit.'),
  tr('Dawn is on its way. It comes without your help.'),
  tr('Can\'t sleep, or don\'t want to? Either is all right.'),
];

/** What to say when the app is opened at `now`, or null: not at night, or said already. `saidOn` is the day it last spoke. */
export function nightLine(now: Date, saidOn: string | undefined, today: string): string | null {
  const hour = now.getHours();
  if (hour < 2 || hour > 4 || saidOn === today) return null;
  const lines = hour === 3 ? THREE_AM_LINES : NIGHT_LINES;
  // By the date, so two nights in a row never say the same.
  return lines[Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000) % lines.length];
}
