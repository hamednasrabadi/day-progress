/**
 * Checks for the Notes and Diary rules that are plain functions: calendar, entry
 * dates, the diary's days, toolbar edits, formatting, taps, media references, pages. Runs itself in three time zones.
 *
 * Run: node scripts/verify-notes.mjs   (Node with native TS imports)
 * Exits 0 on PASS, 1 on FAIL.
 */
import { spawnSync } from 'node:child_process';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const ZONES = ['Asia/Tehran', 'America/Los_Angeles', 'Pacific/Auckland'];
if (!process.env.VERIFY_NOTES_ZONE) {
  const failed = ZONES.filter((zone) =>
    spawnSync(process.execPath, ['--no-warnings', fileURLToPath(import.meta.url)], { stdio: 'inherit', env: { ...process.env, TZ: zone, VERIFY_NOTES_ZONE: zone } }).status !== 0);
  console.log(failed.length ? `FAIL — notes rules (${failed.join(', ')})` : `PASS — notes rules in ${ZONES.join(', ')}.`);
  process.exit(failed.length ? 1 : 0);
}

// The app's own imports have no extension; Node wants one.
registerHooks({
  resolve(name, context, next) {
    try { return next(name, context); } catch (error) { if (!name.startsWith('.')) throw error; return next(`${name}.ts`, context); }
  },
});

const load = (path) => import(new URL(`../${path}`, import.meta.url));
const { g2j, j2g, shamsiMonthLength } = await load('lib/shamsi.ts');
const { compareEntries, daysAgo, daysSince, entryDateOf, entryTime, pickEntryDate, toYmd } = await load('lib/diaryDate.ts');
const { exportBody, mediaUris, moveMedia, openBody, placeMedia, removeMedia, replaceBlock, splitBody, unplacedMedia, unusedMedia, withoutMedia } = await load('lib/noteMedia.ts');
const { dropAllDrafts, dropDraft, keepDraft, readDrafts } = await load('lib/noteDraft.ts');
const { diaryRows, entriesByDay, monthOf, turnTo, weekOf } = await load('lib/diaryDays.ts');
const { buildNote, emptyFields, fieldsOf, isWordless } = await load('lib/noteFields.ts');
const { changeEnd, record, redo, startHistory, typingGroup, undo } = await load('lib/editorHistory.ts');
const { lineDirectionText, liveSpans, stripAllMarkdown, tapOffset } = await load('lib/notesRichText.ts');
const { continueList, joinBack, startBlock, toggleBlock, toggleCheck, toggleInline } = await load('lib/markdownEdit.ts');
const { pagesByNote, rootOf, withoutPages, withPages } = await load('lib/notePages.ts');
const { videosThatFit } = await load('lib/videoBudget.ts');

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

// ─── Typing a format ───
const edited = (r) => r && `${r.text.slice(0, r.selection.start)}¦${r.text.slice(r.selection.end)}`;
const spaced = (input) => { const [text, { start }] = at(input); return edited(startBlock(text, start)); };
check('[] and a space', spaced('milk\n[] ¦bread'), 'milk\n[ ] ¦bread');
check('- [ ] and a space', spaced('- [ ] ¦'), '[ ] ¦');
check('[x] stays as typed', spaced('[x] ¦'), null);
check('* and a space', spaced('* ¦tea'), '- ¦tea');
check('a space in a sentence', spaced('a [] ¦'), null);
const joined = (input) => { const [text, { start }] = at(input); return edited(joinBack(text, start)); };
check('backspace unmakes an item', joined('a\n[ ] ¦b\nc'), 'a\n¦b\nc');
check('backspace unmakes a ticked item', joined('[x] ¦b'), '¦b');
check('backspace joins the line to the item above', joined('[ ] a\n¦b'), '[ ] a¦b');
check('backspace at the very top', joined('¦a'), null);
check('tick', toggleCheck('a\n[ ] b\n[ ] c', 6), 'a\n[x] b\n[ ] c');
check('untick', toggleCheck('[X] b', 4), '[ ] b');
check('a heading above an empty first line', toggleBlock('\nabc', { start: 0, end: 0 }, 'bullet').text, '- \nabc');

// ─── Formatting while typing ───
const sample = 'plain\n# Big **bold**\n- one ==two==\n> said =={pink}so **much**==\nhttps://a.b/c **open\n**بولد** ==\n';
check('the styled words are exactly the typed ones', liveSpans(sample).map((r) => r.text).join(''), sample);
check('nothing typed', liveSpans(''), []);
check('plain text is one run', liveSpans('a\nb\n\nc'), [{ text: 'a\nb\n\nc' }]);
check('a heading', liveSpans('# a'), [{ line: 'heading', mark: true, text: '# ' }, { line: 'heading', text: 'a' }]);
check('bold', liveSpans('a **b**'), [{ text: 'a ' }, { mark: true, text: '**' }, { bold: true, text: 'b' }, { mark: true, text: '**' }]);
check('bold that is not closed yet', liveSpans('**b'), [{ text: '**b' }]);
check('both at once', liveSpans('==a **b**==').filter((r) => !r.mark), [{ highlight: '#FACC15', text: 'a ' }, { highlight: '#FACC15', bold: true, text: 'b' }]);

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
const gone = removeMedia({ title: 't', content: body, imageUris: holder.imageUris, audio: holder.audio, videos: [] }, 'a.jpg');
check('remove', [gone.content, gone.imageUris, gone.audio.length, gone.title], [`one\ntwo\n${V}\n`, ['/d/b.jpg'], 1, 't']);
check('below the text', unplacedMedia(body, holder).map((m) => m.name), ['b.jpg']);
check('words only', [withoutMedia(body), withoutMedia('a ![photo](a.jpg) b'), stripAllMarkdown(body)], ['one\ntwo\n', 'a ![photo](a.jpg) b', 'one\ntwo\n']);
check('export', exportBody(body, note(['/d/a.jpg'], ['/d/v.m4a'])), 'one\n![](../media/a.jpg)\ntwo\n[v.m4a](../media/v.m4a)\n');
check('old versions keep their files', unusedMedia(['/d/a.jpg', '/d/z.jpg'], [{ ...note([]), history: [note(['/d/a.jpg'])] }]), ['/d/z.jpg']);

// ─── Checklist items are blocks of their own ───
const items = splitBody('top\n[ ] a\n[x] b\n\nend\n[ ] ', holder);
check('blocks with items', items.map((b) => [b.kind, b.text, b.checked]), [['text', 'top', undefined], ['check', 'a', false], ['check', 'b', true], ['text', '\nend', undefined], ['check', '', false]]);
check('offsets with items', items.map((b) => b.start), [0, 8, 14, 16, 25]);
check('typing in an item', replaceBlock('top\n[ ] a\n[x] b', { text: 'a', start: 8 }, 'milk'), 'top\n[ ] milk\n[x] b');
check('only an item', splitBody('[ ] a', holder).map((b) => b.kind), ['check']);
check('an item, a photo, an item', splitBody(`[ ] a\n${P}\n[ ] b`, holder).map((b) => b.kind), ['check', 'media', 'check']);
check('an item under a photo at the top', splitBody(openBody(`${P}\n[ ] b`, holder), holder).map((b) => b.kind), ['text', 'media', 'check']);

// ─── Videos ───
const clip = { id: 'v1', uri: '/d/video_1.mp4', duration: '0:07', round: true };
const film = { ...note(['/d/a.jpg']), videos: [clip] };
const [, vid] = unplacedMedia('', film);
check('a video is media', [vid.kind, vid.name, vid.clip.round], ['video', 'video_1.mp4', true]);
const withVideo = placeMedia('one', [vid], 3, film).content;
check('place a video', withVideo, 'one\n![video](video_1.mp4)\n');
check('a video has no words', [withoutMedia(withVideo), stripAllMarkdown(withVideo)], ['one\n', 'one\n']);
check('files of a note with a video', mediaUris(film), ['/d/a.jpg', '/d/video_1.mp4']);
check('remove a video', removeMedia({ content: withVideo, imageUris: [], audio: [], videos: [clip] }, 'video_1.mp4'), { content: 'one\n', imageUris: [], audio: [], videos: [] });
check('export a video', exportBody(withVideo, film), 'one\n[video_1.mp4](../media/video_1.mp4)\n');
const sizes = [{ uri: 'big', size: 70, round: false }, { uri: 'small', size: 20, round: false }, { uri: 'note', size: 30, round: true }, { uri: 'huge', size: 500, round: true }];
check('videos in a zip', [...videosThatFit(sizes, 100)], ['note', 'small']);

// ─── Pages inside a note ───
const leaf = (id, more = {}) => ({ id, status: 'active', createdAt: Number(id.slice(1)), ...more });
const shelf = [leaf('n9'), leaf('p3', { parentId: 'n1' }), leaf('n1'), leaf('p2', { parentId: 'n1' }), leaf('p4', { parentId: 'n1', status: 'trash' }), leaf('p5', { parentId: 'gone' })];
check('lists show notes, and pages that lost theirs', withoutPages(shelf).map((n) => n.id), ['n9', 'n1', 'p5']);
check('pages in the order they were made', pagesByNote(shelf).get('n1').map((n) => n.id), ['p2', 'p3']);
check('the note of a page', [rootOf(shelf, shelf[1]).id, rootOf(shelf, shelf[2]).id, rootOf(shelf, shelf[5]).id], ['n1', 'n1', 'p5']);
check('deleting a note takes its pages', withPages(shelf, ['n1', 'n9']).sort(), ['n1', 'n9', 'p2', 'p3', 'p4']);

// ─── Saving a page ───
const page = { id: 'n1', diary: false, locked: false };
const typed = { ...emptyFields('#fff', ' Work '), title: ' T ', content: ' hello \n' };
const fresh = buildNote(undefined, page, typed, null, now);
check('new note', [fresh.title, fresh.content, fresh.group, fresh.isSealed, fresh.status, fresh.kind, fresh.entryDate], ['T', 'hello', 'work', false, 'active', undefined, undefined]);
check('an empty page makes no note', buildNote(undefined, page, { ...emptyFields('#fff', 'work'), content: ' \n ' }, null, now), null);
check('emptying a note keeps the old one', buildNote(fresh, page, emptyFields('#fff'), null, now), null);
check('no change, no save', buildNote(fresh, page, fieldsOf(fresh), null, now), null);
check('key order is not a change', buildNote(fresh, page, Object.fromEntries(Object.entries(fieldsOf(fresh)).reverse()), null, now), null);
check('a video alone is a note', buildNote(undefined, page, { ...emptyFields('#fff'), videos: [clip] }, null, now)?.videos, [clip]);
check('a page knows its note', [buildNote(undefined, { ...page, parentId: 'n0' }, typed, null, now).parentId, buildNote({ ...fresh, parentId: 'n0' }, page, { ...typed, content: 'x' }, null, now).parentId], ['n0', 'n0']);
check('an empty last item stays an item', buildNote(undefined, page, { ...typed, content: '[ ] a\n[ ] ' }, null, now).content, '[ ] a\n[ ] ');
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

const felt = buildNote(undefined, { ...page, diary: true }, { ...emptyFields('#fff'), mood: 'sun', entryDate: now }, null, now);
check('a mood alone is a diary entry', [felt.kind, felt.mood, felt.content, isWordless(fieldsOf(felt))], ['diary', 'sun', '', true]);
check('words added to a mood', buildNote(felt, { ...page, diary: true }, { ...fieldsOf(felt), content: 'hello' }, null, now + 5).createdAt, now);
const stuck = buildNote(undefined, { ...page, diary: true }, { ...emptyFields('#fff'), stickers: ['sun', 'tea'], entryDate: now }, null, now);
check('a sticker alone is a diary entry', [stuck.kind, stuck.stickers, isWordless(fieldsOf(stuck))], ['diary', ['sun', 'tea'], true]);
check('words keep the stickers', buildNote(stuck, { ...page, diary: true }, { ...fieldsOf(stuck), content: 'hello' }, null, now + 5).stickers, ['sun', 'tea']);
check('another sticker is a change', buildNote(stuck, { ...page, diary: true }, { ...fieldsOf(stuck), stickers: ['sun'] }, null, now + 5).stickers, ['sun']);
check('stickers taken off leave no list', buildNote(stuck, { ...page, diary: true }, { ...fieldsOf(stuck), content: 'hello', stickers: [] }, null, now + 5).stickers, undefined);
check('no mood and no words is nothing', buildNote(undefined, { ...page, diary: true }, { ...emptyFields('#fff'), entryDate: now }, null, now), null);

// ─── The diary's days ───
check('a Shamsi week starts on Saturday', weekOf('2026-12-24', 'shamsi'), ['2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25']);
check('a Saturday starts its own week', weekOf('2026-12-26', 'shamsi')[0], '2026-12-26');
check('a Gregorian week starts on Sunday', weekOf('2026-12-24', 'gregorian')[0], '2026-12-20');
const dey = monthOf('2026-12-24', 'shamsi');
check('Dey 1405', [dey.days[0], dey.days.length, dey.days.at(-1), dey.blanks], ['2026-12-22', 30, '2027-01-20', 3]);
const feb = monthOf('2028-02-10', 'gregorian');
check('February 2028', [feb.days[0], feb.days.length, feb.blanks], ['2028-02-01', 29, 2]);
for (const zone of ['shamsi', 'gregorian']) {
  // Every day of six years is in its own week and month, clock changes included.
  for (let t = Date.UTC(2023, 0, 1); t < Date.UTC(2029, 0, 1); t += 86400000) {
    const day = new Date(t).toISOString().slice(0, 10);
    if (!weekOf(day, zone).includes(day) || !monthOf(day, zone).days.includes(day)) { check(`${zone} ${day} is in its week and month`, false, true); break; }
  }
}
check('a week back', turnTo('2026-12-24', -1, 'week', 'shamsi', '2026-12-24'), '2026-12-18');
check('a month back', turnTo('2026-12-24', -1, 'month', 'shamsi', '2026-12-24'), '2026-12-21');
check('forward to this week lands on today', turnTo('2026-12-16', 1, 'week', 'shamsi', '2026-12-24'), '2026-12-24');
check('nothing after this week', turnTo('2026-12-20', 1, 'week', 'shamsi', '2026-12-24'), null);
check('tomorrow starts a week: still nothing', turnTo('2026-12-25', 1, 'week', 'shamsi', '2026-12-25'), null);
const noon = (y, m, d) => new Date(y, m - 1, d, 12).getTime();
const diary = [{ id: 'a', createdAt: noon(2026, 12, 23) }, { id: 'b', createdAt: noon(2026, 12, 24), entryDate: noon(2026, 12, 20) }, { id: 'c', createdAt: noon(2026, 12, 23) + 9 }, { id: 'd', createdAt: noon(2026, 12, 18) }];
const byDay = entriesByDay(diary);
check('entries by the day they are about', [...byDay].map(([day, list]) => [day, list.map((e) => e.id).join()]), [['2026-12-23', 'c,a'], ['2026-12-20', 'b'], ['2026-12-18', 'd']]);
const rowsOf = (blank) => diaryRows(byDay, '2026-12-24', blank, 'shamsi').map((r) => (r.kind === 'month' ? `${r.day} month ${r.count}` : `${r.day} ${r.entries.length}`));
check('today first, a title where a month ends', rowsOf(null), ['2026-12-24 0', '2026-12-23 2', '2026-12-20 month 2', '2026-12-20 1', '2026-12-18 1']);
check('a blank page in its place', rowsOf('2026-12-19'), ['2026-12-24 0', '2026-12-23 2', '2026-12-20 month 2', '2026-12-20 1', '2026-12-19 0', '2026-12-18 1']);
check('a blank page in a month without entries', rowsOf('2026-10-01').slice(-2), ['2026-10-01 month 0', '2026-10-01 0']);
check('an empty diary has today', diaryRows(new Map(), '2026-12-24', null, 'shamsi'), [{ kind: 'day', day: '2026-12-24', entries: [] }]);

// ─── A tap on the read page ───
const row = (text, y = 0, width = text.trimEnd().length * 10, x = 0) => ({ text, x, y, width, height: 30 });
/** The content with ¦ where the tap put the cursor. */
const tapped = (content, line, x, y, rows, rtl = false) => { const o = tapOffset(content, line, { x, y, rtl, rows }); return `${content.slice(0, o)}¦${content.slice(o)}`; };
check('at the nearest edge of a word', [tapped('one two three', 0, 41, 5, [row('one two three')]), tapped('one two three', 0, 68, 5, [row('one two three')])], ['one ¦two three', 'one two¦ three']);
check('right of the words is the end', tapped('one two', 0, 300, 5, [row('one two')]), 'one two¦');
check('from the right in Persian', [tapped('سلام به همه', 0, 108, 5, [row('سلام به همه')], true), tapped('سلام به همه', 0, 2, 5, [row('سلام به همه')], true)], ['¦سلام به همه', 'سلام به همه¦']);
check('the second row of a long line', tapped('aaa bbb ccc ddd', 0, 0, 40, [row('aaa bbb '), row('ccc ddd', 30)]), 'aaa bbb ¦ccc ddd');
check('under the last row', tapped('aaa bbb ccc ddd', 0, 999, 900, [row('aaa bbb '), row('ccc ddd', 30)]), 'aaa bbb ccc ddd¦');
check('signs that are not shown', [tapped('x\n- go **now** ok', 1, 60, 5, [row('go now ok')]), tapped('=={pink}hi== you', 0, 0, 5, [row('hi you')])], ['x\n- go **now¦** ok', '=={pink}¦hi== you']);
// Lines as Chrome drew them in the app's own fonts: [word, left, right]. A tap in the middle of a word lands on that word.
const drawnLines = [
  [true, 'جمعه صبح زود راه می\u200cافتیم؛ هوا ابریه.', 81, 283, [['جمعه', 319, 364], ['صبح', 281, 315], ['زود', 249, 277], ['راه', 224, 245], ['هوا', 122, 150], ['ابریه', 86, 118]]],
  [false, 'We leave early on Friday; it will be cloudy.', 0, 332, [['We', 0, 25], ['leave', 30, 72], ['early', 77, 117], ['on', 121, 142], ['Friday;', 146, 200], ['it', 204, 215], ['will', 219, 246], ['be', 251, 271], ['cloudy', 275, 327]]],
];
for (const [rtl, line, x, width, words] of drawnLines) {
  const missed = words.filter(([word, left, right]) => {
    const o = tapOffset(line, 0, { x: (left + right) / 2, y: 5, rtl, rows: [row(line, 0, width, x)] });
    return o !== line.indexOf(word) && o !== line.indexOf(word) + word.length;
  });
  check(`taps on the words of "${line.slice(0, 12)}"`, missed.map(([word]) => word), []);
}
check('a checklist item', tapped('[x] buy milk\nb', 0, 0, 5, [row('buy milk')]), '[x] ¦buy milk\nb');
check('an empty line', tapped('a\n\nb', 1, 5, 5, [row('')]), 'a\n¦\nb');
check('a line that was not measured', tapped('ab\n# cd\ne', 1, 5, 5, undefined), 'ab\n# cd¦\ne');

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
keepDraft(disk, { ...draftOf('old', 1), fields: { ...typed, videos: undefined } });
check('a draft from before videos', readDrafts(disk).find((d) => d.target.id === 'old').fields.videos, []);
dropDraft(disk, 'old');
check('dropped', readDrafts(disk).map((d) => d.target.id), ['a']);
dropAllDrafts(disk);
check('start fresh', disk.getAllKeys(), ['titan-app-storage-v28']);

// The sky of each mood: one for each of the five ids, and the sun a little higher and larger the
// more loved the day, so the height still tells it apart when the colours cannot.
const { SKY, mixColors, HORIZON } = await load('components/notes/skyTile.ts');
const heavyToLoved = ['moon', 'cloud-rain', 'cloud', 'sun', 'heart'];
check('a sky for each mood', Object.keys(SKY).sort(), [...heavyToLoved].sort());
check('the sun rises with the mood', heavyToLoved.map((m) => SKY[m].cy).every((cy, i, all) => i === 0 || cy < all[i - 1]), true);
check('and grows a little', heavyToLoved.map((m) => SKY[m].radius).every((r, i, all) => i === 0 || r >= all[i - 1]), true);
check('only a little: no more than 8 units between the lowest and the highest', SKY.moon.cy - SKY.heart.cy <= 8, true);
check('the calm day sits on the horizon', SKY.cloud.cy, HORIZON);
check('the colour halfway', mixColors('#000000', '#FFFFFF'), '#808080');

// The year: twelve months, each starting where the calendar says, the whole year's days once.
const { monthStart, monthsOfYear, yearOf, firstYear, firstWeeksDay, firstWeeksDays, periodOf, excerpt, highlight } = await load('lib/diaryYear.ts');
check('1 Dey 1405 is 22 Dec 2026', monthStart(1405, 10, 'shamsi'), '2026-12-22');
check('a Gregorian month starts on the 1st', monthStart(2028, 2, 'gregorian'), '2028-02-01');
const y1405 = monthsOfYear(1405, 'shamsi');
check('twelve months in 1405', y1405.length, 12);
check('and 365 days in all, each once', new Set(y1405.flatMap((m) => m.days)).size, 365);
check('a Shamsi year starts on 1 Farvardin', y1405[0].days[0], monthStart(1405, 1, 'shamsi'));
const y2028 = monthsOfYear(2028, 'gregorian');
check('2028 is a leap year', y2028.flatMap((m) => m.days).length, 366);
check('February 2028 has 29 days', y2028[1].days.length, 29);
check('and starts on a Tuesday, two cells in on a week from Sunday', y2028[1].blanks, 2);
check('the year of a day', [yearOf('2026-12-28', 'shamsi'), yearOf('2026-12-28', 'gregorian')], [1405, 2026]);
check('the first year with a day in it', firstYear(['2025-03-01', '2026-02-02'], 1405, 'shamsi'), 1403);
check('and never later than this year', firstYear([], 1405, 'shamsi'), 1405);
// A new diary shows its first weeks until it is a month old.
check('the first day, and a diary with nothing in it', [firstWeeksDay('2026-12-28', '2026-12-28'), firstWeeksDay(null, '2026-12-28')], [1, 1]);
check('day 21, day 29, then the weeks take over', [firstWeeksDay('2026-12-01', '2026-12-21'), firstWeeksDay('2026-12-01', '2026-12-29'), firstWeeksDay('2026-12-01', '2026-12-30')], [21, 29, null]);
check('21 days from the first one', [firstWeeksDays('2026-12-28', '2026-12-30').length, firstWeeksDays('2026-12-28', '2026-12-30')[20], firstWeeksDays(null, '2026-12-30')[0]], [21, '2027-01-17', '2026-12-30']);
check('found words are marked, whatever the case', highlight('A walk, then a Walk again', 'walk'), [{ text: 'A ', hit: false }, { text: 'walk', hit: true }, { text: ', then a ', hit: false }, { text: 'Walk', hit: true }, { text: ' again', hit: false }]);
check('nothing to find, nothing marked', [highlight('a walk', ''), highlight('a walk', 'zzz')], [[{ text: 'a walk', hit: false }], [{ text: 'a walk', hit: false }]]);
check('an excerpt starts near the match', [excerpt('short line with walk', 'walk'), excerpt(`${'x'.repeat(100)} walk`, 'walk').startsWith('…'), excerpt('abc', 'zzz')], ['short line with walk', true, 'abc']);
check('morning, day and evening', [0, 11, 12, 16, 17, 23].map(periodOf), ['morning', 'morning', 'day', 'day', 'evening', 'evening']);

process.exit(failures.length ? 1 : 0);
