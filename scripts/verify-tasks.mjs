/**
 * Checks for Tasks and Deep Work: the timer, alerts, lateness, repeating tasks,
 * promises. Runs the real store too, with its native modules replaced by small
 * stand-ins. Runs itself in three time zones.
 *
 * Run: node scripts/verify-tasks.mjs   (Node with native TS imports)
 * Exits 0 on PASS, 1 on FAIL.
 */
import { spawnSync } from 'node:child_process';
import { createRequire, registerHooks } from 'node:module';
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
  '@expo/vector-icons/Feather': 'export default {};',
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

// ─── Pause and more time ───
const at = (minutes) => START + minutes * MIN;
const paused = deepWork.pauseSession(timed(60), at(20));
check('a pause stops the clock', [face(paused, 20), face(paused, 500)], ['40:00', '40:00']);
check('and its alerts', alerts(paused, 21), []);
const resumed = deepWork.resumeSession(paused, at(50));
check('after half an hour of pause', [face(resumed, 50), face(resumed, 60), alerts(resumed, 50)], ['40:00', '30:00', [90]]);
const twice = deepWork.resumeSession(deepWork.pauseSession(resumed, at(60)), at(65));
check('a second pause adds up', [deepWork.elapsedMs(twice, at(70)) / MIN, alerts(twice, 70)], [35, [95]]);
const lateNight = local(TODAY, '23:50');
const overnight = deepWork.resumeSession(deepWork.pauseSession({ ...timed(30), startedAt: lateNight }, lateNight + 5 * MIN), lateNight + 70 * MIN);
check('a pause across midnight', deepWork.clockFace(overnight, lateNight + 75 * MIN), '20:00');
check('ended while paused: the pause is not focus', deepWork.elapsedMs(deepWork.endSession(paused, at(300)), at(300)) / MIN, 20);
check('open: the hours count focus, not pauses', alerts(deepWork.resumeSession(deepWork.pauseSession(open(), at(30)), at(45)), 45)[0], 75);
check('pausing twice, or after the end, changes nothing', [deepWork.pauseSession(paused, at(30)).pausedAt, deepWork.pauseSession(timed(10), at(11)).pausedAt], [at(20), undefined]);
check('+10 while running', [face(deepWork.extendSession(timed(25), 10, at(5)), 5), alerts(deepWork.extendSession(timed(25), 10, at(5)), 5)], ['30:00', [35]]);
check('+10 while paused', face(deepWork.extendSession(paused, 10, at(30)), 30), '50:00');
const ran = deepWork.endSession(timed(25), at(25));
const more = deepWork.extendSession(ran, 10, at(28));
check('+10 on the finish screen: ten from now', [face(more, 28), alerts(more, 28), deepWork.elapsedMs(more, at(38)) / MIN], ['10:00', [38], 35]);
check('+10 after ending early', face(deepWork.extendSession(deepWork.endSession(timed(60), at(30)), 10, at(31)), 31), '10:00');
check('an open session just goes on', face(deepWork.extendSession(deepWork.endSession(open(), at(30)), 10, at(40)), 45), '35:00');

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
  buildFeed({ tasks, projects, promiseStats: noPromises, now: local(day(n)), expandedId: null, expandedProjectId: null, openDoneId: null, scheduledOpen: false, ...open });
const shown = (feed) => feed.rows.map((r) => r.type === 'task' ? r.task.id : r.type);
const mixed = [task('late', { deadlineDate: day(-2) }), task('hand', { inToday: true }), task('plain'), task('later', { startDate: day(4) }), task('done', { completed: true })].map((t) => ({ ...t, lastTouchedAt: local(TODAY) }));
check('the list', shown(feedOf(mixed)), ['today_header', 'late', 'hand', 'inbox_header', 'plain', 'scheduled_header', 'inbox_comp_header', 'done']);
check('what can still go into Today', feedOf(mixed).candidates.map((t) => t.id), ['plain', 'later']);

// ─── Tasks given to me in a circle stand among my own ───
{
  const give = (id, dueOn, more = {}) => ({ id, circleId: 'c', circleTitle: 'Team', projectId: 'p', projectName: 'Launch', color: '#0EA5E9', task: { id, body: id, assigneeId: 'me', at: 1, doneAt: null, doneBy: null, turnedAt: 0, dueOn, ...more } });
  const kinds = (feed) => feed.rows.map((r) => (r.type === 'shared_task' ? `shared:${r.item.id}${r.overdue ? '!' : ''}` : r.type === 'task' ? r.task.id : r.type));
  const feed = feedOf(mixed, { shared: [give('due', TODAY), give('late', day(-3)), give('soon', day(5)), give('none', null)] });
  check('due or late: in Today after my own; the rest in the Inbox after my own', kinds(feed), ['today_header', 'late', 'hand', 'shared:due', 'shared:late!', 'inbox_header', 'plain', 'shared:soon', 'shared:none', 'scheduled_header', 'inbox_comp_header', 'done']);
  const header = (f) => f.rows.find((r) => r.type === 'today_header');
  check('Today counts all of them, the order button only my own', [header(feed).count, header(feed).ownCount], [4, 2]);
  check('the Inbox counts them too', feed.rows.find((r) => r.type === 'inbox_header').count, 3);
  check('with nothing of my own, they still make a list', kinds(feedOf([], { shared: [give('due', TODAY), give('soon', day(5))] })), ['today_header', 'shared:due', 'inbox_header', 'shared:soon']);
  check('none due: Today says so, they wait in the Inbox', kinds(feedOf([], { shared: [give('soon', day(5))] })), ['today_header', 'today_empty', 'shared:soon']);
  check('without any, the list is as before', kinds(feedOf(mixed, { shared: [] })), kinds(feedOf(mixed)));
  check('what is given to me cannot be put into Today from the picker', feed.candidates.some((t) => t.id === 'due'), false);
}

// ─── Rows that say the same stay the same object, so the list leaves them alone ───
{
  const { rowKeeper } = await load('lib/rowKeeper.ts');
  const keep = rowKeeper();
  const home = { id: 'P', name: 'Home', color: '#fff', createdAt: 1, lastTouchedAt: local(TODAY) };
  const list = [...mixed, task('c1', { projectId: 'P', chainId: 'k', chainPos: 0 }), task('c2', { projectId: 'P', chainId: 'k', chainPos: 1 })];
  const rows = (tasks, more) => keep(feedOf(tasks, { projects: [home], expandedProjectId: 'P', ...more }).rows);
  const first = rows(list);
  check('built again from the same tasks: the same list', rows(list) === first, true);
  const renamed = rows(list.map((t) => (t.id === 'plain' ? { ...t, text: 'new' } : t)));
  check('one task changed: one row changed', renamed.filter((r, i) => r !== first[i]).map((r) => r.id), ['plain']);
  const turned = rows(list.map((t) => (t.id === 'c1' ? { ...t, completed: true } : t)));
  check('a chain moves on: the next one hears of it', [turned.find((r) => r.id === 'p_P_c2').chain.waitsFor, turned.find((r) => r.id === 'late') === first.find((r) => r.id === 'late')], [undefined, true]);
  check('and says what a new list says', turned, feedOf(list.map((t) => (t.id === 'c1' ? { ...t, completed: true } : t)), { projects: [home], expandedProjectId: 'P' }).rows);
}
check('old tasks without the new fields', shown(feedOf([task('a')], { n: 0 })).includes('a'), true);

const actions = await load('lib/taskActions.ts');
useAppStore.setState({ tasks: [task('s', { subTasks: [{ id: 'x', text: 'x', completed: true }], progress: 100 })] });
actions.addStep('s', 'y');
check('a new step', [store().tasks[0].subTasks.map((x) => [x.text, x.completed]), store().tasks[0].progress], [[['x', true], ['y', false]], 50]);

// ─── Order and chains ───
const names = (list) => list.map((t) => t.id).join('');
const abc = ['a', 'b', 'c', 'd'].map((id, i) => task(id, { createdAt: 10 - i, lastTouchedAt: local(TODAY) }));
useAppStore.setState({ tasks: abc, projects: [] });
check('before the first drag, by urgency', names(rules.orderTasks([...abc, task('x', { deadlineDate: day(-1) })], 'rank', at9)), 'xabcd');
actions.placeTasks(['d', 'a', 'c', 'b'], 'rank');
check('dragged', names(rules.orderTasks(store().tasks, 'rank', at9)), 'dacb');
check('a new one goes to the end, however urgent', names(rules.orderTasks([...store().tasks, task('x', { deadlineDate: day(-1) })], 'rank', at9)), 'dacbx');
check('Today has an order of its own', names(rules.orderTasks(store().tasks, 'todayRank', at9)), 'abcd');
actions.unplaceTasks(['a', 'b', 'c', 'd'], 'rank');
check('and back to urgency', names(rules.orderTasks(store().tasks, 'rank', at9)), 'abcd');
actions.saveChain(['c', 'a', 'd'], 'ch');
const places = () => ['a', 'b', 'c', 'd'].map((id) => { const p = rules.chainPlaces(store().tasks).get(id); return p ? `${p.pos}/${p.total}${p.waitsFor ? `<${p.waitsFor}` : ''}` : '-'; }).join(' ');
check('a chain', places(), '2/3<c - 1/3 3/3<c');
check('kept together, in its order', names(rules.orderTasks(store().tasks, 'rank', at9)), 'cadb');
actions.placeTasks(['d', 'b', 'a', 'c'], 'rank');
check('in a dragged list too, where its first one stands', names(rules.orderTasks(store().tasks, 'rank', at9)), 'cadb');
actions.placeTasks(['b', 'd', 'a'], 'rank');
actions.changeTask('c', { rank: undefined });
check('one that was never dragged joins the others', names(rules.orderTasks(store().tasks, 'rank', at9)), 'bcad');
actions.saveChain(['a', 'd', 'c'], 'ch');
check('linked again in another order, the list follows', [names(rules.orderTasks(store().tasks, 'rank', at9)), names(rules.orderTasks(store().tasks, 'todayRank', at9))], ['badc', 'adcb']);
const drop = (ids, moved) => rules.settleOrder([...ids], store().tasks, moved).join('');
check('dropped lower, the chain comes along', drop('dcba', 'a'), 'badc');
check('dropped higher, too', drop('cbad', 'c'), 'adcb');
check('out of its turn, it goes back', drop('dacb', 'd'), 'adcb');
check('nothing stays between its links', drop('abdc', 'b'), 'adcb');
check('a separator does not move, and divides it', rules.settleOrder(['c', 'd', rules.SEPARATOR, 'b', 'a'], store().tasks, 'a'), ['d', 'c', rules.SEPARATOR, 'b', 'a']);
check('a finished link leaves the open ones in order', names(rules.sortTasks(store().tasks.map((t) => t.id === 'a' ? { ...t, completed: true } : t), at9)), 'bdca');
actions.unplaceTasks(['a', 'b', 'c', 'd'], 'rank');
actions.saveChain(['c', 'a', 'd'], 'ch');
store().completeTask('c');
check('the next one is free, numbers stay', places(), '2/3 - 1/3 3/3<a');
actions.archiveTask('c');
check('archived when done, it still counts', places(), '2/3 - 1/3 3/3<a');
actions.trashTask('a');
check('a deleted one leaves the chain', places().split(' ')[3], '2/2');
actions.saveChain(['d'], 'ch');
check('one task is no chain', [places(), store().tasks.some((t) => t.chainId)], ['- - - -', false]);

// How a chain of four shows: the one whose turn it is in full, those after it faint.
const four = (extra = {}) => [1, 2, 3, 4].map((n) => task(`${n}`, { chainId: 'q', chainPos: n - 1, lastTouchedAt: local(TODAY), deadlineDate: day(3), ...extra }));
const finish = (list, ...ids) => list.map((t) => ids.includes(t.id) ? rules.finishTask(t, local(TODAY)).task : t);
const looks = (list, open) => feedOf(list, open).rows.filter((r) => r.type === 'task').map((r) => `${r.id}${r.isFaint ? ' faint' : r.isExp ? ' open' : r.isSeed ? ' seed' : ''}`);
check('only the first open one shows in full', looks(four()), ['1', '2 faint', '3 faint', '4 faint']);
check('done, the next one shows in full', looks(finish(four(), '1')), ['2', '3 faint', '4 faint', '1']);
check('done out of turn, the first still leads', looks(finish(four(), '2')), ['1', '3 faint', '4 faint', '2']);
check('un-ticked, the next one waits again', looks(finish(four(), '1').map((t) => t.id === '1' ? rules.reopenTask(t) : t)), ['1', '2 faint', '3 faint', '4 faint']);
check('a tap opens a faint one', looks(four(), { expandedId: '3' }), ['1', '2 faint', '3 open', '4 faint']);
check('the last one is never faint', looks(finish(four(), '1', '2', '3')).slice(0, 1), ['4']);
check('the same in a folder', looks(four({ projectId: 'f' }), { projects: [{ id: 'f', name: 'F', color: '#fff', createdAt: at9, lastTouchedAt: at9 }], expandedProjectId: 'f' }), ['p_f_1', 'p_f_2 faint', 'p_f_3 faint', 'p_f_4 faint']);
const old = four({ lastTouchedAt: local(day(-40)), deadlineDate: '' });
check('an old chain asks once, for the one whose turn it is', looks(old), ['1 seed', '2 faint', '3 faint', '4 faint']);
check('its turn just came: not a seed', looks(finish(old, '1')), ['2', '3 faint', '4 faint', '1']);

// ─── Separators ───
const folder = { id: 'f', name: 'F', color: '#fff', createdAt: at9, lastTouchedAt: at9 };
useAppStore.setState({ projects: [folder], tasks: ['a', 'b', 'c'].map((id, i) => task(id, { projectId: 'f', createdAt: 10 - i, lastTouchedAt: at9 })) });
const inFolder = () => feedOf(store().tasks, { projects: store().projects, expandedProjectId: 'f' }).rows
  .filter((r) => r.folder && (r.type === 'task' || r.type === 'project_section')).map((r) => r.section ? `[${r.section.name} ${r.count}]` : r.task.id).join('');
check('a folder without separators', inFolder(), 'abc');
useAppStore.setState({ projects: [{ ...folder, sections: [{ id: 's1', name: 'Now' }, { id: 's2', name: 'Later' }] }] });
check('new ones are empty, at the end', inFolder(), 'abc[Now 0][Later 0]');
const line = (id) => rules.SEPARATOR + id;
actions.placeFolder('f', ['c', line('s2'), 'a', line('s1'), 'b']);
check('a dragged folder, separators too', inFolder(), 'c[Later 1]a[Now 1]b');
actions.addTask({ text: 'new', projectId: 'f', sectionId: 's2' });
check('a task added under one', inFolder().replace(/\d{6,}/, 'N'), 'c[Later 2]aN[Now 1]b');
actions.deleteTask(store().tasks.at(-1).id);
actions.deleteSection('f', 's2');
check('deleting one keeps its tasks', inFolder(), 'ca[Now 1]b');
const panel = feedOf(store().tasks, { projects: store().projects, expandedProjectId: 'f' }).rows;
check('the open folder is one panel, closed by its last row', panel.map((r) => r.folder ? (r.folder.isLast ? ']' : '-') : r.type).slice(-5), ['project_header', '-', '-', '-', ']']);
const before = store().tasks;
actions.placeFolder('f', ['c', line('s1'), 'b', 'a']);
actions.saveChain(['c', 'a']);
check('a chain across a separator: each part keeps its place', inFolder(), 'c[Now 2]ba');
useAppStore.setState({ tasks: before });
actions.saveTask('b', { ...store().tasks.find((t) => t.id === 'b'), projectId: undefined });
check('moved out of the folder, it forgets its place', [store().tasks[1].rank, store().tasks[1].sectionId], [undefined, undefined]);

// ─── A folder's finished tasks ───
const doneTask = (id) => task(id, { projectId: 'f', completed: true, completedAt: at9, lastTouchedAt: at9 });
const folderRows = (tasks, open = {}) => feedOf(tasks, { projects: [folder], expandedProjectId: 'f', ...open }).rows
  .filter((r) => r.type === 'project_header' || r.folder)
  .map((r) => r.type === 'project_header' ? `${r.done}/${r.total}` : r.type === 'project_comp_header' ? `(${r.count}${r.isOpen ? ' open' : ''})` : r.type === 'task' ? r.task.id : r.type).join(' ');
const three = [task('a', { projectId: 'f', lastTouchedAt: at9 }), doneTask('b'), doneTask('c')];
check('counted, behind one line', folderRows(three), '2/3 a (2)');
check('opened', folderRows(three, { openDoneId: 'f' }), '2/3 a (2 open) b c');
check('another folder being open changes nothing', folderRows(three, { openDoneId: 'g' }), '2/3 a (2)');
check('the line closes the panel', feedOf(three, { projects: [folder], expandedProjectId: 'f' }).rows.filter((r) => r.folder?.isLast).map((r) => r.type), ['project_comp_header']);
check('a closed folder counts too', folderRows(three, { expandedProjectId: null }), '2/3');
check('all done: archive it', folderRows(three.slice(1)), '2/2 project_arc_btn (2)');
check('one of 200 left is not all done', folderRows([three[0], ...Array.from({ length: 199 }, (_, i) => doneTask(`d${i}`))]), '199/200 a (199)');
check('nothing finished, no line', folderRows([three[0]]), '0/1 a');
check('empty', folderRows([]), '0/0 project_empty');

const { FOLDER_ICONS, folderIconName } = await load('lib/folderIcon.ts');
const glyphs = createRequire(import.meta.url)('@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Feather.json');
check('every folder icon is in the line icon font', [...FOLDER_ICONS, folderIconName()].filter((name) => !(name in glyphs)), []);
check('a line icon, or the plain folder: never an emoji', ['home', '🎓', undefined, 5].map(folderIconName), ['home', 'folder', 'folder', 'folder']);

// ─── Archived folders in the storage ───
const { archivedFolderRows } = await load('lib/taskStorage.ts');
const put = (id) => ({ ...folder, id, name: id, status: 'archived' });
const kept = (projectId, id, completed, extra = {}) => task(id, { projectId, completed, ...extra });
const storageRows = (projects, tasks, open = null) => archivedFolderRows(projects, tasks, open)
  .map((r) => r.type === 'label' ? `${r.isDone ? 'done' : 'pending'}(${r.count})` : r.type === 'folder' ? `${r.id} ${r.done}/${r.total}${r.isOpen ? ' open' : ''}` : `${r.isFirst ? '[' : ''}${r.task.id}${r.isLast ? ']' : ''}`).join(' ');
const stored = [kept('x', 'x1', true), kept('y', 'y1', false), kept('x', 'x2', true), kept('y', 'gone', true, { status: 'trash' }), kept('y', 'y2', true, { status: 'archived' })];
check('unfinished folders first, each kind under its line', storageRows([put('x'), put('y')], stored), 'pending(1) y 1/2 done(1) x 2/2');
check('one kind needs no line; an empty folder is not finished', storageRows([put('e'), put('y'), folder], stored), 'e 0/0 y 1/2');
check('an open one shows its tasks as one panel', storageRows([put('x'), put('y')], stored, 'x'), 'pending(1) y 1/2 done(1) x 2/2 open [x1 x2]');
check('none', storageRows([folder], stored), '');

// ─── Sweep ───
const finished = (id, n, extra = {}) => task(id, { completed: true, completedAt: local(day(n)), progress: 100, ...extra });
const status = () => store().tasks.map((t) => `${t.id}:${t.status ?? 'on'}`).join(' ');
const mess = () => useAppStore.setState({ tasksCompletedCount: 4, tasks: [finished('old', -1), finished('new', 0), finished('mine', -1, { projectId: 'f' }), task('open'), finished('gone', -3, { status: 'trash' })] });
mess();
const swept = actions.sweepDone();
check('swept to the archive, projects keep theirs', [status(), swept.length, store().tasksCompletedCount], ['old:archived new:archived mine:on open:on gone:trash', 2, 4]);
actions.undoSweep(swept);
check('and back', [status(), store().tasks[0].completed], ['old:on new:on mine:on open:on gone:trash', true]);
actions.autoSweep();
check('nothing by itself until it is turned on', status(), 'old:on new:on mine:on open:on gone:trash');
store().setAutoSweep(true);
actions.autoSweep();
check('nightly: only what was finished before today', [status(), store().lastSweepDay], ['old:archived new:on mine:on open:on gone:trash', TODAY]);
mess(); actions.autoSweep();
check('once a day', status(), 'old:on new:on mine:on open:on gone:trash');
useAppStore.setState({ lastSweepDay: day(-1) }); actions.autoSweep();
check('again the next day', status().startsWith('old:archived new:on'), true);
actions.deleteArchivedDone();
check('emptying the archive of finished tasks', status(), 'new:on mine:on open:on gone:trash');

const { sanitizeStateSlice } = await load('lib/sanitize.ts');
const repaired = sanitizeStateSlice({ tasks: [{ id: 'x' }, null], projects: [{ id: 'p', sections: 'no', icon: 5 }, { id: 'q', icon: 'home' }] });
check('broken data from a file', [repaired.tasks, repaired.projects], [[{ id: 'x', subTasks: [] }], [{ id: 'p', sections: [] }, { id: 'q', icon: 'home' }]]);

// ─── What a session is for ───
const { targetGroups } = await load('lib/deepWorkTargets.ts');
const many = Array.from({ length: 60 }, (_, i) => task(`n${i}`, { text: `Old ${i}`, createdAt: i }));
const targets = (query, extra = {}) => targetGroups({
  tasks: [...many, task('report', { text: 'نوشتن گزارش', inToday: true }), task('kelid', { text: 'کتاب‌خانه ۲' })],
  habits: [{ id: 'run', title: 'Run', status: 'active' }, { id: 'old', title: 'Old', status: 'archived' }],
  challenges: [{ id: 'books', title: 'Books', deadState: 'active', current: 1, target: 12 }, { id: 'dead', title: 'Dead', deadState: 'dead' }],
  sessions: [{ startedAt: 1, intent: 'habit', intentTargetId: 'run' }, { startedAt: 3, intent: 'task', intentTargetId: 'n3' }, { startedAt: 2, intent: 'task', intentTargetId: 'gone' }],
  today: TODAY, now: at9, query, ...extra,
}).map((g) => [g.key, g.items.length, g.items[0].id]);
check('today, then recent, then the rest, nothing twice', targets(''), [['today', 1, 'report'], ['recent', 2, 'n3'], ['tasks', 60, 'n59'], ['goals', 1, 'books']]);
check('the newest task can be found', targets('old 59'), [['tasks', 1, 'n59']]);
check('Arabic letters, half-space and digits don\'t matter', targets('كتاب خانه 2'), [['tasks', 1, 'kelid']]);
check('nothing found', targets('zzz'), []);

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
