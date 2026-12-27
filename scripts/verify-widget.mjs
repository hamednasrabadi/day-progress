/**
 * Checks for the home screen widgets: what counts toward a day (lib/dayProgress.ts), what each
 * lists (lib/widgetLists.ts), that the phone is told after every change (lib/dayWidget.ts) and
 * that a tick made there reaches the store once (lib/widgetTicks.ts). Runs the real code and
 * store against a stand-in phone, in three time zones: one that takes the lists in parts
 * (lib/widgetParts.ts), and one from before that, which takes everything at once.
 *
 * Run: node scripts/verify-widget.mjs   (Node with native TS imports)
 * Exits 0 on PASS, 1 on FAIL.
 */
import { spawnSync } from 'node:child_process';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const ZONES = ['Asia/Tehran', 'America/Los_Angeles', 'Pacific/Auckland'];
if (!process.env.VERIFY_WIDGET_ZONE) {
  const failed = ZONES.flatMap((zone) => ['parts', 'whole'].map((phone) => [zone, phone])).filter(([zone, phone]) =>
    spawnSync(process.execPath, ['--no-warnings', fileURLToPath(import.meta.url)], { stdio: 'inherit', env: { ...process.env, TZ: zone, VERIFY_WIDGET_ZONE: zone, VERIFY_WIDGET_PHONE: phone } }).status !== 0);
  console.log(failed.length ? `FAIL — widget (${failed.join(', ')})` : `PASS — widget in ${ZONES.join(', ')}.`);
  process.exit(failed.length ? 1 : 0);
}

const phone = globalThis.phone = { shown: [], appState: 'active', listeners: new Set(), broken: false, ticks: [], lastTick: 0, takesParts: process.env.VERIFY_WIDGET_PHONE === 'parts', parts: {}, version: null, sent: [] };
/** The lists as they are read from the parts (Day.kt), in the form the whole text has. */
phone.read = () => {
  const { look, ...kinds } = Object.fromEntries(Object.entries(phone.parts).map(([part, text]) => [part, JSON.parse(text)]));
  const whole = { days: {}, ...look };
  const FULL = { plan: [0], tasks: [0, '', 0, 0, 0], habits: [0, 0, 0] };
  for (const [kind, { texts, items, rows, days }] of Object.entries(kinds)) {
    whole[kind] = Object.fromEntries(items.map(([id, name, ...more]) => [id, [name < 0 ? null : texts[name], ...more]]));
    for (const [day, on] of Object.entries(days)) (whole.days[day] ??= {})[kind] = (on ? on.split(',') : []).map((at) => {
      const [item, ...state] = rows[at].split(',').map(Number);
      return [items[item][0], ...FULL[kind].map((empty, i) => (typeof empty === 'string' ? (state[i] ? texts[state[i] - 1] : '') : state[i] ?? 0))];
    });
  }
  return whole;
};
const STAND_INS = {
  'react-native-mmkv': 'export const createMMKV = () => { const m = new Map(); return { getAllKeys: () => [...m.keys()], getString: (k) => m.get(k), set: (k, v) => m.set(k, v), remove: (k) => m.delete(k), trim() {} }; };',
  'react-native': `export const Platform = { OS: "android" }; export const I18nManager = { isRTL: false };
    export const AppState = { get currentState() { return phone.appState; }, addEventListener: (_, fn) => { phone.listeners.add(fn); return { remove: () => phone.listeners.delete(fn) }; } };`,
  '@expo/vector-icons/Feather': 'export default { glyphMap: { x: 61974 } };',
  expo: `export const reloadAppAsync = async () => {};
    export const requireOptionalNativeModule = () => ({
      show: async (data, seen) => { if (phone.broken) throw new Error('no'); phone.shown.push(JSON.parse(data)); phone.ticks = phone.ticks.filter((t) => t.n > seen); },
      ...(phone.takesParts ? { merge: async (parts, from, to, seen) => {
        if (phone.broken) throw new Error('no');
        phone.sent.push(Object.keys(parts));
        if (from && from !== phone.version) return false;
        phone.version = to; Object.assign(phone.parts, parts); phone.shown.push(phone.read()); phone.ticks = phone.ticks.filter((t) => t.n > seen);
        return true;
      } } : {}),
      ticks: () => JSON.stringify(phone.ticks),
      takeTap: () => null,
    });`,
};
registerHooks({
  resolve(name, context, next) {
    if (name in STAND_INS) return { url: `data:text/javascript,${encodeURIComponent(STAND_INS[name])}`, shortCircuit: true };
    try { return next(name, context); } catch (error) {
      if (!name.startsWith('.')) throw error;
      try { return next(`${name}.ts`, context); } catch { return next(`${name}/index.ts`, context); }
    }
  },
});
const load = (path) => import(new URL(`../${path}`, import.meta.url));
const { addDays, dayToDate, getFormatDateStr } = await load('lib/days.ts');
const { dayProgress } = await load('lib/dayProgress.ts');
const { finishTask, reopenTask } = await load('lib/taskRules.ts');
const { updateWidgets, watchDayWidget } = await load('lib/dayWidget.ts');
const { widgetLists } = await load('lib/widgetLists.ts');
const { applyTicks } = await load('lib/widgetTicks.ts');
const { useAppStore } = await load('store/useAppStore.ts');

const failures = [];
const check = (label, got, expected) => {
  if (JSON.stringify(got) === JSON.stringify(expected)) return;
  failures.push(label);
  console.log(`  ✗ ${process.env.TZ}: ${label}\n      expected ${JSON.stringify(expected)}\n      got      ${JSON.stringify(got)}`);
};
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });

// ─── What counts ───
const T = getFormatDateStr();
const day = (n) => addDays(T, n);
const at = (n) => dayToDate(day(n)).getTime();
let ids = 0;
const habit = (more = {}) => ({ id: `h${ids++}`, title: 'h', color: '#fff', icon: 'x', history: [], restDays: [], skippedDays: [], createdAt: at(-30), targetCount: 1, unit: '', scheduleType: 'days', frequency: [], timeBlock: 'anytime', status: 'active', ...more });
const task = (more = {}) => ({ id: `t${ids++}`, text: 't', notes: '', completed: false, createdAt: at(-30), deadlineDate: '', deadlineTime: '', hasReminder: false, priority: 'Medium', color: '#fff', subTasks: [], hasProgress: false, progress: 0, recurType: 'none', ...more });
const count = ({ habits = [], tasks = [], projects = [] }, on = T) => { const { done, total } = dayProgress({ habits, tasks, projects }, on); return [done, total]; };

check('nothing at all', count({}), [0, 0]);
check('habits: done, rested, skipped, half done and open', count({ habits: [habit({ history: [T] }), habit({ restDays: [T] }), habit({ skippedDays: [T] }), habit({ targetCount: 2, history: [T] }), habit()] }), [3, 5]);
check('a habit ticked more than asked is still one', count({ habits: [habit({ history: [T, T, T] })] }), [1, 1]);
const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const name = (n) => weekday[dayToDate(day(n)).getDay()];
check('only habits that are due', count({ habits: [habit({ frequency: [name(0)] }), habit({ frequency: [name(1)] }), habit({ status: 'archived' }), habit({ status: 'retired' }), habit({ createdAt: at(1) }), habit({ scheduleType: 'interval', intervalDays: 3, startDate: day(-3) }), habit({ scheduleType: 'interval', intervalDays: 3, startDate: day(-2) })] }), [0, 2]);
check('open tasks: in Today by hand, due, late and started; not the Inbox, later ones or one taken out',
  count({ tasks: [task({ inToday: true }), task({ deadlineDate: T }), task({ deadlineDate: day(-2) }), task({ startDate: T }), task(), task({ deadlineDate: day(1) }), task({ startDate: day(1) }), task({ deadlineDate: T, todayOut: T })] }), [0, 4]);
check('put away or in an archived folder', count({ tasks: ['archived', 'trash', 'resting'].map((status) => task({ inToday: true, status })).concat(task({ inToday: true, projectId: 'p' }), task({ inToday: true, projectId: 'q' })), projects: [{ id: 'p', status: 'archived' }, { id: 'q' }] }), [0, 1]);
const now = Date.now();
const ticked = finishTask(task({ inToday: true }), now).task;
check('finished today, from Today or the Inbox', count({ tasks: [ticked, finishTask(task(), now).task, task({ inToday: true })] }), [2, 3]);
check('swept away the same day it still counts, in the trash it does not', count({ tasks: [{ ...ticked, status: 'archived' }, { ...ticked, status: 'trash' }] }), [1, 1]);
check('finished yesterday is over', count({ tasks: [finishTask(task({ inToday: true }), at(-1)).task] }), [0, 0]);
check('un-ticked it is open again', count({ tasks: [reopenTask(ticked)] }), [0, 1]);
const daily = finishTask(task({ recurType: 'daily', startDate: T, deadlineDate: T }), now).task;
check('a repeating task counts on the day it was ticked and is open on its next', [0, 1].map((n) => count({ tasks: [daily] }, day(n))), [[1, 1], [0, 1]]);
check('put back in Today it is one open task, not two', count({ tasks: [{ ...daily, inToday: true }] }), [0, 1]);
check('days ahead: what is due then, and what was left open', [0, 1, 2].map((n) => count({ habits: [habit({ history: [T] })], tasks: [task({ inToday: true }), task({ deadlineDate: day(1) }), task({ status: 'resting', nextWakeDate: day(2), deadlineDate: day(2) })] }, day(n))), [[1, 2], [0, 3], [0, 4]]);

// ─── What each widget lists ───
const lists = (state, on = T) => widgetLists({ habits: [], tasks: [], projects: [], intents: [], challenges: [], intentsRolledOn: T, ...state }, on);
const intent = (more = {}) => ({ id: `i${ids++}`, date: T, label: 'i', completed: false, pushCount: 0, createdAt: at(-1), ...more });

check('tasks: how late, which hour, which day, how many steps, one word each', lists({ tasks: [
  task({ id: 'late', deadlineDate: day(-2) }), task({ id: 'hour', deadlineDate: T, deadlineTime: '18:30' }), task({ id: 'plain', deadlineDate: T }),
  task({ id: 'ahead', deadlineDate: day(2), inToday: true }), task({ id: 'far', deadlineDate: day(20), inToday: true }),
  task({ id: 'steps', inToday: true, progress: 50, subTasks: [{ id: 'a', completed: true }, { id: 'b', completed: false }] }),
] }).tasks.sort(([a], [b]) => (a < b ? -1 : 1)), [
  ['ahead', 0, name(2), 0, 0, 0], ['far', 0, '', 0, 0, 0], ['hour', 0, '18:30', 1, 0, 0], ['late', 0, '2d late', 1, 0, 0], ['plain', 0, '', 0, 0, 0], ['steps', 0, '1/2 steps', 0, 0.5, 0],
]);
check('tasks: as they were dragged, then the finished ones, the latest first', lists({ tasks: [
  finishTask(task({ id: 'first' }), now - 2).task, task({ id: 'b', inToday: true, todayRank: 1 }), finishTask(task({ id: 'then', recurType: 'daily', startDate: T, deadlineDate: T }), now - 1).task, task({ id: 'a', inToday: true, todayRank: 0 }),
] }).tasks.map(([id, done, , , , stays]) => [id, done, stays]), [['a', 0, 0], ['b', 0, 0], ['then', 1, 1], ['first', 1, 0]]);
const run = [-3, -2, -1].map(day);
check('habits: by time of day, with count, rest, skip and streak', lists({ habits: [
  habit({ id: 'any', history: run }), habit({ id: 'night', timeBlock: 'evening', history: [...run, T] }), habit({ id: 'glass', timeBlock: 'morning', targetCount: 3, history: [T, T] }),
  habit({ id: 'rest', restDays: [T], history: run }), habit({ id: 'skip', skippedDays: [T], history: run }),
] }).habits, [['glass', 2, 0, 0], ['night', 1, 0, 4], ['any', 0, 0, 3], ['rest', 0, 1, 3], ['skip', 0, 2, 3]]);
check('a streak is over the day after a miss', [0, 1].map((n) => lists({ habits: [habit({ history: run })] }, day(n)).habits[0][3]), [3, 0]);
const plan = [intent({ id: 'done', completed: true }), intent({ id: 'open' }), intent({ id: 'next', date: day(1) })];
check('plan: open ones first', lists({ intents: plan }).plan, [['open', 0], ['done', 1]]);
check('tomorrow already has what the app will bring to it', lists({ intents: plan }, day(1)).plan, [['next', 0], [`open_r${day(1)}`, 0]]);
check('a plan the app has not brought to today yet', lists({ intents: [intent({ id: 'y', date: day(-1) })], intentsRolledOn: day(-1) }).plan, [[`y_r${T}`, 0]]);

// ─── A tick on a widget ───
const tick = (kind, id, more = {}) => ({ n: ++phone.lastTick, kind, id, day: T, at: Date.now(), on: true, count: 0, ...more });
const state = () => useAppStore.getState();
const begin = (part) => useAppStore.setState({ habits: [], tasks: [], projects: [], intents: [], challenges: [], intentsRolledOn: T, tasksCompletedCount: 0, ...part });
/** Whatever is done once must be the same when the app does it again. */
const twice = (label, ticks, look, expected) => { applyTicks(ticks); check(label, look(), expected); applyTicks(ticks); check(`${label}, again`, look(), expected); };

begin({ tasks: [task({ id: 'a', inToday: true })], intents: [intent({ id: 'i', sourceType: 'task', sourceId: 'a' })] });
const when = at(0);
twice('a task, at the moment it was ticked, with its intent', [tick('task', 'a', { at: when })], () => [state().tasks[0].completed, state().tasks[0].completedAt === when, state().tasksCompletedCount, state().intents[0].completed], [true, true, 1, true]);
twice('and taken back', [tick('task', 'a', { on: false })], () => [state().tasks[0].completed, state().tasksCompletedCount], [false, 0]);
twice('ticked, taken back and ticked', [tick('task', 'a'), tick('task', 'a', { on: false }), tick('task', 'a')], () => [state().tasks[0].completed, state().tasksCompletedCount], [true, 1]);
begin({ tasks: [task({ id: 'r', recurType: 'daily', startDate: T, deadlineDate: T })] });
twice('a repeating task moves on by one date, not two', [tick('task', 'r')], () => state().tasks[0].deadlineDate, day(1));
begin({ tasks: [task({ id: 'late', inToday: true })] });
applyTicks([tick('task', 'late', { at: at(-1), day: day(-1) })]);
check('ticked last night, saved this morning: it was done last night', getFormatDateStr(new Date(state().tasks[0].completedAt)), day(-1));
begin({ habits: [habit({ id: 'g', targetCount: 3 })], intents: [intent({ id: 'i', sourceType: 'habit', sourceId: 'g' })] });
twice('one glass of three', [tick('habit', 'g', { count: 1 })], () => [state().habits[0].history, state().intents[0].completed], [[T], false]);
twice('the other two', [tick('habit', 'g', { count: 2 }), tick('habit', 'g', { count: 3 })], () => [state().habits[0].history.length, state().intents[0].completed], [3, true]);
twice('all taken back, like a tap on its circle', [tick('habit', 'g', { on: false })], () => state().habits[0].history, []);
begin({ habits: [habit({ id: 's', restDays: [T] })] });
twice('a resting habit done after all', [tick('habit', 's', { count: 1 })], () => [state().habits[0].history, state().habits[0].restDays], [[T], []]);
begin({ intents: [intent({ id: 'p' }), intent({ id: 'q' })] });
twice('an intent', [tick('plan', 'p')], () => state().intents.map((i) => i.completed), [true, false]);
twice('moved to tomorrow by one day', [tick('later', 'q')], () => [state().intents[1].date, state().intents[1].pushCount], [day(1), 1]);
begin({ intents: [intent({ id: 'y', date: day(-1) })], intentsRolledOn: day(-1) });
twice('one the app had not brought to today yet', [tick('plan', `y_r${T}`)], () => state().intents.map((i) => [i.date, i.completed]), [[day(-1), false], [T, true]]);
applyTicks(['task', 'habit', 'plan', 'later'].map((kind) => tick(kind, 'gone')));
check('something deleted since is left alone', state().intents.length, 2);

// ─── The phone is told ───
const store = () => useAppStore.getState();
const last = () => phone.shown.at(-1);
/** Counted the way the ring counts them (Day.kt). */
const today = () => {
  const { habits, tasks } = last().days[getFormatDateStr()];
  return [habits.filter(([id, n, pause]) => pause || n >= last().habits[id][3]).length + tasks.filter(([, done]) => done).length, habits.length + tasks.length];
};
useAppStore.setState({ habits: [habit(), habit()], tasks: [task({ id: 'a', inToday: true })], projects: [] });
const stop = watchDayWidget();
check('at the start', [today(), Object.keys(last().days).length, last().words.of, last().words.spoken], [[0, 3], 14, 'of {total}', '{done} of {total} done today']);
store().tickHabit(store().habits[0].id, T, true);
store().completeTask('a');
await wait(400);
check('ticks close together arrive as one', [today(), phone.shown.length], [[2, 3], 2]);
store().reopenTask('a');
phone.listeners.forEach((fn) => fn('background'));
check('on leaving it does not wait', [today(), phone.shown.length], [[1, 3], 3]);
phone.appState = 'background';
store().completeTask('a');
check('a change that arrives after leaving is shown at once', [today(), phone.shown.length], [[2, 3], 4]);
store().reopenTask('a');
phone.appState = 'active';
phone.listeners.forEach((fn) => fn('active'));
store().setTasks([...store().tasks]);
await wait(400);
check('nothing new, nothing sent', phone.shown.length, 5);
const before = last().ground;
store().setThemeMode(store().themeMode === 'light' ? 'blue' : 'light');
await wait(400);
check('the theme goes with it', [before === last().ground, /^#[0-9A-F]{6}$/i.test(last().ground)], [false, true]);
check('names go along, and stay off when asked', [last().tasks.a, last().habits[store().habits[0].id]], [['t', '#fff'], ['h', '#fff', 61974, 1]]);
store().setWidgetNames(false);
await wait(400);
check('without names', [last().tasks.a, last().habits[store().habits[0].id]], [[null, '#fff'], [null, '#fff', 61974, 1]]);
store().setWidgetNames(true);
await wait(400);
phone.appState = 'background';
phone.ticks = [tick('task', 'a'), tick('habit', store().habits[1].id, { count: 1 })];
await updateWidgets();
check('ticks that waited are done, shown and gone', [store().tasks[0].completed, today(), phone.ticks.length], [true, [3, 3], 0]);
phone.ticks = [tick('task', 'a', { on: false }), tick('habit', store().habits[1].id, { on: false }), tick('task', 'gone')];
phone.listeners.forEach((fn) => fn('active'));
await wait(0);
check('also when the app comes back', [today(), phone.ticks.length], [[1, 3], 0]);
phone.appState = 'active';
phone.broken = true;
const { warn } = console;
console.warn = () => {};
store().completeTask('a');
await wait(400);
console.warn = warn;
phone.broken = false;
phone.listeners.forEach((fn) => fn('active'));
check('what could not be shown is sent again', today(), [2, 3]);
if (phone.takesParts) {
  const all = ['look', 'plan', 'tasks', 'habits'];
  const sends = async (change) => { phone.sent = []; change(); await wait(400); return phone.sent; };
  check('a ticked habit sends the habits alone', await sends(() => store().tickHabit(store().habits[1].id, T)), [['habits']]);
  check('a task its list alone', await sends(() => store().setTasks([...store().tasks, task({ id: 'new', inToday: true })])), [['tasks']]);
  check('the theme only how it looks', await sends(() => store().setThemeMode('dark')), [['look']]);
  phone.version = 'something else';
  check('refused, all of it follows', await sends(() => store().setThemeMode('light')), [['look'], all]);
  check('and the phone has the change', last().ground !== undefined && Object.keys(last().days).length, 14);
  // Two weeks of a full day: what is the same every day is written once.
  store().setTasks(Array.from({ length: 40 }, (_, i) => task({ id: `long-id-of-a-task-${i}`, text: `The title of task ${i}`, inToday: true })));
  await wait(400);
  const bytes = phone.parts.tasks.length;
  check('forty open tasks for two weeks take less than twice their own text', bytes < 2 * JSON.stringify(last().tasks).length || bytes, true);
  // As it was, for the last check.
  useAppStore.setState({ tasks: [task({ id: 'a', inToday: true })] });
  store().toggleHabitAction(store().habits[1].id, 'pending', T);
  await wait(400);
  store().completeTask('a');
  await wait(400);
}
stop();
store().reopenTask('a');
await wait(400);
check('stopped means stopped', [today(), phone.listeners.size], [[2, 3], 0]);

process.exit(failures.length ? 1 : 0);
