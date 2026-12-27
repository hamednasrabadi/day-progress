/**
 * Checks for Challenges and what came with them: the unlock bar going back, a clean
 * history, where notifications lead, the user's own colours. Runs the real store too,
 * with its native modules replaced by small stand-ins. Runs itself in three time zones.
 *
 * Run: node scripts/verify-challenges.mjs   (Node with native TS imports)
 * Exits 0 on PASS, 1 on FAIL.
 */
import { spawnSync } from 'node:child_process';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const ZONES = ['Asia/Tehran', 'America/Los_Angeles', 'Pacific/Auckland'];
if (!process.env.VERIFY_CHALLENGES_ZONE) {
  const failed = ZONES.filter((zone) =>
    spawnSync(process.execPath, ['--no-warnings', fileURLToPath(import.meta.url)], { stdio: 'inherit', env: { ...process.env, TZ: zone, VERIFY_CHALLENGES_ZONE: zone } }).status !== 0);
  console.log(failed.length ? `FAIL — challenges rules (${failed.join(', ')})` : `PASS — challenges rules in ${ZONES.join(', ')}.`);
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
const { addDays, dayToDate, getFormatDateStr } = await load('lib/days.ts');
const { addToLedger, logProgress, tidyLedger } = await load('lib/challengeLog.ts');
const { challengeTimeline } = await load('lib/challengeTimeline.ts');
const { bringBack, canComeBack, putBack, settleChallenge } = await load('lib/challengeState.ts');
const { notificationTarget } = await load('lib/notificationRoutes.ts');
const { hexToHsv, hsvToHex, parseHex, tintOver } = await load('lib/color.ts');
const { sanitizeStateSlice } = await load('lib/sanitize.ts');
const { AVATAR_COLOR } = await load('lib/palette.ts');
const { calculateGlobalStrength } = await load('lib/habitScore.ts');
const actions = await load('lib/taskActions.ts');
const { useAppStore } = await load('store/useAppStore.ts');

const failures = [];
const check = (label, got, expected) => {
  if (JSON.stringify(got) === JSON.stringify(expected)) return;
  failures.push(label);
  console.log(`  ✗ ${process.env.TZ}: ${label}\n      expected ${JSON.stringify(expected)}\n      got      ${JSON.stringify(got)}`);
};
const light = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [dark, bright] = [light(a), light(b)].sort((x, y) => x - y); return (bright + 0.05) / (dark + 0.05); };
const TODAY = getFormatDateStr();
const day = (n) => addDays(TODAY, n);
const store = () => useAppStore.getState();

// ─── The unlock bar goes back ───
const task = (id, extra = {}) => ({
  id, text: id, notes: '', completed: false, createdAt: 1, deadlineDate: '', deadlineTime: '', hasReminder: false,
  priority: 'Medium', color: '#10B981', subTasks: [], hasProgress: false, progress: 0, recurType: 'none', ...extra,
});
const reset = (...tasks) => useAppStore.setState({
  tasks, tasksCompletedCount: 0, intents: [{ id: 'i', date: TODAY, label: '', completed: false, sourceType: 'task', sourceId: 'p', pushCount: 0, createdAt: 1 }],
  promiseStats: { madeTotal: 1, keptTotal: 0, brokenTotal: 0, monthKey: TODAY.slice(0, 7), monthlyMade: 1, monthlyKept: 0, monthlyBroken: 0 },
});
const bar = () => [store().tasksCompletedCount, store().promiseStats.keptTotal, store().promiseStats.monthlyKept];
const promise = () => task('p', { promised: true, deadlineDate: day(1) });
reset(promise(), task('q'));
store().completeTask('p'); store().completeTask('q');
check('two done, one promise kept', bar(), [2, 1, 1]);
store().reopenTask('q');
check('a task undone', bar(), [1, 1, 1]);
store().reopenTask('p');
check('a promise undone, and open again', [bar(), store().tasks[0].promiseKeptAt], [[0, 0, 0], undefined]);
store().completeTask('p');
check('kept again, counted once', bar(), [1, 1, 1]);
store().toggleIntent('i');
check('undone through its intent: the same', bar(), [0, 0, 0]);
store().completeTask('p');
actions.saveTask('p', { ...store().tasks[0], promised: false });
check('the promise taken back in the editor', bar(), [1, 0, 0]);
store().reopenTask('p');
check('and not taken off twice', bar(), [0, 0, 0]);
reset(promise());
store().completeTask('p');
useAppStore.setState({ tasks: store().tasks.map((t) => ({ ...t, promiseKeptAt: dayToDate(day(-70)).getTime() })), promiseStats: { ...store().promiseStats, monthlyKept: 0 } });
store().reopenTask('p');
check('one kept in an earlier month leaves this month alone', bar(), [0, 0, 0]);
reset(promise()); store().completeTask('p'); actions.sweepDone(); actions.deleteArchivedDone();
check('clearing away finished tasks takes nothing off', bar(), [1, 1, 1]);
const habit = { id: 'h', title: 'h', status: 'active', color: '#10B981', icon: 'sun', unit: '', timeBlock: 'morning', createdAt: dayToDate(day(-20)).getTime(),
  targetCount: 1, scheduleType: 'days', frequency: [], history: Array.from({ length: 20 }, (_, i) => day(-20 + i)), restDays: [], skippedDays: [] };
check('strength drops with the days alone', calculateGlobalStrength([habit], day(5)) < calculateGlobalStrength([habit], TODAY), true);

// ─── A clean history ───
const T = dayToDate(TODAY).getTime();
const entry = (delta, seconds, source = 'manual') => ({ id: `${delta}@${seconds}`, ts: T + seconds * 1000, delta, source });
const history = (...list) => list.reduce((ledger, e) => addToLedger(ledger, e), []).map((e) => e.delta);
check('+1 then -1 within a minute', history(entry(1, 0), entry(-1, 20)), []);
check('-1 then +1', history(entry(-1, 0), entry(1, 60)), []);
check('after a minute both stay', history(entry(1, 0), entry(-1, 61)), [1, -1]);
check('only the slip goes', history(entry(1, 0), entry(1, 5), entry(1, 10), entry(-1, 15)), [1, 1]);
check('a different amount is a change of its own', history(entry(5, 0), entry(-1, 5)), [5, -1]);
check('+5 taken back', history(entry(1, 0), entry(5, 2, 'bulk'), entry(-5, 9, 'bulk')), [1]);
check('back and forth', history(entry(1, 0), entry(-1, 1), entry(1, 2), entry(-1, 3), entry(1, 4)), [1]);
check('an old, noisy history reads clean', tidyLedger([entry(1, 300), entry(-1, 310), entry(1, 0), entry(2, 100)]).map((e) => e.delta), [1, 2]);
check('no history at all', tidyLedger(undefined), []);
const challenge = (extra = {}) => ({ id: 'c', title: 'c', current: 3, target: 10, unit: '', deadState: 'active', ledger: [], logDates: [day(-1)], ...extra });
const run = (c, ...list) => { const r = list.reduce(logProgress, c); return [r.current, r.ledger.length, r.logDates]; };
check('progress marks the day', run(challenge(), entry(1, 0)), [4, 1, [day(-1), TODAY]]);
check('a slip leaves no trace', run(challenge(), entry(1, 0), entry(-1, 9)), [3, 0, [day(-1)]]);
check('unless the day had real progress', run(challenge(), entry(1, 0), entry(1, 200), entry(-1, 210)), [4, 1, [day(-1), TODAY]]);
check('a correction alone is not a day of work', run(challenge(), entry(-1, 0)), [2, 1, [day(-1)]]);
check('nothing applied, nothing written', run(challenge(), entry(0, 0)), [3, 0, [day(-1)]]);

// ─── The days of a challenge ───
const noon = (n) => dayToDate(day(n)).getTime();
const log = (n, delta = 1) => ({ id: `d${n}_${delta}`, ts: noon(n), delta, source: 'habit' });
const wrote = (n) => ({ id: `n${n}`, text: 'x', createdAt: noon(n) + 60000 });
const shape = (rows) => rows.map((r) => r.kind === 'run' ? [r.from, r.to, r.days.length, r.delta] : [r.day, r.delta, r.notes.length]);
check('quiet days fold, the latest three and those with words do not',
  shape(challengeTimeline([0, -1, -2, -3, -4, -5, -6, -7, -8].map((n) => log(n)), [wrote(-6)])),
  [[day(0), 1, 0], [day(-1), 1, 0], [day(-2), 1, 0], [day(-5), day(-3), 3, 3], [day(-6), 1, 1], [day(-7), 1, 0], [day(-8), 1, 0]]);
check('one day, everything in it', shape(challengeTimeline([log(-1), { ...log(-1, 3), ts: noon(-1) + 7200000 }], [wrote(-1)])), [[day(-1), 4, 1]]);
check('a note alone is a day, and nothing is nothing', [shape(challengeTimeline(undefined, [wrote(0)])), challengeTimeline(undefined, undefined)], [[[day(0), 0, 1]], []]);

// ─── Out of the graveyard ───
const NOW = noon(0);
const dead = challenge({ deadState: 'dead', deadlineTs: noon(-3) });
const buried = challenge({ deadState: 'buried', deadlineTs: noon(-9), buriedAt: noon(-5) });
const back = bringBack(buried, noon(14), NOW);
const state = (c) => [c.deadState, c.deadlineTs, c.buriedAt, c.current, !!c.resurrectedBefore];
check('a buried one comes back with a new deadline and its count', state(back), ['active', noon(14), undefined, 3, true]);
check('and stays: its old deadline does not end it again', settleChallenge(back, NOW) === back, true);
check('one that failed comes back the same way', state(bringBack(dead, noon(7), NOW)), ['active', noon(7), undefined, 3, true]);
const twice = settleChallenge(back, noon(20));
check('once only, from either place', [twice.deadState, canComeBack(twice), canComeBack({ ...twice, deadState: 'buried' }), bringBack(twice, noon(40), NOW) === twice], ['dead', false, false, true]);
check('nothing else comes back', ['active', 'achieved', 'trash'].map((deadState) => canComeBack(challenge({ deadState }))), [false, false, false]);
check('undo of the graveyard', state(putBack({ ...dead, deadState: 'buried', buriedAt: NOW }, dead)), state(dead));
check('undo of the trash keeps what was written since', (({ deadState, deletedAt, current }) => [deadState, deletedAt, current])(putBack({ ...buried, deadState: 'trash', deletedAt: NOW, current: 4 }, buried)), ['buried', undefined, 4]);

// ─── Where a notification leads ───
check('each to its place', ['habit_reminder_h1', 'habit_streak_warn_20261224', 'habit_pact_deadline_20261224', 'task_179_180_ab', 'ch-expiry-9', 'capsule-unlock-n1', 'diary_day_2026-12-24_ab12', 'dw_end_1', 'dw_hour_1_2'].map(notificationTarget),
  ['/habits', '/habits', '/habits', '/todo', '/challenges', '/notes', '/notes', 'deep-work', 'deep-work']);
const U1 = '3f2c1b2a-1111-4222-8333-444455556666';
check('what is given to me in a circle opens Tasks', [`shared_${U1}_2027-01-02_eve_x1`, `given_${U1}_1798400000000`, 'given_many_1798400000000'].map(notificationTarget), ['/todo', '/todo', '/todo']);
check('an unknown one only opens the app', [notificationTarget('0f8c-uuid'), notificationTarget(undefined)], [null, null]);

// ─── Colours ───
check('there and back', ['#FF453A', '#0A84FF', '#AC8E68', '#000000', '#FFFFFF', '#6E7B95'].map((c) => hsvToHex(hexToHsv(c))), ['#FF453A', '#0A84FF', '#AC8E68', '#000000', '#FFFFFF', '#6E7B95']);
check('a tint over a background', [tintOver('#000000', '#FF8000', 0.5), tintOver('#121214', '#A855F7', 0)], ['#804000', '#121214']);
check('typed', ['0af', ' #12ab9F ', '12ab9', 'red', ''].map(parseHex), ['#00AAFF', '#12AB9F', null, null, null]);
store().addCustomColor('#12AB9F'); store().addCustomColor('#12AB9F'); store().addCustomColor('#00AAFF'); store().removeCustomColor('#12AB9F');
check('kept once, and removed', store().customColors, ['#00AAFF']);
check('broken ones from a file', [sanitizeStateSlice({ customColors: ['#00AAFF', 5, 'red'] }).customColors, sanitizeStateSlice({ customColors: 'x' }).customColors], [['#00AAFF'], []]);

// ─── The profile ───
store().setProfile({ name: '  Sara  ' });
check('a name without the spaces around it, with its time', [store().profile.name, typeof store().profile.updatedAt], ['Sara', 'number']);
const named = store().profile;
store().setProfile({ name: 'Sara' });
check('the same name again changes nothing', store().profile === named, true);
store().setProfile({ color: '#427C80' });
check('a color leaves the name', [store().profile.name, store().profile.color], ['Sara', '#427C80']);
store().setProfile({ name: ' ' });
check('an empty name takes it away', ['name' in store().profile, store().profile.color], [false, '#427C80']);
check('broken ones from a file', [{ name: 5, color: 'red' }, { name: '🌧️'.repeat(60) }, 'x'].map((profile) => sanitizeStateSlice({ profile }).profile).map((p) => p && [...(p.name ?? '')].length), [0, 40, undefined]);
check('the avatar carries a white letter', contrast(AVATAR_COLOR, '#FFFFFF') >= 4.5, true);

// ─── Signing in: what people type and paste ───
const { cleanEmail, codeDigits, codeIn, looksLikeEmail } = await load('lib/emailCode.ts');
check('an address without what autofill and copying leave in it', cleanEmail(' \u2066Sara.K+dawn@Gmail.com\u2069 '), 'sara.k+dawn@gmail.com');
check('addresses', ['a@b.co', 'a@mail.b.co', 'a@b', 'a@b.', '@b.co', 'a b.co', 'a@@b.co', 'a@b..co', ''].map(looksLikeEmail), [true, true, false, false, false, false, false, false, false]);
check('a code while it is typed', ['۱۲۳', '١٢٣٤٥٦', '12 34-567', 'x'].map(codeDigits), ['123', '123456', '123456', '']);
check('a code in a copied text', ['123456', 'کد ورود: ۱۲۳۴۵۶.', '123 456 is your code', 'In 2026: 654321', '1234567', '12345', ''].map(codeIn), ['123456', '123456', '123456', '654321', null, null, null]);

process.exit(failures.length ? 1 : 0);
