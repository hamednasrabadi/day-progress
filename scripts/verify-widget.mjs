/**
 * Checks for the home screen widget: what counts toward a day (lib/dayProgress.ts) and that
 * the phone is told after every change (lib/dayWidget.ts). Runs the real code and store
 * against a stand-in phone, in three time zones.
 *
 * Run: node scripts/verify-widget.mjs   (Node with native TS imports)
 * Exits 0 on PASS, 1 on FAIL.
 */
import { spawnSync } from 'node:child_process';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const ZONES = ['Asia/Tehran', 'America/Los_Angeles', 'Pacific/Auckland'];
if (!process.env.VERIFY_WIDGET_ZONE) {
  const failed = ZONES.filter((zone) =>
    spawnSync(process.execPath, ['--no-warnings', fileURLToPath(import.meta.url)], { stdio: 'inherit', env: { ...process.env, TZ: zone, VERIFY_WIDGET_ZONE: zone } }).status !== 0);
  console.log(failed.length ? `FAIL — widget (${failed.join(', ')})` : `PASS — widget in ${ZONES.join(', ')}.`);
  process.exit(failed.length ? 1 : 0);
}

const phone = globalThis.phone = { shown: [], appState: 'active', listeners: new Set(), broken: false };
const STAND_INS = {
  'react-native-mmkv': 'export const createMMKV = () => { const m = new Map(); return { getAllKeys: () => [...m.keys()], getString: (k) => m.get(k), set: (k, v) => m.set(k, v), remove: (k) => m.delete(k), trim() {} }; };',
  'react-native': `export const Platform = { OS: "android" }; export const I18nManager = { isRTL: false };
    export const AppState = { get currentState() { return phone.appState; }, addEventListener: (_, fn) => { phone.listeners.add(fn); return { remove: () => phone.listeners.delete(fn) }; } };`,
  '@expo/vector-icons': 'export const Feather = {};',
  expo: `export const reloadAppAsync = async () => {};
    export const requireOptionalNativeModule = () => ({ show: async (data) => { if (phone.broken) throw new Error('no'); phone.shown.push(JSON.parse(data)); } });`,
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
const { watchDayWidget } = await load('lib/dayWidget.ts');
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

// ─── The phone is told ───
const store = () => useAppStore.getState();
const last = () => phone.shown.at(-1);
const today = () => last().days[getFormatDateStr()];
useAppStore.setState({ habits: [habit(), habit()], tasks: [task({ id: 'a', inToday: true })], projects: [] });
const stop = watchDayWidget();
check('at the start', [today(), Object.keys(last().days).length, last().of, last().spoken], [[0, 3], 14, 'of {total}', '{done} of {total} done today']);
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
phone.broken = true;
const { warn } = console;
console.warn = () => {};
store().completeTask('a');
await wait(400);
console.warn = warn;
phone.broken = false;
phone.listeners.forEach((fn) => fn('active'));
check('what could not be shown is sent again', today(), [2, 3]);
stop();
store().reopenTask('a');
await wait(400);
check('stopped means stopped', [today(), phone.listeners.size], [[2, 3], 0]);

process.exit(failures.length ? 1 : 0);
