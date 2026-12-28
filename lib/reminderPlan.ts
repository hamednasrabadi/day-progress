/**
 * What the app still has to say, and when: habit reminders, the evening nudge, the
 * Pact, tasks, challenge deadlines, time capsules. Worked out from the data alone, days
 * ahead, so a phone rings on time even if the app isn't opened in between. Pure;
 * lib/reminders.ts makes the phone match it. Deep Work has its own (lib/deepWork.ts).
 */
import type { AppState, Challenge, Habit, Task } from '../store/useAppStore';
import { entryDateOf, toYmd } from './diaryDate';
import { partsOf } from './diaryDays';
import { getUnlockMoment } from './capsule';
import type { SharedMine } from './circles/rules';
import { momentOf, readTime } from './clockTime';
import { addDays, diffInDays, getFormatDateStr } from './days';
import { calculateStreak, isHabitScheduledOn } from './habitScore';
import { DOT, LIST_SEPARATOR, num, tr } from './i18n';
import { GREGORIAN_MONTHS, SHAMSI_MONTHS } from './i18n/dates';
import { completionsOn, getPactStatus } from './pactRules';
import { upcomingReminders } from './taskRules';

export type ReminderKind = 'habit' | 'task' | 'challenge' | 'capsule' | 'diary';
export type Reminder = {
  kind: ReminderKind; at: number; title: string; body: string;
  /** Rings as an alarm (lib/alarms.ts), in this colour, where the phone can do that. */
  alarm?: string;
};
export type ReminderSource = Pick<AppState, 'habits' | 'pact' | 'streakRemindersEnabled' | 'eveningReminderTime' | 'tasks' | 'projects' | 'challenges' | 'notes'> & Partial<Pick<AppState, 'intents' | 'diaryReminder' | 'diaryReminderTime' | 'diaryReminderPlan' | 'calendarType'>> & {
  /** Tasks given to me in the shared projects of a circle. */
  shared?: SharedMine[];
};

const DAY_MS = 86400000;
/** Repeating things are planned this far ahead. Each time the app opens the window moves on. */
export const DAYS_PLANNED = 14;
const EVENING = '20:00';
const MORNING = '08:00';
const DIARY_TIME = '21:00';
const CHAPTER_TIME = '09:00';
/** A month with fewer days written than this makes no chapter. */
const CHAPTER_MIN_DAYS = 3;
/** A run shorter than this isn't worth a nudge. */
const STREAK_WORTH_KEEPING = 3;

/** Done, resting or skipped: nothing left to say about that day. */
const isAnswered = (h: Habit, day: string) =>
  completionsOn(h, day) >= h.targetCount || !!h.restDays?.includes(day) || !!h.skippedDays?.includes(day);

/** Under the habit's name: how much is left, or the user's own reason for it. */
const habitLine = (h: Habit, done: number): string => {
  if (h.targetCount > 1) {
    if (done) return tr('{done} of {targetCount} done.', { done, targetCount: h.targetCount });
    return h.unit ? tr('{amount} today.', { amount: `${num(h.targetCount)} ${h.unit}` }) : tr('{targetCount} times today.', { targetCount: h.targetCount });
  }
  return h.description?.trim() || tr("It's time.");
};

function* habitReminders(habits: Habit[], days: string[]): Generator<[string, Reminder]> {
  for (const h of habits) {
    if (!h.hasReminder) continue;
    for (const day of days) {
      const at = momentOf(day, h.reminderTime);
      if (at === null || !isHabitScheduledOn(h, day) || isAnswered(h, day)) continue;
      yield [`habit_day_${h.id}_${day}`, {
        kind: 'habit', at, title: h.title, body: habitLine(h, completionsOn(h, day)), ...(h.reminderAlarm ? { alarm: h.color } : {}),
      }];
    }
  }
}

/**
 * One evening nudge for the runs that would end that night. Each run is named once, on
 * the first day it is still open: after that evening there is no run left to keep.
 */
function* streakNudges(habits: Habit[], days: string[], time: string): Generator<[string, Reminder]> {
  const open = new Map<string, { title: string; streak: number }[]>();
  for (const h of habits) {
    const streak = calculateStreak(h, days[0]);
    const day = streak >= STREAK_WORTH_KEEPING ? days.find(d => isHabitScheduledOn(h, d) && !isAnswered(h, d)) : undefined;
    if (day) open.set(day, [...(open.get(day) ?? []), { title: h.title, streak }]);
  }
  for (const [day, runs] of open) {
    const titles = runs.map(r => r.title);
    yield [`habit_streak_warn_${day}`, {
      kind: 'habit', at: momentOf(day, readTime(time) || EVENING)!, title: tr('Before the day ends'),
      body: runs.length === 1
        ? tr("{titles} is still open. There's time to keep your {streak}-day run.", { titles: titles[0], streak: runs[0].streak })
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
      body: tr("Level {level}. Take a look at what's left.", { level: pact.level }),
    }];
  }
}

function* taskReminders(t: Task, now: number, until: number): Generator<[string, Reminder]> {
  const offset = t.reminderOffsetDays || 0;
  const body = t.notes ? t.notes.substring(0, 80)
    : offset > 0
      ? tr(t.deadlineTime ? 'Due {offsetLabel} at {deadlineTime}' : 'Due {offsetLabel}', { offsetLabel: offset === 1 ? tr('tomorrow') : tr('in {offset} days', { offset }), deadlineTime: num(t.deadlineTime) })
      : t.deadlineTime ? tr('Due at {deadlineTime}', { deadlineTime: num(t.deadlineTime) }) : tr('Due today');
  // A single date can be months away; only repeating tasks need a horizon.
  const repeats = !!t.recurType && t.recurType !== 'none';
  for (const at of upcomingReminders(t, now, repeats ? until : Infinity)) {
    yield [`task_${t.id}_${at}`, { kind: 'task', at, title: t.text.trim() || tr('Task reminder'), body, ...(t.reminderAlarm ? { alarm: t.color } : {}) }];
  }
}

/** A task given to me in a circle and due on a day: the evening before, and that morning, until it is done. */
function* sharedReminders(shared: SharedMine[]): Generator<[string, Reminder]> {
  for (const { task, circleTitle } of shared) {
    if (!task.dueOn || task.doneAt !== null) continue;
    const eve = momentOf(addDays(task.dueOn, -1), '18:00');
    const morning = momentOf(task.dueOn, '09:00');
    if (eve !== null) yield [`shared_${task.id}_${task.dueOn}_eve`, { kind: 'task', at: eve, title: task.body, body: circleTitle + DOT + tr('Due tomorrow') }];
    if (morning !== null) yield [`shared_${task.id}_${task.dueOn}_day`, { kind: 'task', at: morning, title: task.body, body: circleTitle + DOT + tr('Due today') }];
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
  yield say('expiry', at, punishment ? tr('Time ran out on this one. On the line: {punishment}', { punishment }) : tr('Time ran out on this one.'));
}

const hash = (s: string) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
};

/**
 * The diary asks how the day was, at the time chosen, on each day no mood has been kept for. The
 * lock screen sees only the question; with `diaryReminderPlan` on, today's also names the first
 * open item of the plan of the day. Keeping a mood takes that day's question back (the notes change).
 */
function* diaryNudges(s: ReminderSource, days: string[], today: string): Generator<[string, Reminder]> {
  if (!s.diaryReminder) return;
  const kept = new Set(s.notes.filter((n) => n.kind === 'diary' && n.status !== 'trash' && n.mood).map((n) => toYmd(entryDateOf(n))));
  const open = s.diaryReminderPlan ? s.intents?.find((i) => i.date === today && !i.completed) : undefined;
  for (const day of days) {
    const at = momentOf(day, readTime(s.diaryReminderTime) || DIARY_TIME);
    if (at === null || kept.has(day)) continue;
    yield [`diary_day_${day}`, { kind: 'diary', at, title: tr('How was it?'), body: day === today && open ? tr('Plan for the day: {label}', { label: open.label }) : '' }];
  }
}

/**
 * On the first day of a month, the diary says the chapter of the month that has just ended is made, when that
 * month has days in it. Nothing is said of what is in it: only the month's name reaches the lock screen.
 */
function* chapterNudges(s: ReminderSource, days: string[]): Generator<[string, Reminder]> {
  if (!s.diaryReminder) return;
  const calendar = s.calendarType === 'gregorian' ? 'gregorian' : 'shamsi';
  const written = s.notes.filter((n) => n.kind === 'diary' && n.status !== 'trash').map((n) => toYmd(entryDateOf(n)));
  const names = calendar === 'shamsi' ? SHAMSI_MONTHS : GREGORIAN_MONTHS;
  for (const day of days) {
    const here = partsOf(day, calendar);
    if (here.date !== 1) continue;
    const [year, month] = here.month === 1 ? [here.year - 1, 12] : [here.year, here.month - 1];
    const count = new Set(written.filter((d) => { const p = partsOf(d, calendar); return p.year === year && p.month === month; })).size;
    const at = momentOf(day, CHAPTER_TIME);
    if (at === null || count < CHAPTER_MIN_DAYS) continue;
    yield [`diary_chapter_${year}-${month}`, { kind: 'diary', at, title: tr('The chapter of {month} is made', { month: names[month - 1] }), body: '' }];
  }
}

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
    ...(s.streakRemindersEnabled ? streakNudges(habits, days, s.eveningReminderTime) : []),
    ...diaryNudges(s, days, today),
    ...chapterNudges(s, days),
    ...pactReminders(s.pact, s.habits, today),
    ...s.tasks.filter(t => !t.projectId || !hiddenProjects.has(t.projectId)).flatMap(t => [...taskReminders(t, now, now + DAYS_PLANNED * DAY_MS)]),
    ...(s.shared ? [...sharedReminders(s.shared)] : []),
    ...s.challenges.flatMap(c => [...challengeReminders(c)]),
    ...s.notes.filter(n => n.isSealed).map((n): [string, Reminder] => [`capsule-unlock-${n.id}`, {
      kind: 'capsule', at: getUnlockMoment(n), title: tr('You have a message from your past self'), body: tr('The letter you wrote to yourself is open.'),
    }]),
  ];
  return new Map(all
    .filter(([, r]) => r.at > now)
    .sort((a, b) => a[1].at - b[1].at)
    .slice(0, limit)
    .map(([id, r]) => [`${id}_${hash(`${r.at}${r.title}${r.body}`)}`, r]));
}

const withoutHash = (id: string) => id.slice(0, id.lastIndexOf('_'));

/** Whether an alarm that went off is still wanted: its habit or task not ticked, moved or switched off since. */
export const stillOwed = (s: ReminderSource, { id, at }: { id: string; at: number }): boolean =>
  [...planReminders(s, at - 1, Infinity)].some(([other, r]) => !!r.alarm && r.at === at && withoutHash(other) === withoutHash(id));
