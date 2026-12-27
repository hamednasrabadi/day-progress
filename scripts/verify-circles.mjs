/**
 * Checks for the circles (lib/circles): the rules, and the real engine on several phones against a
 * stand-in server that follows the rules of supabase/migrations. Ends with random ticks, messages,
 * lost connections and restarts, after which every phone has to show the same.
 *
 * Run: node scripts/verify-circles.mjs   (Node with native TS imports)
 */
import { registerHooks } from 'node:module';
import { isDeepStrictEqual } from 'node:util';

registerHooks({
  resolve(name, context, next) {
    try { return next(name, context); } catch (error) { if (!name.startsWith('.')) throw error; return next(`${name}.ts`, context); }
  },
});
const { createCircles, Refused } = await import('../lib/circles/engine.ts');
const { belongsIn, dayOf, enqueue, isWholeCode, linkFor, logOf, progressOf, readCode, shortStandings, spellCode, standingsOf, tasksOf, withPending } = await import('../lib/circles/rules.ts');
const { addDays, dayToDate } = await import('../lib/days.ts');

const failures = [];
const same = (label, got, want) => {
  if (isDeepStrictEqual(got, want)) return;
  failures.push(label);
  console.log(`  ✗ ${label}\n      got  ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`);
};
const ok = (label, value) => same(label, !!value, true);
console.warn = () => {};

const D1 = '2026-12-26';
let clock = dayToDate(D1).getTime();
const tick = (ms = 1000) => (clock += ms);

// ─── RULES ───
const member = (id, joinedOn = D1, days = []) => ({ id, name: id, joinedOn, joinedAt: dayToDate(joinedOn).getTime(), checks: Object.fromEntries(days.map((d) => [d, dayToDate(d).getTime()])) });
const circle = (more) => ({ id: 'c', title: 't', days: 30, startsOn: D1, code: 'ABCDEFGH', ownerId: 'a', mode: 'team', members: [member('a')], messages: [], projects: [], ...more });
same('first day', dayOf(circle(), D1), { n: 1, state: 'running' });
same('last day', dayOf(circle(), addDays(D1, 29)), { n: 30, state: 'running' });
same('day after the last', dayOf(circle(), addDays(D1, 30)).state, 'over');
same('a date behind the creator', dayOf(circle(), addDays(D1, -1)).state, 'soon');
same('across a year and a leap day', dayOf(circle({ startsOn: '2027-12-31', days: 100 }), '2028-03-01').n, 62);
same('progress', progressOf(circle({ members: [member('a', D1, [D1, addDays(D1, 1)]), member('b', addDays(D1, 10), [addDays(D1, 10)])] })), { done: 3, total: 50 });
{
  const days = (n) => Array.from({ length: n }, (_, i) => addDays(D1, i));
  const race = circle({ mode: 'each', members: [member('a', D1, days(2)), member('b', D1, days(5)), member('late', addDays(D1, 4), [addDays(D1, 4)]), member('c', D1, days(2)), member('d'), member('e')] });
  const order = (list) => list.map((s) => `${s.member.id}${s.done}`).join(' ');
  same('furthest first, equals as they joined', order(standingsOf(race)), 'b5 a2 c2 late1 d0 e0');
  same('the short list has whoever looks', [order(shortStandings(race, 'a', 4)), order(shortStandings(race, 'e', 4)), order(shortStandings(race, 'e', 9))], ['b5 a2 c2 late1', 'b5 a2 c2 e0', 'b5 a2 c2 late1 d0 e0']);
}
for (const typed of ['ABCD-EFGH', ' abcd efgh ', linkFor('ABCDEFGH'), `Join!\nCode: X\n${linkFor('ABCDEFGH')}`, 'abcdefghzzz']) same(`code from ${JSON.stringify(typed)}`, readCode(typed), 'ABCDEFGH');
same('an invite to a circle of Tasks: the same code, with its tab', [linkFor('ABCDEFGH', 'tasks'), readCode(linkFor('ABCDEFGH', 'tasks'))], ['dayprogress://join?code=ABCDEFGH&in=tasks', 'ABCDEFGH']);
same('spelled', spellCode('ABCDEFGH'), 'ABCD-EFGH');
same('typed letter by letter', [...'abcdefgh'].reduce((text, c) => spellCode(readCode(text + c)), ''), 'ABCD-EFGH');
ok('half a code is not one', !isWholeCode(readCode('ABCD')));
const op = (day, on, at = 1) => ({ kind: 'check', circleId: 'c', day, on, at });
same('only the last tick of a day waits', enqueue(enqueue([], op(D1, true)), op(D1, false, 2)), [op(D1, false, 2)]);
same('other days stay', enqueue([op(addDays(D1, -1), true)], op(D1, true)).length, 2);
{
  // Work on projects waits in the queue too.
  const at = { circleId: 'c', projectId: 'p' };
  const project = { kind: 'project', circleId: 'c', id: 'p', name: 'Trip', at: 1 };
  const task = (id, more) => ({ kind: 'task', ...at, id, body: id, assigneeId: null, at: 2, ...more });
  const turn = (id, done, when) => ({ kind: 'turn', ...at, id, done, at: when });
  const after = (...ops) => withPending([circle()], ops.reduce(enqueue, []), 'a')[0].projects;
  const [made] = after(project, task('x', { at: 5 }), task('y', { assigneeId: 'b' }), { kind: 'edit', ...at, id: 'x', patch: { body: 'X', assigneeId: 'a' } }, turn('y', true, 9));
  same('a project, its tasks and a tick at once', [made.name, made.madeBy, tasksOf(made).open.map((t) => [t.body, t.assigneeId]), tasksOf(made).done.map((t) => [t.id, t.assigneeId, t.doneBy, t.doneAt])], ['Trip', 'a', [['X', 'a']], [['y', 'b', 'a', 9]]]);
  same('of one tick only the last waits', enqueue(enqueue([task('x')], turn('x', true, 3)), turn('x', false, 4)).map((o) => o.kind + (o.done ?? '')), ['task', 'turnfalse']);
  same('nothing waits about a deleted task', enqueue([project, task('x'), task('y'), turn('x', true, 3)], { kind: 'taskGone', ...at, id: 'x' }).map((o) => o.kind + o.id), ['projectp', 'tasky', 'taskGonex']);
  same('nor about a deleted project', enqueue([project, task('x'), op(D1, true)], { kind: 'projectGone', circleId: 'c', id: 'p' }).map((o) => o.kind), ['check', 'projectGone']);
  const done = (more) => circle({ projects: [{ id: 'p', name: 'Trip', madeBy: 'b', at: 1, tasks: [{ id: 'x', body: 'x', assigneeId: null, at: 1, doneAt: 5, doneBy: 'b', turnedAt: 5, ...more }] }] });
  const turned = (c, o) => { const [t] = withPending([c], [o], 'a')[0].projects[0].tasks; return [t.doneBy, t.doneAt, t.turnedAt]; };
  same('ticked by two: the first keeps it', turned(done(), turn('x', true, 8)), ['b', 5, 8]);
  same('an older tick does not undo a newer one', turned(done(), turn('x', false, 4)), ['b', 5, 5]);
  same('taken back', turned(done(), turn('x', false, 8)), [null, null, 8]);

  // ─── Folders: their look, and tasks that move between them ───
  const other = { ...project, id: 'q', name: 'Home', icon: 'home', color: '#32D74B', at: 2 };
  const move = (id, from, to) => ({ kind: 'edit', circleId: 'c', projectId: from, id, patch: { projectId: to } });
  const inside = (projects) => Object.fromEntries(projects.map((p) => [p.id, p.tasks.map((t) => t.id + (t.doneBy ?? '')).join(' ')]));
  const looks = after(project, other, { kind: 'projectEdit', circleId: 'c', id: 'p', patch: { name: 'North', icon: 'map-pin', color: null } });
  same('a new look, the other one untouched', looks.map((p) => [p.name, p.icon, p.color]), [['Home', 'home', '#32D74B'], ['North', 'map-pin', null]]);
  same('moved, with its tick', inside(after(project, other, task('x'), task('y'), turn('x', true, 3), move('x', 'p', 'q'))), { q: 'xa', p: 'y' });
  same('ticked where it was, though it had moved', inside(withPending([circle({ projects: after(project, other, task('x'), move('x', 'p', 'q')) })], [turn('x', true, 9)], 'a')[0].projects), { q: 'xa', p: '' });
  same('to a project that is not there: it stays', inside(after(project, task('x'), move('x', 'p', 'gone'))), { p: 'x' });
  const goneP = { kind: 'projectGone', circleId: 'c', id: 'p' };
  same('moved out before its project is deleted: nothing of it is lost', inside(after(project, other, task('x'), task('y'), move('x', 'p', 'q'), goneP)), { q: 'x' });
  same('without that, a new look does not wait either', enqueue([project, { kind: 'projectEdit', circleId: 'c', id: 'p', patch: { name: 'n' } }, move('x', 'q', 'p')], goneP).map((o) => o.kind), ['edit', 'projectGone']);
  const [ticked] = done().projects;
  same('a fresh tick still stands in its place, then goes', [new Set(), new Set(['x']), undefined].map((s) => { const { open, done: d } = tasksOf(ticked, s); return [open.length, d.length]; }), [[1, 0], [0, 1], [0, 1]]);
}
{
  const c = circle({ members: [member('a', D1, [D1]), member('b')], messages: [{ id: 'm', userId: 'b', body: 'hi', at: clock }] });
  const [seen] = withPending([c], [op(D1, false), { kind: 'message', circleId: 'c', id: 'n', body: 'yo', at: clock + 5 }], 'a');
  same('taken back at once', seen.members[0].checks, {});
  same('said at once', logOf(seen).filter((e) => e.kind === 'message').map((e) => [e.body, !!e.waiting]), [['yo', true], ['hi', false]]);
  same('nobody else changes', seen.members[1], c.members[1]);
  same('the feed itself is untouched', Object.keys(c.members[0].checks), [D1]);
  ok('nothing waiting, nothing copied', withPending([c], [], 'a')[0] === c);
  same('log kinds', logOf(c).map((e) => `${e.kind} ${e.member.id}`).sort(), ['check a', 'joined b', 'message b', 'started a']);
  const at = (n) => dayToDate(D1).getTime() + n * 60000;
  const ticks = circle({ ownerId: 'x', members: ['a', 'b', 'c', 'd'].map((x, i) => ({ ...member(x, addDays(D1, -9)), checks: { [D1]: at(i), [addDays(D1, -1)]: at(-1440 + i) } })), messages: [{ id: 'm', userId: 'a', body: 'x', at: at(1.5) }] });
  same('ticks in a row are one line, a message or a new day parts them', logOf(ticks).filter((e) => e.kind !== 'joined').map((e) => [e.kind, [e.member, ...e.also].map((m) => m.id).join('')]), [['check', 'dc'], ['message', 'a'], ['check', 'ba'], ['check', 'dcba']]);
  same('a message of someone who left is not shown', logOf(circle({ messages: [{ id: 'm', userId: 'gone', body: 'x', at: 1 }] })).length, 1);
}

// ─── PHONES ───
function makeServer() {
  const s = { circles: [], online: true, during: null, sent: 0 };
  const gate = async (what) => { if (!s.online) throw new Error('Network request failed'); await null; const { during } = s; if (during) { s.during = null; await during(what); } if (!s.online) throw new Error('Network request failed'); };
  const mine = (me, id) => { const c = s.circles.find((x) => x.id === id); const m = c?.members.find((x) => x.id === me); if (!m) throw new Refused('row-level'); return [c, m]; };
  s.remoteFor = (me) => ({
    async feed() { await gate('feed'); return structuredClone(s.circles.filter((c) => c.members.some((m) => m.id === me))); },
    async check(_, id, day, on, at) { await gate('check'); s.sent++; if (!on) { delete s.circles.find((c) => c.id === id)?.members.find((m) => m.id === me)?.checks[day]; return; } const [c, m] = mine(me, id); if (day < m.joinedOn || dayOf(c, day).state !== 'running') throw new Refused('row-level'); m.checks[day] ??= Math.min(at, clock); },
    async say(_, { id, circleId, body, at }) { await gate('say'); s.sent++; const [c] = mine(me, circleId); if (!c.messages.some((x) => x.id === id)) c.messages.push({ id, userId: me, body, at: Math.min(at, clock) }); if (s.lostAnswer) { s.lostAnswer = false; throw new Error('Network request failed'); } },
    async work(o) {
      await gate('work'); s.sent++;
      const c = s.circles.find((x) => x.id === o.circleId && x.members.some((m) => m.id === me));
      // A task by its own id, wherever it is now.
      const t = c?.projects.flatMap((x) => x.tasks).find((x) => x.id === o.id);
      const p = t ? c.projects.find((x) => x.tasks.includes(t)) : c?.projects.find((x) => x.id === (o.projectId ?? o.id));
      if (!c && (o.kind === 'project' || o.kind === 'task')) throw new Refused('row-level');
      if (o.kind === 'project') { if (!p) c.projects.unshift({ id: o.id, name: o.name, icon: o.icon, color: o.color, madeBy: me, at: Math.min(o.at, clock), tasks: [] }); }
      else if (o.kind === 'projectEdit') { if (p) Object.assign(p, o.patch); }
      else if (o.kind === 'projectGone') { if (p && (p.madeBy === me || c.ownerId === me)) c.projects = c.projects.filter((x) => x !== p); }
      else if (o.kind === 'task') { if (!p) throw new Refused('foreign key'); if (!t) p.tasks.push({ id: o.id, body: o.body, assigneeId: c.members.some((m) => m.id === o.assigneeId) ? o.assigneeId : null, at: Math.min(o.at, clock), doneAt: null, doneBy: null, turnedAt: 0 }); }
      else if (o.kind === 'edit') {
        const { projectId: to, ...patch } = o.patch;
        if (t && to !== undefined && to !== p.id) { const q = c.projects.find((x) => x.id === to); if (!q) throw new Refused('foreign key'); p.tasks = p.tasks.filter((x) => x !== t); q.tasks.push(t); }
        if (t) Object.assign(t, patch);
      }
      else if (o.kind === 'taskGone') { if (t) p.tasks = p.tasks.filter((x) => x !== t); }
      else if (t && t.turnedAt <= o.at) { t.turnedAt = Math.min(o.at, clock); if (!o.done) t.doneAt = t.doneBy = null; else if (t.doneAt === null) { t.doneAt = Math.min(o.at, clock); t.doneBy = me; } }
      if (s.lostAnswer) { s.lostAnswer = false; throw new Error('Network request failed'); }
    },
    async rename(_, name) { await gate('rename'); for (const c of s.circles) for (const m of c.members) if (m.id === me) m.name = name; },
    async create(title, days, today, name, mode, kind) { await gate('create'); const id = `c${s.circles.length}`; s.circles.unshift({ id, title, days, startsOn: today, code: `CODE000${s.circles.length}`, ownerId: me, mode, kind, messages: [], projects: [], members: [{ ...member(me, today), name }] }); return id; },
    async join(code, today, name) { await gate('join'); const c = s.circles.find((x) => x.code === code); if (!c) throw new Error('no_such_circle'); c.members.push({ ...member(me, today), name }); return c.id; },
    async leave(_, id) { await gate('leave'); const c = s.circles.find((x) => x.id === id); c.members = c.members.filter((m) => m.id !== me); c.messages = c.messages.filter((m) => m.userId !== me); for (const p of c.projects) { if (p.madeBy === me) p.madeBy = null; for (const t of p.tasks) { if (t.assigneeId === me) t.assigneeId = null; if (t.doneBy === me) t.doneBy = null; } } },
    async remove(id) { await gate('remove'); s.circles = s.circles.filter((c) => c.id !== id); },
  });
  return s;
}
let ids = 0;
function makePhone(server, me) {
  const disk = new Map();
  const phone = { name: me, disk };
  const boot = (who = me) => {
    phone.app = createCircles({ storage: { getString: (k) => disk.get(k), set: (k, v) => disk.set(k, v) }, remote: server.remoteFor(who ?? me), name: () => phone.name, isOffline: (e) => /network/i.test(e.message), newId: () => `m${++ids}`, now: () => clock });
    if (who) phone.app.signedInAs(who); else phone.app.start();
  };
  boot();
  phone.boot = boot;
  phone.state = () => phone.app.use.getState();
  phone.shown = () => { const { feed, queue, me: who } = phone.state(); return withPending(feed, queue, who); };
  phone.days = (who = me, at = 0) => Object.keys(phone.shown()[at]?.members.find((m) => m.id === who)?.checks ?? {}).sort();
  phone.words = () => phone.shown()[0].messages.map((m) => m.body);
  return phone;
}
const server = makeServer();
const [a, b] = ['a', 'b'].map((id) => makePhone(server, id));
const id = await a.app.create('  Read  ', 30, D1, a.name, 'each');
same('the title is trimmed, the mode kept', [a.shown()[0].title, a.shown()[0].mode], ['Read', 'each']);
await b.app.join(server.circles[0].code, D1, b.name);
same('both are in it', b.shown()[0].members.map((m) => m.id), ['a', 'b']);
same('a wrong code says so', await b.app.join('NOPE', D1, b.name).catch((e) => e.message), 'no_such_circle');

{
  await a.app.refresh();
  const saves = [];
  const { set } = a.disk; a.disk.set = function (k, v) { saves.push(k); return set.call(this, k, v); };
  const { feed } = a.state();
  let heard = 0; const stop = a.app.use.subscribe(() => { heard++; });
  await a.app.refresh();
  same('an answer without news: the same list, nothing drawn, nothing saved', [a.state().feed === feed, heard, saves.length], [true, 0, 0]);
  stop(); delete a.disk.set;
}
ok('ticked', a.app.toggle(id, D1));
same('shown before the server knows', [a.days(), a.state().queue.length], [[D1], 1]);
await a.app.refresh(); await b.app.refresh();
same('seen by the other', b.days('a'), [D1]);
ok('second tap takes it back', !a.app.toggle(id, D1));
await a.app.refresh(); await b.app.refresh();
same('gone for the other', b.days('a'), []);

server.online = false; tick();
b.app.toggle(id, D1); b.app.say(id, '  salam '); b.app.say(id, '   ');
await b.app.refresh();
same('offline', [b.state().state, b.days(), b.words(), b.state().queue.length], ['offline', [D1], ['salam'], 2]);
b.boot();
same('still there after a restart', [b.days(), b.words()], [[D1], ['salam']]);
b.boot(null);
same('and before it is known who is signed in', [b.state().me, b.days(), b.words()], ['b', [D1], ['salam']]);
tick(86400000 * 2);
server.online = true;
await b.app.refresh(); await a.app.refresh();
same('counts for the day it was made', a.days('b'), [D1]);
same('sent once', [a.words(), b.state().queue.length], [['salam'], 0]);

server.lostAnswer = true;
b.app.say(id, 'twice?'); await b.app.refresh(); await b.app.refresh();
same('an answer that got lost sends no second message', server.circles[0].messages.map((m) => m.body), ['salam', 'twice?']);

const D3 = addDays(D1, 2);
server.during = (what) => { if (what === 'check') a.app.toggle(id, D3); };
a.app.toggle(id, D3); await a.app.refresh();
same('a tap while the first is on its way wins', [a.days(), Object.keys(server.circles[0].members[0].checks), a.state().queue.length], [[], [], 0]);
server.during = () => { a.app.toggle(id, D3); };
await a.app.refresh();
same('a tap while the news is read stays', [a.days(), a.state().queue.length], [[D3], 0]);

b.name = 'Sara';
await b.app.refresh(); await a.app.refresh();
same('a new name reaches the others', a.shown()[0].members[1].name, 'Sara');
b.name = undefined; await b.app.refresh();
same('without a name in the profile the old one stays', b.shown()[0].members[1].name, 'Sara');
b.name = 'Sara';

a.app.toggle(id, addDays(D1, 40)); await a.app.refresh();
same('turned down: taken back, and said', [a.days(), a.state().queue.length, a.state().refused], [[D3], 0, 'check']);
a.app.say(id, 'ok'); await a.app.refresh();
same('the next one clears it', a.state().refused, null);

server.online = false;
a.app.toggle(id, D1); await a.app.refresh();
a.boot('z');
same('another account sees none of it', [a.shown(), a.state().queue], [[], []]);
server.online = true; await a.app.refresh();
a.boot('a'); await a.app.refresh();
same('its own queue waited for it', a.days(), [D1, D3]);

// ─── A PROJECT, TWO PHONES ───
const trip = (phone) => phone.shown()[0].projects[0];
const about = (phone) => trip(phone)?.tasks.map((t) => `${t.body} ${t.assigneeId ?? '-'} ${t.doneBy ?? '-'}`);
const both = async () => { await a.app.refresh(); await b.app.refresh(); await a.app.refresh(); };
server.online = false;
const p = b.app.addProject(id, { name: ' Trip ', icon: 'map-pin', color: '#FF9F0A' });
b.app.addTask(id, p, ' tickets ', 'a'); tick(); b.app.addTask(id, p, 'tent', null); b.app.addTask(id, p, '  ', null);
same('made offline', [trip(b).name, about(b), b.state().queue.length], ['Trip', ['tickets a -', 'tent - -'], 3]);
b.boot();
same('and there after a restart', about(b), ['tickets a -', 'tent - -']);
server.online = true; server.lostAnswer = true;
await b.app.refresh(); await both();
same('with its look', [trip(a).icon, trip(a).color], ['map-pin', '#FF9F0A']);
b.app.editProject(id, p, { name: ' Trip ', icon: null, color: '#0A84FF' }); await both();
same('changed for the other too', [trip(a).name, trip(a).icon, trip(a).color], ['Trip', null, '#0A84FF']);
same('the other has it, once', [server.circles[0].projects.length, about(a)], [1, ['tickets a -', 'tent - -']]);
const [tickets, tent] = trip(a).tasks;
tick(); a.app.turnTask(id, p, tickets);
same('ticked at once', about(a)[0], 'tickets a a');
await both();
same('seen by the other, with who did it', about(b)[0], 'tickets a a');
// a's phone runs ten minutes behind: its tap still counts over what it has seen.
clock -= 600000; a.app.turnTask(id, p, trip(a).tasks[0]); await a.app.refresh(); clock += 600000; await both();
same('taken back on a phone whose clock is behind', about(b)[0], 'tickets a -');
// Offline a tick from before, online a newer one by the other.
server.online = false; tick(); b.app.turnTask(id, p, trip(b).tasks[1]); b.app.turnTask(id, p, trip(b).tasks[1]);
server.online = true; tick(); const { queue } = b.state(); b.app.use.setState({ queue: [] }); a.app.turnTask(id, p, tent); await a.app.refresh(); b.app.use.setState({ queue }); await both();
same('an older change that arrives late does not undo it', [about(a)[1], about(b)[1]], ['tent - a', 'tent - a']);
a.app.editTask(id, p, tent.id, { assigneeId: 'b' }); b.app.editTask(id, p, tent.id, { body: 'big tent' }); await both();
same('given by one and renamed by the other', [about(a)[1], about(b)[1]], ['big tent b a', 'big tent b a']);
b.app.removeTask(id, p, tickets.id); await both();
same('a deleted task', about(a), ['big tent b a']);
a.app.turnTask(id, p, tickets); await a.app.refresh();
same('a tick on a deleted task is nothing', [about(a), a.state().queue.length, a.state().refused], [['big tent b a'], 0, null]);
server.online = false; b.app.addTask(id, p, 'late', null); await b.app.refresh();
server.online = true; a.app.removeProject(id, p); await a.app.refresh(); await b.app.refresh();
same('a task for a deleted project is given up, and said', [b.shown()[0].projects, b.state().queue.length, b.state().refused], [[], 0, 'task']);
const p2 = a.app.addProject(id, { name: 'Move' }); a.app.addTask(id, p2, 'boxes', 'b'); await both();

server.online = false;
same('leaving needs a connection', [await b.app.leave(b.shown()[0]).catch((e) => e.message), b.shown().length], ['Network request failed', 1]);
server.online = true;
await b.app.leave(b.shown()[0]); await a.app.refresh();
same('left', [b.shown(), a.shown()[0].members.length], [[], 1]);
same('their tasks stay, for nobody', about(a), ['boxes - -']);
b.app.toggle(id, D3); await b.app.refresh();
same('nothing from outside', [server.circles[0].members.length, b.state().queue.length], [1, 0]);
await b.app.join(server.circles[0].code, D3, b.name); await a.app.refresh();
await a.app.leave(a.shown()[0]); await b.app.refresh();
same('the owner deletes it for everyone', [server.circles, b.shown()], [[], []]);
a.disk.set('a', '{broken'); a.boot();
same('a broken file is an empty one', a.shown(), []);

// ─── WORKSPACES IN TASKS ───
{
  const s = makeServer();
  const [x, y, z] = ['a', 'b', 'c'].map((who) => makePhone(s, who));
  const habit = await x.app.create('Read', 30, D1, x.name, 'team');
  const home = await x.app.create('Home', 365, D1, x.name, 'team', 'tasks');
  const work = await x.app.create('Work', 365, D1, x.name, 'team', 'tasks');
  const codeOf = (which) => s.circles.find((c) => c.id === which).code;
  same('each has its own code', new Set([habit, home, work].map(codeOf)).size, 3);
  await y.app.join(codeOf(home), D1, y.name); await z.app.join(codeOf(work), D1, z.name);
  const [inHome, inWork] = [home, work].map((which) => { const folder = x.app.addProject(which, { name: which }); x.app.addTask(which, folder, `for ${which}`, null); return folder; });
  for (const phone of [x, y, z]) await phone.app.refresh();
  const words = (phone) => phone.shown().flatMap((c) => c.projects.flatMap((f) => f.tasks.map((t) => `${c.title}: ${t.body}`))).sort();
  same('everyone sees the tasks of their own circles only', [words(x), words(y), words(z)], [[`Home: for ${home}`, `Work: for ${work}`], [`Home: for ${home}`], [`Work: for ${work}`]]);
  const task = x.shown().find((c) => c.id === home).projects[0].tasks[0];
  x.app.editTask(home, inHome, task.id, { projectId: inWork }); await x.app.refresh();
  same('a task does not move into another circle', [words(x), x.state().refused], [[`Home: for ${home}`, `Work: for ${work}`], 'edit']);
  y.app.addTask(work, inWork, 'from outside', null); await y.app.refresh(); await z.app.refresh();
  same('nobody outside adds to it', words(z), [`Work: for ${work}`]);
  const tab = (kind) => x.shown().filter((c) => belongsIn(kind, c)).map((c) => c.title).sort();
  same('challenges in Habits, workspaces in Tasks', [tab('habit'), tab('tasks')], [['Read'], ['Home', 'Work']]);
  x.app.addProject(habit, { name: 'old' });
  same('a circle from before with projects stays in both', [tab('habit'), tab('tasks')], [['Read'], ['Home', 'Read', 'Work']]);
  const { kind, ...older } = x.shown().find((c) => c.id === habit);
  ok('one saved before there were two is a challenge', belongsIn('habit', older) && !belongsIn('tasks', { ...older, projects: [] }));
}

// ─── RANDOM ───
let seed = 7;
const random = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return Math.floor((seed / 0x7fffffff) * n); };
for (let run = 0; run < 150; run++) {
  const s = makeServer();
  const phones = ['a', 'b', 'c'].map((who) => makePhone(s, who));
  const c = await phones[0].app.create('r', 30, D1, phones[0].name);
  for (const p of phones.slice(1)) await p.app.join(s.circles[0].code, D1, p.name);
  await phones[0].app.refresh();
  const want = phones.map(() => new Set());
  let said = 0;
  const folders = ['p', 'q'].map((name) => phones[0].app.addProject(c, { name }));
  for (const p of [...phones, ...phones]) await p.app.refresh();
  for (let step = 0; step < 60; step++) {
    const i = random(3); const p = phones[i]; tick();
    const what = random(10); const project = folders[random(2)]; const find = (x) => p.shown()[0].projects.find((f) => f.id === x); const { tasks } = find(project); const task = tasks[random(tasks.length || 1)];
    if (what < 3) { const day = addDays(D1, random(5)); if (p.app.toggle(c, day)) want[i].add(day); else want[i].delete(day); }
    else if (what === 3) { p.app.say(c, `${++said}`); }
    else if (what === 4) s.online = !s.online;
    else if (what === 5) await p.app.refresh();
    else if (what === 7 || (what > 7 && !task)) p.app.addTask(c, project, `t${step}`, [null, 'a', 'b', 'c'][random(4)]);
    else if (what === 8) { const doneBefore = task.doneAt !== null; p.app.turnTask(c, project, task); same(`run ${run}: a tick shows at once`, find(project).tasks.find((t) => t.id === task.id).doneAt !== null, !doneBefore); }
    else if (what === 9) { const how = random(5); if (how === 4) { const to = folders[1 - folders.indexOf(project)]; p.app.editTask(c, project, task.id, { projectId: to }); ok(`run ${run}: moved at once`, find(to).tasks.some((t) => t.id === task.id) && !find(project).tasks.some((t) => t.id === task.id)); } else if (how === 3) p.app.editProject(c, project, { name: `n${step}`, icon: null, color: '#0A84FF' }); else if (how) p.app.editTask(c, project, task.id, random(2) ? { body: `e${step}` } : { assigneeId: 'abc'[random(3)] }); else p.app.removeTask(c, project, task.id); }
    else { await p.app.refresh(); p.boot(); }
    if (random(4) === 0) s.lostAnswer = true;
    same(`run ${run}: own days at once`, p.days().join(), [...want[i]].sort().join());
  }
  s.online = true; s.lostAnswer = false;
  for (const p of [...phones, ...phones]) await p.app.refresh();
  // As JSON, like the real answer: a field without a value and a missing one are the same.
  same(`run ${run}: all alike`, JSON.parse(JSON.stringify(phones.map((p) => p.shown()))), JSON.parse(JSON.stringify(phones.map(() => s.circles))));
  { const all = s.circles[0].projects.flatMap((f) => f.tasks.map((t) => t.id)); same(`run ${run}: every task in one place`, all.length, new Set(all).size); }
  same(`run ${run}: every tick`, phones.map((p, i) => phones[0].days('abc'[i]).join()), want.map((w) => [...w].sort().join()));
  same(`run ${run}: every message once`, s.circles[0].messages.length, said);
  if (failures.length > 5) break;
}

if (failures.length) { console.error(`FAIL — circles: ${failures.length}`); process.exit(1); }
console.log('PASS — circles: days, codes, progress, projects, separate workspaces, the queue, and 150 random runs.');
