/**
 * Checks for saving the store (store/useAppStore.ts): what is written is exactly the store as JSON,
 * also after a long mix of changes, a change that changes nothing writes and tells nothing, and
 * what was written is read back.
 *
 * Run: node scripts/verify-store.mjs   (Node with native TS imports)
 * Exits 0 on PASS, 1 on FAIL.
 */
import { registerHooks } from 'node:module';
import { isDeepStrictEqual } from 'node:util';

const disk = globalThis.disk = { data: new Map(), writes: 0 };
const STAND_INS = {
  'react-native-mmkv': 'export const createMMKV = () => ({ getAllKeys: () => [...disk.data.keys()], getString: (k) => disk.data.get(k), set: (k, v) => { disk.writes++; disk.data.set(k, v); }, remove: (k) => disk.data.delete(k), trim() {} });',
  'react-native': 'export const Platform = { OS: "android" }; export const I18nManager = { isRTL: false }; export const AppState = { currentState: "active", addEventListener: () => ({ remove() {} }) };',
  '@expo/vector-icons': 'export const Feather = {};',
  expo: 'export const reloadAppAsync = async () => {}; export const requireOptionalNativeModule = () => null;',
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
const { flushStore, useAppStore } = await import('../store/useAppStore.ts');
const { addDays, getFormatDateStr } = await import('../lib/days.ts');
const store = useAppStore.getState;
const KEY = 'titan-app-storage-v28';

const failures = [];
const check = (label, got, expected) => {
  if (isDeepStrictEqual(got, expected)) return;
  failures.push(label);
  console.log(`  ✗ ${label}\n      expected ${JSON.stringify(expected)}\n      got      ${JSON.stringify(got)}`);
};
const written = () => { flushStore(); return disk.data.get(KEY); };
const whole = () => JSON.stringify({ state: store(), version: useAppStore.persist.getOptions().version });

// ─── What is written ───
const T = getFormatDateStr();
let n = 0;
const habit = () => ({ id: `h${n++}`, title: 'آب "۳" لیوان\n🌧️', color: '#fff', icon: 'x', history: [], restDays: [], skippedDays: [], createdAt: 1e12, targetCount: 1 + (n % 3), unit: '', scheduleType: 'days', frequency: [], timeBlock: 'anytime', status: 'active' });
const task = () => ({ id: `t${n++}`, text: 't', notes: '', completed: false, createdAt: 1e12, deadlineDate: '', deadlineTime: '', hasReminder: false, priority: 'Medium', color: '#fff', subTasks: [], hasProgress: false, progress: 0, recurType: 'none', projectId: undefined });
const note = () => ({ id: `n${n++}`, content: 'line\n\u2028\\', color: '#fff', createdAt: 1e12, isPinned: false, isLocked: false, order: 0, status: 'active' });
let seed = 7;
const random = (max) => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return (seed >> 8) % max; };
const pick = (list) => list[random(list.length)];
const CHANGES = [
  () => store().addOrUpdateHabit(habit()), () => store().setTasks([...store().tasks, task()]), () => store().addOrUpdateNote(note()),
  () => store().habits.length && store().toggleHabitAction(pick(store().habits).id, pick(['done', 'pending', 'rest', 'skipped']), addDays(T, -random(3))),
  () => store().habits.length && store().tickHabit(pick(store().habits).id, T, true),
  () => store().tasks.length && (store().completeTask(pick(store().tasks).id) || store().reopenTask(pick(store().tasks).id)),
  () => store().notes.length && store().updateNoteContent(pick(store().notes).id, `w${n++}`), () => store().notes.length && store().deleteNote(pick(store().notes).id),
  () => store().addIntent({ id: `i${n++}`, date: T, label: 'x', completed: false, pushCount: 0, createdAt: 1 }), () => store().intents.length && store().toggleIntent(pick(store().intents).id),
  () => store().setThemeMode(pick(['light', 'dark', 'blue'])), () => store().logDayRating(addDays(T, -random(5)), pick(['strong', 'ok', 'rough'])),
  () => store().setPact(random(2) ? { level: n++, habits: [], deadline: T, startedAt: T } : undefined), () => store().markWhisperSeen(`w${random(6)}`),
  () => useAppStore.setState({ profile: random(2) ? { name: 'x', updatedAt: n++ } : undefined }),
];
let wrong = 0;
for (let i = 0; i < 1500; i++) {
  pick(CHANGES)();
  if (random(3) === 0 && written() !== whole()) wrong++;
}
check('after every change the text is the whole store', wrong, 0);
check('and at the end', written(), whole());

// ─── Nothing changed ───
store().setInstallDate('2026-01-01'); store().setLastKnownDate('2027-01-01'); store().notePeakStrength(50); store().markDotSeen('X');
flushStore();
disk.writes = 0;
let heard = 0;
const stop = useAppStore.subscribe(() => { heard++; });
store().setInstallDate('2026-02-02'); store().setLastKnownDate('2026-12-01'); store().notePeakStrength(40); store().markDotSeen('X'); store().dismissCurrentWhisper();
store().autoCheckIntentsForChallenge('none', T); store().advanceLinkedChallengesForHabit('none', T); store().syncPromiseMonth(); store().syncPromiseMonth();
flushStore();
check('a change that changes nothing: nobody is told', heard, 1); // the month of the promises is new once
disk.writes = 0;
store().syncPromiseMonth(); store().setThemeMode(store().themeMode); flushStore();
check('and nothing is written', disk.writes, 0);
stop();

// ─── And back ───
const before = JSON.parse(whole()).state;
await useAppStore.persist.rehydrate();
check('read back as it was', JSON.parse(JSON.stringify(store())), before);

if (failures.length) { console.log(`FAIL — store: ${failures.length} problem(s)`); process.exit(1); }
console.log('PASS — store: 1,500 random changes written as they are, nothing written for nothing.');
