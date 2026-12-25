/**
 * Pure-function check for lib/habitScore.ts — the per-habit strength score and the
 * global average built from it. It needs nothing native, only its `./days` import resolved.
 *
 * Run: node scripts/verify-habit-score.mjs   (Node with native TS imports)
 * Exits 0 on PASS, 1 on FAIL.
 */
import { registerHooks } from 'node:module';

// The app's own imports have no extension; Node wants one.
registerHooks({ resolve: (name, context, next) => next(/^\.\/\w+$/.test(name) ? `${name}.ts` : name, context) });

const { calculateStrengthScore, calculateGlobalStrength, gainPerCompletion } =
  await import(new URL('../lib/habitScore.ts', import.meta.url));

const failures = [];
const check = (label, got, expected) => {
  const ok = Object.is(got, expected);
  console.log(`  ${ok ? '✓' : '✗'} ${label}${ok ? '' : ` — expected ${expected}, got ${got}`}`);
  if (!ok) failures.push(label);
};

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
// Day 0 is SUNDAY 2026-03-01, so offsets 0-6 are one scoring week.
const day = (n) => new Date(Date.UTC(2026, 2, 1 + n)).toISOString().slice(0, 10);
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const bornOn = (n) => new Date(2026, 2, 1 + n, 12).getTime(); // createdAt is read in local time

/** `on` picks the completed day offsets; only due days are kept. */
const habit = ({ born = 0, freq = [], every, done = [], skip = [], rest = [], target = 1, ...extra } = {}) => ({
  id: 'h', title: 'h', status: 'active', createdAt: bornOn(born), targetCount: target,
  scheduleType: every ? 'interval' : 'days', frequency: freq,
  intervalDays: every, startDate: every ? day(born) : undefined,
  history: done.flatMap(n => Array(target).fill(day(n))), skippedDays: skip.map(day), restDays: rest.map(day),
  ...extra,
});
const dueOffsets = (freq, from, to) => range(from, to).filter(n => freq.includes(DAYS[n % 7]));
const MWF = ['Mon', 'Wed', 'Fri'];
/** First day-count at which a flawless habit reads 100. */
const daysTo100 = (freq) => {
  const h = habit({ freq, done: freq.length ? dueOffsets(freq, 0, 200) : range(0, 200) });
  return range(0, 200).find(n => calculateStrengthScore(h, day(n)) === 100) + 1;
};

console.log('gain per completion:');
[7, 6, 5, 4, 3, 2, 1].forEach((n, i) =>
  check(`${n}x a week`, gainPerCompletion(habit({ freq: DAYS.slice(0, n) })), [5, 6, 7, 9, 12, 12, 12][i]));
check('empty frequency = daily', gainPerCompletion(habit()), 5);
check('duplicate day names count once', gainPerCompletion(habit({ freq: ['Mon', 'Mon', 'Wed', 'Fri', 'Sat'] })), 9);
check('every day (interval 1)', gainPerCompletion(habit({ every: 1 })), 5);
check('every 2 days', gainPerCompletion(habit({ every: 2 })), 10);
check('every 3 days', gainPerCompletion(habit({ every: 3 })), 12);
check('every 30 days stays capped', gainPerCompletion(habit({ every: 30 })), 12);

console.log('climb to 100 without a miss:');
check('daily: 20 days, unchanged', daysTo100([]), 20);
check('3x a week: under 3 weeks', daysTo100(MWF), 20);
check('once a week: 9 completions', daysTo100(['Sun']), 57);

console.log('misses and skips (from 100, one week):');
const at100 = (o) => habit({ born: 0, scoreBaseline: { date: day(6), value: 100 }, ...o });
const wk = (o) => calculateStrengthScore(at100(o), day(14)); // day 14 itself is pending
const except = (...out) => range(7, 13).filter(n => !out.includes(n));
check('one miss is free', wk({ done: except(13) }), 100);
check('one skip is free', wk({ done: except(13), skip: [13] }), 100);
check('two misses cost 6', wk({ done: except(12, 13) }), 94);
check('two skips cost 6', wk({ done: except(12, 13), skip: [12, 13] }), 94);
check('skip then miss: one shared allowance', wk({ done: except(12, 13), skip: [12] }), 94);
check('miss then skip: same', wk({ done: except(12, 13), skip: [13] }), 94);
check('three skips cost 12', wk({ done: except(11, 12, 13), skip: [11, 12, 13] }), 88);
check('a whole missed week costs 36', wk({ done: [] }), 64);
check('allowance never stacks across weeks',
  calculateStrengthScore(at100({ done: range(7, 18) }), day(21)), 94); // clean week, then 2 misses
check('a skip on an off-day costs nothing and uses nothing',
  calculateStrengthScore(at100({ freq: MWF, done: [8], skip: [9, 10] }), day(12)), 100);
check('pending today is never judged', calculateStrengthScore(at100({ done: range(7, 9) }), day(10)), 100);
check('today skipped with the allowance spent costs 6 at once',
  calculateStrengthScore(at100({ done: [7], skip: [8, 9] }), day(9)), 94);
check('a skipped day beats a stray completion',
  calculateStrengthScore(habit({ done: [0], skip: [0] }), day(0)), 0);

console.log('comeback, limits, rest, pause, freeze:');
check('comeback stays 1.5x: daily',
  calculateStrengthScore(habit({ scoreBaseline: { date: day(6), value: 50 }, done: [10] }), day(10)), 46); // 50 -6 -6 +7.5
check('comeback stays 1.5x: 3x a week',
  calculateStrengthScore(habit({ freq: MWF, scoreBaseline: { date: day(6), value: 50 }, done: [15] }), day(15)), 56); // 50 -12 +18
check('never below 0', calculateStrengthScore(habit(), day(40)), 0);
check('partial target is a miss, not a completion',
  calculateStrengthScore(habit({ target: 3, history: [day(0), day(0)] }), day(1)), 0);
check('rest days keep their own ladder (0 -2 -4 -6)',
  calculateStrengthScore(at100({ rest: [7, 8, 9, 10] }), day(10)), 88);
check('paused days change nothing',
  calculateStrengthScore(at100({ pausedRanges: [{ from: day(7), to: day(60) }] }), day(60)), 100);
check('retired score is frozen',
  calculateStrengthScore(at100({ status: 'retired', retiredAt: day(6) }), day(90)), 100);
check('before creation = 0', calculateStrengthScore(habit({ born: 5, done: [5] }), day(3)), 0);

console.log('global average:');
const TODAY = 60;
const g = (...hs) => calculateGlobalStrength(hs, day(TODAY));
const mature = habit({ done: range(0, TODAY) }); // 100
const fresh = (age, o) => habit({ born: TODAY - age, ...o });
const trophy = (value) => habit({ status: 'retired', retiredAt: day(20), scoreBaseline: { date: day(20), value } });
check('no habits', g(), 0);
check('one mature habit', g(mature), 100);
check('created today changes nothing', g(mature, fresh(0)), 100);
check('created today, only habit: score still shows', g(fresh(0, { done: [TODAY] })), 5);
check('2 days old and never done barely shows', g(mature, fresh(2)), 88);
check('14 days ignored counts in full', g(mature, fresh(14)), 50);
const sunday = TODAY - (TODAY % 7);
check('once-a-week, 2 chances so far: light pull, not half',
  calculateGlobalStrength([habit({ done: range(0, sunday) }),
    habit({ born: sunday - 14, freq: ['Sun'], done: [sunday - 14, sunday - 7] })], day(sunday)), 81);
check('once-a-week ignored for 6 weeks counts in full',
  calculateGlobalStrength([habit({ done: range(0, sunday) }), habit({ born: sunday - 42, freq: ['Sun'] })], day(sunday)), 50);
check('paused days do not age a habit',
  g(mature, fresh(40, { pausedRanges: [{ from: day(TODAY - 40), to: day(TODAY) }] })), 100);
check('a schedule edit does not make a mature habit new again',
  g(mature, habit({ freq: ['Sun'], scoreBaseline: { date: day(TODAY - 1), value: 40 } })), 70);
check('weak retired habit is ignored', g(mature, trophy(60)), 100);
check('strong retired habit lifts', g(fresh(30), trophy(100)), 50);
check('each trophy is judged on its own: 100 lifts, 45 would now lower',
  g(habit({ scoreBaseline: { date: day(TODAY), value: 40 } }), trophy(45), trophy(100)), 70);
check('weak retired habit cannot lower a first-day score', g(fresh(0, { done: [TODAY] }), trophy(2)), 5);
check('only trophies left', g(trophy(80)), 80);
check('archived is ignored', g(mature, habit({ status: 'archived', pausedRanges: [{ from: day(3) }] })), 100);
check('vanished is ignored', g(mature, { ...trophy(10), vanished: true }), 100);
check('habits created later are absent from past chart points',
  calculateGlobalStrength([mature, habit({ born: 50 })], day(40)), 100);
check('corrupt createdAt neither throws nor counts', g(mature, { ...habit(), createdAt: undefined }), 100);
check('impossible weekday name never comes due', g(mature, habit({ freq: ['Xyz'] })), 100);

// Whatever the mix, adding a retired habit must never lower the total.
let seed = 7;
const rnd = (n) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
let lowered = 0;
for (let i = 0; i < 500; i++) {
  const hs = Array.from({ length: rnd(4) }, () => fresh(rnd(50), { done: range(0, TODAY).filter(() => rnd(3)) }))
    .concat(Array.from({ length: rnd(4) }, () => trophy(rnd(101))));
  if (g(...hs, trophy(rnd(101))) < g(...hs)) lowered++;
}
check('500 random mixes: an extra trophy never lowers the total', lowered, 0);

if (failures.length) {
  console.error(`\nFAIL — ${failures.length} check(s): ${failures.join('; ')}`);
  process.exit(1);
}
console.log('\nPASS — strength score and global average hold.');
