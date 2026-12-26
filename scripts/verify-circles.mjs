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
const { dayOf, enqueue, isWholeCode, linkFor, logOf, progressOf, readCode, spellCode, withPending } = await import('../lib/circles/rules.ts');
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
const circle = (more) => ({ id: 'c', title: 't', days: 30, startsOn: D1, code: 'ABCDEFGH', ownerId: 'a', members: [member('a')], messages: [], ...more });
same('first day', dayOf(circle(), D1), { n: 1, state: 'running' });
same('last day', dayOf(circle(), addDays(D1, 29)), { n: 30, state: 'running' });
same('day after the last', dayOf(circle(), addDays(D1, 30)).state, 'over');
same('a date behind the creator', dayOf(circle(), addDays(D1, -1)).state, 'soon');
same('across a year and a leap day', dayOf(circle({ startsOn: '2027-12-31', days: 100 }), '2028-03-01').n, 62);
same('progress', progressOf(circle({ members: [member('a', D1, [D1, addDays(D1, 1)]), member('b', addDays(D1, 10), [addDays(D1, 10)])] })), { done: 3, total: 50 });
for (const typed of ['ABCD-EFGH', ' abcd efgh ', linkFor('ABCDEFGH'), `Join!\nCode: X\n${linkFor('ABCDEFGH')}`, 'abcdefghzzz']) same(`code from ${JSON.stringify(typed)}`, readCode(typed), 'ABCDEFGH');
same('spelled', spellCode('ABCDEFGH'), 'ABCD-EFGH');
same('typed letter by letter', [...'abcdefgh'].reduce((text, c) => spellCode(readCode(text + c)), ''), 'ABCD-EFGH');
ok('half a code is not one', !isWholeCode(readCode('ABCD')));
const op = (day, on, at = 1) => ({ kind: 'check', circleId: 'c', day, on, at });
same('only the last tick of a day waits', enqueue(enqueue([], op(D1, true)), op(D1, false, 2)), [op(D1, false, 2)]);
same('other days stay', enqueue([op(addDays(D1, -1), true)], op(D1, true)).length, 2);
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
    async rename(_, name) { await gate('rename'); for (const c of s.circles) for (const m of c.members) if (m.id === me) m.name = name; },
    async create(title, days, today, name) { await gate('create'); const id = `c${s.circles.length}`; s.circles.unshift({ id, title, days, startsOn: today, code: `CODE000${s.circles.length}`, ownerId: me, messages: [], members: [{ ...member(me, today), name }] }); return id; },
    async join(code, today, name) { await gate('join'); const c = s.circles.find((x) => x.code === code); if (!c) throw new Error('no_such_circle'); c.members.push({ ...member(me, today), name }); return c.id; },
    async leave(_, id) { await gate('leave'); const c = s.circles.find((x) => x.id === id); c.members = c.members.filter((m) => m.id !== me); c.messages = c.messages.filter((m) => m.userId !== me); },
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
const id = await a.app.create('  Read  ', 30, D1, a.name);
same('the title is trimmed', a.shown()[0].title, 'Read');
await b.app.join(server.circles[0].code, D1, b.name);
same('both are in it', b.shown()[0].members.map((m) => m.id), ['a', 'b']);
same('a wrong code says so', await b.app.join('NOPE', D1, b.name).catch((e) => e.message), 'no_such_circle');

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
same('turned down: taken back, and said', [a.days(), a.state().queue.length, a.state().refused], [[D3], 0, true]);
a.app.say(id, 'ok'); await a.app.refresh();
same('the next one clears it', a.state().refused, false);

server.online = false;
a.app.toggle(id, D1); await a.app.refresh();
a.boot('z');
same('another account sees none of it', [a.shown(), a.state().queue], [[], []]);
server.online = true; await a.app.refresh();
a.boot('a'); await a.app.refresh();
same('its own queue waited for it', a.days(), [D1, D3]);

server.online = false;
same('leaving needs a connection', [await b.app.leave(b.shown()[0]).catch((e) => e.message), b.shown().length], ['Network request failed', 1]);
server.online = true;
await b.app.leave(b.shown()[0]); await a.app.refresh();
same('left', [b.shown(), a.shown()[0].members.length], [[], 1]);
b.app.toggle(id, D3); await b.app.refresh();
same('nothing from outside', [server.circles[0].members.length, b.state().queue.length], [1, 0]);
await b.app.join(server.circles[0].code, D3, b.name); await a.app.refresh();
await a.app.leave(a.shown()[0]); await b.app.refresh();
same('the owner deletes it for everyone', [server.circles, b.shown()], [[], []]);
a.disk.set('a', '{broken'); a.boot();
same('a broken file is an empty one', a.shown(), []);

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
  for (let step = 0; step < 40; step++) {
    const i = random(3); const p = phones[i]; tick();
    const what = random(7);
    if (what < 3) { const day = addDays(D1, random(5)); if (p.app.toggle(c, day)) want[i].add(day); else want[i].delete(day); }
    else if (what === 3) { p.app.say(c, `${++said}`); }
    else if (what === 4) s.online = !s.online;
    else if (what === 5) await p.app.refresh();
    else { await p.app.refresh(); p.boot(); }
    if (random(4) === 0) s.lostAnswer = true;
    same(`run ${run}: own days at once`, p.days().join(), [...want[i]].sort().join());
  }
  s.online = true; s.lostAnswer = false;
  for (const p of [...phones, ...phones]) await p.app.refresh();
  same(`run ${run}: all alike`, phones.map((p) => p.shown()), phones.map(() => s.circles));
  same(`run ${run}: every tick`, phones.map((p, i) => phones[0].days('abc'[i]).join()), want.map((w) => [...w].sort().join()));
  same(`run ${run}: every message once`, s.circles[0].messages.length, said);
  if (failures.length > 5) break;
}

if (failures.length) { console.error(`FAIL — circles: ${failures.length}`); process.exit(1); }
console.log('PASS — circles: days, codes, the queue, and 150 random runs.');
