/**
 * Checks for the Habits tab rules: days, the Pact, the day's intents. Runs the real
 * store too, with its native modules replaced by small stand-ins. Runs itself in
 * three time zones.
 *
 * Run: node scripts/verify-habits.mjs   (Node with native TS imports)
 * Exits 0 on PASS, 1 on FAIL.
 */
import { spawnSync } from 'node:child_process';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const ZONES = ['Asia/Tehran', 'America/Los_Angeles', 'Pacific/Auckland'];
if (!process.env.VERIFY_HABITS_ZONE) {
  const failed = ZONES.filter((zone) =>
    spawnSync(process.execPath, ['--no-warnings', fileURLToPath(import.meta.url)], { stdio: 'inherit', env: { ...process.env, TZ: zone, VERIFY_HABITS_ZONE: zone } }).status !== 0);
  console.log(failed.length ? `FAIL — habits rules (${failed.join(', ')})` : `PASS — habits rules in ${ZONES.join(', ')}.`);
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
const { addDays, dayToDate, diffInDays, getFormatDateStr, isEditableDay } = await load('lib/days.ts');
const { calculateStrengthScore, scoreDay } = await load('lib/habitScore.ts');
const { getPactQuestion, getPactStatus, pactDeadline, pactRequirement } = await load('lib/pactRules.ts');
const { canCarryIntent } = await load('lib/intentRules.ts');
const { sanitizeStateSlice } = await load('lib/sanitize.ts');
const { flushStore, storage, useAppStore } = await load('store/useAppStore.ts');

const failures = [];
const check = (label, got, expected) => {
  if (JSON.stringify(got) === JSON.stringify(expected)) return;
  failures.push(label);
  console.log(`  ✗ ${process.env.TZ}: ${label}\n      expected ${JSON.stringify(expected)}\n      got      ${JSON.stringify(got)}`);
};

const TODAY = getFormatDateStr();
const day = (n) => addDays(TODAY, n);
const habit = (id, { done = [], ...extra } = {}) => ({
  id, title: id, status: 'active', color: '#10B981', icon: 'sun', unit: '', timeBlock: 'morning', createdAt: dayToDate(day(-60)).getTime(),
  targetCount: 1, scheduleType: 'days', frequency: [], history: done.map(day), restDays: [], skippedDays: [], ...extra,
});
const intent = (id, n, extra = {}) => ({ id, date: day(n), label: id, completed: false, pushCount: 0, createdAt: 1, ...extra });
const store = () => useAppStore.getState();
const intents = () => store().intents;

// ─── Days ───
check('days round trip', [-400, -30, -1, 0, 1, 365].map((n) => diffInDays(TODAY, getFormatDateStr(dayToDate(day(n))))), [-400, -30, -1, 0, 1, 365]);
check('across a daylight-saving change', [addDays('2026-03-07', 2), addDays('2026-11-02', -2), diffInDays('2026-03-07', '2026-03-09')], ['2026-03-09', '2026-10-31', 2]);
check('what can be changed', [-4, -3, 0, 1].map((n) => isEditableDay(day(n), TODAY)), [false, true, true, false]);

// ─── Strength on days ahead ───
const flawless = habit('a', { done: Array.from({ length: 61 }, (_, i) => i - 60) });
check('a day ahead shows today\'s strength', [1, 3, 30, 365].map((n) => calculateStrengthScore(flawless, scoreDay(day(n), TODAY))), [100, 100, 100, 100]);
check('a past day keeps its own', scoreDay(day(-5), TODAY), day(-5));

// ─── The Pact ───
check('requirement by tier, daily', [1, 2, 3].map((t) => pactRequirement(habit('a'), t)), [4, 6, 7]);
check('requirement, 3 days a week', [1, 2, 3].map((t) => pactRequirement(habit('a', { frequency: ['Mon', 'Wed', 'Fri'] }), t)), [2, 3, 3]);
check('requirement, every 2 days', [1, 2, 3].map((t) => pactRequirement(habit('a', { scheduleType: 'interval', intervalDays: 2 }), t)), [2, 3, 4]);
check('deadline', [1, 2, 3].map((tier) => diffInDays(TODAY, pactDeadline([{ id: 'a', tier }], [habit('a')], TODAY))), [6, 8, 8]);
const pact = (extra = {}) => ({ level: 1, habits: [{ id: 'a', tier: 1 }], startedAt: day(-6), deadline: day(-1), ...extra });
const status = (done, extra) => { const s = getPactStatus(pact(extra), [habit('a', { done })], TODAY); return [s.habitProgress[0].completed, s.isExpired, s.allDone]; };
check('finished by the deadline', status([-4, -3, -2, -1]), [4, true, true]);
check('a completion after the deadline does not count', status([-4, -3, -2, 0]), [3, true, false]);
check('the deadline day itself counts', status([-3, -2, -1, 0], { deadline: TODAY }), [4, false, true]);
check('before the start does not count', status([-8, -7, -2, -1]), [2, true, false]);

// ─── "Did you do it?" after the deadline ───
const ask = (done, extra, ...habits) => {
  const q = getPactQuestion(pact(extra), habits.length ? habits : [habit('a', { done })], TODAY);
  return q && q.map(({ habit: h, days }) => [h.id, ...days.map((d) => diffInDays(TODAY, d))]);
};
const two = { habits: [{ id: 'a', tier: 1 }, { id: 'b', tier: 1 }] };
check('one day short, deadline day blank', ask([-4, -3, -2]), [['a', -1]]);
check('a tick after the deadline changes nothing', ask([-4, -3, -2, 0]), [['a', -1]]);
check('finished', ask([-4, -3, -2, -1]), null);
check('two days short, both blank before the deadline', ask([-4, -3]), [['a', -2, -1]]);
check('three days short, the last three blank', ask([-5]), [['a', -3, -2, -1]]);
check('two short, one of them long ago', ask([-3, -2]), null);
check('one short, the day before the deadline is blank', ask([-4, -3, -1]), [['a', -2]]);
check('one short, but the last three days were done', ask([-3, -2, -1]), null);
check('nothing done at all', ask([]), null);
check('still running', ask([-4, -3, -2], { deadline: TODAY }), null);
check('already answered no', ask([-4, -3, -2], { answeredDeadline: day(-1) }), null);
check('answered no to an earlier deadline', ask([-4, -3, -2], { answeredDeadline: day(-9) }), [['a', -1]]);
check('rest and skip are answers', [{ restDays: [day(-1)] }, { skippedDays: [day(-1)] }].map((x) => ask([], {}, habit('a', { done: [-4, -3, -2], ...x }))), [null, null]);
check('not while the habit is archived', ask([], {}, habit('a', { done: [-4, -3, -2], status: 'archived' })), null);
check('2 of 3 glasses still asks', ask([], {}, habit('a', { targetCount: 3, done: [-4, -4, -4, -3, -3, -3, -2, -2, -2, -1, -1] })), [['a', -1]]);
check('the last due day, not the last day', ask([], { startedAt: day(-8) }, habit('a', { scheduleType: 'interval', intervalDays: 2, startDate: day(-8), done: [-8] })), [['a', -2]]);
check('two habits, asked together', ask([], two, habit('a', { done: [-4, -3, -2] }), habit('b', { done: [-4, -3] })), [['a', -1], ['b', -2, -1]]);
check('only the unfinished one', ask([], two, habit('a', { done: [-4, -3, -2, -1] }), habit('b', { done: [-4, -3, -2] })), [['b', -1]]);
check('a day before the start is never asked', ask([], { startedAt: day(-2) }, habit('a', { done: [-2] })), null);
check('no question when another habit is far off', ask([], two, habit('a', { done: [-4, -3, -2] }), habit('b')), null);

// ─── Intents and their linked habit ───
const linked = { sourceType: 'habit', sourceId: 'water' };
const reset = (n = 0) => useAppStore.setState({ habits: [habit('water', { targetCount: 3 })], intents: [intent('i', n, linked)] });
reset();
for (const expected of [false, false, true]) {
  store().toggleHabitAction('water', 'done', TODAY);
  store().autoCheckIntentsForHabit('water', TODAY);
  check('three glasses finish the intent, not one', intents()[0].completed, expected);
}
reset(2);
store().toggleIntent('i');
check('an intent ahead can\'t be ticked, nor its habit', [intents()[0].completed, store().habits[0].history], [false, []]);
reset(-1);
store().toggleIntent('i');
check('yesterday can', [intents()[0].completed, store().habits[0].history.length], [true, 3]);

// ─── A past intent goes to today and stays on its day ───
const row = (i) => [i.id.startsWith('int_') ? 'copy' : i.id, diffInDays(TODAY, i.date), i.completed, i.pushCount, !!i.carriedToId];
const begin = (...list) => useAppStore.setState({ intents: list, habits: [], tasks: [{ id: 't', text: 't', completed: false, status: 'active' }] });
begin(intent('old', -5, { pushCount: 1 }));
store().carryIntentToToday('old');
check('copied, the original stays', intents().map(row), [['old', -5, false, 1, true], ['copy', 0, false, 2, false]]);
check('where it first came from', intents()[1].pushedFromDate, day(-5));
store().carryIntentToToday('old');
check('a second tap makes no second copy', intents().length, 2);
store().toggleIntent('old');
check('the original is closed', intents()[0].completed, false);
store().pushIntentToTomorrow(intents()[1].id);
check('the copy moves on to tomorrow', intents().map(row), [['old', -5, false, 1, true], ['copy', 1, false, 3, false]]);
store().deleteIntent(intents()[1].id);
store().carryIntentToToday('old');
check('without its copy it can go again', intents().map(row), [['old', -5, false, 1, true], ['copy', 0, false, 2, false]]);
const task = { sourceType: 'task', sourceId: 't' };
begin(intent('mon', -3, task), intent('tue', -2, task), intent('now', 0, task));
store().carryIntentToToday('mon'); store().carryIntentToToday('tue');
check('the same task is not listed twice', intents().map((i) => [i.id, i.carriedToId]), [['mon', 'now'], ['tue', 'now'], ['now', undefined]]);
useAppStore.setState({ tasks: [{ id: 't', text: 't', completed: false, recurType: 'none', subTasks: [], progress: 0 }] });
store().completeTask('t');
check('finishing it today leaves the past as it was', intents().map((i) => i.completed), [false, false, true]);
begin(intent('did', -1, { completed: true }), intent('today', 0), intent('next', 4));
for (const id of ['did', 'today', 'next', 'nobody']) store().carryIntentToToday(id);
check('nothing else can be carried', intents().length, 3);

// ─── A new day: what was left open comes to today by itself ───
const morning = (list, extra = {}) => useAppStore.setState({ intents: list, intentsRolledOn: undefined, habits: [], challenges: [], tasks: [{ id: 't', text: 't', completed: false, recurType: 'none', subTasks: [], progress: 0 }], ...extra });
const roll = () => { store().rollIntentsToToday(); return intents().map(row); };
morning([intent('older', -2), intent('did', -1, { completed: true }), intent('open', -1), intent('now', 0), intent('next', 1)]);
check('yesterday\'s open one, not the done or the older ones', roll(), [['older', -2, false, 0, false], ['did', -1, true, 0, false], ['open', -1, false, 0, true], ['now', 0, false, 0, false], ['next', 1, false, 0, false], ['copy', 0, false, 1, false]]);
check('once a day', [roll().length, store().intentsRolledOn], [6, TODAY]);
store().deleteIntent(intents().at(-1).id);
check('dropped today, it stays away', roll().length, 5);
useAppStore.setState({ intentsRolledOn: day(2) });
check('a clock set back does nothing', roll().length, 5);
morning([intent('last', -5), intent('planned', -3), intent('before', -6)], { intentsRolledOn: day(-5) });
check('after days away: everything since the last visit', roll().filter((r) => r[0] === 'copy').length, 2);
morning([intent('a', -1, task), intent('b', -1, { sourceType: 'task', sourceId: 'deleted' }), intent('c', -1, linked), intent('d', -1, { sourceType: 'challenge', sourceId: 'x' })], { habits: [habit('water', { status: 'archived' })], challenges: [{ id: 'x', deadState: 'dead' }] });
check('nothing whose source is gone', roll().filter((r) => r[0] === 'copy').length, 1);
morning([intent('a', -1, task), intent('b', 0, task)]);
roll();
check('already planned today: no second one', intents().map((i) => [i.id, i.carriedToId]), [['a', 'b'], ['b', undefined]]);

// ─── Done yesterday, only the tick was forgotten ───
morning([intent('old', -1)]); roll();
store().toggleIntent('old');
check('ticking the record takes the copy back', intents().map(row), [['old', -1, true, 0, false]]);
morning([intent('old', -1)]); roll();
store().toggleIntent(intents()[1].id); store().toggleIntent('old');
check('not once the copy is done', intents().map((i) => i.completed), [false, true]);
morning([intent('old', -1, linked)], { habits: [habit('water')] }); roll();
store().tickHabit('water', day(-1));
check('the same from the habit card', [intents().map(row), store().habits[0].history], [[['old', -1, true, 0, false]], [day(-1)]]);
morning([intent('old', -1, linked), intent('mine', 0, linked)], { habits: [habit('water')] }); roll();
store().tickHabit('water', day(-1));
check('one planned for today by hand is not taken away', intents().map((i) => [i.id, i.completed]), [['old', true], ['mine', false]]);

// ─── Yes to the Pact question ───
useAppStore.setState({ habits: [habit('a', { done: [-4, -3] })], intents: [], pact: pact() });
for (const { habit: h, days } of getPactQuestion(pact(), store().habits, TODAY)) for (const d of days) store().tickHabit(h.id, d, true);
check('keeps the Pact', getPactStatus(pact(), store().habits, TODAY).allDone, true);

// ─── Saving: many changes, one write, and nothing lost on the way out ───
const onDisk = () => JSON.parse(storage.getString('titan-app-storage-v28') ?? 'null')?.state.habits?.[0]?.history.length;
flushStore();
const written = onDisk();
store().toggleHabitAction('a', 'done', TODAY);
check('not yet written', onDisk(), written);
flushStore();
check('written when the app leaves the screen', onDisk(), written + 1);
store().toggleHabitAction('a', 'pending', TODAY);
await new Promise((done) => setTimeout(done, 250));
check('and by itself a moment later', onDisk(), written);

// ─── Remembered scores never go stale ───
const scored = habit('a', { done: [-3, -2, -1] });
const before = calculateStrengthScore(scored, TODAY);
check('a new object is scored anew', [calculateStrengthScore({ ...scored, history: [...scored.history, TODAY] }, TODAY) > before, calculateStrengthScore(scored, TODAY)], [true, before]);

// ─── Order ───
const ids = (list) => list.map((x) => x.id).join('');
useAppStore.setState({ habits: ['a', 'X', 'b', 'Y', 'c'].map((id) => habit(id, id < 'a' ? { status: 'archived' } : {})), intents: ['p', 'q', 'r'].map((id) => intent(id, id === 'q' ? 1 : 0)) });
store().reorderHabits(['c', 'a', 'b']);
check('habits trade places, the hidden ones between them stay', ids(store().habits), 'cXaYb');
store().reorderHabits(['b', 'gone', 'b', 'c']);
check('an unknown or repeated id is ignored', ids(store().habits), 'bXaYc');
store().addOrUpdateHabit({ ...store().habits[2], title: 'edited' });
store().addOrUpdateHabit(habit('n'));
check('editing keeps the place, a new one is last', ids(store().habits), 'bXaYcn');
store().reorderIntents(['r', 'p']);
check('intents of one day, the other day stays', ids(intents()), 'rqp');

// ─── A backup keeps all of it, and older data without the new fields still works ───
const saved = JSON.parse(JSON.stringify({ habits: store().habits, intents: [intent('old', -5, { carriedToId: 'new' }), intent('new', 0)] }));
useAppStore.setState(sanitizeStateSlice(saved));
check('order and the "moved" mark survive a backup', [ids(store().habits), canCarryIntent(intents()[0], intents(), TODAY)], ['bXaYcn', false]);

process.exit(failures.length ? 1 : 0);
