/**
 * Checks for notifications: what is planned (lib/reminderPlan.ts), that the phone ends up
 * holding exactly that (lib/reminders.ts, Deep Work), what a tap opens, and challenges
 * that end by themselves. Runs the real code and store against a small stand-in phone.
 * Runs itself in three time zones.
 *
 * Run: node scripts/verify-notifications.mjs   (Node with native TS imports)
 * Exits 0 on PASS, 1 on FAIL.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const ZONES = ['Asia/Tehran', 'America/Los_Angeles', 'Pacific/Auckland'];
if (!process.env.VERIFY_NOTIFICATIONS_ZONE) {
  const failed = ZONES.filter((zone) =>
    spawnSync(process.execPath, ['--no-warnings', fileURLToPath(import.meta.url)], { stdio: 'inherit', env: { ...process.env, TZ: zone, VERIFY_NOTIFICATIONS_ZONE: zone } }).status !== 0);
  console.log(failed.length ? `FAIL — notifications (${failed.join(', ')})` : `PASS — notifications in ${ZONES.join(', ')}.`);
  process.exit(failed.length ? 1 : 0);
}

// ─── The stand-in phone ─── `list` is what notifee remembers, `alarms` what would really ring.
const phone = globalThis.phone = { list: new Map(), alarms: new Map(), expo: new Set(['old-task-uuid', 'birthday-1']), allowed: true, exact: true, asked: 0, appState: 'active', listeners: new Set(), foreground: new Set(), rings: new Map() };
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
globalThis.phoneDelay = () => wait(1);
const STAND_INS = {
  'react-native-mmkv': 'export const createMMKV = () => { const m = new Map(); return { getAllKeys: () => [...m.keys()], getString: (k) => m.get(k), set: (k, v) => m.set(k, v), remove: (k) => m.delete(k), trim() {} }; };',
  'react-native': `export const Platform = { OS: "android" }; export const I18nManager = { isRTL: false }; export const Linking = {};
    export const AppState = { get currentState() { return phone.appState; }, addEventListener: (_, fn) => { phone.listeners.add(fn); return { remove: () => phone.listeners.delete(fn) }; } };`,
  '@expo/vector-icons/Feather': 'export default {};',
  // The alarm module as it behaves on a phone: what already went off stays unless it is dropped.
  expo: `export const reloadAppAsync = async () => {};
    export const requireOptionalNativeModule = () => ({
      access: () => ({ notifications: phone.allowed, exact: phone.exact, fullScreen: true }),
      held: () => [...phone.rings.values()].map(({ id, at, pending }) => ({ id, at, pending: !!pending })),
      set: async (planned, drop, look) => {
        await phoneDelay();
        phone.look = JSON.parse(look);
        const kept = [...phone.rings.values()].filter((a) => a.pending && !drop.includes(a.id));
        phone.rings = new Map([...JSON.parse(planned), ...kept].map((a) => [a.id, a]));
      },
      takeTap: () => { const id = phone.alarmTap; phone.alarmTap = null; return id ?? null; },
    });`,
  '@notifee/react-native': `export const TriggerType = { TIMESTAMP: 0 }, AlarmType = { SET_AND_ALLOW_WHILE_IDLE: 1, SET_EXACT_AND_ALLOW_WHILE_IDLE: 3 }, AndroidNotificationSetting = { DISABLED: 0, ENABLED: 1 }, AndroidImportance = { HIGH: 4 }, EventType = { PRESS: 1, DISMISSED: 0 };
    const drop = (ids) => ids.forEach((id) => { phone.list.delete(id); phone.alarms.delete(id); });
    export default {
      createChannel: phoneDelay,
      createTriggerNotification: async (n, trigger) => {
        await phoneDelay();
        if (trigger.timestamp <= Date.now()) throw new Error('in the past');
        if (!n.android.pressAction || !n.android.channelId || !n.title) throw new Error('would not work: ' + n.id);
        phone.list.set(n.id, { ...n, at: trigger.timestamp });
        // As notifee does it: listed, but an exact alarm that isn't allowed is never set, and nobody is told.
        if (phone.exact || trigger.alarmManager.type !== AlarmType.SET_EXACT_AND_ALLOW_WHILE_IDLE) phone.alarms.set(n.id, trigger.timestamp);
      },
      getNotificationSettings: async () => ({ android: { alarm: phone.exact ? 1 : 0 } }),
      getTriggerNotificationIds: async () => { await phoneDelay(); return [...phone.list.keys()]; },
      cancelTriggerNotifications: async (ids) => { await phoneDelay(); drop(ids); },
      cancelNotification: async (id) => { await phoneDelay(); drop([id]); },
      getInitialNotification: async () => phone.initial ?? null,
      onForegroundEvent: (fn) => { phone.foreground.add(fn); return () => phone.foreground.delete(fn); },
    };`,
  'expo-notifications': `export const AndroidImportance = { MAX: 5 }, SchedulableTriggerInputTypes = { DATE: 'date' };
    export const setNotificationChannelAsync = phoneDelay;
    export const cancelAllScheduledNotificationsAsync = async () => { phone.expo.clear(); };
    export const getPermissionsAsync = async () => ({ granted: phone.allowed, canAskAgain: true });
    export const requestPermissionsAsync = async () => { phone.asked++; return { granted: phone.allowed }; };
    export const getLastNotificationResponse = () => null; export const clearLastNotificationResponse = () => {};
    export const addNotificationResponseReceivedListener = () => ({ remove() {} });`,
};
registerHooks({
  resolve(name, context, next) {
    if (name in STAND_INS) return { url: `data:text/javascript,${encodeURIComponent(STAND_INS[name])}`, shortCircuit: true };
    try { return next(name, context); } catch (error) {
      // The app's own imports have no extension; Node wants one.
      if (!name.startsWith('.')) throw error;
      try { return next(`${name}.ts`, context); } catch { return next(`${name}/index.ts`, context); }
    }
  },
});

const load = (path) => import(new URL(`../${path}`, import.meta.url));
const { addDays, dayToDate, getFormatDateStr } = await load('lib/days.ts');
const { joinLength, joinTime, minutesOf, momentOf, readTime, splitTime } = await load('lib/clockTime.ts');
const { planReminders, stillOwed, DAYS_PLANNED } = await load('lib/reminderPlan.ts');
const { calculateStreak } = await load('lib/habitScore.ts');
const { settleChallenges, trashDaysLeft } = await load('lib/challengeState.ts');
const { watchChallenges } = await load('lib/challengeActions.ts');
const { habitRemindersBroken, syncReminders, watchReminders } = await load('lib/reminders.ts');
const notifeeStandIn = (await import('@notifee/react-native')).default;
const deepWorkAlerts = await load('lib/deepWorkNotifications.ts');
const { notificationItem } = await load('lib/notificationRoutes.ts');
const { listenForTaps, notificationTapped, openTapsWith } = await load('lib/notificationTaps.ts');
const { upcomingReminders } = await load('lib/taskRules.ts');
const { useAppStore } = await load('store/useAppStore.ts');

const failures = [];
const check = (label, got, expected) => {
  if (JSON.stringify(got) === JSON.stringify(expected)) return;
  failures.push(label);
  console.log(`  ✗ ${process.env.TZ}: ${label}\n      expected ${JSON.stringify(expected)}\n      got      ${JSON.stringify(got)}`);
};
const store = () => useAppStore.getState();

// ─── Typed times ───
check('times as people type them', ['9', '930', '09:30', '93:0', '۲۱:۰۵', '2575', '', undefined].map(readTime), ['09:00', '09:30', '09:30', '09:30', '21:05', '23:59', '', '']);
check('a time in two boxes', [['09', '30'], ['9', ''], ['7', '5'], ['25', '70'], ['', '30'], ['', '']].map(([h, m]) => joinTime(h, m)), ['09:30', '09:00', '07:05', '23:59', '', '']);
check('and out of them', ['09:30', '930', '', undefined].map(splitTime), [['09', '30'], ['09', '30'], ['', ''], ['', '']]);
check('a length in two boxes: either one is enough, 90 minutes is an hour and a half, ten hours at most',
  [['1', '30'], ['', '40'], ['2', ''], ['', '90'], ['10', '30'], ['0', '0'], ['', '']].map(([h, m]) => joinLength(h, m, 600)), ['01:30', '00:40', '02:00', '01:30', '10:00', '', '']);
check('a length in minutes', ['01:30', '00:40', '10:00', ''].map(minutesOf), [90, 40, 600, 0]);

// ─── The plan ─── on a fixed Thursday at noon
const TODAY = '2026-12-24';
const day = (n) => addDays(TODAY, n);
const NOON = dayToDate(TODAY).getTime();
const habit = (id, extra = {}) => ({
  id, title: id, status: 'active', color: '#10B981', icon: 'sun', unit: '', timeBlock: 'morning', createdAt: dayToDate(day(-30)).getTime(), targetCount: 1,
  scheduleType: 'days', frequency: [], history: [], restDays: [], skippedDays: [], hasReminder: true, reminderTime: '18:00', ...extra,
});
const task = (id, extra = {}) => ({
  id, text: id, notes: '', completed: false, createdAt: 1, deadlineDate: TODAY, deadlineTime: '', hasReminder: true, reminderTime: '18:00',
  priority: 'Medium', color: '#10B981', subTasks: [], hasProgress: false, progress: 0, recurType: 'none', ...extra,
});
const challenge = (id, extra = {}) => ({ id, title: id, icon: 'target', color: '#10B981', current: 3, target: 10, unit: '', createdAt: 1, deadState: 'active', ...extra });
const none = { habits: [], pact: undefined, streakRemindersEnabled: true, eveningReminderTime: '20:00', tasks: [], projects: [], challenges: [], notes: [] };
const plan = (data, now = NOON, limit = 300) => [...planReminders({ ...none, ...data }, now, limit)];
const days = (list) => list.map(([, r]) => getFormatDateStr(new Date(r.at)));
const run = (n, from = -1) => Array.from({ length: n }, (_, i) => day(from - i));
const ahead = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => day(from + i));

check('a daily habit rings for two weeks without opening the app', days(plan({ habits: [habit('h')] })), ahead(0, DAYS_PLANNED - 1));
check('ticked today: from tomorrow on', days(plan({ habits: [habit('h', { history: [TODAY] })] }))[0], day(1));
check('its hour has passed: from tomorrow on', days(plan({ habits: [habit('h', { reminderTime: '08:00' })] }))[0], day(1));
check('only on its own days', days(plan({ habits: [habit('h', { frequency: ['Mon'], reminderTime: '08:00' })] })), ['2026-12-28', '2027-01-04']);
check('every third day', days(plan({ habits: [habit('h', { scheduleType: 'interval', intervalDays: 3, startDate: day(-3) })] })), [0, 3, 6, 9, 12].map(day));
check('skipped or rested today', [days(plan({ habits: [habit('h', { skippedDays: [TODAY] })] }))[0], days(plan({ habits: [habit('h', { restDays: [TODAY] })] }))[0]], [day(1), day(1)]);
check('put away, retired, reminder off or without a time: silent', plan({ habits: [habit('a', { status: 'archived' }), habit('b', { status: 'retired' }), habit('c', { hasReminder: false }), habit('d', { reminderTime: '' })] }), []);
check('at the time chosen', plan({ habits: [habit('h')] }).every(([, r]) => new Date(r.at).getHours() === 18 && new Date(r.at).getMinutes() === 0), true);
const glasses = (n) => plan({ habits: [habit('h', { targetCount: 3, history: Array(n).fill(TODAY) })] });
check('one of three: the text and the id follow', [glasses(1)[0][1].body === '1 of 3 done.', glasses(0)[0][0] !== glasses(1)[0][0], glasses(0)[1][0] === glasses(1)[1][0]], [true, true, true]);
const line = (extra) => plan({ habits: [habit('h', extra)] })[0][1];
check('what a habit reminder says', [line({}), line({ description: ' Sleep better ' }), line({ targetCount: 3 }), line({ targetCount: 3, unit: 'glasses' })].map((r) => `${r.title}: ${r.body}`), ["h: It's time.", 'h: Sleep better', 'h: 3 times today.', 'h: 3 glasses today.']);
check('no id is used for two days', new Set(plan({ habits: [habit('h')] }).map(([id]) => id)).size, DAYS_PLANNED);

const nudges = (habits, extra = {}) => plan({ habits: habits.map((h) => ({ ...h, hasReminder: false })), ...extra });
check('a run open tonight', days(nudges([habit('h', { history: run(5) })])), [TODAY]);
check('done today: tomorrow evening, also if the app stays closed', days(nudges([habit('h', { history: run(5, 0) })])), [day(1)]);
check('next due day, not tomorrow', days(nudges([habit('h', { frequency: ['Thu'], history: [0, -7, -14].map(day) })])), [day(7)]);
check('two runs, one nudge', nudges([habit('a', { history: run(5) }), habit('b', { history: run(4) })]).map(([, r]) => r.body), ['Still open: a, b.']);
check('a short run, or the setting off', [nudges([habit('h', { history: run(2) })]), nudges([habit('h', { history: run(5) })], { streakRemindersEnabled: false })], [[], []]);
check('after eight there is no run left to keep', nudges([habit('h', { history: run(5) })], NOON) && plan({ habits: [habit('h', { hasReminder: false, history: run(5) })] }, momentOf(TODAY, '21:00')), []);
check('the evening nudge comes at the chosen time, at eight without one', ['21:30', ''].map((eveningReminderTime) => nudges([habit('h', { history: run(5) })], { eveningReminderTime }).map(([, r]) => r.at)),
  [[momentOf(TODAY, '21:30')], [momentOf(TODAY, '20:00')]]);
check('streaks: today open, off-days, rest, skip, miss', [
  calculateStreak(habit('h', { history: run(4) }), TODAY), calculateStreak(habit('h', { frequency: ['Thu', 'Mon'], history: [0, -3, -7, -10].map(day) }), TODAY),
  calculateStreak(habit('h', { history: [0, -1, -3].map(day), restDays: [day(-2)] }), TODAY), calculateStreak(habit('h', { history: [0, -2].map(day), skippedDays: [day(-1)] }), TODAY),
  calculateStreak(habit('h', { history: [0, -2].map(day) }), TODAY), calculateStreak(habit('h', { history: run(40, 0) }), TODAY)], [4, 4, 3, 1, 1, 31]);

const pact = (deadline, history = []) => ({ habits: [habit('h', { hasReminder: false, frequency: ['Mon', 'Wed', 'Fri'], history })], streakRemindersEnabled: false, pact: { level: 1, habits: [{ id: 'h', tier: 3 }], startedAt: day(-7), deadline } });
check('the Pact: its last mornings, set days ahead', days(plan(pact(day(6)))), ahead(3, 6));
check('today is its last day and eight has passed', plan(pact(TODAY)), []);
check('a kept Pact is left in peace', plan(pact(day(3), ['2026-12-18', '2026-12-21', '2026-12-23'])), []);

check('a task', plan({ tasks: [task('t')] }).map(([, r]) => [r.at, r.title]), [[momentOf(TODAY, '18:00'), 't']]);
check('months away is still set', plan({ tasks: [task('t', { deadlineDate: day(200) })] }).length, 1);
check('two days before, no due time claimed', plan({ tasks: [task('t', { deadlineDate: day(5), reminderOffsetDays: 2 })] }).map(([, r]) => [getFormatDateStr(new Date(r.at)), r.body]), [[day(3), 'Due in 2 days']]);
check('a repeating task rings on each date, ticked or not', days(plan({ tasks: [task('t', { recurType: 'daily', deadlineDate: day(-3) })] })), ahead(0, DAYS_PLANNED - 1));
check('weekly too', days(plan({ tasks: [task('t', { recurType: 'weekly', recurDays: ['Mon'], deadlineDate: '2026-12-21' })] })), ['2026-12-28', '2027-01-04']);
check('monthly on the 31st', upcomingReminders(task('t', { recurType: 'monthly', recurDayOfMonth: 31, deadlineDate: '2026-12-31' }), NOON, NOON + 70 * 86400000).map((t) => getFormatDateStr(new Date(t))), ['2026-12-31', '2027-01-31', '2027-02-28']);
check('resting: quiet until it comes back', days(plan({ tasks: [task('t', { status: 'resting', nextWakeDate: day(2), recurType: 'daily' })] }))[0], day(2));
check('done, archived, in the trash, or in a folder put away', plan({ tasks: [task('a', { completed: true }), task('b', { status: 'archived' }), task('c', { status: 'trash' }), task('d', { projectId: 'p' })], projects: [{ id: 'p', name: 'p', color: '', createdAt: 1, status: 'archived' }] }), []);
check('a time saved half-typed by an older version', plan({ tasks: [task('t', { reminderTime: '93:0', deadlineDate: day(1) })] }).map(([, r]) => r.at), [momentOf(day(1), '09:30')]);

const DEADLINE = NOON + 5 * 86400000;
check('a challenge: three days, one day, the end', plan({ challenges: [challenge('c', { deadlineTs: DEADLINE })] }).map(([, r]) => (DEADLINE - r.at) / 86400000), [3, 1, 0]);
check('won, failed or without a deadline', plan({ challenges: [challenge('a', { deadlineTs: DEADLINE, current: 10 }), challenge('b', { deadlineTs: DEADLINE, deadState: 'dead' }), challenge('c')] }), []);
const note = (extra) => ({ id: 'n', content: '', color: '', createdAt: 1, isPinned: false, isLocked: false, order: 0, status: 'active', ...extra });
check('a capsule, at midnight here', plan({ notes: [note({ isSealed: true, unlockDateStr: day(9), unlockDate: 1 }), note({ id: 'm', isSealed: true, unlockOnChallengeId: 'c' }), note({ id: 'o' })] }).map(([, r]) => r.at), [new Date(`${day(9)}T00:00:00`).getTime()]);
const many = plan({ habits: Array.from({ length: 40 }, (_, i) => habit(`h${i}`)) }, NOON, 100);
check('too many: the soonest are kept', [many.length, days(many).at(-1)], [100, day(2)]);

// ─── The phone ─── on the real clock
const NOW = getFormatDateStr();
const soon = (n) => addDays(NOW, n);
const planned = () => [...planReminders(store(), Date.now(), 300).keys()].sort();
const held = () => [...phone.list.keys()].filter((id) => !id.startsWith('dw_')).sort();
const settle = () => wait(1200);
phone.list.set('block_77', {}); phone.list.set('habit_reminder_h', {}); phone.list.set('dw_end_1', {});
useAppStore.setState({ habits: [habit('h', { createdAt: Date.now() - 9e9 })], tasks: [task('t', { deadlineDate: soon(2) })], challenges: [challenge('c', { deadlineTs: Date.now() + 9e8 })] });
let stop = watchReminders();
await settle();
check('it holds what is planned, and nothing else', held(), planned());
check('older versions left nothing behind', [phone.expo.size, phone.list.has('block_77'), phone.list.has('habit_reminder_h'), phone.list.has('dw_end_1')], [0, false, false, true]);
store().completeTask('t');
useAppStore.setState({ challenges: [challenge('c', { deadlineTs: Date.now() + 9e8, current: 10 })] });
await settle();
check('it follows a task ticked and a challenge finished from any screen', held().filter((id) => !id.startsWith('habit_')), []);
store().tickHabit('h', NOW);
await settle();
check('ticking today keeps every later day', [held(), held().length], [planned(), DAYS_PLANNED - 1]);
// A change that moves no reminder: the phone is not asked for anything.
let asks = 0;
const { getTriggerNotificationIds } = notifeeStandIn;
notifeeStandIn.getTriggerNotificationIds = () => { asks++; return getTriggerNotificationIds(); };
store().addOrUpdateProject({ id: 'p', name: 'p', color: '#fff', createdAt: 1 }); await settle();
store().setTasks([task('quiet', { hasReminder: false })]); await settle();
check('nothing to tell the phone', asks, 0);
store().setTasks([task('loud', { deadlineDate: soon(1) })]); await settle();
check('something to tell it', [asks > 0, held().some((id) => id.startsWith('task_loud'))], [true, true]);
notifeeStandIn.getTriggerNotificationIds = getTriggerNotificationIds;
// Two changes at once: the later one wins.
store().setTasks([task('x', { deadlineDate: soon(1) })]); const first = syncReminders(); await wait(0); store().setTasks([task('y', { deadlineDate: soon(1) })]); const second = syncReminders();
await Promise.all([first, second]);
check('overlapping changes end on the last one', held().filter((id) => id.startsWith('task_')).map((id) => id.split('_')[1]), ['y']);
store().setTasks([]); phone.listeners.forEach((fn) => fn('background')); await wait(150);
check('leaving the app does not wait', held().some((id) => id.startsWith('task_')), false);
check('a repair is offered only when something is wrong', await habitRemindersBroken(), false);
phone.allowed = false;
check('notifications turned off', await habitRemindersBroken(), true);
phone.allowed = true;
stop();

// A force-stop drops the alarms, not the list. The next start is a new run of the code.
phone.alarms.clear();
const again = await import(new URL('../lib/reminders.ts?restart', import.meta.url));
stop = again.watchReminders(); await settle();
check('after a force-stop every alarm is set again', [...phone.alarms.keys()].sort(), planned());
stop();

// ─── Alarms ───
const COLOR = '#10B981';
check('chosen to ring: the same reminder, marked with its colour', [plan({ habits: [habit('h', { reminderAlarm: true })] }), plan({ tasks: [task('t', { reminderAlarm: true })] })]
  .map((list) => list.every(([, r]) => r.alarm === COLOR)), [true, true]);
check('the ids do not change with it', plan({ habits: [habit('h', { reminderAlarm: true })] }).map(([id]) => id), plan({ habits: [habit('h')] }).map(([id]) => id));
const rang = (data) => { const [id, { at }] = plan(data)[0]; return { id, at }; };
const owed = (before, after) => stillOwed({ ...none, ...after }, rang(before));
const ringing = { reminderAlarm: true, targetCount: 2 };
check('a snoozed habit: still open, one of two, done, set to another time, back to a notification, put away', [
  owed({ habits: [habit('h', ringing)] }, { habits: [habit('h', ringing)] }), owed({ habits: [habit('h', ringing)] }, { habits: [habit('h', { ...ringing, history: [TODAY] })] }),
  owed({ habits: [habit('h', ringing)] }, { habits: [habit('h', { ...ringing, history: [TODAY, TODAY] })] }), owed({ habits: [habit('h', ringing)] }, { habits: [habit('h', { ...ringing, reminderTime: '19:00' })] }),
  owed({ habits: [habit('h', ringing)] }, { habits: [habit('h', { targetCount: 2 })] }), owed({ habits: [habit('h', ringing)] }, { habits: [habit('h', { ...ringing, status: 'archived' })] }),
], [true, true, false, false, false, false]);
const daily = { reminderAlarm: true, recurType: 'daily' };
check('a snoozed task: still open, ticked, moved on to its next date', [
  owed({ tasks: [task('t', daily)] }, { tasks: [task('t', daily)] }), owed({ tasks: [task('t', daily)] }, { tasks: [task('t', { ...daily, completed: true })] }),
  owed({ tasks: [task('t', daily)] }, { tasks: [task('t', { ...daily, deadlineDate: day(1) })] }),
], [true, false, false]);

phone.list.clear(); phone.alarms.clear();
useAppStore.setState({ habits: [habit('loud', { reminderAlarm: true }), habit('calm')], tasks: [task('t', { deadlineDate: soon(2), reminderAlarm: true })], challenges: [], notes: [], pact: undefined, themeMode: 'light' });
await syncReminders();
const rings = () => [...phone.rings.keys()].sort();
const loud = () => planned().filter((id) => /loud|^task_/.test(id));
check('alarms go to the alarm clock, the rest stay notifications', [rings(), held()], [loud(), planned().filter((id) => id.includes('calm'))]);
check('the ringing screen gets its words, dark also in the light theme', [phone.look.snoozes, phone.look.dismiss, phone.look.bg, phone.look.snoozed], [[{ minutes: 5, label: 'Snooze 5 min' }, { minutes: 10, label: 'Snooze 10 min' }], 'Dismiss', '#121214', 'Rings again at {time}']);
check('nothing to repair', await habitRemindersBroken(), false);
// One went off this minute and was snoozed.
const clock = new Date(Date.now() - 60000); clock.setSeconds(0, 0);
const snoozedDay = getFormatDateStr(clock);
const snoozed = { id: `habit_day_loud_${snoozedDay}_x`, at: clock.getTime(), pending: true };
useAppStore.setState({ habits: [habit('loud', { reminderAlarm: true, createdAt: Date.now() - 9e9, reminderTime: `${clock.getHours()}:${String(clock.getMinutes()).padStart(2, '0')}` }), habit('calm')], tasks: [] });
phone.rings.set(snoozed.id, snoozed); await syncReminders();
check('a snoozed one stays while its habit is open', phone.rings.has(snoozed.id), true);
store().tickHabit('loud', snoozedDay); await syncReminders();
check('and goes once it is ticked', phone.rings.has(snoozed.id), false);
phone.exact = false; await syncReminders();
check('alarms not allowed: they come as notifications', [rings(), held()], [[], planned()]);
phone.exact = true; await syncReminders();
check('allowed again: back to ringing, no notification left beside it', [rings().length > 0, held().some((id) => id.includes('loud'))], [true, false]);
useAppStore.setState({ habits: [habit('loud')] }); await syncReminders();
check('switched back to a notification', [rings(), held()], [[], planned()]);

// ─── Deep Work ───
const session = (extra = {}) => ({ startedAt: Date.now(), durationMs: 25 * 60000, intent: 'free', targetTitle: 'x', open: false, ...extra });
const alerts = () => [...phone.list.keys()].filter((id) => id.startsWith('dw_'));
const running = session();
deepWorkAlerts.restoreDeepWorkAlerts(running); await wait(150);
check('a start clears alerts of a lost session and keeps the running one', alerts(), [`dw_end_${running.startedAt}`]);
deepWorkAlerts.cancelDeepWorkAlerts(running); deepWorkAlerts.scheduleDeepWorkAlerts(running); deepWorkAlerts.cancelDeepWorkAlerts(running); await wait(200);
check('in the order asked', alerts(), []);

// ─── "Alarms & reminders" switched off for the app ───
phone.exact = false; phone.list.clear(); phone.alarms.clear();
useAppStore.setState({ habits: [habit('quiet')], tasks: [], challenges: [], notes: [], pact: undefined }); await syncReminders();
check('reminders still ring, a little less exactly', [phone.list.size > 0, phone.alarms.size === phone.list.size], [true, true]);
deepWorkAlerts.scheduleDeepWorkAlerts(running); await wait(100);
check('so does the end of Deep Work', phone.alarms.has(`dw_end_${running.startedAt}`), true);
deepWorkAlerts.cancelDeepWorkAlerts(running); await wait(100); phone.exact = true;

// ─── Taps ───
check('every planned reminder leads to what it is about', planReminders({ ...none, habits: [habit('h_1')], tasks: [task('t_2')], challenges: [challenge('c-3', { deadlineTs: NOON + 5 * 86400000 })] }, NOON, 300).keys().toArray().map(notificationItem).filter((x, i, all) => all.indexOf(x) === i).sort(), ['c-3', 'h_1', 't_2']);
check('the app listens before anything else starts', readFileSync(new URL('../index.js', import.meta.url), 'utf8').match(/import '([^']+)'/g), ["import './lib/notificationBackground'", "import './lib/widgetBackground'", "import 'expo-router/entry'"]);
const opened = [];
notificationTapped('task_1_2_a');
const note1 = ({ target, item }) => opened.push(item ? `${target} ${item}` : target);
let close = openTapsWith(note1);
notificationTapped('task_1_2_a'); notificationTapped('task_1_2_a');
check('before the app is ready, and reported three times: opened once', opened, ['/todo 1']);
notificationTapped('habit_day_h_2026-12-24_x'); notificationTapped('something else'); notificationTapped(undefined);
check('the next one opens too, on the habit it is about', opened, ['/todo 1', '/habits h']);
close();
phone.initial = { notification: { id: 'habit_day_h_2026-12-24_x' } };
const stopTaps = listenForTaps(); close = openTapsWith(note1); await wait(5);
check('not again after a reload', opened.length, 2);
phone.alarmTap = 'task_7_5_z'; phone.listeners.forEach((fn) => fn('active'));
check('the line of a missed alarm opens its task', opened.at(-1), '/todo 7');
stopTaps(); close();

// ─── Challenges end by themselves ───
const late = { deadlineTs: Date.now() - 1000 };
const states = (list) => settleChallenges(list, Date.now()).map((c) => c.deadState);
check('failed, won, or left alone', states([challenge('a', late), challenge('b', { ...late, current: 10 }), challenge('c'), challenge('d', { ...late, deadState: 'buried' }), challenge('e', { ...late, deadState: 'trash' })]), ['dead', 'achieved', 'active', 'buried', 'trash']);
const calm = [challenge('c')];
check('nothing to do changes nothing', settleChallenges(calm, Date.now()) === calm, true);
const DAY = 86400000;
const T0 = Date.now();
const binned = (id, days, more) => challenge(id, { deadState: 'trash', deletedAt: T0 - days * DAY, ...more });
check('the trash keeps a challenge for 30 days', settleChallenges([binned('new', 0), binned('last', 29.99), binned('over', 30), binned('old', 400), challenge('c')], T0).map((c) => c.id), ['new', 'last', 'c']);
check('the days it shows', [0, 0.5, 1, 29.99, 30, 400, -5].map((n) => trashDaysLeft(binned('x', n), T0)), [30, 30, 29, 1, 0, 0, 30]);
const undated = settleChallenges([challenge('u', { deadState: 'trash' })], T0);
check('one without a date starts its 30 days now', [undated.length, undated[0].deletedAt === T0, settleChallenges(undated, T0 + 29 * DAY) === undated, settleChallenges(undated, T0 + 30 * DAY).length], [1, true, true, 0]);
check('only the trash is emptied', settleChallenges(['buried', 'dead', 'achieved', 'active'].map((deadState) => challenge(deadState, { deadState, deletedAt: T0 - 90 * DAY, ...(deadState === 'achieved' ? { achievedAt: 1 } : {}) })), T0).length, 4);
useAppStore.setState({
  challenges: [challenge('late', late), challenge('goal', { current: 9, intentIncrement: 1, linkedCapsuleNoteId: 'n' })], notes: [note({ isSealed: true, unlockOnChallengeId: 'goal' })],
  habits: [habit('h', { targetCount: 2 })], intents: [{ id: 'i', date: NOW, label: '', completed: false, sourceType: 'challenge', sourceId: 'goal', pushCount: 0, createdAt: 1 }],
});
const stopChallenges = watchChallenges();
const goal = () => store().challenges.find((c) => c.id === 'goal');
check('an overdue one fails without being touched', store().challenges[0].deadState, 'dead');
store().toggleIntent('i');
check('an intent can finish a goal: counted, written down, letter opened', [goal().current, goal().deadState, goal().ledger.length, goal().logDates, !!store().notes[0].unlockDate], [10, 'achieved', 1, [NOW], true]);
store().toggleIntent('i');
check('and take it back', [goal().current, goal().deadState, goal().achievedAt], [9, 'active', undefined]);
useAppStore.setState({ intents: [{ ...store().intents[0], completed: false, sourceId: 'late' }] });
store().toggleIntent('i');
check('a failed one does not move', store().challenges[0].current, 3);
useAppStore.setState({
  challenges: [challenge('goal', { links: [{ habitId: 'h', autoAdvance: true, increment: 1 }] })],
  intents: [{ id: 'i', date: NOW, label: '', completed: false, sourceType: 'habit', sourceId: 'h', pushCount: 0, createdAt: 1 }],
});
store().toggleIntent('i');
check('a habit ticked from its intent moves its goal', goal().current, 4);
useAppStore.setState({ habits: [habit('h', { targetCount: 2 })], challenges: [challenge('goal', { links: [{ habitId: 'h', autoAdvance: true, increment: 1 }] })], intents: store().intents.map((i) => ({ ...i, completed: false })) });
store().tickHabit('h', NOW);
check('one of two: not yet', [store().intents[0].completed, goal().current], [false, 3]);
store().tickHabit('h', NOW, true);
check('up to its target: intent and goal follow, once', [store().habits[0].history.length, store().intents[0].completed, goal().current], [2, true, 4]);
stopChallenges();

// ─── A task given to me in a circle ───
{
  const given = (id, dueOn, more = {}) => ({ id, circleId: 'c', circleTitle: 'Team', projectId: 'p', projectName: 'P', color: null, task: { id, body: `do ${id}`, assigneeId: 'me', at: 1, doneAt: null, doneBy: null, turnedAt: 0, dueOn, ...more } });
  const shared = [given('a', day(3)), given('b', null), given('c', day(2), { doneAt: 5 })];
  const rows = plan({ shared });
  check('the evening before and that morning, for what is open and has a date', rows.map(([id]) => id.replace(/_[a-z0-9]+$/, '')).sort(), [`shared_a_${day(3)}_day`, `shared_a_${day(3)}_eve`]);
  check('they say what and where', rows.map(([, r]) => [r.kind, r.title, new Date(r.at).getHours()]).sort(), [['task', 'do a', 18], ['task', 'do a', 9]].sort());
  const U1 = '3f2c1b2a-1111-4222-8333-444455556666';
  check('each leads to its task, and a notification said at once does too', [...plan({ shared: [given(U1, day(3))] }).map(([id]) => notificationItem(id)), notificationItem(`given_${U1}_1798400000000`), notificationItem('given_many_1798400000000')], [U1, U1, U1, null]);
  check('without them nothing changes', plan({}).length, plan({ shared: [] }).length);
  check('due today at nine: still ahead at eight, gone at ten', [plan({ shared: [given('t', TODAY)] }, NOON - 4 * 3600000).length, plan({ shared: [given('t', TODAY)] }, NOON + 3600000).length], [1, 0]);
}

// The diary asks how the day was: only when switched on, only on days with no mood kept, and the lock screen sees the question alone unless the plan may be named.
{
  const asks = (data, now = NOON) => plan({ diaryReminder: true, diaryReminderTime: '21:30', ...data }, now).filter(([, r]) => r.kind === 'diary');
  const kept = (d, extra = {}) => ({ id: `m${d}`, kind: 'diary', status: 'active', mood: 'cloud', createdAt: 1, entryDate: momentOf(d, '12:00'), ...extra });
  check('off, it says nothing', plan({ diaryReminder: false }).filter(([, r]) => r.kind === 'diary'), []);
  check('on, it asks every evening for two weeks, at the time chosen', [days(asks({})), asks({}).every(([, r]) => r.at === momentOf(getFormatDateStr(new Date(r.at)), '21:30'))], [ahead(0, DAYS_PLANNED - 1), true]);
  check('a mood kept today: from tomorrow', days(asks({ notes: [kept(TODAY)] }))[0], day(1));
  check('a mood kept tomorrow already: tomorrow is skipped', days(asks({ notes: [kept(day(1))] })).slice(0, 2), [TODAY, day(2)]);
  check('words without a mood, a bin entry, a note that is not the diary: still asked', days(asks({ notes: [kept(TODAY, { mood: undefined }), kept(TODAY, { status: 'trash' }), kept(TODAY, { kind: 'note' })] }))[0], TODAY);
  check('the lock screen has only the question', asks({}).map(([, r]) => `${r.title}|${r.body}`).every((t) => t === 'How was it?|'), true);
  const planned = { intents: [{ id: 'i', date: TODAY, label: 'Send the portfolio', completed: false }, { id: 'j', date: TODAY, label: 'Walk', completed: true }] };
  check('even with a plan, unless allowed', asks(planned).every(([, r]) => r.body === ''), true);
  check('allowed: today names its first open item, other days do not', asks({ ...planned, diaryReminderPlan: true }).map(([, r]) => r.body).slice(0, 2), ['Plan for the day: Send the portfolio', '']);
  check('a plan that is all done is not named', asks({ intents: [{ id: 'j', date: TODAY, label: 'Walk', completed: true }], diaryReminderPlan: true })[0][1].body, '');
  check('its time has passed: from tomorrow', days(asks({}, momentOf(TODAY, '22:00')))[0], day(1));
}

// The chapter of a month that has ended, said on the first morning of the next one, by the month's name alone.
{
  const chapters = (data, now) => plan({ diaryReminder: true, ...data }, now).filter(([id]) => id.startsWith('diary_chapter_'));
  const written = (...ds) => ds.map((d) => ({ id: `w${d}`, kind: 'diary', status: 'active', createdAt: 1, entryDate: momentOf(d, '12:00') }));
  const eve = momentOf('2027-01-20', '12:00');
  const dey = written('2026-12-23', '2026-12-24', '2026-12-25');
  const one = chapters({ notes: dey, calendarType: 'shamsi' }, eve);
  check('Dey is over on 21 January: its chapter at nine that morning, with nothing but the name', one.map(([, r]) => [r.title, r.body, r.at === momentOf('2027-01-21', '09:00')]), [['The chapter of Dey is made', '', true]]);
  check('two days written make no chapter', chapters({ notes: dey.slice(0, 2), calendarType: 'shamsi' }, eve), []);
  check('a day written twice counts once', chapters({ notes: [...dey.slice(0, 2), ...written('2026-12-24').map((n) => ({ ...n, id: 'again' }))], calendarType: 'shamsi' }, eve), []);
  check('the diary reminder off: no chapter', chapters({ notes: dey, calendarType: 'shamsi', diaryReminder: false }, eve), []);
  check('Gregorian: January ends on 31 January', chapters({ notes: written('2027-01-03', '2027-01-04', '2027-01-05'), calendarType: 'gregorian' }, momentOf('2027-01-30', '12:00')).map(([, r]) => r.title), ['The chapter of January is made']);
  check('the end of a year says December', chapters({ notes: written('2026-12-03', '2026-12-04', '2026-12-05'), calendarType: 'gregorian' }, momentOf('2026-12-30', '12:00')).map(([, r]) => r.title), ['The chapter of December is made']);
  check('a bin entry does not count', chapters({ notes: dey.map((n) => ({ ...n, status: 'trash' })), calendarType: 'shamsi' }, eve), []);
}

check('the diary notifications are about the diary', ['diary_day_2026-12-24_ab12', 'diary_chapter_1405-9_ab12', 'habit_day_x_2026-12-24_ab'].map(notificationItem), ['diary', 'diary', 'x']);

process.exit(failures.length ? 1 : 0);
