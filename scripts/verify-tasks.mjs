/**
 * Checks for Tasks and Deep Work: the timer, alerts, lateness, repeating tasks,
 * promises. Runs the real store too, with its native modules replaced by small
 * stand-ins. Runs itself in three time zones.
 *
 * Run: node scripts/verify-tasks.mjs   (Node with native TS imports)
 * Exits 0 on PASS, 1 on FAIL.
 */
import { spawnSync } from 'node:child_process';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const ZONES = ['Asia/Tehran', 'America/Los_Angeles', 'Pacific/Auckland'];
if (!process.env.VERIFY_TASKS_ZONE) {
  const failed = ZONES.filter((zone) =>
    spawnSync(process.execPath, ['--no-warnings', fileURLToPath(import.meta.url)], { stdio: 'inherit', env: { ...process.env, TZ: zone, VERIFY_TASKS_ZONE: zone } }).status !== 0);
  console.log(failed.length ? `FAIL — tasks rules (${failed.join(', ')})` : `PASS — tasks rules in ${ZONES.join(', ')}.`);
  process.exit(failed.length ? 1 : 0);
}

const STAND_INS = {
  'react-native-mmkv': 'export const createMMKV = () => { const m = new Map(); return { getAllKeys: () => [...m.keys()], getString: (k) => m.get(k), set: (k, v) => m.set(k, v), remove: (k) => m.delete(k), trim() {} }; };',
  'react-native': 'export const Platform = { OS: "android" }; export const I18nManager = { isRTL: false };',
  '@expo/vector-icons': 'export const Feather = {};',
  expo: 'export const reloadAppAsync = async () => {};',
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
const { addDays, getFormatDateStr } = await load('lib/days.ts');
const deepWork = await load('lib/deepWork.ts');
const rules = await load('lib/taskRules.ts');
const { useAppStore } = await load('store/useAppStore.ts');

const failures = [];
const check = (label, got, expected) => {
  if (JSON.stringify(got) === JSON.stringify(expected)) return;
  failures.push(label);
  console.log(`  ✗ ${process.env.TZ}: ${label}\n      expected ${JSON.stringify(expected)}\n      got      ${JSON.stringify(got)}`);
};

const MIN = 60000;
const HOUR = 60 * MIN;
const TODAY = getFormatDateStr();
const day = (n) => addDays(TODAY, n);
const local = (date, time = '12:00') => new Date(`${date}T${time}:00`).getTime();
const task = (id, extra = {}) => ({
  id, text: id, notes: '', completed: false, createdAt: 1, deadlineDate: '', deadlineTime: '', hasReminder: false,
  priority: 'Medium', color: '#10B981', subTasks: [], hasProgress: false, progress: 0, recurType: 'none', ...extra,
});
const store = () => useAppStore.getState();

// ─── The clock ───
const START = local(TODAY, '09:00');
const timed = (minutes, extra = {}) => ({ startedAt: START, durationMs: minutes * MIN, intent: 'free', targetTitle: 'x', open: false, ...extra });
const open = (extra = {}) => timed(0, { open: true, ...extra });
const face = (s, minutes) => deepWork.clockFace(s, START + minutes * MIN);
check('45 minutes', face(timed(45), 0), '45:00');
check('59 minutes', face(timed(59), 0), '59:00');
check('60 minutes', face(timed(60), 0), '01:00:00');
check('90 minutes', face(timed(90), 0), '01:30:00');
check('90 minutes, half an hour in', face(timed(90), 30.5), '59:30');
check('600 minutes', face(timed(600), 0), '10:00:00');
check('never below zero', face(timed(45), 50), '00:00');
check('an open session counts up', [face(open(), 0), face(open(), 61.5)], ['00:00', '01:01:30']);
check('time is up at zero, not before', [deepWork.isTimeUp(timed(25), START + 25 * MIN - 1), deepWork.isTimeUp(timed(25), START + 25 * MIN), deepWork.isTimeUp(open(), START + 900 * MIN)], [false, true, false]);

// ─── Ending ───
const endedAt = (s, minutes) => (deepWork.endSession(s, START + minutes * MIN).endedAt - START) / MIN;
check('found hours later, it still ended at zero', endedAt(timed(25), 300), 25);
check('ended early keeps the time spent', deepWork.elapsedMs(deepWork.endSession(timed(120), START + 90 * MIN), START + 999 * MIN), 90 * MIN);
check('ending twice changes nothing', endedAt(deepWork.endSession(open(), START + 10 * MIN), 50), 10);

// ─── Alerts ───
const alerts = (s, minutes) => deepWork.pendingAlerts(s, START + minutes * MIN).map((a) => (a.at - START) / MIN);
check('one alert at the end', alerts(timed(90), 0), [90]);
check('none after it', alerts(timed(90), 90), []);
check('open: every hour, twelve at most', alerts(open(), 0), Array.from({ length: 12 }, (_, i) => (i + 1) * 60));
check('open: only the hours still ahead', alerts(open(), 60 * 10 + 5), [660, 720]);
check('none once it ended', alerts(open({ endedAt: START + MIN }), 2), []);
const ids = deepWork.allAlertIds(open());
check('every alert can be cancelled by id', deepWork.pendingAlerts(open(), START).every((a) => ids.includes(a.id)) && ids.includes(deepWork.pendingAlerts(timed(25), START)[0].id), true);

// ─── Late ───
const late = (extra, now) => { const l = rules.lateBy(task('t', extra), now); return l && `${l.n}${l.unit}`; };
const due = { deadlineDate: TODAY, deadlineTime: '10:00' };
check('not late before the time', late(due, local(TODAY, '09:59')), null);
check('minutes', late(due, local(TODAY, '10:45')), '45m');
check('hours', late(due, local(TODAY, '13:30')), '3h');
check('days', late(due, local(day(3), '11:00')), '3d');
check('without a time, today is not late', late({ deadlineDate: TODAY }, local(TODAY, '23:00')), null);
check('without a time, tomorrow morning is one day', late({ deadlineDate: TODAY }, local(day(1), '00:01')), '1d');
check('a finished task is never late', late({ ...due, completed: true }, local(day(3))), null);

// ─── Finishing ───
const at9 = local(TODAY, '09:00');
const repeating = task('r', {
  recurType: 'daily', startDate: TODAY, deadlineDate: TODAY, hasReminder: true, reminderTime: '08:00',
  subTasks: [{ id: 's', text: 's', completed: true }], progress: 100,
});
const next = rules.finishTask(repeating, at9).task;
check('a repeating task moves on with its steps open', [next.completed, next.deadlineDate, next.subTasks[0].completed, next.progress], [false, day(1), false, 0]);
check('and reminds again', rules.reminderAt(next), local(day(1), '08:00'));
check('a day-before reminder', rules.reminderAt({ ...repeating, reminderOffsetDays: 1 }), local(day(-1), '08:00'));
check('no reminder once done, archived or resting', [{ completed: true }, { status: 'archived' }, { status: 'resting' }, { status: 'trash' }].map((x) => rules.reminderAt({ ...repeating, ...x })), [null, null, null, null]);
check('un-ticking goes back to the progress of its steps', rules.reopenTask(task('t', { completed: true, progress: 100, subTasks: [{ completed: true }, { completed: false }] })).progress, 50);

// ─── Today ───
const inToday = (extra, n = 0) => rules.isInToday(task('t', extra), day(n));
check('added by hand, it stays the next days too', [0, 1, 9].map((n) => inToday({ inToday: true }, n)), [true, true, true]);
check('due today, it stays until done', [-1, 0, 1, 5].map((n) => inToday({ deadlineDate: TODAY }, n)), [false, true, true, true]);
check('from its start day on', [-1, 0, 3].map((n) => inToday({ startDate: TODAY, deadlineDate: day(8) }, n)), [false, true, true]);
check('a finished task is not', inToday({ inToday: true, completed: true }), false);
check('no dates, not added', inToday({}), false);
check('taken out, it stays out', [0, 1].map((n) => inToday({ deadlineDate: TODAY, todayOut: TODAY }, n)), [false, false]);
check('taken out early, back on its due day', [0, 2, 3].map((n) => inToday({ startDate: day(-4), deadlineDate: day(3), todayOut: TODAY }, n)), [false, false, true]);
check('added by hand beats a later start', rules.isScheduled(task('t', { startDate: day(3), inToday: true }), TODAY), false);
check('a later start waits', rules.isScheduled(task('t', { startDate: day(3) }), TODAY), true);
check('ticked, a repeating task leaves until its next date', [0, 1].map((n) => rules.isInToday(rules.finishTask({ ...repeating, inToday: true }, at9).task, day(n))), [false, true]);
const moved = (before, after) => { const t = task('t', before); return rules.isInToday({ ...t, ...after, ...rules.afterDateChange(t, { deadlineDate: t.deadlineDate, startDate: t.startDate, ...after }, TODAY) }, TODAY); };
check('moved to a later start, it leaves', moved({ inToday: true }, { startDate: day(2) }), false);
check('other edits leave it there', moved({ inToday: true }, { text: 'new' }), true);
check('given today as its due day, it returns', moved({ deadlineDate: day(4), todayOut: TODAY }, { deadlineDate: TODAY }), true);

const { buildFeed } = await load('lib/taskFeed.ts');
const noPromises = { madeTotal: 0, keptTotal: 0, brokenTotal: 0, monthKey: '', monthlyMade: 0, monthlyKept: 0, monthlyBroken: 0 };
const feedOf = (tasks, { projects = [], n = 0, ...open } = {}) =>
  buildFeed({ tasks, projects, promiseStats: noPromises, now: local(day(n)), expandedId: null, expandedProjectId: null, scheduledOpen: false, ...open });
const shown = (feed) => feed.rows.map((r) => r.type === 'task' ? r.task.id : r.type);
const mixed = [task('late', { deadlineDate: day(-2) }), task('hand', { inToday: true }), task('plain'), task('later', { startDate: day(4) }), task('done', { completed: true })].map((t) => ({ ...t, lastTouchedAt: local(TODAY) }));
check('the list', shown(feedOf(mixed)), ['today_header', 'late', 'hand', 'inbox_header', 'plain', 'scheduled_header', 'inbox_comp_header', 'done']);
check('what can still go into Today', feedOf(mixed).candidates.map((t) => t.id), ['plain', 'later']);
check('old tasks without the new fields', shown(feedOf([task('a')], { n: 0 })).includes('a'), true);

// ─── The same tick from every screen ───
const reset = (...tasks) => useAppStore.setState({
  tasks, tasksCompletedCount: 0, promiseStats: { madeTotal: 1, keptTotal: 0, brokenTotal: 0, monthKey: '', monthlyMade: 0, monthlyKept: 0, monthlyBroken: 0 },
  intents: tasks.map((t, i) => ({ id: `i${i}`, date: TODAY, label: '', completed: false, sourceType: 'task', sourceId: t.id, pushCount: 0, createdAt: 1 })),
});
const seen = () => [store().tasks[0].completed, !!store().tasks[0].promiseKeptAt, store().promiseStats.keptTotal, store().promiseStats.monthlyKept, store().tasksCompletedCount, store().intents[0].completed];
reset(task('p', { promised: true, deadlineDate: day(1) }));
check('ticked: promise kept, counted, intent ticked', [store().completeTask('p'), ...seen()], [{ keptPromise: true, repeats: false }, true, true, 1, 1, 1, true]);
check('twice does nothing', [store().completeTask('p'), ...seen()], [null, true, true, 1, 1, 1, true]);
store().reopenTask('p'); store().completeTask('p');
check('un-ticked and ticked again, the promise counts once', seen(), [true, true, 1, 1, 1, true]);
reset(task('p', { promised: true, deadlineDate: day(1) }));
store().toggleIntent('i0');
check('ticked through an intent: the same', seen(), [true, true, 1, 1, 1, true]);
store().toggleIntent('i0');
check('and back', [store().tasks[0].completed, store().tasksCompletedCount, store().intents[0].completed], [false, 0, false]);
reset(repeating);
check('a repeating task from the store', [store().completeTask('r'), store().tasks[0].deadlineDate, store().tasksCompletedCount], [{ keptPromise: false, repeats: true }, day(1), 0]);

process.exit(failures.length ? 1 : 0);
