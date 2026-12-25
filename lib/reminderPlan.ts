/**
 * What the app still has to say, and when: habit reminders, the evening nudge, the
 * Pact, tasks, challenge deadlines, time capsules. Worked out from the data alone, days
 * ahead, so a phone rings on time even if the app isn't opened in between. Pure;
 * lib/reminders.ts makes the phone match it. Deep Work has its own (lib/deepWork.ts).
 */
import type { AppState, Challenge, Habit, Task } from '../store/useAppStore';
import { getUnlockMoment } from './capsule';
import { momentOf } from './clockTime';
import { addDays, diffInDays, getFormatDateStr } from './days';
import { calculateStreak, isHabitScheduledOn } from './habitScore';
import { LIST_SEPARATOR, num, tr } from './i18n';
import { completionsOn, getPactStatus } from './pactRules';
import { upcomingReminders } from './taskRules';

export type ReminderKind = 'habit' | 'task' | 'challenge' | 'capsule';
export type Reminder = { kind: ReminderKind; at: number; title: string; body: string };
export type ReminderSource = Pick<AppState, 'habits' | 'pact' | 'streakRemindersEnabled' | 'tasks' | 'projects' | 'challenges' | 'notes'>;

const DAY_MS = 86400000;
/** Repeating things are planned this far ahead. Each time the app opens the window moves on. */
export const DAYS_PLANNED = 14;
const EVENING = '20:00';
const MORNING = '08:00';
/** A run shorter than this isn't worth a nudge. */
const STREAK_WORTH_KEEPING = 3;

/** Done, resting or skipped: nothing left to say about that day. */
const isAnswered = (h: Habit, day: string) =>
  completionsOn(h, day) >= h.targetCount || !!h.restDays?.includes(day) || !!h.skippedDays?.includes(day);

function* habitReminders(habits: Habit[], days: string[]): Generator<[string, Reminder]> {
  for (const h of habits) {
    if (!h.hasReminder) continue;
    for (const day of days) {
      const at = momentOf(day, h.reminderTime);
      if (at === null || !isHabitScheduledOn(h, day) || isAnswered(h, day)) continue;
      yield [`habit_day_${h.id}_${day}`, {
        kind: 'habit', at, title: tr('Reminder: {title}', { title: h.title }),
        body: tr('Time to get it done! ({todayCount}/{targetCount})', { todayCount: completionsOn(h, day), targetCount: h.targetCount }),
      }];
    }
  }
}

/**
 * One evening nudge for the runs that would end that night. Each run is named once, on
 * the first day it is still open: after that evening there is no run left to keep.
 */
function* streakNudges(habits: Habit[], days: string[]): Generator<[string, Reminder]> {
  const open = new Map<string, { title: string; streak: number }[]>();
  for (const h of habits) {
    const streak = calculateStreak(h, days[0]);
    const day = streak >= STREAK_WORTH_KEEPING ? days.find(d => isHabitScheduledOn(h, d) && !isAnswered(h, d)) : undefined;
    if (day) open.set(day, [...(open.get(day) ?? []), { title: h.title, streak }]);
  }
  for (const [day, runs] of open) {
    const titles = runs.map(r => r.title);
    yield [`habit_streak_warn_${day}`, {
      kind: 'habit', at: momentOf(day, EVENING)!, title: tr('Before the sun sets'),
      body: runs.length === 1
        ? tr('{titles} is still open — keep your {streak}-day run going, if you like.', { titles: titles[0], streak: runs[0].streak })
        : titles.length > 3
          ? tr('Still open: {titles} + {count} more.', { titles: titles.slice(0, 3).join(LIST_SEPARATOR), count: titles.length - 3 })
          : tr('Still open: {titles}.', { titles: titles.join(LIST_SEPARATOR) }),
    }];
  }
}

/** Every morning of a Pact's last days, the deadline included, until it is kept. */
function* pactReminders(pact: AppState['pact'], habits: Habit[], today: string): Generator<[string, Reminder]> {
  if (!pact?.habits?.length || !pact.deadline || getPactStatus(pact, habits, today).allDone) return;
  for (let remaining = 3; remaining >= 0; remaining--) {
    const day = addDays(pact.deadline, -remaining);
    if (diffInDays(today, day) < 0) continue;
    yield [`habit_pact_deadline_${day}`, {
      kind: 'habit', at: momentOf(day, MORNING)!,
      title: remaining === 0 ? tr('Pact ends today') : remaining === 1 ? tr('Pact ends tomorrow') : tr('Pact ends in {remaining} days', { remaining }),
      body: tr('Your Level {level} Pact — show up or face the fall.', { level: pact.level }),
    }];
  }
}

function* taskReminders(t: Task, now: number, until: number): Generator<[string, Reminder]> {
  const offset = t.reminderOffsetDays || 0;
  const body = t.notes ? t.notes.substring(0, 80)
    : offset > 0
      ? tr(t.deadlineTime ? 'Due {offsetLabel} at {deadlineTime}' : 'Due {offsetLabel}', { offsetLabel: offset === 1 ? tr('tomorrow') : tr('in {offset} days', { offset }), deadlineTime: num(t.deadlineTime) })
      : t.deadlineTime ? tr('Reminder for task due at {deadlineTime}', { deadlineTime: num(t.deadlineTime) }) : tr('Due today');
  // A single date can be months away; only repeating tasks need a horizon.
  const repeats = !!t.recurType && t.recurType !== 'none';
  for (const at of upcomingReminders(t, now, repeats ? until : Infinity)) {
    yield [`task_${t.id}_${at}`, { kind: 'task', at, title: t.priority === 'High' ? `🔴 ${t.text}` : (t.text.trim() || tr('Task reminder')), body }];
  }
}

/** Three days before, one day before, and the moment the deadline passes, with what is on the line. */
function* challengeReminders(c: Challenge): Generator<[string, Reminder]> {
  if ((c.deadState !== 'active' && c.deadState !== 'resurrected') || !c.deadlineTs || c.current >= c.target) return;
  const punishment = (c.punishment || '').trim();
  const stake = punishment ? ` ${tr('On the line: {p}', { p: punishment })}` : '';
  const at = c.deadlineTs;
  const say = (kind: string, when: number, body: string): [string, Reminder] => [`ch-${kind}-${c.id}_${at}`, { kind: 'challenge', at: when, title: c.title, body }];
  yield say('3d', at - 3 * DAY_MS, tr('Three days left.{stake}', { stake }));
  yield say('1d', at - DAY_MS, tr('One day left.{stake}', { stake }));
  yield say('expiry', at, punishment ? tr("The line didn't hold. {punishment}", { punishment }) : tr("The line didn't hold — the deadline passed."));
}

const hash = (s: string) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
};

/**
 * Everything to schedule from `now` on, by id, the soonest `limit` of it: phones refuse
 * more than a few hundred. An id carries the day and the text, so an edit makes a new
 * one and no id is ever used twice.
 */
export function planReminders(s: ReminderSource, now: number, limit: number): Map<string, Reminder> {
  const today = getFormatDateStr(new Date(now));
  const days = Array.from({ length: DAYS_PLANNED }, (_, i) => addDays(today, i));
  const habits = s.habits.filter(h => h.status === 'active');
  const hiddenProjects = new Set(s.projects.filter(p => p.status === 'archived').map(p => p.id));
  const all: [string, Reminder][] = [
    ...habitReminders(habits, days),
    ...(s.streakRemindersEnabled ? streakNudges(habits, days) : []),
    ...pactReminders(s.pact, s.habits, today),
    ...s.tasks.filter(t => !t.projectId || !hiddenProjects.has(t.projectId)).flatMap(t => [...taskReminders(t, now, now + DAYS_PLANNED * DAY_MS)]),
    ...s.challenges.flatMap(c => [...challengeReminders(c)]),
    ...s.notes.filter(n => n.isSealed).map((n): [string, Reminder] => [`capsule-unlock-${n.id}`, {
      kind: 'capsule', at: getUnlockMoment(n), title: tr('A message from your past self is ready.'), body: tr('A Time Capsule you sealed has been unlocked.'),
    }]),
  ];
  return new Map(all
    .filter(([, r]) => r.at > now)
    .sort((a, b) => a[1].at - b[1].at)
    .slice(0, limit)
    .map(([id, r]) => [`${id}_${hash(`${r.at}${r.title}${r.body}`)}`, r]));
}
