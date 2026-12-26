/**
 * Checks for the cloud sync (lib/sync): the real engine on several phones against a stand-in
 * cloud that follows the rules of supabase/migrations. Ends with random edits, going offline
 * and crashes, after which every phone has to hold the same data.
 *
 * Run: node scripts/verify-sync.mjs   (Node with native TS imports)
 * Exits 0 on PASS, 1 on FAIL.
 */
import { registerHooks } from 'node:module';
import { isDeepStrictEqual } from 'node:util';

// The app's own imports have no extension; Node wants one.
registerHooks({
  resolve(name, context, next) {
    try { return next(name, context); } catch (error) { if (!name.startsWith('.')) throw error; return next(`${name}.ts`, context); }
  },
});
const { createSync, RefusedRow } = await import('../lib/sync/engine.ts');
const { TABLES, fingerprint, fromRow, toRow } = await import('../lib/sync/tables.ts');

const failures = [];
const same = (label, got, want) => {
  if (isDeepStrictEqual(got, want)) return;
  failures.push(label);
  console.log(`  ✗ ${label}\n      got  ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`);
};
const ok = (label, value) => same(label, !!value, true);

let clock = 1_800_000_000_000;
const tick = (ms = 1000) => (clock += ms);

function makeCloud() {
  const tables = Object.fromEntries(TABLES.map((t) => [t.name, new Map()]));
  let seq = 0;
  const cloud = {
    tables, online: true, bad: null, onPush: null, pushes: 0,
    remote: {
      async pull(table, after, limit) {
        if (!cloud.online) throw new Error('Network request failed');
        await null;
        return structuredClone([...tables[table].values()].filter((r) => r.seq > after).sort((a, b) => a.seq - b.seq).slice(0, limit));
      },
      async push(table, owner, rows) {
        if (!cloud.online) throw new Error('Network request failed');
        await null;
        if (rows.some((r) => cloud.bad?.(table, r))) throw new RefusedRow('no');
        cloud.pushes += rows.length;
        const taken = [];
        for (const row of structuredClone(rows)) {
          const changed_at = Math.min(row.changed_at, clock);
          if (changed_at < (tables[table].get(row.id)?.changed_at ?? -1)) continue;
          tables[table].set(row.id, { ...JSON.parse(JSON.stringify(row)), changed_at, seq: ++seq });
          taken.push({ id: row.id, changed_at });
        }
        const during = cloud.onPush;
        cloud.onPush = null;
        during?.(table);
        return taken;
      },
    },
  };
  return cloud;
}

const EMPTY = { projects: [], tasks: [], habits: [], notes: [], challenges: [], themeMode: 'light', isDarkMode: false, totalTasksCreated: 0, unlockedFeatures: {}, installDate: null };
function makePhone(cloud, state = {}, skew = 0) {
  const disk = new Map();
  const phone = { state: { ...EMPTY, ...state }, disk };
  phone.saved = phone.state;
  const boot = () => {
    phone.sync = createSync({
      storage: { getString: (k) => disk.get(k), set: (k, v) => disk.set(k, v), remove: (k) => disk.delete(k) },
      getState: () => phone.state,
      setState: (part) => { phone.state = { ...phone.state, ...part }; phone.reacts?.(); },
      saveStore: () => { phone.saved = phone.state; },
      remote: cloud.remote, now: () => clock + skew,
    });
  };
  boot();
  phone.set = (part) => { phone.state = { ...phone.state, ...part }; phone.saved = phone.state; phone.sync.capture(); };
  phone.edit = (list, id, part) => phone.set({ [list]: phone.state[list].map((x) => (x.id === id ? { ...x, ...part } : x)) });
  phone.drop = (list, id) => phone.set({ [list]: phone.state[list].filter((x) => x.id !== id) });
  phone.get = (list, id) => phone.state[list].find((x) => x.id === id);
  phone.restart = () => { phone.state = phone.saved; boot(); phone.sync.start(); };
  phone.go = () => phone.sync.sync();
  return phone;
}
const habit = (id, more) => ({ id, title: id, color: '#fff', icon: 'sun', history: [], restDays: [], skippedDays: [], createdAt: 1000, targetCount: 1, unit: '', scheduleType: 'days', frequency: ['Mon'], timeBlock: 'anytime', status: 'active', completionNotes: {}, ...more });
const note = (id, content, more) => ({ id, title: '', content, color: '#fff', createdAt: 1000, isPinned: false, isLocked: false, order: -1000, status: 'active', imageUris: [], audio: [], videos: [], ...more });
const task = (id, more) => ({ id, text: id, notes: '', completed: false, createdAt: 1000, deadlineDate: '', deadlineTime: '', hasReminder: false, priority: 'Low', color: '#fff', subTasks: [], hasProgress: false, progress: 0, recurType: 'none', ...more });
const settle = async (...phones) => { for (let i = 0; i < 3; i++) for (const p of phones) { tick(); await p.go(); } };

// ── Records survive the trip, odd values included ──
{
  const tasks = TABLES.find((t) => t.name === 'tasks');
  const odd = { ...task('t1'), completedAt: 12.5, priority: null, projectId: 7, promiseBrokenAt: null, chainPos: 2, text: 'سلام 🌧️', future: { b: 1, a: [1, null] } };
  const row = JSON.parse(JSON.stringify(toRow(tasks, 't1', odd, 5)));
  same('odd values come back unchanged', fromRow(tasks, row), odd);
  same('key order does not matter', fingerprint(tasks, { ...row, extra: Object.fromEntries(Object.entries(row.extra).reverse()) }), fingerprint(tasks, row));
  same('half an emoji and a zero character are replaced', toRow(tasks, 't', { ...odd, text: 'a\uD83Cb\u0000' }, 5).text, 'a\uFFFDb\uFFFD');
  same('a deleted row carries no words', JSON.stringify(toRow(tasks, 't1', null, 5)).includes('سلام'), false);
}

// ── A first phone fills the account, a second one gets everything ──
{
  const cloud = makeCloud();
  const full = {
    tasks: [task('t1', { projectId: 'p1', notificationId: 'n' })], projects: [{ id: 'p1', name: 'Home', color: '#fff', createdAt: 1 }, { id: 'p0', name: 'Older', color: '#fff', createdAt: 0 }],
    habits: [habit('h2', { history: ['2026-12-01', '2026-12-01', '2026-12-02'], restDays: ['2026-12-03'], completionNotes: { '2026-12-01': 'good' } }), habit('h1')],
    notes: [note('n1', 'words', { imageUris: ['file:///a/img_1.jpg'], history: [{ content: 'old', savedAt: 1 }] })], challenges: [{ id: 'c1', title: 'Run', icon: 'x', current: 1.5, target: 5, unit: 'km', color: '#fff', createdAt: 1, deadState: 'active', ledger: [{ id: 'l', ts: 1, delta: 1 }] }],
    themeMode: 'blue', isDarkMode: true, totalTasksCreated: 9, unlockedFeatures: { A: true }, installDate: '2026-06-01',
  };
  const a = makePhone(cloud, full);
  a.sync.link('u');
  ok('everything waits before the first round', a.sync.waiting() > 8);
  await a.go();
  same('nothing waits after it', a.sync.waiting(), 0);
  same('sending changes nothing on the phone', a.state, { ...EMPTY, ...full });

  tick();
  const b = makePhone(cloud, { totalTasksCreated: 1, unlockedFeatures: { B: true }, installDate: '2026-12-25' });
  b.sync.link('u');
  await b.go();
  const { notificationId, ...plainTask } = full.tasks[0];
  same('the task arrives without the other phone\'s notification id', b.state.tasks, [plainTask]);
  same('the habits arrive with their days, in their order', b.state.habits.map((h) => ({ completionNotes: {}, ...h })), full.habits);
  same('the folders keep their order', b.state.projects.map((p) => p.id), ['p1', 'p0']);
  same('the challenge arrives whole', b.state.challenges, full.challenges);
  same('files and old versions of a note stay on their phone', [b.state.notes[0].content, 'imageUris' in b.state.notes[0], 'history' in b.state.notes[0]], ['words', false, false]);
  same('theme', [b.state.themeMode, b.state.isDarkMode], ['blue', true]);
  same('unlocks and counters are combined', [b.state.totalTasksCreated, b.state.unlockedFeatures, b.state.installDate], [9, { A: true, B: true }, '2026-06-01']);
  await settle(a, b);
  same('and combined on the first phone too', a.state.unlockedFeatures, { A: true, B: true });
  const before = cloud.pushes;
  await settle(a, b);
  same('two phones that agree send nothing', cloud.pushes, before);
  same('both queues are empty', [a.sync.waiting(), b.sync.waiting()], [0, 0]);

  // The second phone writes in the note: the photo stays on the first.
  b.edit('notes', 'n1', { content: 'words and more' });
  await settle(b, a);
  same('an edit elsewhere keeps the photo here', [a.get('notes', 'n1').content, a.get('notes', 'n1').imageUris], ['words and more', ['file:///a/img_1.jpg']]);

  // Ticks of the same habit on two offline phones.
  cloud.online = false;
  tick(); a.edit('habits', 'h1', { history: ['2026-12-10'] });
  tick(); b.edit('habits', 'h1', { history: ['2026-12-11'], completionNotes: { '2026-12-11': 'late' } });
  await a.go().then(() => ok('offline has to fail', false), () => {});
  a.restart(); // the queue survives
  cloud.online = true;
  await settle(a, b);
  same('days from both phones add up', a.get('habits', 'h1').history, ['2026-12-10', '2026-12-11']);
  same('the same on both', a.get('habits', 'h1'), b.get('habits', 'h1'));
  tick(); a.edit('habits', 'h1', { history: ['2026-12-11'] });
  await settle(a, b);
  same('a tick taken back is taken back everywhere', b.get('habits', 'h1').history, ['2026-12-11']);

  // The same note on two offline phones: the later one wins, whoever sends first.
  for (const [first, second, label] of [[a, b, 'the older sends first'], [b, a, 'the newer sends first']]) {
    a.edit('notes', 'n1', { content: `from a, ${label}`, history: [] });
    tick();
    b.edit('notes', 'n1', { content: `from b, ${label}`, history: [] });
    await settle(first, second);
    same(`${label}: the newest words win`, [a.get('notes', 'n1').content, b.get('notes', 'n1').content], [`from b, ${label}`, `from b, ${label}`]);
    ok(`${label}: the other words are in the old versions`, [a, b].some((p) => p.get('notes', 'n1').history?.some((v) => v.content === `from a, ${label}`)));
  }

  // Deletions.
  tick(); a.edit('notes', 'n1', { content: 'a last word', history: [{ content: 'older', savedAt: 1 }] }); tick(); b.drop('notes', 'n1');
  await settle(b, a);
  same('a note deleted after it was edited elsewhere is gone', [a.state.notes, b.state.notes], [[], []]);
  tick(); a.drop('tasks', 't1');
  await settle(a, b);
  same('a deletion arrives', b.state.tasks, []);
  same('and leaves no words in the cloud', cloud.tables.tasks.get('t1').text, null);
  tick(); a.drop('habits', 'h2'); tick(); b.edit('habits', 'h2', { title: 'renamed' });
  await settle(a, b);
  same('a habit edited after it was deleted elsewhere keeps its days', [a.get('habits', 'h2')?.title, a.get('habits', 'h2')?.history.length, b.get('habits', 'h2').history.length], ['renamed', 3, 3]);

  // A restored backup replaces what is here, everywhere.
  tick(); a.set({ projects: [{ id: 'p9', name: 'From backup', color: '#fff', createdAt: 5 }] });
  await settle(a, b);
  same('a restored backup reaches the other phone', b.state.projects.map((p) => p.id), ['p9']);

  // Order.
  tick(); a.set({ habits: [...a.state.habits].reverse() });
  await settle(a, b);
  same('a new order arrives', b.state.habits.map((h) => h.id), a.state.habits.map((h) => h.id));
}

// ── Trouble ──
{
  const cloud = makeCloud();
  const a = makePhone(cloud, { tasks: [task('t1'), task('t2'), task('t3')] });
  a.sync.link('u');
  await settle(a); // read its own rows back, so the cursor is past them

  // The store is empty at the next start (a lost file). That is not a deletion.
  a.state = a.saved = { ...EMPTY };
  a.restart();
  await a.go();
  same('lost records come back from the cloud', a.state.tasks.length, 3);
  same('and nothing was deleted there', [...cloud.tables.tasks.values()].filter((r) => r.deleted).length, 0);

  // Killed after an edit reached the disk, before the queue did.
  a.state = a.saved = { ...a.state, tasks: a.state.tasks.map((t) => (t.id === 't1' ? { ...t, text: 'edited' } : t)) };
  a.restart();
  await a.go();
  same('an edit the queue missed is found', cloud.tables.tasks.get('t1').text, 'edited');

  // Something the cloud refuses.
  cloud.bad = (table, row) => row.id === 't2';
  tick(); a.set({ tasks: a.state.tasks.map((t) => ({ ...t, notes: 'x' })) });
  await a.go();
  same('one refused record does not hold up the others', ['t1', 't2', 't3'].map((id) => cloud.tables.tasks.get(id).notes), ['x', '', 'x']);
  same('it is counted and stays in the queue', [a.sync.refused(), a.sync.waiting()], [1, 1]);
  cloud.bad = null;
  tick(); a.edit('tasks', 't2', { notes: 'y' });
  await a.go();
  same('and goes once it changes', [cloud.tables.tasks.get('t2').notes, a.sync.waiting()], ['y', 0]);

  // Typing goes on while a round is on its way.
  tick(); a.edit('tasks', 't1', { text: 'one' });
  cloud.onPush = () => { tick(); a.edit('tasks', 't1', { text: 'two' }); };
  await a.go();
  same('an edit during a round is not lost', a.get('tasks', 't1').text, 'two');
  await a.go();
  same('and is sent next', cloud.tables.tasks.get('t1').text, 'two');
  tick(); a.set({ tasks: [...a.state.tasks, task('t4')] });
  cloud.onPush = () => { tick(); a.drop('tasks', 't4'); };
  await settle(a);
  same('a record deleted while it was being sent is deleted there', [cloud.tables.tasks.get('t4').deleted, a.state.tasks.length], [true, 3]);

  // A phone an hour behind still beats the version it started from.
  const slow = makePhone(cloud, {}, -3_600_000);
  slow.sync.link('u');
  await slow.go();
  slow.edit('tasks', 't1', { text: 'from the slow clock' });
  await settle(slow, a);
  same('a slow clock does not lose an edit', a.get('tasks', 't1').text, 'from the slow clock');

  // A tick for a habit that was just deleted here.
  tick(); a.set({ habits: [habit('h')] });
  await settle(a, slow);
  cloud.online = false;
  tick(5e6); slow.edit('habits', 'h', { history: ['2026-12-05'] });
  tick(5e6); a.drop('habits', 'h');
  cloud.online = true;
  await slow.go();
  await a.go();
  const cursor = JSON.parse(a.disk.get('meta')).cursor.habit_logs;
  a.restart();
  same('it does not make the phone read everything again', [cursor > 0, JSON.parse(a.disk.get('meta')).cursor.habit_logs], [true, cursor]);
  await settle(slow, a);
  same('and the day goes with the habit', [slow.state.habits.length, [...cloud.tables.habit_logs.values()].filter((row) => !row.deleted).length], [0, 0]);

  // The app reacts to what arrives (lib/challengeActions does), inside the same update.
  const b = makePhone(cloud);
  b.sync.link('u');
  b.reacts = () => { if (b.get('tasks', 't3') && !b.get('tasks', 't3').completed) b.state = { ...b.state, tasks: b.state.tasks.map((t) => (t.id === 't3' ? { ...t, completed: true } : t)) }; };
  await settle(b, a);
  same('a change the app makes to arriving data is sent too', a.get('tasks', 't3').completed, true);

  // Both sides had data, with the same id on both.
  const c = makePhone(cloud, { tasks: [task('t1', { text: 'from an old backup' }), task('mine')], notes: [note('n', 'mine')], themeMode: 'dark' });
  tick(); a.set({ notes: [note('n', 'cloud', { updatedAt: clock })] });
  await a.go();
  c.sync.link('u');
  await settle(c, a);
  same('joining keeps what only this phone had', !!a.get('tasks', 'mine'), true);
  same('and takes the newer version of what both had', c.get('tasks', 't1').text, 'from the slow clock');
  same('with this phone\'s words kept as an old version', [c.get('notes', 'n').content, c.get('notes', 'n').history[0].content], ['cloud', 'mine']);
  same('the account\'s settings win', c.state.themeMode, 'light');
}

// ── Random days of three phones ──
for (let seed = 1; seed <= 150; seed++) {
  let r = seed * 7919;
  const rnd = (n) => { r = (Math.imul(r, 1103515245) + 12345) & 0x7fffffff; return (r >> 8) % n; };
  const cloud = makeCloud();
  const phones = [0, -5000, 7000].map((skew) => makePhone(cloud, {}, skew));
  phones.forEach((p) => p.sync.link('u'));
  let n = 0;
  for (let step = 0; step < 80; step++) {
    tick(rnd(4000));
    const p = phones[rnd(3)];
    const list = ['tasks', 'habits', 'notes', 'projects', 'challenges'][rnd(5)];
    const pick = p.state[list][rnd(Math.max(1, p.state[list].length))];
    const what = rnd(10);
    if (what < 2 || !pick) {
      const id = `${list[0]}${n++}`;
      p.set({ [list]: [...p.state[list], { tasks: () => task(id), habits: () => habit(id), notes: () => note(id, `w${n}`), projects: () => ({ id, name: id, color: '#fff', createdAt: 1 }), challenges: () => ({ id, title: id, current: 0, target: 5, deadState: 'active', createdAt: 1 }) }[list]()] });
    } else if (what < 6) {
      if (list === 'habits') { const day = `2026-12-0${1 + rnd(5)}`; p.edit(list, pick.id, { history: pick.history.includes(day) ? pick.history.filter((d) => d !== day) : [...pick.history, day] }); }
      else if (list === 'notes') p.edit(list, pick.id, { content: `w${n++}` });
      else p.edit(list, pick.id, { color: `#${n++}` });
    } else if (what === 6) p.drop(list, pick.id);
    else if (what === 7) p.set({ [list]: [...p.state[list]].reverse() });
    else if (what === 8) p.restart();
    else { cloud.online = rnd(4) > 0; await p.go().catch(() => {}); cloud.online = true; }
  }
  tick(60000);
  await settle(...phones);
  await settle(...phones);
  const view = (p) => ({
    ...Object.fromEntries(['habits', 'projects', 'challenges'].map((k) => [k, p.state[k]])),
    tasks: [...p.state.tasks].sort((x, y) => (x.id < y.id ? -1 : 1)),
    notes: p.state.notes.map(({ history, imageUris, audio, videos, ...x }) => x).sort((x, y) => (x.id < y.id ? -1 : 1)),
  });
  const tidy = (p) => JSON.parse(JSON.stringify(view(p)), (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([key, x]) => !(['completionNotes'].includes(key) && !Object.keys(x).length)).sort()) : k === 'history' ? [...v].sort() : v));
  for (const p of phones.slice(1)) same(`random days ${seed}: all phones agree`, tidy(p), tidy(phones[0]));
  same(`random days ${seed}: nothing is left to send`, phones.map((p) => p.sync.waiting()), [0, 0, 0]);
  if (failures.length > 5) break;
}

if (failures.length) { console.log(`FAIL — sync: ${failures.length} problem(s)`); process.exit(1); }
console.log('PASS — sync: conflicts, deletions, crashes and 150 random runs of three phones.');
