// The owner's sheet, read and written against a stand-in for Google Sheets. Every phrase, name and number here is made up.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { daySerial, findColumns, linkParts, logRow, momentIn, partnerLines, progressOf, sumUp, tagsIn, troubleWith } from '../../functions/cantonese/sheet-core.js';
import { sayingsIn } from '../../functions/cantonese/levels.js';
import { sheetWork } from '../../functions/cantonese/sheet.js';
import { fakeSheets, ID, LINK } from './fake-sheets.mjs';
import { memoryDb } from './memory-db.mjs';

const T = Date.UTC(2027, 0, 5, 18, 30), DAY = 86400e3, ZONE = 'Europe/London', HEAD = ['Cantonese', 'Jyutping', 'English'];
const LIST = [HEAD, ['唔該', 'm4 goi1', 'thank you / excuse me'], ['你食咗飯未？', '', 'Have you eaten yet?'], ['好耐冇見', '', ''], ['靚', 'leng3', 'pretty']];
const copy = x => structuredClone(x);
async function start({ rows = LIST, ...o } = {}) {
  const google = fakeSheets({ rows: copy(rows), ...o }), db = memoryDb({ 'cantonese/o': { voice: 'x', sheet: null } });
  const box = { google, db, now: T }; const deps = { fetchImpl: (...a) => google.fetch(...a), now: () => (box.now += 2000), log() {} };
  box.do = (what, more) => sheetWork(db, 'o', { do: what, ...more }, deps); box.write = () => box.do('write', { today: '2027-01-05', zone: ZONE });
  box.link = () => box.do('link', { link: LINK, tab: 7, columns: { cantonese: 0, jyutping: 1, english: 2 } });
  box.phrases = () => [...db.all].filter(([k]) => k.startsWith('cantonese/o/phrases/')).map(([k, v]) => ({ id: k.split('/')[3], ...v })); box.find = text => box.phrases().find(p => p.text === text);
  box.put = (id, more) => { const k = `cantonese/o/phrases/${id}`; db.all.set(k, { ...db.all.get(k), ...more }); };
  box.fill = () => { for (const p of box.phrases()) if (!p.jyutping || !p.english) box.put(p.id, { jyutping: p.jyutping || ({ '你食咗飯未？': 'nei5 sik6 zo2 faan6 mei6', 好耐冇見: 'hou2 noi6 mou5 gin3' })[p.text], english: p.english || 'Long time no see', state: 'ready' }); };
  box.event = (id, more) => db.all.set(`cantonese/o/events/${id}`, { at: T - 600e3, zone: ZONE, session: 's1', phrase: 'p', text: '唔該', jyutping: 'm4 goi1', english: 'thank you', did: 'said', result: 'clear', hard: [], seconds: 12, level: 1, logged: '', ...more });
  // The same for saying and for hearing, said well on three days.
  box.knows = cards => { box.cards('hear', cards); db.all.set('cantonese/o/study/say', { from: 'speak', cards: Object.fromEntries(Object.entries(cards).map(([id, c]) => [id, { ...c, said: ['2027-01-01', '2027-01-02', '2027-01-03'] }])) }); };
  box.cards = (kind, cards) => db.all.set(`cantonese/o/study/${kind}`, { cards });
  box.list = () => google.values('List'); box.sheet = () => db.all.get('cantonese/o').sheet; box.column = name => box.list()[0].indexOf(name);
  return box;
}

test('a link, headings and tags are read as people write them', () => {
  assert.deepEqual(linkParts(LINK), { id: ID, tab: 7 }); assert.equal(linkParts('https://docs.google.com/document/d/abcdefghijklmnopqrstuvwxyz/edit'), null); assert.equal(linkParts(`https://example.com/?x=${LINK}`), null);
  assert.deepEqual(tagsIn('food, 茶餐廳；food、 travel '), ['food', '茶餐廳', 'travel']);
  assert.deepEqual(findColumns(['Mine', 'English', 'Cantonese', 'tags'], { columns: { cantonese: 0, english: 1, jyutping: null }, heads: { cantonese: 'Cantonese', english: 'English' } }), { cantonese: 2, jyutping: null, english: 1, tags: 3, characters: null, known: null, last: null, next: null, times: null, clear: null, trouble: null, reading: null, saying: null, hearing: null, replies: null, used: null });
  assert.equal(daySerial('1900-01-01'), 2); assert.equal(momentIn(Date.UTC(2027, 6, 1, 23, 30), ZONE).day, '2027-07-02', 'the owner’s own day'); assert.equal(momentIn(T, 'Not/AZone').day, '2027-01-05');
});
test('look shows the list, and says plainly what stands in the way', async () => {
  const b = await start(), r = await b.do('look', { link: LINK });
  assert.deepEqual(r.columns, { cantonese: 0, jyutping: 1, english: 2 }); assert.equal(r.rows, 4); assert.equal(r.sample.length, 4); assert.equal(r.editor, true); assert.equal(r.title, 'My phrases');
  const c = await start({ rows: [['x']], more: [{ title: 'Words', rows: LIST }] }); assert.equal((await c.do('look', { link: LINK })).tabTitle, 'Words', 'the tab with the headings is found');
  assert.deepEqual(await b.do('account'), { email: 'made-up@example.com' });
  b.google.role = 'viewer'; assert.equal((await b.do('look', { link: LINK })).editor, false);
  b.google.role = 'none'; await assert.rejects(b.do('look', { link: LINK }), /Share it with our address/);
  b.google.apiOff = true; await assert.rejects(b.do('look', { link: LINK }), /Google Sheets API isn’t switched on/);
  await assert.rejects(b.do('look', { link: 'hello' }), /doesn’t look like a link/); await assert.rejects(b.do('constructor'), { code: 'invalid-argument' });
});
test('linking brings every phrase in, and only what is missing is asked of AI', async () => {
  const b = await start(), r = await b.link();
  assert.equal(r.added, 4); assert.equal(r.filling.length, 2); assert.equal(b.find('唔該').state, 'ready'); assert.deepEqual(b.find('唔該').own, { text: 'sheet', jyutping: 'sheet', english: 'sheet' }); assert.equal(b.find('好耐冇見').state, 'waiting');
  assert.deepEqual([r.changed, r.gone, r.odd], [0, 0, []]); const again = await b.do('read'); assert.deepEqual([again.added, again.changed, again.gone], [0, 0, 0]);
  assert.deepEqual(b.list(), LIST, 'reading writes nothing');
});
test('what changes in the sheet comes in, and the sheet wins over AI but not over the owner’s own hand', async () => {
  const b = await start(); await b.link(); b.fill(); b.put(b.find('靚').id, { english: 'good-looking', own: { text: 'sheet', jyutping: 'sheet', english: 'hand' } });
  const t = b.google.tab('List'); t.cells[3][1] = { v: 'Hou2 noi6 mou5 gin3' }; t.cells[3][2] = { v: 'It’s been ages' }; t.cells[4][2] = { v: 'beautiful' };
  t.cells.splice(1, 1); t.cells.push([{ v: '飲茶' }], [{ v: 'just a note' }], [{ v: '早晨' }, { v: 'joe sun' }, { v: 'good morning' }]);
  const r = await b.do('read');
  assert.equal(r.added, 2); assert.equal(r.gone, 1); assert.equal(b.find('唔該').row.gone, true, 'a row taken out is marked, not deleted'); assert.equal(b.find('好耐冇見').english, 'It’s been ages'); assert.equal(b.find('好耐冇見').jyutping, 'hou2 noi6 mou5 gin3'); assert.equal(b.find('靚').english, 'good-looking');
  assert.deepEqual(r.odd, [{ n: 6, what: 'cantonese' }, { n: 7, what: 'jyutping' }]); assert.equal(r.filling.length, 2);
  t.cells.push([{ v: '唔該' }, { v: 'm4 goi1' }, { v: 'thanks' }]); await b.do('read'); assert.equal(b.find('唔該').row.gone, false); assert.equal(b.phrases().length, 6);
});
test('characters changed in a row stay the same phrase, and its old Jyutping goes', async () => {
  const b = await start(); await b.link(); b.fill(); const id = b.find('你食咗飯未？').id;
  b.google.tab('List').cells[2][0] = { v: '你食咗飯未呀？' };
  const r = await b.do('read'); assert.equal(r.added, 0); assert.equal(r.gone, 0); assert.deepEqual(r.filling, [id]); const p = b.find('你食咗飯未呀？'); assert.equal(p.id, id); assert.equal(p.jyutping, ''); assert.equal(p.english, 'Have you eaten yet?');
});
test('the same phrase twice is one phrase, and two readings of one character are two', async () => {
  const b = await start({ rows: [HEAD, ['行', 'hang4', 'walk'], ['行', 'haang4', 'to walk'], ['多謝', '', ''], ['多謝！', 'do1 ze6', 'thanks for the gift']] });
  assert.equal((await b.link()).added, 3); assert.equal(b.find('多謝').english, 'thanks for the gift');
  b.knows({ [b.find('多謝').id]: { box: 3, due: T + DAY, seen: 4, right: 4, wrong: 0, last: T } }); await b.write();
  const at = b.column('How well I know it'); assert.deepEqual(b.list().slice(3).map(r => r[at]), ['Known', 'Known'], 'both rows say the same'); assert.equal(b.list()[3][1], 'do1 ze6'); assert.equal(b.list()[3][2], 'thanks for the gift');
});

const practised = async b => {
  await b.link(); b.fill(); const id = b.find('唔該').id;
  b.put(id, { tries: [{ at: T, clear: false, tones: [{ i: 1, syllable: 'goi1', tone: 1, as: 3, sign: '' }], missed: [], stops: [] }, { at: T - DAY, clear: true, tones: [], missed: [], stops: [] }] });
  b.knows({ [id]: { box: 1, due: T + DAY, seen: 2, right: 1, wrong: 1, last: T } });
  return id;
};
test('progress goes into columns of our own, and only empty cells are filled', async () => {
  const b = await start({ rows: [[...HEAD, 'My note'], ...LIST.slice(1).map((r, i) => [...r, i ? '' : '=1+1'])] }); const id = await practised(b);
  const r = await b.write(), [head, first, second, third] = b.list();
  assert.deepEqual(head, [...HEAD, 'My note', 'Tags', 'Characters', 'How well I know it', 'Last practised', 'Next practice', 'Times practised', 'Clear out of last 5', 'Trouble with', 'Reading the characters', 'Saying it', 'Following it by ear', 'Replies people give', 'Used with someone']);
  assert.deepEqual(first, ['唔該', 'm4 goi1', 'thank you / excuse me', '=1+1', '', '', 'Learning', daySerial('2027-01-05'), daySerial('2027-01-06'), 4, '1 of 2', 'goi1 comes out like tone 3 (1 of 2)', '', 'Learning', 'Learning']);
  assert.equal(b.google.tab('List').cells[1][7].format, 'DATE'); assert.equal(second[1], 'nei5 sik6 zo2 faan6 mei6'); assert.equal(second[2], 'Have you eaten yet?'); assert.equal(third[2], 'Long time no see'); assert.ok(r.rows >= 3); assert.equal(b.sheet().problem, '');
  const before = b.list(); assert.equal((await b.write()).rows, 0); assert.deepEqual(b.list(), before, 'nothing new, nothing written');
  // Sorted, a column moved and one added: everything is found again by its words.
  b.google.sort('List', (x, y) => (x[0].v < y[0].v ? -1 : 1)); for (const row of b.google.tab('List').cells) { const [c] = row.splice(6, 1); row.unshift(c ?? null); }
  b.knows({ [id]: { box: 4, due: T + 16 * DAY, seen: 3, right: 2, wrong: 1, last: T } }); await b.write();
  const mine = b.list().find(x => x.includes('唔該')); assert.equal(mine[0], 'Well known'); assert.equal(b.list()[0][0], 'How well I know it'); assert.equal(b.list().filter(x => x[0] === 'Well known').length, 1); assert.equal(b.phrases().length, 4); assert.equal(new Set(b.list()[0].filter(Boolean)).size, 17, 'no column twice');
});
test('a cell the owner wrote in is never written over, in our own columns too', async () => {
  const b = await start({ rows: [[...HEAD, 'Last practised'], ['唔該', 'm4 goi1', 'thank you', 'with Robin in spring'], ['靚', 'leng3', '', '']] }); const id = await practised(b); b.put(b.find('靚').id, { english: 'pretty', state: 'ready' });
  await b.write(); assert.equal(b.list()[1][3], 'with Robin in spring');
  const at = b.column('Trouble with'); b.google.tab('List').cells[1][at] = { v: 'I keep forgetting this one' }; b.knows({ [id]: { box: 2, due: T, seen: 9, right: 1, wrong: 1, last: T } }); await b.write();
  assert.equal(b.list()[1][at], 'I keep forgetting this one'); assert.equal(b.list()[1][b.column('Times practised')], 18);
  b.google.tab('List').cells[1][2] = { v: 'cheers' }; b.put(id, { english: 'something else', own: { english: 'hand' } }); await b.write(); assert.equal(b.list()[1][2], 'cheers');
});
test('a phrase made in the app becomes a new last row, once, and words never turn into a formula', async () => {
  const b = await start(); await b.link(); b.fill(); b.put('new', { text: '聽日見', jyutping: 'ting1 jat6 gin3', english: '=see you tomorrow', note: '', typed: 'See you tomorrow', own: {}, tags: ['plans'], learn: true, state: 'ready', row: null, tries: [] }); b.knows({ new: { box: 1, due: T, seen: 1, last: T } }); b.put('wait', { text: '', typed: 'Hello', jyutping: '', english: '', state: 'waiting', row: null, own: {} }); b.put('hid', { text: '再見', jyutping: 'zoi3 gin3', english: 'bye', state: 'ready', hidden: true, row: null, own: {} });
  b.google.fail = 'lost-after'; await b.write().catch(() => {}); await b.write().catch(() => {}); b.now += 100e3; await b.write();
  const rows = b.list(); assert.equal(rows.filter(r => r[0] === '聽日見').length, 1); assert.equal(rows.length, 6); assert.deepEqual(rows[5].slice(0, 5), ['聽日見', 'ting1 jat6 gin3', '=see you tomorrow', 'plans', 'yes']); assert.equal(b.google.tab('List').cells[5][2].raw, true); assert.equal(b.find('聽日見').row.added, true); assert.equal(b.phrases().length, 7);
  b.knows({ new: { box: 1, due: T, seen: 2, last: T } }); await b.write(); assert.equal(b.list()[5][b.column('Times practised')], 4, 'its cells are still ours after a lost answer');
});
test('tags and characters: the latest known change wins, and the sheet when both changed', async () => {
  const b = await start(); await b.link(); b.fill(); const id = b.find('唔該').id; b.put(id, { tags: ['manners'], learn: true }); await b.write();
  const tags = b.column('Tags'), learn = b.column('Characters'), cell = b.google.tab('List').cells[1]; assert.equal(cell[tags].v, 'manners'); assert.equal(cell[learn].v, 'yes');
  cell[tags] = { v: 'manners, shop' }; cell[learn] = null; await b.do('read'); assert.deepEqual(b.find('唔該').tags, ['manners', 'shop']); assert.equal(b.find('唔該').learn, false);
  b.put(id, { tags: ['polite'] }); await b.write(); assert.equal(b.google.tab('List').cells[1][tags].v, 'polite');
  b.put(id, { tags: ['mine'] }); b.google.tab('List').cells[1][tags] = { v: 'sheet' }; await b.write(); assert.deepEqual(b.find('唔該').tags, ['sheet']);
});
test('rows sorted in the very moment of writing: what went to the wrong rows is taken back', async () => {
  const b = await start(); await practised(b); b.google.before = () => b.google.sort('List', (x, y) => (x[0].v < y[0].v ? -1 : 1));
  const r = await b.write(), at = b.column('How well I know it'); assert.ok(r.rows); assert.deepEqual(b.list().slice(1).filter(x => x[at]).map(x => x[0]), ['唔該']);
  for (const [text, jyutping] of [['你食咗飯未？', 'nei5 sik6 zo2 faan6 mei6'], ['好耐冇見', 'hou2 noi6 mou5 gin3']]) assert.equal(b.list().find(x => x[0] === text)[1], jyutping);
});
test('an answer that is lost loses nothing, and our own cells stay ours', async () => {
  for (const fail of ['lost-before', 'lost-after']) {
    const b = await start(), id = await practised(b); b.google.fail = fail; await assert.rejects(b.write(), /Nothing is lost/); assert.ok(b.sheet().problem);
    b.knows({ [id]: { box: 3, due: T, seen: 5, right: 1, wrong: 1, last: T } }); b.now += 100e3; await b.write();
    assert.equal(b.list()[1][b.column('Times practised')], 10, fail); assert.equal(b.list()[1][b.column('How well I know it')], 'Known'); assert.equal(b.sheet().problem, '');
  }
});
test('every line of the practice log goes in once, whatever happens on the way', async () => {
  for (const fail of [null, 'busy', 'lost-before', 'lost-after']) {
    const b = await start(); await b.link(); b.fill(); await b.write(); b.event('a'); b.event('b', { at: T - 500e3, did: 'listened', times: 3, result: '', seconds: 9 }); b.event('open', { logged: undefined });
    b.google.fail = fail; if (fail) { await assert.rejects(b.write()); if (fail === 'lost-before') await assert.rejects(b.write(), /still waiting/); b.now += 100e3; }
    b.event('c', { session: 's2', at: T - 400e3, did: 'flashcard-say', result: 'again', hard: [{ i: 1, syllable: 'goi1', what: 'tone', tone: 1, as: 3 }] }); await b.write(); await b.write();
    const rows = b.google.values('Practice log'); assert.equal(rows.length, 4, String(fail)); assert.deepEqual(rows.map(r => r[6]), ['What I did', 'Said it', 'Listened 3 times', 'Flashcard: say it']);
    assert.deepEqual(rows[1], [daySerial('2027-01-05'), rows[1][1], 1, '唔該', 'm4 goi1', 'thank you', 'Said it', '2 of 2 syllables clear', '', 12, 'Learning']); assert.equal(rows[3][2], 2); assert.equal(rows[3][7], 'Not yet'); assert.equal(rows[3][8], 'goi1 came out like tone 3'); assert.ok(Math.abs(rows[1][1] * 24 - 18.333) < 0.01);
    assert.equal(b.db.all.get('cantonese/o/events/a').logged, ID); assert.equal(b.google.tab('Practice log').frozen, 1);
  }
});
test('a long log goes on in a second tab, and a tab of the owner’s with the same name is left alone', async () => {
  const b = await start({ more: [{ title: 'Practice log', rows: [['my own notes']] }] }); await b.link(); b.fill(); b.event('a'); await b.write();
  assert.deepEqual(b.google.values('Practice log'), [['my own notes']]); assert.equal(b.google.values('Practice log (2)').length, 2);
  b.google.tab('Practice log (2)').rowCount = 50000; b.event('b'); await b.write(); assert.equal(b.google.values('Practice log (2)').length, 2); assert.equal(b.google.values('Practice log 2').length, 2); assert.match(b.google.values('For my AI partner').map(r => r[0]).join('\n'), /“Practice log 2”/);
});
test('a protected list doesn’t stop the log, and a Viewer is told why nothing is written', async () => {
  const b = await start(); await practised(b); b.event('a'); b.google.tab('List').locked = () => true;
  await assert.rejects(b.write(), /protected/); assert.equal(b.google.values('Practice log').length, 2); assert.deepEqual(b.list(), LIST); assert.match(b.sheet().problem, /protected/);
  const c = await start({ role: 'viewer' }); await practised(c); assert.match(c.sheet().problem, /not write in it/); assert.equal((await c.write()).written, 0); assert.deepEqual(c.list(), LIST);
  c.google.role = 'editor'; await c.do('read'); assert.equal(c.sheet().editor, true); assert.equal(c.sheet().problem, ''); assert.ok((await c.write()).rows);
});
test('headings and tabs that are gone are named, and nothing in the app goes with them', async () => {
  const b = await start(); await b.link(); b.google.tab('List').cells[0][0] = { v: 'Words' }; await assert.rejects(b.do('read'), /column “Cantonese”/); assert.match(b.sheet().problem, /Cantonese/); assert.equal(b.phrases().length, 4); assert.ok(b.phrases().every(p => !p.row.gone));
  b.google.tab('List').cells[0][0] = { v: 'Cantonese' }; await b.do('read'); assert.equal(b.sheet().problem, '');
  await b.do('unlink'); assert.equal(b.sheet(), null); assert.equal(b.phrases().length, 4); await assert.rejects(b.do('read'), /No sheet is linked/);
  await b.link(); assert.equal(b.phrases().length, 4);
});
test('the switch is off: nothing is written. Two writes at once: one waits', async () => {
  const b = await start(); await practised(b); b.db.all.get('cantonese/o').sheet.progress = false; await b.write(); assert.deepEqual(b.list(), LIST); b.db.all.get('cantonese/o').sheet.progress = true;
  const ends = await Promise.allSettled([b.write(), b.write()]); assert.deepEqual(ends.map(e => e.status).sort(), ['fulfilled', 'rejected']); assert.equal(b.google.file.tabs.length, 3);
});
test('the owner’s other tabs, rows, columns and notes are exactly as they were', async () => {
  const other = [['Shopping', 'Price'], ['tea', '=SUM(B3:B9)']], b = await start({ more: [{ title: 'Other', rows: other }] }); const id = await practised(b); b.event('a'); await b.write(); b.knows({ [id]: { box: 5, due: T, seen: 7, right: 1, wrong: 1, last: T } });
  b.google.tab('For my AI partner').cells[0][2] = { v: 'my note' }; await b.write();
  assert.deepEqual(b.google.values('Other'), other); assert.deepEqual(b.list().map(r => r[0]), LIST.map(r => r[0])); assert.equal(b.google.values('For my AI partner')[0][2], 'my note'); assert.equal(b.google.file.tabs.length, 4);
});
test('the page for an AI partner says only what the figures say', () => {
  const p = (id, text, jyutping, english, more) => ({ id, text, jyutping, english, tries: [], ...more }), e = (at, more) => ({ at, zone: ZONE, session: 's', phrase: 'a', text: '唔該', did: 'said', seconds: 60, level: 1, ...more });
  const phrases = [p('a', '唔該', 'm4 goi1', 'thank you', { learn: true, tries: [{ at: T, clear: false, tones: [{ i: 1, syllable: 'goi1', tone: 1, as: 3 }], missed: [0], stops: [] }] }), p('b', '靚', 'leng3', 'pretty'), p('c', '早晨', 'zou2 san4', 'good morning')]; phrases[0].note = 'For a favour'; phrases[0].mine = 'The baker says this.';
  const said = ['2027-01-01', '2027-01-02'], study = { say: { a: { box: 1, seen: 3, last: T }, b: { box: 5, seen: 8, last: T, said } }, hear: { c: { box: 3, seen: 4, last: T } }, read: {} }, events = [e(T - 20 * DAY, { level: 2, phrase: 'b', text: '靚' }), e(T - DAY, { level: 3, phrase: 'b', text: '靚' }), e(T - DAY), e(T - DAY, { phrase: '', did: 'session', seconds: 900, text: '' })];
  const text = partnerLines({ phrases, study, events, zone: ZONE, now: T, log: 'Practice log' }).join('\n');
  for (const s of ['Updated 5 January 2027 at 18:30', '3 phrases in my list.', 'Saying them: 1 well known, 0 known, 1 learning, 1 not practised yet.', 'Following them by ear: 0 well known, 1 known, 0 learning, 2 not practised yet.', 'What I can say\n靚 (leng3): pretty\n', 'not say well yet\n早晨 (zou2 san4): good morning\n', 'learning to say now\n唔該 (m4 goi1): thank you. The baker says this. For a favour.\n', 'Don’t say the phrase first.', 'Correct one thing at a time', 'only for these phrases: 唔該', 'Tone 1 often comes out like tone 3: goi1 in 唔該.', 'm4 isn’t clear yet', 'The last 7 days', '2 minutes in 1 session on 1 day, with 2 phrases.', '3 minutes in 1 session on 2 days', 'Got better: 靚 (Known to Well known).', 'I speak and listen first. I don’t write.', 'What was difficult']) assert.ok(text.includes(s), s + '\n' + text);
  assert.ok(!/undefined|NaN|null|!/.test(text)); assert.equal(sumUp(events, T - 2 * DAY).seconds, 120, 'a session’s own line isn’t counted again');
  const empty = partnerLines({ phrases: [], study: {}, events: [], zone: 'UTC', now: T, log: 'Practice log' }).join('\n'); assert.match(empty, /No practice\./); assert.match(empty, /0 phrases/);
});
test('saying and hearing have their own columns; an old record is heard as it was and said as the recordings show', async () => {
  const b = await start({ rows: [[...HEAD, 'My note', 'Tags', 'Characters', 'How well I know it', 'Last practised', 'Next practice', 'Times practised', 'Clear out of last 5', 'Trouble with', 'Reading the characters', 'Mine too'], ...LIST.slice(1)] }), id = await practised(b);
  const old = { [id]: { box: 4, due: T + 9 * DAY, seen: 8, right: 7, wrong: 1, last: T } }; b.db.all.delete('cantonese/o/study/say'); b.db.all.delete('cantonese/o/study/hear'); b.cards('speak', old); await b.write();
  assert.deepEqual(b.list()[0].slice(12), ['Reading the characters', 'Mine too', 'Saying it', 'Following it by ear', 'Replies people give', 'Used with someone'], 'new ones go at the right of everything');
  const cell = name => b.list()[1][b.column(name)]; assert.equal(cell('Following it by ear'), 'Well known'); assert.equal(cell('Saying it'), 'Learning', 'the last recording had a miss'); assert.equal(cell('How well I know it'), 'Learning');
  // The app has parted them: its own records count, and the old one no more.
  b.db.all.set('cantonese/o/study/say', { from: 'speak', cards: { [id]: { box: 3, due: T, seen: 5, last: T, said: ['a', 'b'] } } }); b.cards('hear', { [id]: { box: 1, due: T, seen: 9, last: T } }); await b.write();
  assert.equal(cell('Saying it'), 'Known'); assert.equal(cell('Following it by ear'), 'Learning'); assert.equal(cell('How well I know it'), 'Learning'); assert.equal(cell('Times practised'), 14); assert.equal(cell('Next practice'), daySerial('2027-01-05'));
});
test('a note after a question has no second full stop', () => { const text = partnerLines({ phrases: [{ id: 'q', text: '幾多錢呀？', jyutping: 'gei2 do1 cin2 aa3', english: 'How much is it?', note: 'At stalls', tries: [{ tones: [], missed: [1], stops: [] }] }], study: {}, events: [], zone: ZONE, now: T, log: 'x' }).join('\n'); assert.ok(text.includes('How much is it? At stalls.')); });
test('figures of one phrase', () => {
  const level = more => logRow({ at: T, zone: ZONE, did: 'said', phrase: 'a', level: 2, ...more }, 1).values[10].userEnteredValue.stringValue; assert.deepEqual([level({ side: 'say' }), level({ side: 'hear' }), level({ read: true }), level({ read: true, side: 'read' }), level({})], ['Saying: Known', 'Following by ear: Known', 'Reading: Known', 'Reading: Known', 'Known']);
  const none = progressOf({ tries: [] }, { zone: ZONE }); assert.ok(Object.values(none).every(v => v === ''));
  assert.equal(troubleWith({ jyutping: 'm4 goi1', tries: [{ tones: [], missed: [1], stops: [0] }, { tones: [], missed: [1], stops: [] }] }), 'goi1 isn’t clear (2 of 2); m4 a pause after it (1 of 2)');
  const k = { i: 0, syllable: 'sik6', as: 'si6', part: 'end', missing: true }, eat = { id: 'e', text: '食飯', jyutping: 'sik6 faan6', english: 'eat', tries: [{ tones: [], missed: [0, 1], stops: [], sounds: [k] }] };
  assert.equal(troubleWith(eat), 'final -k in sik6 wasn’t heard (1 of 1); faan6 isn’t clear (1 of 1)');
  assert.match(partnerLines({ phrases: [eat], study: {}, events: [], zone: ZONE, now: T, log: 'Practice log' }).join('\n'), /Final -k in sik6 wasn’t heard, in 食飯\./);
  const line = hard => logRow({ at: T, zone: ZONE, jyutping: 'sik6 faan6', hard, did: 'said' }, 's').values[8].userEnteredValue.stringValue;
  assert.equal(line([{ ...k, what: 'sound' }, { i: 1, syllable: 'faan6', what: 'tone', as: 3 }]), 'final -k in sik6 wasn’t heard; faan6 came out like tone 3'); assert.equal(line([{ i: 0, syllable: 'sik6', what: 'other' }]), 'sik6 wasn’t clear');
  const cells = logRow({ at: T, zone: ZONE, did: 'session', phrase: '', text: '', seconds: 61.4 }, 4).values.map(c => c.userEnteredValue?.stringValue ?? c.userEnteredValue?.numberValue ?? ''); assert.equal(cells[2], 4); assert.equal(cells[9], 61); assert.equal(cells[10], '');
});

test('replies, what was used with someone and numbers by ear are in the sheet, in our own columns and words', () => {
  const p = { id: 'a', text: '唔該', jyutping: 'm4 goi1', english: 'thank you', tries: [], replies: [{ id: 'r', text: '唔使', jyutping: 'm4 sai2', english: 'That’s all right', when: '', by: 'ai', back: null }], used: [{ at: T - 3 * DAY, note: 'In a café' }, { at: T, note: '' }] };
  const row = progressOf(p, { zone: ZONE }); assert.equal(row.replies, '唔使 (m4 sai2): That’s all right'); assert.equal(row.used, '2 times, last on 5 January 2027: In a café'); assert.equal(row.known, '', 'using it changes no level'); assert.equal(progressOf({ ...p, used: [{ at: T, note: '' }] }, { zone: ZONE }).used, 'Once, on 5 January 2027'); assert.equal(progressOf({ id: 'b' }, { zone: ZONE }).replies, '');
  const e = { at: T, zone: ZONE, session: 's', phrase: '', text: '個半', jyutping: 'go3 bun3', english: '$1.50', did: 'number', result: 'wrong', hard: [], seconds: 9, side: 'hear', number: { kind: 'price', form: 'half', given: '$15' } }, cells = logRow(e, 'x').values.map(c => c.userEnteredValue?.stringValue ?? c.userEnteredValue?.numberValue ?? '');
  assert.deepEqual(cells.slice(3), ['個半', 'go3 bun3', '$1.50', 'Numbers by ear', 'Wrong', 'I heard $15', 9, '']);
  const study = { say: { a: { box: 1, seen: 1, last: T } }, hear: {}, read: {}, numbers: { kinds: { price: { level: 2, last: [], seen: 9, right: 7 } }, forms: { half: { seen: 4, right: 1, last: [0, 1, 0, 0] } } } };
  const text = partnerLines({ phrases: [p], study, events: [e], zone: ZONE, now: T + 60e3, log: 'Practice log' }).join('\n');
  for (const s of ['What I have said to somebody\n', '唔該 (m4 goi1): 2 times, last on 5 January 2027: In a café', 'What people say back to me\n', '唔該 (m4 goi1): 唔使 (m4 sai2), That’s all right', 'What I can follow now: prices up to $99.', 'Hard for me: 半 for a half.', 'Missed lately: $1.50 (go3 bun3), which I took for $15.', 'in 1 session on 1 day.\nWhat I did: Numbers by ear, once.']) assert.ok(text.includes(s), s + '\n' + text);
  assert.ok(!/undefined|NaN|null|!/.test(text));
});
test('a try at a part is in the practice log as what it was, and changes no level', () => {
  const e = { at: T, zone: ZONE, session: 's', phrase: 'a', text: '杯凍檸', jyutping: 'bui1 dung3 ning2', english: 'Part of “I’d like an iced lemon tea”', did: 'said-part', result: 'some parts unclear', hard: [{ i: 1, syllable: 'dung3', what: 'tone', tone: 3, sign: 'low' }], seconds: 6, side: 'say' }, cells = logRow(e, 'x').values.map(c => c.userEnteredValue?.stringValue ?? c.userEnteredValue?.numberValue ?? '');
  assert.deepEqual(cells.slice(3, 7), ['杯凍檸', 'bui1 dung3 ning2', 'Part of “I’d like an iced lemon tea”', 'Said a part of it']); assert.ok(/dung3/.test(cells[8]), cells[8]); assert.equal(cells[10], ''); assert.deepEqual(sayingsIn([e]), []); assert.deepEqual(sumUp([e], 0).better, []);
});
