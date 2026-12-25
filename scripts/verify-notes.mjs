/**
 * Checks for the Notes and Diary rules that are plain functions: calendar, entry
 * dates, toolbar edits, media references. Runs itself in three time zones.
 *
 * Run: node scripts/verify-notes.mjs   (Node with native TS imports)
 * Exits 0 on PASS, 1 on FAIL.
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ZONES = ['Asia/Tehran', 'America/Los_Angeles', 'Pacific/Auckland'];
if (!process.env.VERIFY_NOTES_ZONE) {
  const failed = ZONES.filter((zone) =>
    spawnSync(process.execPath, ['--no-warnings', fileURLToPath(import.meta.url)], { stdio: 'inherit', env: { ...process.env, TZ: zone, VERIFY_NOTES_ZONE: zone } }).status !== 0);
  console.log(failed.length ? `FAIL — notes rules (${failed.join(', ')})` : `PASS — notes rules in ${ZONES.join(', ')}.`);
  process.exit(failed.length ? 1 : 0);
}

const load = (path) => import(new URL(`../${path}`, import.meta.url));
const { g2j, j2g, shamsiMonthLength } = await load('lib/shamsi.ts');
const { compareEntries, daysAgo, daysSince, entryDateOf, entryTime, pickEntryDate, toYmd } = await load('lib/diaryDate.ts');
const { exportBody, mediaUris, moveMedia, openBody, placeMedia, removeMedia, replaceBlock, splitBody, unplacedMedia, unusedMedia, withoutMedia } = await load('lib/noteMedia.ts');
const { dropAllDrafts, dropDraft, keepDraft, readDrafts } = await load('lib/noteDraft.ts');
const { buildNote, emptyFields, fieldsOf } = await load('lib/noteFields.ts');
const { changeEnd, record, redo, startHistory, typingGroup, undo } = await load('lib/editorHistory.ts');
const { lineDirectionText, stripAllMarkdown } = await load('lib/notesRichText.ts');
const { continueList, toggleBlock, toggleInline } = await load('lib/markdownEdit.ts');

const failures = [];
const check = (label, got, expected) => {
  if (JSON.stringify(got) === JSON.stringify(expected)) return;
  failures.push(label);
  console.log(`  ✗ ${process.env.TZ}: ${label}\n      expected ${JSON.stringify(expected)}\n      got      ${JSON.stringify(got)}`);
};

/** "a [b] c" → text "a b c" with b selected; "a | c" → cursor. ⟦ ⟧ and ¦ so note syntax stays readable. */
const at = (marked) => {
  const cursor = marked.indexOf('¦');
  if (cursor >= 0) return [marked.replace('¦', ''), { start: cursor, end: cursor }];
  const start = marked.indexOf('⟦');
  return [marked.replace('⟦', '').replace('⟧', ''), { start, end: marked.indexOf('⟧') - 1 }];
};
const show = ({ text, selection: { start, end } }) =>
  start === end ? `${text.slice(0, start)}¦${text.slice(start)}` : `${text.slice(0, start)}⟦${text.slice(start, end)}⟧${text.slice(end)}`;

// ─── Calendar ───
for (const [year, days] of [[1399, 30], [1403, 30], [1404, 29], [1405, 29], [1408, 30]]) check(`Esfand ${year}`, shamsiMonthLength(year, 12), days);
check('30 Esfand 1403', j2g(1403, 12, 30), [2025, 3, 20]);
for (let t = Date.UTC(2015, 0, 1); t < Date.UTC(2035, 0, 1); t += 86400000) {
  const d = new Date(t);
  const g = [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()];
  const j = g2j(...g);
  if (String(j2g(...j)) !== String(g) || j[2] > shamsiMonthLength(j[0], j[1])) { check(`round trip ${g}`, j2g(...j), g); break; }
}

// ─── Entry dates ───
const now = new Date(2026, 11, 24, 21, 30).getTime();
const written = { createdAt: now, entryDate: now };
check('re-tapping a day gives no date', pickEntryDate('', now), null);
check('nonsense gives no date', pickEntryDate('2026-1-1', now), null);
check('picking today keeps the hour', pickEntryDate('2026-12-24', now), now);
check('the future becomes today', pickEntryDate('2027-01-02', now), now);
check('picked day stays that day', toYmd(pickEntryDate('2026-12-20', now)), '2026-12-20');
check('every day of a year survives the picker', Array.from({ length: 365 }, (_, i) => toYmd(new Date(2025, 0, 1 + i, 12).getTime())).every((ymd) => toYmd(pickEntryDate(ymd, now)) === ymd), true);
check('yesterday', toYmd(daysAgo(1, now)), '2026-12-23');
check('daysSince', [0, 1, 40, 250].map((n) => daysSince(daysAgo(n, now), now)), [0, 1, 40, 250]);
check('today has a time', entryTime(written), now);
check('backdated has no time', entryTime({ createdAt: now, entryDate: pickEntryDate('2026-12-20', now) }), null);
check('old midnight entry has no time', entryTime({ createdAt: now, entryDate: new Date(2026, 11, 20).getTime() }), null);
check('broken date falls back', [entryDateOf({ createdAt: now, entryDate: null }), entryDateOf({ createdAt: now, entryDate: NaN }), entryDateOf({ createdAt: now })], [now, now, now]);
const order = [
  { id: 'old', createdAt: new Date(2026, 11, 20, 9).getTime() },
  { id: 'late', createdAt: new Date(2026, 11, 22, 23).getTime() },
  { id: 'backdated', createdAt: now, entryDate: new Date(2026, 11, 20).getTime() },
  { id: 'today', ...written },
];
check('order', [...order].sort(compareEntries).map((n) => n.id), ['today', 'late', 'backdated', 'old']);

// ─── Toolbar: lines ───
const block = (label, input, kind, expected) => check(label, show(toggleBlock(...at(input), kind)), expected);
block('bullet keeps the selected word', 'buy ⟦milk⟧ today', 'bullet', '- buy ⟦milk⟧ today');
block('checkbox mid-line marks the line', 'buy milk¦ today', 'check', '[ ] buy milk¦ today');
block('second tap unmarks', '- buy ⟦milk⟧ today', 'bullet', 'buy ⟦milk⟧ today');
block('one marker replaces another', 'a\n- b¦\nc', 'check', 'a\n[ ] b¦\nc');
block('ticked box unmarks', '[x] done¦', 'check', 'done¦');
block('empty note', '¦', 'heading', '# ¦');
block('empty line between', 'a\n¦\nb', 'bullet', 'a\n- ¦\nb');
block('several lines, blank kept', '⟦a\n\nb⟧\nc', 'bullet', '- ⟦a\n\n- b⟧\nc');
block('mixed lines all become bullets', '⟦- a\nb⟧', 'bullet', '- ⟦a\n- b⟧');
block('selection ending at a line break', '⟦a\n⟧b', 'bullet', '- ⟦a\n⟧b');
block('cursor inside the marker', '-¦ a', 'bullet', '¦a');
block('persian', 'خرید ⟦شیر⟧', 'check', '[ ] خرید ⟦شیر⟧');

block('quote', 'a¦', 'quote', '> a¦');
block('quote off', '> a¦', 'quote', 'a¦');
block('quote to bullet', '⟦> a\n> b⟧', 'bullet', '- ⟦a\n- b⟧');
check('quote in previews', [stripAllMarkdown('> سلام\n- a'), lineDirectionText('> سلام')], ['سلام\na', 'سلام']);

// ─── Enter in a list ───
const enter = (label, input, expected) => {
  const [text, { start }] = at(input);
  const edit = continueList(text, `${text.slice(0, start)}\n${text.slice(start)}`, start);
  check(label, edit && show(edit), expected);
};
enter('next bullet', '- a¦', '- a\n- ¦');
enter('ticked box continues unticked', '[x] a¦\nb', '[x] a\n[ ] ¦\nb');
enter('splitting an item', '- ab¦cd', '- ab\n- ¦cd');
enter('empty item ends the list', '- a\n- ¦', '- a\n¦');
enter('empty item in the middle', '- a\n- ¦\nb', '- a\n¦\nb');
enter('after the list ended', '- a\n¦', null);
enter('heading does not repeat', '# a¦', null);
enter('plain text', 'a¦', null);
enter('at the start of an item', '¦- a', null);
check('not an Enter', continueList('- a', '- ab', 3), null);

// ─── Undo / redo ───
const type = (history, texts, gap, from = 0) => texts.reduce((h, text, i) => record(h, text, typingGroup('content', h.present, text), from + i * gap), history);
const quick = type(startHistory(''), ['s', 'sa', 'sal', 'sala', 'salam'], 100);
check('one run, one undo', [undo(quick).present, redo(undo(quick)).present], ['', 'salam']);
check('a pause starts a new step', undo(type(quick, ['salam ', 'salam d'], 100, 5000)).present, 'salam');
check('a new line is a step', undo(type(startHistory('a'), ['ab', 'ab\n'], 10)).present, 'ab');
check('endless typing still splits', type(startHistory(''), Array.from({ length: 200 }, (_, i) => 'x'.repeat(i + 1)), 100).past.length >= 4, true);
check('nothing to undo or redo', [undo(startHistory('a')).present, redo(startHistory('a')).present], ['a', 'a']);
check('typing after undo drops redo', redo(record(undo(quick), 'new', null, 9)).present, 'new');
let many = startHistory(0);
for (let i = 1; i <= 250; i++) many = record(many, i, null, i);
check('100 steps', many.past.length, 100);
let back = many;
while (back.past.length) back = undo(back);
let again = back;
while (again.future.length) again = redo(again);
check('all the way back and forth', [back.present, again.present], [150, 250]);
check('cursor after a change', [changeEnd('buy milk', 'buy'), changeEnd('buy', 'buy milk'), changeEnd('aXc', 'abc'), changeEnd('', '')], [3, 8, 2, 0]);

// ─── Toolbar: words ───
const inline = (label, input, open, close, expected) => check(label, show(toggleInline(...at(input), open, close)), expected);
inline('bold selection', 'buy ⟦milk⟧ today', '**', '**', 'buy **⟦milk⟧** today');
inline('bold again unwraps', 'buy **⟦milk⟧** today', '**', '**', 'buy ⟦milk⟧ today');
inline('bold with markers selected', '⟦**milk**⟧', '**', '**', '⟦milk⟧');
inline('cursor in a word', 'خرید شی¦ر، نان', '**', '**', 'خرید **⟦شیر⟧**، نان');
inline('cursor on nothing', 'a ¦', '**', '**', 'a **¦**');
inline('spaces stay outside', 'a⟦ b ⟧c', '==', '==', 'a ==⟦b⟧== c');
inline('each line on its own', '⟦- a\nb⟧', '=={x}', '==', '- =={x}⟦a==\n=={x}b⟧==');

// ─── Media files ───
const note = (imageUris, audio = []) => ({ imageUris, audio: audio.map((uri) => ({ id: uri, uri, duration: '0:01', name: '' })) });
check('files of a note', mediaUris(note(['/d/a.jpg'], ['/d/b.m4a'])), ['/d/a.jpg', '/d/b.m4a']);
check('files of an old note', mediaUris({}), []);
check('only unused files go', unusedMedia(['/d/a.jpg', '/d/b.m4a', '/d/c.jpg', '/d/c.jpg'], [note(['/d/a.jpg']), note([], ['/other/b.m4a'])]), ['/d/c.jpg']);

// ─── Media inside the text ───
const P = '![photo](a.jpg)';
const Q = '![photo](b.jpg)';
const V = '![voice](v.m4a)';
const holder = note(['/d/a.jpg', '/d/b.jpg'], ['/d/v.m4a']);
const [pa, pb, vo] = unplacedMedia('', holder);
check('nothing placed yet', [pa.name, pb.name, vo.name, vo.kind], ['a.jpg', 'b.jpg', 'v.m4a', 'voice']);
check('a plain note opens unchanged', openBody('x\n\ny', holder), 'x\n\ny');
check('room for text around media', openBody(`${P}\n${Q}\nx\n${V}`, holder), `\n${P}\n\n${Q}\nx\n${V}\n`);
check('opening twice changes nothing', openBody(openBody(`${P}\n${Q}`, holder), holder), openBody(`${P}\n${Q}`, holder));
check('lines of lost files go', openBody('x\n![photo](gone.jpg)\ny', holder), 'x\ny');
const place = (input, added = [pa]) => {
  const [text, { start }] = at(input);
  const r = placeMedia(text, added, start, holder);
  check(`opened body stays valid: ${JSON.stringify(input)}`, openBody(r.content, holder), r.content);
  return `${r.content.slice(0, r.cursor)}¦${r.content.slice(r.cursor)}`;
};
check('place in an empty note', place('¦'), `\n${P}\n¦`);
check('place after the line', place('one tw¦o\nthree'), `one two\n${P}\n¦three`);
check('place at the end', place('one¦'), `one\n${P}\n¦`);
check('place above a line', place('one\n¦two'), `one\n${P}\n¦two`);
check('place above the first line', place('¦one'), `\n${P}\n¦one`);
check('place on an empty line', place('one\n¦\ntwo'), `one\n${P}\n¦two`);
check('place two', place('one¦', [pa, vo]), `one\n${P}\n\n${V}\n¦`);
check('place after a photo', place(`x\n${Q}\n¦`), `x\n${Q}\n\n${P}\n¦`);
const body = `one\n${P}\ntwo\n${V}\n`;
const blocks = splitBody(body, holder);
check('blocks', blocks.map((b) => (b.kind === 'text' ? b.text : b.media.name)), ['one', 'a.jpg', 'two', 'v.m4a', '']);
check('block offsets', blocks.filter((b) => b.kind === 'text').map((b) => body.slice(b.start, b.start + b.text.length)), ['one', 'two', '']);
check('typing in the middle block', replaceBlock(body, blocks[2], 'two!'), `one\n${P}\ntwo!\n${V}\n`);
check('typing in the last block', replaceBlock(body, blocks[4], 'end'), `one\n${P}\ntwo\n${V}\nend`);
check('move up', moveMedia(body, 'a.jpg', 'up', holder), `\n${P}\none\ntwo\n${V}\n`);
check('move down', moveMedia(body, 'a.jpg', 'down', holder), `one\ntwo\n${P}\n\n${V}\n`);
check('top cannot go up', moveMedia(`\n${P}\none`, 'a.jpg', 'up', holder), `\n${P}\none`);
check('bottom cannot go down', moveMedia(body, 'v.m4a', 'down', holder), body);
const gone = removeMedia({ title: 't', content: body, imageUris: holder.imageUris, audio: holder.audio }, 'a.jpg');
check('remove', [gone.content, gone.imageUris, gone.audio.length, gone.title], [`one\ntwo\n${V}\n`, ['/d/b.jpg'], 1, 't']);
check('below the text', unplacedMedia(body, holder).map((m) => m.name), ['b.jpg']);
check('words only', [withoutMedia(body), withoutMedia('a ![photo](a.jpg) b'), stripAllMarkdown(body)], ['one\ntwo\n', 'a ![photo](a.jpg) b', 'one\ntwo\n']);
check('export', exportBody(body, note(['/d/a.jpg'], ['/d/v.m4a'])), 'one\n![](../media/a.jpg)\ntwo\n[v.m4a](../media/v.m4a)\n');
check('old versions keep their files', unusedMedia(['/d/a.jpg', '/d/z.jpg'], [{ ...note([]), history: [note(['/d/a.jpg'])] }]), ['/d/z.jpg']);

// ─── Saving a page ───
const page = { id: 'n1', diary: false, locked: false };
const typed = { ...emptyFields('#fff', ' Work '), title: ' T ', content: ' hello \n' };
const fresh = buildNote(undefined, page, typed, null, now);
check('new note', [fresh.title, fresh.content, fresh.group, fresh.isSealed, fresh.status, fresh.kind, fresh.entryDate], ['T', 'hello', 'work', false, 'active', undefined, undefined]);
check('an empty page makes no note', buildNote(undefined, page, { ...emptyFields('#fff', 'work'), content: ' \n ' }, null, now), null);
check('emptying a note keeps the old one', buildNote(fresh, page, emptyFields('#fff'), null, now), null);
check('no change, no save', buildNote(fresh, page, fieldsOf(fresh), null, now), null);
check('key order is not a change', buildNote(fresh, page, Object.fromEntries(Object.entries(fieldsOf(fresh)).reverse()), null, now), null);
check('a photo alone is a note', buildNote(undefined, page, { ...emptyFields('#fff'), imageUris: ['/a.jpg'] }, null, now)?.imageUris, ['/a.jpg']);
check('locked from the start', buildNote(undefined, { ...page, locked: true }, typed, null, now).isLocked, true);
const kept = buildNote({ ...fresh, isPinned: true, history: [{ content: 'x', savedAt: 1 }], createdAt: 5 }, page, { ...typed, content: 'new' }, null, now);
check('editing keeps the rest', [kept.isPinned, kept.history.length, kept.createdAt, kept.content], [true, 1, 5, 'new']);
const midnight = new Date(2027, 0, 5).getTime();
const sealed = buildNote(undefined, page, { ...typed, group: '' }, midnight, now);
check('sealed', [sealed.isSealed, sealed.unlockDate, sealed.unlockDateStr, sealed.group], [true, midnight, '2027-01-05', 'capsules']);
const opened = buildNote({ ...sealed, isSealed: false, unlockOnChallengeId: 'c1' }, page, { ...typed, content: 'edited' }, null, now);
check('editing an opened capsule leaves no lock behind', [opened.isSealed, opened.unlockDate, opened.unlockDateStr, opened.unlockOnChallengeId], [false, undefined, undefined, undefined]);
const entry = buildNote(undefined, { ...page, diary: true }, { ...typed, mood: 'sun' }, null, now);
check('diary entry', [entry.kind, entry.mood, entry.entryDate], ['diary', 'sun', now]);

// ─── Drafts ───
const memory = (seed = {}) => {
  const map = new Map(Object.entries(seed));
  return { map, getAllKeys: () => [...map.keys()], getString: (k) => map.get(k), set: (k, v) => map.set(k, v), remove: (k) => map.delete(k) };
};
const disk = memory({ 'titan-app-storage-v28': '{}', 'dawn-note-draft:bad': '{"target":', 'dawn-note-draft:odd': '{"target":{"id":"odd"},"fields":{}}' });
const draftOf = (id, savedAt) => ({ target: { ...page, id }, fields: { ...typed, title: id }, savedAt });
keepDraft(disk, draftOf('a', 1));
keepDraft(disk, draftOf('b', 3));
keepDraft(disk, draftOf('a', 2));
check('drafts come back, newest first', readDrafts(disk), [draftOf('b', 3), draftOf('a', 2)]);
check('unreadable drafts are gone, the app data is not touched', disk.getAllKeys().sort(), ['dawn-note-draft:a', 'dawn-note-draft:b', 'titan-app-storage-v28']);
dropDraft(disk, 'b');
check('dropped', readDrafts(disk).map((d) => d.target.id), ['a']);
dropAllDrafts(disk);
check('start fresh', disk.getAllKeys(), ['titan-app-storage-v28']);

process.exit(failures.length ? 1 : 0);
