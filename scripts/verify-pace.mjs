/**
 * Checks for the pace rule (lib/challengePace.ts) and the drafts (lib/challengeDrafts.ts):
 * a challenge is behind only on a straight line to its deadline, never in its first day or
 * without a deadline; drafts come from the last seven days only, start with that work on the
 * bar, never offer one that is already running, and use round numbers.
 *
 * Run: node scripts/verify-pace.mjs   (Node with native TS imports)
 * Exits 0 on PASS, 1 on FAIL.
 */
import { registerHooks } from 'node:module';

// The app's own imports have no extension; Node wants one.
registerHooks({ resolve: (name, context, next) => next(/^\.\/\w+$/.test(name) ? `${name}.ts` : name, context) });

const { paceBehind, paceMark } = await import(new URL('../lib/challengePace.ts', import.meta.url));
const { makeDrafts, roundUp, draftPresetId } = await import(new URL('../lib/challengeDrafts.ts', import.meta.url));

let bad = 0;
const check = (ok, what) => { if (!ok) { bad++; console.log('  ✗ ' + what); } };
const DAY = 86_400_000;
const now = Date.UTC(2026, 11, 28, 12);
const mk = (o) => ({ id: 'c', title: 't', icon: 'target', color: '#000', current: 0, target: 100, unit: 'u', createdAt: now - 10 * DAY, deadlineTs: now + 10 * DAY, deadState: 'active', ...o });

// Half way through its time, it should be at 50.
check(paceBehind(mk({ current: 50 }), now) === 0, 'on the line is not behind');
check(Math.round(paceBehind(mk({ current: 30 }), now)) === 20, 'twenty behind at 30 of 100 half way');
check(Math.abs(paceMark(mk({ current: 30 }), now) - 0.5) < 1e-9, 'the mark sits at half the bar');
check(paceMark(mk({ current: 60 }), now) === null, 'ahead has no mark');
check(paceBehind(mk({ current: 0, createdAt: now - DAY / 2 }), now) === 0, 'a challenge under a day old says nothing');
check(paceBehind(mk({ current: 0, deadlineTs: undefined }), now) === 0, 'no deadline, no pace');
check(paceBehind(mk({ current: 0, deadState: 'dead' }), now) === 0, 'a dead one has no pace');
check(paceBehind(mk({ current: 0, deadlineTs: now - DAY }), now) <= 100, 'past the deadline it asks for at most the target');
check(paceBehind(mk({ current: 49.7 }), now) === 0, 'a hair behind a large target is not behind');
check(paceBehind(mk({ target: 10, current: 4, createdAt: now - 6 * DAY, deadlineTs: now + 4 * DAY }), now) > 0.5, 'a small target shows a unit behind');

// Drafts.
const sess = (h, ago) => ({ id: 's' + ago + h, startedAt: now - ago * DAY, endedAt: now - ago * DAY, durationMs: h * 3_600_000, intent: 'free' });
const task = (ago) => ({ id: 't' + ago + Math.random(), completed: true, completedAt: now - ago * DAY });
const habit = (title, days) => {
  const history = [];
  for (let i = 0; i < days; i++) history.push(new Date(now - i * DAY).toISOString().slice(0, 10));
  return { id: title, title, history, restDays: [], skippedDays: [], createdAt: now - 40 * DAY, targetCount: 1, unit: '', scheduleType: 'days', frequency: ['0', '1', '2', '3', '4', '5', '6'] };
};
const today = new Date(now).toISOString().slice(0, 10);
const base = { sessions: [], tasks: [], habits: [], challenges: [], today, now };
check(makeDrafts(base).length === 0, 'nothing done, nothing offered');
const f = makeDrafts({ ...base, sessions: [sess(3, 1), sess(3.5, 3), sess(9, 12)] }).find(d => d.kind === 'focus');
check(f && f.current === 6.5 && f.target === 20 && f.days === 14, 'deep work: the last week only, target a round three times, bar already at 6.5 (' + JSON.stringify(f) + ')');
check(!makeDrafts({ ...base, sessions: [sess(0.5, 1)] }).some(d => d.kind === 'focus'), 'under an hour is not a draft');
const tk = makeDrafts({ ...base, tasks: [task(1), task(2), task(3), task(4), task(20)] }).find(d => d.kind === 'tasks');
check(tk && tk.current === 4 && tk.target === 15, 'tasks: four in the week, an old one does not count (' + JSON.stringify(tk) + ')');
const ch = makeDrafts({ ...base, habits: [habit('walk', 8), habit('read', 3)] }).find(d => d.kind === 'chain');
check(ch && ch.habit === 'walk' && ch.current === 8 && ch.target === 14 && ch.days === 6, 'chain: the longest streak, next step up (' + JSON.stringify(ch) + ')');
check(!makeDrafts({ ...base, habits: [habit('walk', 2)] }).some(d => d.kind === 'chain'), 'a streak under three is not a draft');
const running = [{ ...mk({}), presetId: draftPresetId('focus') }];
check(!makeDrafts({ ...base, sessions: [sess(3, 1)], challenges: running }).some(d => d.kind === 'focus'), 'a running draft is not offered again');
check(makeDrafts({ ...base, sessions: [sess(3, 1)], challenges: [{ ...running[0], deadState: 'achieved' }] }).some(d => d.kind === 'focus'), 'a finished one can be offered again');
check([1, 7, 10].every(n => roundUp(n) === n) && roundUp(11) === 15 && roundUp(48) === 50 && roundUp(51) === 60, 'round numbers');
for (const d of makeDrafts({ ...base, sessions: [sess(2, 1)], tasks: [task(1), task(1), task(1)], habits: [habit('walk', 9)] })) {
  check(d.current < d.target && d.days >= 1 && Number.isFinite(d.target), 'every draft starts short of its target: ' + d.kind);
}

if (bad) { console.log('FAIL — pace and drafts: ' + bad + ' problem(s).'); process.exit(1); }
console.log('PASS — pace and drafts: behind only on the line, never in the first day, drafts from the last week, none twice.');
