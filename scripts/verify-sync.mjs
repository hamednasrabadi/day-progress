/**
 * Checks for the cloud sync (lib/sync): the real engine on several phones against a stand-in
 * cloud that follows the rules of supabase/migrations. Ends with random edits, changes the app makes by itself,
 * going offline and crashes, after which every phone has to hold the same data.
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
const { finishIntent, rollArrived, rollIntents } = await import('../lib/intentRules.ts');
const { settleChallenges } = await import('../lib/challengeState.ts');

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
    tables, online: true, bad: null, onPush: null, pushes: 0, asked: [], onNews: null, tells: true,
    remote: {
      async news() {
        if (!cloud.online) throw new Error('Network request failed');
        cloud.asked.push('news');
        await null;
        const news = cloud.tells ? Object.fromEntries(TABLES.map((t) => [t.name, Math.max(0, ...[...tables[t.name].values()].map((r) => r.seq)) || null])) : null;
        const after = cloud.onNews;
        cloud.onNews = null;
        await after?.();
        return news;
      },
      async pull(table, after, limit) {
        if (!cloud.online) throw new Error('Network request failed');
        cloud.asked.push(table);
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

const EMPTY = { projects: [], tasks: [], habits: [], notes: [], challenges: [], intents: [], dayLog: {}, weeklyReflections: {}, deepWorkSessions: [], achievements: [], stakes: [], themeMode: 'light', isDarkMode: false, totalTasksCreated: 0, unlockedFeatures: {}, installDate: null };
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

// ── Only what is new is read ──
{
  const cloud = makeCloud();
  const a = makePhone(cloud, { tasks: [task('t1')], habits: [habit('h1')] });
  const b = makePhone(cloud);
  a.sync.link('me'); b.sync.link('me');
  await settle(a, b);
  const asked = async (phone) => { cloud.asked = []; tick(); await phone.go(); return cloud.asked; };
  same('a round without news is one question', await asked(b), ['news']);
  a.edit('tasks', 't1', { text: 'new' }); await a.go();
  same('one table changed, one table read', [await asked(b), b.get('tasks', 't1').text], [['news', 'tasks'], 'new']);
  // The other phone makes a habit and ticks it between the question and the reading: its day must not come without it.
  a.edit('habits', 'h1', { history: ['2027-01-01'] }); await a.go();
  cloud.onNews = async () => { a.set({ habits: [...a.state.habits, habit('h2', { history: ['2027-01-02'] })] }); await a.go(); };
  await b.go(); await settle(a, b);
  same('a habit made in between keeps its day, on both', [a, b].map((p) => p.get('habits', 'h2')?.history), [['2027-01-02'], ['2027-01-02']]);
  cloud.tells = false;
  a.edit('tasks', 't1', { text: 'newer' }); await a.go();
  same('a server that cannot tell: everything is read, as before', [(await asked(b)).length, b.get('tasks', 't1').text], [1 + TABLES.length, 'newer']);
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

// ── The plan, the Pact, ratings, reviews, deep work, achievements and the ledger ──
const intent = (id, date, more) => ({ id, date, label: id, completed: false, pushCount: 0, createdAt: 1000, ...more });
const past = (n, more) => ({ level: 1, habits: [{ id: 'h', title: 'h', tier: 1, completed: n, required: 3 }], outcome: 'completed', startedAt: '2026-11-01', endedAt: `2026-11-0${n}`, ...more });
{
  const cloud = makeCloud();
  const full = {
    intents: [intent('i2', '2026-12-20', { sourceType: 'task', sourceId: 't' }), intent('i1', '2026-12-20'), intent('i3', '2026-12-19', { completed: true })],
    pact: { level: 2, habits: [{ id: 'h', tier: 2 }], deadline: '2026-12-30', startedAt: '2026-12-01', history: [past(4), past(4), past(6, { outcome: 'failed' })] },
    dayLog: { '2026-12-19': 'strong', '2026-12-20': 'rough' },
    weeklyReflections: { '2026-W50': { id: '2026-W50', weekKey: '2026-W50', endedOn: '2026-12-13', text: 'fine', createdAt: 5, mood: 'calm', ratings: { sleep: 4 }, labels: ['a'], stickers: ['s'] } },
    deepWorkSessions: [{ id: 'd1', startedAt: 1, endedAt: 1500001, durationMs: 1500000, intent: 'free', reflection: 'good', rating: 'ok' }],
    achievements: [{ id: 'risen', sym: '*', name: 'RISEN', unlockedAt: 7 }],
    stakes: [{ id: 's2', kind: 'reward', text: 'shoes', done: false, createdAt: 2 }, { id: 's1', kind: 'punishment', text: 'run', done: true, createdAt: 1, doneAt: 3 }],
  };
  const KEYS = Object.keys(full);
  const only = (p) => JSON.parse(JSON.stringify(Object.fromEntries(KEYS.map((k) => [k, p.state[k]]))));
  const a = makePhone(cloud, full);
  a.sync.link('u');
  await a.go();
  const b = makePhone(cloud);
  tick(); b.sync.link('u');
  await b.go();
  same('a second phone gets all of it, in order', only(b), full);
  same('nothing waits', [a.sync.waiting(), b.sync.waiting()], [0, 0]);
  const before = cloud.pushes;
  await settle(a, b);
  same('and then it is quiet', cloud.pushes, before);

  // Each phone adds something of its own.
  cloud.online = false;
  tick(); a.set({ dayLog: { ...a.state.dayLog, '2026-12-21': 'ok' }, deepWorkSessions: [...a.state.deepWorkSessions, { ...full.deepWorkSessions[0], id: 'd2' }], achievements: [...a.state.achievements, { id: 'ghost', unlockedAt: 9 }] });
  tick(); b.set({ dayLog: { ...b.state.dayLog, '2026-12-22': 'strong' }, deepWorkSessions: [...b.state.deepWorkSessions, { ...full.deepWorkSessions[0], id: 'd3' }], achievements: [...b.state.achievements, { id: 'cleared', unlockedAt: 9 }], stakes: b.state.stakes.map((s) => ({ ...s, done: true })) });
  cloud.online = true;
  await settle(a, b);
  same('both additions are on both phones', [a, b].map((p) => [Object.keys(p.state.dayLog).length, p.state.deepWorkSessions.length, p.state.achievements.length, p.state.stakes.every((s) => s.done)]), [[4, 3, 3, true], [4, 3, 3, true]]);
  tick(); a.set({ intents: [a.get('intents', 'i1'), a.get('intents', 'i2'), a.get('intents', 'i3')] });
  await settle(a, b);
  same('a new order of the plan arrives', b.state.intents.map((i) => i.id), ['i1', 'i2', 'i3']);

  // The Pact ends on one phone, and without a new one its past stays.
  tick(); a.set({ pact: undefined, pactHistory: [...full.pact.history, past(8)] });
  await settle(a, b);
  same('an ended Pact ends on both, its past stays', [b.state.pact, b.state.pactHistory.map((p) => p.endedAt)], [undefined, ['2026-11-04', '2026-11-04', '2026-11-06', '2026-11-08']]);
  tick(); b.set({ pact: { level: 1, habits: [{ id: 'h', tier: 1 }], deadline: '2027-01-05', startedAt: '2026-12-23', history: b.state.pactHistory }, pactHistory: undefined });
  await settle(b, a);
  same('a new one starts on both', [a.state.pact.startedAt, a.state.pact.history.length, a.state.pactHistory], ['2026-12-23', 4, undefined]);

  // An empty phone that joins first takes nothing away from a full one.
  const cloud2 = makeCloud();
  const empty = makePhone(cloud2);
  empty.sync.link('u'); await empty.go();
  const old = makePhone(cloud2, full);
  tick(); old.sync.link('u');
  await settle(old, empty);
  same('an empty phone first: the full one keeps everything', only(old), full);
  same('and shares it', only(empty), full);
}

// ── The profile ──
{
  const cloud = makeCloud();
  const a = makePhone(cloud, { profile: { name: 'حامد', color: '#427C80', updatedAt: clock - 5000 } });
  a.sync.link('u'); await a.go();
  const row = cloud.tables.profiles.get('me');
  same('the row has the name, the color and when', [row.display_name, row.avatar_color, row.updated_at], ['حامد', '#427C80', a.state.profile.updatedAt]);
  const b = makePhone(cloud);
  tick(); b.sync.link('u'); await b.go();
  same('a second phone knows who it is', b.state.profile, a.state.profile);
  same('and has nothing to send', [a.sync.waiting(), b.sync.waiting()], [0, 0]);

  // Changed on both without a connection: the newest one stays, also through a restart.
  cloud.online = false;
  tick(); a.set({ profile: { ...a.state.profile, name: 'A', updatedAt: clock } });
  tick(); b.set({ profile: { ...b.state.profile, name: 'B', updatedAt: clock } });
  await b.go().catch(() => {});
  b.restart();
  same('it waits for the connection', [b.state.profile.name, b.sync.waiting()], ['B', 1]);
  cloud.online = true;
  await settle(a, b);
  same('the newest name is on both', [a.state.profile.name, b.state.profile.name], ['B', 'B']);
  tick(); a.set({ profile: { color: '#81699B', updatedAt: clock } });
  await settle(a, b);
  same('a name taken away is gone on both', [a, b].map((p) => [p.state.profile.name, p.state.profile.color]), [[undefined, '#81699B'], [undefined, '#81699B']]);

  // A phone that belonged to someone else (addThisPhonesData takes the time off its profile).
  tick(); a.set({ profile: { name: 'Owner', updatedAt: clock } }); await settle(a, b);
  const other = makePhone(cloud, { profile: { name: 'Guest', updatedAt: undefined } });
  tick(); other.sync.link('u'); await settle(other, a);
  same('the account keeps its own name', [other.state.profile.name, a.state.profile.name], ['Owner', 'Owner']);
  const fresh = makeCloud();
  const first = makePhone(fresh, { profile: { name: 'Guest', updatedAt: undefined } });
  first.sync.link('v'); await first.go();
  same('an account without a name gets the one on the phone', fresh.tables.profiles.get('me').display_name, 'Guest');
}

// ── The trash empties itself after 30 days, but not over a person who took something back ──
{
  const DAY = 86400000;
  const start = clock;
  const empty = (p) => p.sync.automatic(() => { p.state = { ...p.state, challenges: settleChallenges(p.state.challenges, clock) }; p.saved = p.state; });
  const binned = (id) => ({ id, title: id, current: 1, target: 5, deadState: 'trash', deletedAt: clock, createdAt: 1 });
  const cloud = makeCloud();
  const a = makePhone(cloud, { challenges: [binned('gone'), binned('back')] });
  const b = makePhone(cloud);
  a.sync.link('u'); b.sync.link('u'); await settle(a, b);
  tick(29 * DAY); a.edit('challenges', 'back', { deadState: 'active', deletedAt: undefined }); // restored on a, which is offline
  tick(2 * DAY); empty(b);
  same('after 30 days the other phone empties its trash', b.state.challenges.length, 0);
  await b.go(); empty(a); await settle(a, b); empty(a); empty(b); await settle(a, b);
  for (const p of [a, b]) same('restored stays, on both; the rest is gone', p.state.challenges.map((c) => [c.id, c.deadState]), [['back', 'active']]);
  a.restart(); b.restart(); await settle(a, b);
  same('and nothing returns after a restart', [a, b].map((p) => p.state.challenges.map((c) => c.id)), [['back'], ['back']]);
  clock = start;
}

// ── What the app does by itself on a phone that was off for days ──
{
  const roll = (p, from, today) => p.sync.automatic(() => { p.state = { ...p.state, intents: rollIntents({ ...p.state, intentsRolledOn: from }, today, clock) }; p.saved = p.state; });
  const settleDeadlines = (p) => p.sync.automatic(() => { p.state = { ...p.state, challenges: settleChallenges(p.state.challenges, clock) }; p.saved = p.state; });
  const start = async (afterStart) => {
    const cloud = makeCloud();
    const a = makePhone(cloud, { intents: [intent('i', '2026-12-20'), intent('j', '2026-12-20')], challenges: [{ id: 'c', title: 'Run', current: 4, target: 5, deadState: 'active', createdAt: 1, deadlineTs: clock + 5000 }] });
    a.sync.link('u'); await a.go();
    const b = makePhone(cloud); b.sync.link('u'); await settle(a, b);
    // On the first phone the challenge is won in time and one line is ticked on its day.
    tick(); a.set({ challenges: a.state.challenges.map((c) => ({ ...c, current: 5, deadState: 'achieved', achievedAt: clock })), intents: finishIntent(a.state.intents, 'i') });
    tick(); roll(a, '2026-12-20', '2026-12-21');
    await a.go();
    tick(); a.edit('intents', 'j_r2026-12-21', { completed: true });
    await a.go();
    // The other one was off. It opens days later, and does its own part before it hears of any of that.
    tick(9e6);
    const old = () => { settleDeadlines(b); roll(b, '2026-12-20', '2026-12-21'); };
    if (afterStart) old();
    else {
      b.sync = createSync({ storage: { getString: (k) => b.disk.get(k), set: (k, v) => b.disk.set(k, v), remove: (k) => b.disk.delete(k) }, getState: () => b.state, setState: (part) => { b.state = { ...b.state, ...part }; }, saveStore: () => { b.saved = b.state; }, remote: cloud.remote, now: () => clock });
      old(); b.sync.start();
    }
    same('it did its own part', [b.state.challenges[0].deadState, b.state.intents.length], ['dead', 4]);
    await settle(b, a);
    for (const p of [a, b]) {
      same(`won stays won (${afterStart ? 'open' : 'just started'})`, [p.state.challenges[0].deadState, p.state.challenges[0].current], ['achieved', 5]);
      same('ticked stays ticked, with one copy and not two', p.state.intents.map((i) => [i.id, i.completed]).sort(), [['i', true], ['j', false], ['j_r2026-12-21', true]]);
    }
    same('nothing left to send', [a.sync.waiting(), b.sync.waiting()], [0, 0]);
    // What a person does there afterwards counts again.
    tick(); b.edit('challenges', 'c', { title: 'Run far' });
    await settle(b, a);
    same('a later edit there still wins', a.state.challenges[0].title, 'Run far');
  };
  await start(true);
  await start(false);

  // The app's own touch does not take the place of an edit that waits to be sent.
  const cloud = makeCloud();
  const a = makePhone(cloud, { tasks: [task('t')] }); a.sync.link('u'); await a.go();
  const b = makePhone(cloud); b.sync.link('u'); await settle(a, b);
  tick(); a.edit('tasks', 't', { text: 'older' });
  tick(); b.edit('tasks', 't', { text: 'by hand' });
  b.sync.automatic(() => { b.state = { ...b.state, tasks: b.state.tasks.map((x) => ({ ...x, status: 'archived' })) }; b.saved = b.state; });
  await settle(a, b);
  same('an edit keeps its time when the app adds to it', [a.get('tasks', 't').text, a.get('tasks', 't').status], ['by hand', 'archived']);

  // Yesterday's open line arrives after today has started.
  same('it comes to today', rollArrived({ tasks: [], habits: [], challenges: [], intents: [intent('x', '2026-12-20'), intent('y', '2026-12-18')] }, '2026-12-21', 1).map((i) => [i.id, i.date]), [['x', '2026-12-20'], ['y', '2026-12-18'], ['x_r2026-12-21', '2026-12-21']]);
  same('one that was dropped today stays away', rollArrived({ tasks: [], habits: [], challenges: [], intents: [intent('x', '2026-12-20', { carriedToId: 'gone' })] }, '2026-12-21', 1).length, 1);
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
    const list = ['tasks', 'habits', 'notes', 'projects', 'challenges', 'intents', 'stakes'][rnd(7)];
    const pick = p.state[list][rnd(Math.max(1, p.state[list].length))];
    const what = rnd(10);
    if (rnd(15) === 0) p.set({ profile: { name: `n${n++}`, color: '#427C80', updatedAt: clock } });
    if (rnd(12) === 0 && pick) {
      p.sync.automatic(() => { p.state = { ...p.state, [list]: p.state[list].map((x) => (x === pick ? { ...x, color: `auto${n++}` } : x)) }; p.saved = p.state; });
    } else if (what < 2 || !pick) {
      const id = `${list[0]}${n++}`;
      p.set({ [list]: [...p.state[list], { tasks: () => task(id), habits: () => habit(id), notes: () => note(id, `w${n}`), projects: () => ({ id, name: id, color: '#fff', createdAt: 1 }), challenges: () => ({ id, title: id, current: 0, target: 5, deadState: 'active', createdAt: 1 }), intents: () => intent(id, `2026-12-0${1 + rnd(5)}`), stakes: () => ({ id, kind: 'reward', text: id, done: false, createdAt: 1 }) }[list]()] });
    } else if (what < 6) {
      if (list === 'habits') { const day = `2026-12-0${1 + rnd(5)}`; p.edit(list, pick.id, { history: pick.history.includes(day) ? pick.history.filter((d) => d !== day) : [...pick.history, day] }); }
      else if (list === 'notes') p.edit(list, pick.id, { content: `w${n++}` });
      else p.edit(list, pick.id, { color: `#${n++}` });
    } else if (what === 6) p.drop(list, pick.id);
    else if (what === 7) p.set({ [list]: [...p.state[list]].reverse() });
    else if (what === 8) p.restart();
    else if (rnd(3) === 0) p.set(rnd(2) ? { dayLog: { ...p.state.dayLog, [`2026-12-0${1 + rnd(5)}`]: ['strong', 'ok', 'rough'][rnd(3)] } } : p.state.pact ? { pact: undefined, pactHistory: [...(p.state.pact.history ?? []), past(1 + rnd(8))] } : { pact: { level: n++, habits: [], deadline: '2027-01-01', startedAt: '2026-12-01', history: p.state.pactHistory }, pactHistory: undefined });
    else { cloud.online = rnd(4) > 0; await p.go().catch(() => {}); cloud.online = true; }
  }
  tick(60000);
  await settle(...phones);
  await settle(...phones);
  const view = (p) => ({
    profile: p.state.profile ?? null,
    ...Object.fromEntries(['habits', 'projects', 'challenges', 'intents'].map((k) => [k, p.state[k]])),
    tasks: [...p.state.tasks].sort((x, y) => (x.id < y.id ? -1 : 1)),
    stakes: [...p.state.stakes].sort((x, y) => (x.id < y.id ? -1 : 1)), dayLog: p.state.dayLog, pact: p.state.pact ? { ...p.state.pact, history: [...(p.state.pact.history ?? [])].sort((x, y) => (x.endedAt < y.endedAt ? -1 : 1)) } : null, pactHistory: [...(p.state.pactHistory ?? [])].sort((x, y) => (x.endedAt < y.endedAt ? -1 : 1)),
    notes: p.state.notes.map(({ history, imageUris, audio, videos, ...x }) => x).sort((x, y) => (x.id < y.id ? -1 : 1)),
  });
  const tidy = (p) => JSON.parse(JSON.stringify(view(p)), (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([key, x]) => !(['completionNotes'].includes(key) && !Object.keys(x).length)).sort()) : k === 'history' ? [...v].sort() : v));
  for (const p of phones.slice(1)) for (const k of Object.keys(tidy(p))) same(`random days ${seed}: all phones agree on ${k}`, tidy(p)[k], tidy(phones[0])[k]);
  same(`random days ${seed}: nothing is left to send`, phones.map((p) => p.sync.waiting()), [0, 0, 0]);
  if (failures.length > 5) break;
}

if (failures.length) { console.log(`FAIL — sync: ${failures.length} problem(s)`); process.exit(1); }
console.log('PASS — sync: conflicts, deletions, crashes and 150 random runs of three phones.');
