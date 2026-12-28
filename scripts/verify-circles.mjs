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
      else if (o.kind === 'section') { if (!p) throw new Refused('foreign key'); p.sections ??= []; if (!p.sections.some((x) => x.id === o.id)) { if (p.sections.length >= 20) throw new Refused('too_many_sections'); p.sections.push({ id: o.id, name: o.name, at: Math.min(o.at, clock) }); } }
      else if (o.kind === 'sectionEdit' || o.kind === 'sectionGone') {
        // The separator by its own id, in whichever project it is.
        const sp = c?.projects.find((x) => (x.sections ?? []).some((y) => y.id === o.id));
        if (sp && o.kind === 'sectionEdit') sp.sections.find((y) => y.id === o.id).name = o.name;
        if (sp && o.kind === 'sectionGone') { sp.sections = sp.sections.filter((y) => y.id !== o.id); for (const k of sp.tasks) if (k.sectionId === o.id) k.sectionId = null; }
      }
      else if (o.kind === 'task') { if (!p) throw new Refused('foreign key'); if (o.sectionId && !(p.sections ?? []).some((x) => x.id === o.sectionId)) throw new Refused('foreign key'); if (!t) p.tasks.push({ id: o.id, body: o.body, assigneeId: c.members.some((m) => m.id === o.assigneeId) ? o.assigneeId : null, at: Math.min(o.at, clock), doneAt: null, doneBy: null, turnedAt: 0, ...(o.sectionId ? { sectionId: o.sectionId } : {}) }); }
      else if (o.kind === 'edit') {
        const { projectId: to, ...patch } = o.patch;
        if (t && to !== undefined && to !== p.id) { const q = c.projects.find((x) => x.id === to); if (!q) throw new Refused('foreign key'); p.tasks = p.tasks.filter((x) => x !== t); q.tasks.push(t); if (patch.sectionId === undefined) t.sectionId = null; }
        if (t && patch.sectionId && !(c.projects.find((x) => x.tasks.includes(t)).sections ?? []).some((x) => x.id === patch.sectionId)) throw new Refused('foreign key');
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
// ─── TOOLS FOR A WORK PROJECT: separators, status, dates, steps, filters ───
{
  const { countsOf, matches, partsOf, isOverdue, stepsOf, sharedMine, newlyGiven } = await import('../lib/circles/rules.ts');
  const T = (id, more = {}) => ({ id, body: id, assigneeId: null, at: Number(id.replace(/\D/g, '')) || 0, doneAt: null, doneBy: null, turnedAt: 0, ...more });
  const project = { id: 'p', name: 'P', madeBy: 'a', at: 1, sections: [{ id: 's2', name: 'Launch', at: 7 }, { id: 's1', name: 'Design', at: 3 }], tasks: [T('t1'), T('t2', { sectionId: 's1' }), T('t3', { sectionId: 's2' }), T('t4', { sectionId: 'gone' }), T('t5', { sectionId: 's1' })] };
  const names = (parts, keepEmpty) => partsOf(project, parts, keepEmpty).map((p) => `${p.section?.name ?? '-'}:${p.tasks.map((t) => t.id).join('')}`);
  same('parts: the loose first, then each separator in the order it was made; a task of a deleted one is loose', names(project.tasks), ['-:t1t4', 'Design:t2t5', 'Launch:t3']);
  same('an empty separator shows unless a filter hides it', [names([]).length, names([], false)], [3, ['-:']]);
  const today = '2026-12-28';
  const mix = [T('a1', { assigneeId: 'me', dueOn: '2026-12-27' }), T('a2', { dueOn: today }), T('a3', { status: 'blocked', assigneeId: 'me' }), T('a4', { doneAt: 5, dueOn: '2026-01-01', status: 'blocked' }), T('a5')];
  same('overdue is open and before today', mix.map((t) => isOverdue(t, today)), [true, false, false, false, false]);
  same('filters', ['mine', 'overdue', 'blocked', 'all'].map((f) => mix.filter((t) => matches(t, f, 'me', today)).map((t) => t.id).join('')), ['a1a3', 'a1', 'a3a4', 'a1a2a3a4a5']);
  same('counts leave out what is done', countsOf([{ ...project, tasks: mix }], 'me', today), { all: 4, mine: 2, overdue: 1, blocked: 1 });
  same('a task from before these existed has none of it', [stepsOf(T('x')), isOverdue(T('x'), today)], [[], false]);

  // What is given to me, in all the circles for tasks.
  {
    const mineOf = (id, more = {}) => T(id, { assigneeId: 'me', ...more });
    const one = (id, title, kind, tasks, projectName = 'P') => circle({ id, title, kind, projects: [{ ...project, id: `${id}p`, name: projectName, color: '#0EA5E9', sections: [], tasks }] });
    const list = [
      one('c1', 'Team', 'tasks', [mineOf('m1', { dueOn: '2027-01-02' }), T('other', { assigneeId: 'sara' }), mineOf('m2'), mineOf('done', { doneAt: 5 }), mineOf('m3', { dueOn: '2026-12-30' })]),
      circle({ id: 'c3', title: 'Old', projects: [{ ...project, id: 'op', name: 'Kept', sections: [], tasks: [mineOf('old1')] }] }),
    ];
    same('only open tasks that are mine, in the circles for tasks and in one from before with projects', sharedMine(list, 'me').map((m) => m.id), ['m3', 'm1', 'old1', 'm2']);
    same('it says where each comes from', (({ circleTitle, projectName, color }) => [circleTitle, projectName, color])(sharedMine(list, 'me')[0]), ['Team', 'P', '#0EA5E9']);
    same('nobody signed in: none', sharedMine(list, null), []);
    const now = sharedMine(list, 'me');
    same('news: nothing before there is a list to compare with', newlyGiven(now, null), []);
    same('news: only what was not there', newlyGiven(now, new Set(['m1', 'm2', 'old1'])).map((m) => m.id), ['m3']);
    same('news: nothing when all was known', newlyGiven(now, new Set(now.map((m) => m.id))), []);
    // What I give myself is in the list at once, so it is never news.
    const mineNow = sharedMine(withPending([list[0]], [{ kind: 'edit', circleId: 'c1', projectId: 'c1p', id: 'other', patch: { assigneeId: 'me' } }], 'me'), 'me').map((m) => m.id);
    same('given to myself: in the list before the server answers', mineNow.includes('other'), true);
  }

  // The queue: separators, and what waits for them.
  const at = { circleId: 'c' };
  const sec = { kind: 'section', ...at, projectId: 'p', id: 's9', name: 'New', at: 9 };
  const inSec = { kind: 'task', ...at, projectId: 'p', id: 'k1', body: 'k', assigneeId: null, at: 10, sectionId: 's9' };
  const moveIn = { kind: 'edit', ...at, projectId: 'p', id: 'k2', patch: { sectionId: 's9' } };
  const gone = { kind: 'sectionGone', ...at, projectId: 'p', id: 's9' };
  const q = enqueue(enqueue(enqueue([sec], inSec), moveIn), gone);
  same('a separator deleted before it was sent: its making and renaming are not sent', q.map((o) => o.kind), ['task', 'edit', 'sectionGone']);
  same('and what waited to stand under it goes without one', [q[0].sectionId, q[1].patch.sectionId], [null, null]);
  const e = (patch) => ({ kind: 'edit', ...at, projectId: 'p', id: 'k1', patch });
  same('changes to one task in a row are one', enqueue(enqueue([], e({ status: 'doing' })), e({ dueOn: '2027-01-01' })).map((o) => o.patch), [{ status: 'doing', dueOn: '2027-01-01' }]);
  same('another task in between: kept apart', enqueue(enqueue(enqueue([], e({ status: 'doing' })), { ...e({ notes: 'x' }), id: 'k9' }), e({ dueOn: null })).length, 3);
  const circ = circle({ projects: [{ ...project, tasks: [T('k2')] }] });
  const shown = withPending([circ], [{ ...sec, id: 's9' }, { kind: 'task', ...at, projectId: 'p', id: 'k3', body: 'k3', assigneeId: null, at: 11, sectionId: 's9' }, { kind: 'edit', ...at, projectId: 'p', id: 'k2', patch: { sectionId: 's9', status: 'blocked', blockedNote: 'price list', steps: [{ id: '1', text: 'one', done: true }] } }], 'a')[0].projects[0];
  same('offline: the separator, a task under it, a task given a status and steps', [shown.sections.map((x) => x.name).sort(), shown.tasks.map((t) => [t.id, t.sectionId ?? null, t.status ?? null])], [['Design', 'Launch', 'New'], [['k2', 's9', 'blocked'], ['k3', 's9', null]]]);
  const away = withPending([{ ...circ, projects: [{ ...project, tasks: [T('k2', { sectionId: 's1' })], sections: [{ id: 's1', name: 'D', at: 1 }] }, { ...project, id: 'q', sections: [], tasks: [] }] }], [{ kind: 'edit', ...at, projectId: 'p', id: 'k2', patch: { projectId: 'q' } }], 'a')[0].projects;
  same('a task moved to another project leaves its separator behind', away.map((p) => [p.id, p.tasks.map((t) => t.sectionId ?? null)]), [['p', []], ['q', [null]]]);

  // Two phones and a server: it all arrives, offline too.
  const s = makeServer();
  const [x, y] = ['a', 'b'].map((who) => makePhone(s, who));
  const home = await x.app.create('Work', 365, D1, x.name, 'team', 'tasks');
  await y.app.join(s.circles[0].code, D1, y.name);
  const folder = x.app.addProject(home, { name: 'Launch' });
  const des = x.app.addSection(home, folder, 'Design');
  x.app.addTask(home, folder, 'Offer page', 'b', des);
  await x.app.refresh(); await y.app.refresh();
  const work = (phone) => phone.shown()[0].projects[0];
  same('the other phone sees the separator and the task under it', [work(y).sections.map((z) => z.name), work(y).tasks.map((t) => [t.body, t.sectionId === des, t.assigneeId])], [['Design'], [['Offer page', true, 'b']]]);
  const t1 = work(x).tasks[0].id;
  const sent = s.sent;
  x.app.editTask(home, folder, t1, { status: 'doing' }); x.app.editTask(home, folder, t1, { dueOn: '2027-01-03' }); x.app.editTask(home, folder, t1, { steps: [{ id: 's', text: 'draft', done: false }] });
  x.app.editTask(home, folder, t1, { priority: 'high', notes: 'two prices' });
  await x.app.refresh(); await y.app.refresh();
  same('five changes in a row: two requests at most (the first was already on its way)', s.sent - sent <= 2, true);
  same('and they arrive', (({ status, dueOn, steps, priority, notes }) => ({ status, dueOn, steps, priority, notes }))(work(y).tasks[0]), { status: 'doing', dueOn: '2027-01-03', steps: [{ id: 's', text: 'draft', done: false }], priority: 'high', notes: 'two prices' });
  y.app.editTask(home, folder, t1, { status: null, dueOn: null, priority: null, notes: null });
  await y.app.refresh(); await x.app.refresh();
  same('a null clears it', (({ status, dueOn, priority, notes }) => [status, dueOn, priority, notes])(work(x).tasks[0]), [null, null, null, null]);
  x.app.renameSection(home, folder, des, 'Build'); await x.app.refresh(); await y.app.refresh();
  same('renamed for both', [work(x).sections[0].name, work(y).sections[0].name], ['Build', 'Build']);
  // Offline: a separator, a task in it, then the separator is deleted: nothing is refused, the task stays.
  s.online = false;
  const tmp = x.app.addSection(home, folder, 'Later');
  x.app.addTask(home, folder, 'Under Later', null, tmp);
  x.app.removeSection(home, folder, tmp);
  same('offline: the task is there, without the separator that went', work(x).tasks.map((t) => [t.body, t.sectionId ?? null]).sort(), [['Offer page', des], ['Under Later', null]]);
  s.online = true; await x.app.refresh(); await y.app.refresh();
  same('online again: nothing was refused, the other phone has the same', [x.state().refused, work(y).sections.map((z) => z.name), work(y).tasks.map((t) => [t.body, t.sectionId ?? null]).sort()], [null, ['Build'], [['Offer page', des], ['Under Later', null]]]);
  x.app.removeSection(home, folder, des); await x.app.refresh(); await y.app.refresh();
  same('a separator that goes keeps its tasks', [work(y).sections.length, work(y).tasks.map((t) => t.sectionId ?? null)], [0, [null, null]]);
}

// ─── PHASE TWO: ORDER, COMMENTS, ARCHIVE, TEMPLATES, ROLES ───
{
  const { SEPARATOR, activityOf, canWrite, inUse, keptOf, partsOf, placement, settle, sharedMine, templateOf } = await import('../lib/circles/rules.ts');
  const T = (id, more = {}) => ({ id, body: id, assigneeId: null, at: Number(id.slice(1)) * 10, doneAt: null, doneBy: null, turnedAt: 0, ...more });
  const P = (more = {}) => ({ id: 'p', name: 'P', madeBy: 'a', at: 1, sections: [{ id: 's1', name: 'Design', at: 30 }, { id: 's2', name: 'Launch', at: 70 }], tasks: [T('t1'), T('t2', { sectionId: 's1' }), T('t3', { sectionId: 's2' }), T('t5', { sectionId: 's1' }), T('t6', { sectionId: 's1' })], ...more });
  // The order: where it was dragged to, else when it was written.
  same('a dragged task stands by its place, the others by when they were written', tasksOf(P({ tasks: [T('t1'), T('t2'), T('t3', { pos: -1 })] })).open.map((t) => t.id), ['t3', 't1', 't2']);
  same('the same place: by id', tasksOf(P({ tasks: [T('tb', { pos: 5 }), T('ta', { pos: 5 })] })).open.map((t) => t.id), ['ta', 'tb']);
  same('separators follow their place too', partsOf(P({ sections: [{ id: 's1', name: 'A', at: 30, pos: 99 }, { id: 's2', name: 'B', at: 70 }] }), []).map((x) => x.section?.name ?? '-'), ['-', 'B', 'A']);
  // What a drop changes.
  const project = P();
  same('into the middle of a part: between the two', placement(project, ['t1', SEPARATOR + 's1', 't2', 't6', 't5', SEPARATOR + 's2', 't3'], 't6'), { task: { id: 't6', patch: { pos: 35 } } });
  same('first of its part: just before the next', placement(project, ['t1', SEPARATOR + 's1', 't6', 't2', 't5', SEPARATOR + 's2', 't3'], 't6'), { task: { id: 't6', patch: { pos: 19 } } });
  same('last of its part: just after the previous', placement(project, ['t1', SEPARATOR + 's1', 't5', 't6', 't2', SEPARATOR + 's2', 't3'], 't2'), { task: { id: 't2', patch: { pos: 61 } } });
  same('across a separator: its new separator comes with it', placement(project, [SEPARATOR + 's1', 't2', 't5', 't6', SEPARATOR + 's2', 't1', 't3'], 't1'), { task: { id: 't1', patch: { pos: 29, sectionId: 's2' } } });
  same('above every separator: none, and alone there it keeps its place', placement(project, ['t2', SEPARATOR + 's1', 't1', 't5', 't6', SEPARATOR + 's2', 't3'], 't2'), { task: { id: 't2', patch: { pos: 20, sectionId: null } } });
  same('dropped into another part, between two there', placement(project, ['t1', SEPARATOR + 's1', SEPARATOR + 's2', 't3', 't2', 't5', 't6'], 't2'), { task: { id: 't2', patch: { pos: 40, sectionId: 's2' } } });
  same('a separator goes between the ones around it', placement(project, [SEPARATOR + 's2', 't3', SEPARATOR + 's1', 't2'], SEPARATOR + 's2'), { section: { id: 's2', pos: 29 } });
  same('a separator to the end', placement(project, ['t2', SEPARATOR + 's2', 't3', SEPARATOR + 's1'], SEPARATOR + 's1').section.pos, 71);
  same('what is not there is not placed', [placement(project, ['t1'], 'zz'), placement(project, ['t1', 'zz'], 'zz')], [null, null]);
  {
    // Two writing at once on the same key still end with one order, which is the same on every phone.
    const tied = P({ tasks: [T('t1', { pos: 5 }), T('t2', { pos: 5 }), T('t3', { pos: 5 })] });
    const move = placement(tied, ['t1', 't3', 't2'], 't3');
    ok('between equals: after the first', move.task.patch.pos > 5);
  }
  // The queue.
  const base = { circleId: 'c', projectId: 'p' };
  same('a name and a place for a separator are one request', enqueue([{ kind: 'sectionEdit', ...base, id: 's1', name: 'New' }, { kind: 'task', ...base, id: 'x', body: 'x', assigneeId: null, at: 1 }], { kind: 'sectionEdit', ...base, id: 's1', pos: 3 }), [{ kind: 'sectionEdit', ...base, id: 's1', name: 'New', pos: 3 }, { kind: 'task', ...base, id: 'x', body: 'x', assigneeId: null, at: 1 }]);
  const word = { kind: 'comment', ...base, taskId: 't1', id: 'k1', body: 'hello', at: 5 };
  same('a comment taken back before it was sent: only the taking back is left', enqueue([word], { kind: 'commentGone', ...base, taskId: 't1', id: 'k1' }).map((o) => o.kind), ['commentGone']);
  same('a task that goes takes the comments waiting on it', enqueue([word, { ...word, id: 'k2', taskId: 't2' }], { kind: 'taskGone', ...base, id: 't1' }).map((o) => [o.kind, o.id]), [['comment', 'k2'], ['taskGone', 't1']]);
  // Comments before the server has them.
  const circ = circle({ projects: [P({ tasks: [T('t1', { comments: [{ id: 'k0', userId: 'b', body: 'old', at: 1 }] })] })], members: [member('a'), member('b')] });
  const shown = (queue) => withPending([circ], queue, 'a')[0].projects[0].tasks[0].comments.map((k) => [k.id, k.userId, !!k.waiting]);
  same('a comment waiting is shown as waiting, after the others', shown([word]), [['k0', 'b', false], ['k1', 'a', true]]);
  same('sent twice it is one', shown([word, word]), [['k0', 'b', false], ['k1', 'a', true]]);
  same('taken back, an old one goes at once', shown([{ kind: 'commentGone', ...base, taskId: 't1', id: 'k0' }]), []);
  same('the server has taken it: no longer waiting', settle([circ], word, 'a')[0].projects[0].tasks[0].comments.map((k) => [k.id, !!k.waiting]), [['k0', false], ['k1', false]]);
  same('a place sent but not yet answered', withPending([circ], [{ kind: 'edit', ...base, id: 't1', patch: { pos: 3 } }, { kind: 'sectionEdit', ...base, id: 's1', pos: 4 }], 'a')[0].projects[0].tasks[0].pos, 3);
  // Archive and templates.
  const kept = [P({ id: 'u', name: 'Use' }), P({ id: 'ar', name: 'Old', state: 'archived', at: 3 }), P({ id: 'te', name: 'Tpl', state: 'template' }), P({ id: 'ar2', name: 'Older', state: 'archived', at: 2 })];
  const cw = circle({ kind: 'tasks', projects: kept });
  same('in use, and kept: templates first, then the newest archived', [inUse(cw).map((x) => x.id), keptOf(cw).map((x) => x.id)], [['u'], ['te', 'ar', 'ar2']]);
  same('nothing is asked of anyone in an archived project or a template', sharedMine([circle({ kind: 'tasks', projects: [P({ id: 'u', tasks: [T('t1', { assigneeId: 'a' })] }), P({ id: 'ar', state: 'archived', tasks: [T('t2', { assigneeId: 'a' })] }), P({ id: 'te', state: 'template', tasks: [T('t3', { assigneeId: 'a' })] })] })], 'a').map((m) => m.id), ['t1']);
  same('a state change waits in the queue and shows', withPending([cw], [{ kind: 'projectEdit', circleId: 'c', id: 'u', patch: { state: 'archived' } }], 'a')[0].projects.map((x) => x.state ?? null), ['archived', 'archived', 'template', 'archived']);
  same('nothing is asked of someone who only looks', sharedMine([circle({ kind: 'tasks', members: [{ ...member('a'), role: 'viewer' }], projects: [P({ tasks: [T('t1', { assigneeId: 'a' })] })] })], 'a'), []);
  // Roles.
  const roles = circle({ members: [{ ...member('a') }, { ...member('b'), role: 'viewer' }, { ...member('c'), role: 'member' }] });
  same('who writes: owners, members, those from before roles, and a list that is not read yet', [canWrite(roles, 'a'), canWrite(roles, 'b'), canWrite(roles, 'c'), canWrite(roles, null)], [true, false, true, true]);
  // What a copy takes.
  const done = P({ tasks: [T('t2', { sectionId: 's1', doneAt: 9, doneBy: 'a', assigneeId: 'b', dueOn: '2027-01-01', status: 'blocked', steps: [{ id: 'x', text: 'one', done: true }], notes: 'n' }), T('t1', { sectionId: 'gone', pos: -1 }), T('t3', { sectionId: 's2' })] });
  same('a template keeps the words, the steps and the notes, in order, and nothing of who and when', templateOf(done), { sections: [{ id: 's1', name: 'Design' }, { id: 's2', name: 'Launch' }], tasks: [{ body: 't1', sectionId: null, steps: [], notes: null }, { body: 't2', sectionId: 's1', steps: ['one'], notes: 'n' }, { body: 't3', sectionId: 's2', steps: [], notes: null }] });
  {
    const sent = [];
    let n = 0;
    const app = createCircles({ storage: { getString: () => undefined, set() {} }, remote: { feed: async () => [], work: async (o) => { sent.push(o); }, check: async () => {}, say: async () => {}, rename: async () => {}, create: async () => 'x', join: async () => 'x', leave: async () => {}, remove: async () => {}, setRole: async () => {} }, name: () => 'me', isOffline: () => false, newId: () => `id${++n}`, now: () => 1000 });
    app.signedInAs('me');
    const id = app.copyProject('c', done, { name: 'Copy', icon: null, color: '#000000' });
    await app.refresh();
    same('a copy: the project, each separator with its place, each task with its place', sent.map((o) => `${o.kind}${o.kind === 'edit' ? ':' + o.patch.pos : o.kind === 'sectionEdit' ? ':' + o.pos : ''}`), ['project', 'section', 'sectionEdit:0', 'section', 'sectionEdit:1', 'task', 'edit:0', 'task', 'edit:1', 'task', 'edit:2']);
    const tasks = sent.filter((o) => o.kind === 'task');
    const sections = sent.filter((o) => o.kind === 'section');
    same('the tasks stand in the new separators, nobody has them', [id, tasks.map((o) => [o.body, o.sectionId ?? null, o.assigneeId, o.projectId === id]), sent.find((o) => o.patch?.steps)?.patch.steps.map((x) => x.done)], [id, [['t1', null, null, true], ['t2', sections[0].id, null, true], ['t3', sections[1].id, null, true]], [false]]);
    same('the notes come along', sent.find((o) => o.kind === 'edit' && o.patch.notes)?.patch.notes, 'n');
    app.addComment('c', 'p', 't1', '  hello '); app.addComment('c', 'p', 't1', '   ');
    same('a comment is trimmed, an empty one is nothing', app.use.getState().queue.map((o) => o.kind === 'comment' ? o.body : o.kind).slice(-1), ['hello']);
  }
  // What happened.
  const act = (id, at) => ({ id, kind: 'done', userId: 'a', otherId: null, taskId: 't1', body: 'x', at });
  same('newest first, as many as asked', activityOf(P({ activity: [act('a', 1), act('b', 3), act('c', 2)] }), 2).map((x) => x.id), ['b', 'c']);
  same('none yet', activityOf(P()), []);
}

console.log('PASS — circles: days, codes, progress, projects, tools for tasks, separate workspaces, the queue, and 150 random runs.');
