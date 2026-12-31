// Surveys, what reviewers found: answers kept until they are sent, undo that loses nothing written since, a kind of question
// changed and changed back, a spreadsheet with a column for each answer, and counts that say who was left out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { cleanSurvey, meets, questionsOf } from '../functions/surveys/model.js';
import { NOT_ASKED, peopleTable } from '../functions/surveys/results.js';

const out = await build({ stdin: { contents: `export * from './src/surveys/making.ts'; export * from './src/surveys/unsent.ts'; export { unsentOnlyOf, placeOf } from './src/surveys/unsentPlaces.ts'; export { stepped, undone, redone, noHistory } from './src/surveys/history.ts';`, resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node', define: { 'import.meta.env': '{}' }, external: ['react'],
  plugins: [{ name: 'tabs', setup(b) { b.onResolve({ filter: /learningTab$|\/proxy$|\/tasks$|\/survey$/ }, (a) => ({ path: a.path, namespace: 't' })); b.onLoad({ filter: /.*/, namespace: 't' }, () => ({ contents: `export const isLearningTab = () => !!globalThis.lent, isGuestTab = () => false, isProxyTab = () => false; let n = 0; export const newId = () => 'n' + ++n; export const newQ = (type, prompt = '') => ({ id: newId(), type, prompt, ...(['single','multi','rank'].includes(type) ? { options: ['', ''] } : {}) });` })); } }] });
const file = out.outputFiles[0].text.replace(/from\s*"react"/g, `from "${import.meta.resolve('react')}"`);
const m = await import('data:text/javascript;base64,' + Buffer.from(file).toString('base64'));
const q = (id, type, more = {}) => ({ id, type, prompt: `About ${id}?`, ...(['single', 'multi', 'rank'].includes(type) ? { options: ['A', 'B', 'C'] } : {}), ...more });
const survey = (...sections) => cleanSurvey({ sections: sections.map((questions, i) => ({ id: `s${i + 1}`, title: '', text: '', questions })) });
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem(k, v) { store.set(k, String(v)); this[k] = 1; }, removeItem(k) { store.delete(k); delete this[k]; } };

const s = survey([q('a', 'yesno'), q('b', 'text', { showIf: { rules: [{ q: 'a', is: 'is', a: 1 }] } })], [q('c', 'single')]);
const look = (more = {}, about = {}) => ({ open: true, survey: s, form: 1, about: { round: 1, anonymous: false, ...about }, ...more }), DAY = 864e5;

test('answers nobody has sent are found again, and go when they should', () => {
  const mine = m.placeOf({ id: 'sv' }, 'mia'), link = m.placeOf({ token: 'tok' }), u = { answers: { a: 1, b: 'Slow' }, name: '', at: 's1' };
  assert.equal(m.placeOf({ id: 'sv' }, null), '');
  assert.equal(m.keepUnsent(mine, look(), u, 0), true); assert.equal(m.keepUnsent(link, look(), u, 0), true);
  assert.deepEqual(m.unsentFor(mine, look(), 29 * DAY), u); assert.deepEqual(m.unsentFor(link, look(), 6 * DAY), u);
  assert.equal(m.unsentFor(link, look(), 8 * DAY), null, 'a link’s answers stay for seven days'); assert.equal(store.has(link), false);
  assert.equal(m.unsentFor(mine, { open: false, why: 'paused' }, 1), null); assert.deepEqual(m.unsentFor(mine, look(), 1), u, 'closed for now: they wait');
  assert.equal(m.unsentFor(mine, { open: false, why: 'closed' }, 1), null); assert.equal(m.unsentFor(mine, look(), 1), null, 'closed: they are gone');
  for (const other of [look({}, { round: 2 }), look({}, { anonymous: true })]) { m.keepUnsent(mine, look(), u, 0); assert.equal(m.unsentFor(mine, other, 1), null); }
  // The questions changed: only what still fits.
  m.keepUnsent(mine, look(), { ...u, answers: { a: 1, c: 2 } }, 0);
  assert.deepEqual(m.unsentFor(mine, { ...look(), form: 2, survey: survey([q('a', 'yesno'), q('c', 'text')]) }, 1).answers, { a: 1 });
});
test('signing out, or somebody else signing in, takes them away', () => {
  const now = Date.now(), mine = m.placeOf({ id: 'sv' }, 'mia'), link = m.placeOf({ token: 'tok' }), u = { answers: { a: 1 }, name: '', at: '' }, put = () => { m.keepUnsent(mine, look(), u, now); m.keepUnsent(link, look(), u, now); };
  put(); m.unsentOnlyOf('mia'); assert.deepEqual([store.has(mine), store.has(link)], [true, true]);
  m.unsentOnlyOf('leo'); assert.deepEqual([store.has(mine), store.has(link)], [false, true]);
  put(); m.unsentOnlyOf(null, true); assert.equal(store.size, 0); assert.equal(m.unsentFor(link, look()), null);
  // A tab that is somebody else's for a moment writes nothing on the device.
  globalThis.lent = true; assert.equal(m.keepUnsent(mine, look(), u, now), false); assert.equal(store.size, 0); globalThis.lent = false;
});
test('a deleted question or section comes back alone, and what was written since stays', () => {
  const gone = m.removeQuestion(s, 'a'); assert.equal(questionsOf(gone).find((x) => x.id === 'b').showIf, undefined);
  const later = m.mapQuestion(gone, 'c', (x) => ({ ...x, prompt: 'Written later' })), back = m.putBack(s, later, 'a');
  assert.deepEqual(questionsOf(back).map((x) => x.id), ['a', 'b', 'c']); assert.equal(questionsOf(back)[2].prompt, 'Written later');
  assert.deepEqual(questionsOf(back)[1].showIf, questionsOf(s)[1].showIf, 'the rule that asked about it is back too');
  assert.equal(m.putBack(s, back, 'a'), back, 'never twice');
  const less = m.mapQuestion(m.removeSection(s, 's2'), 'c', (x) => ({ ...x, prompt: 'Later' })), both = m.sectionBack(s, less, 's2');
  assert.deepEqual(both.sections.map((x) => x.questions.map((y) => y.id)), [['a', 'b'], ['c']]); assert.equal(both.sections[1].questions[0].prompt, 'Later');
});
test('changing the kind and back keeps choices, rows and pictures', () => {
  const pics = q('p', 'single', { options: ['Cat', 'Dog'], pics: ['m1', 'm2'], other: true }), text = m.changeKind(pics, 'text'), again = m.changeKind({ ...text, prompt: 'New words' }, 'single');
  assert.deepEqual(again.options, ['Cat', 'Dog']); assert.deepEqual(again.pics, ['m1', 'm2']); assert.equal(again.other, true); assert.equal(again.prompt, 'New words');
  const grid = q('g', 'grid', { options: ['No', 'Yes'], rows: ['One', 'Two'] }); assert.deepEqual(m.changeKind(m.changeKind(grid, 'scale'), 'grid').rows, ['One', 'Two']);
});
test('undo goes back one thing at a time, and a run of typing is one', () => {
  let h = m.noHistory(), now = { t: '' };
  const put = (next, field, at) => { h = m.stepped(h, now, next, field, at); now = next; };
  put({ t: 'H' }, 'f1', 0); put({ t: 'Hi' }, 'f1', 100); put({ t: 'Hi', list: [1] }, '', 200);
  [h, now] = m.undone(h, now); assert.deepEqual(now, { t: 'Hi' }); [h, now] = m.undone(h, now); assert.deepEqual(now, { t: '' }); assert.equal(m.undone(h, now), null);
  [h, now] = m.redone(h, now); assert.deepEqual(now, { t: 'Hi' });
});
test('a rule “is not” needs an answer', () => {
  const rule = { rules: [{ q: 'a', is: 'not', a: 0 }] };
  const byId = new Map(questionsOf(s).map((x) => [x.id, x])), says = (a) => meets(rule, byId, a);
  assert.equal(says({}), false); assert.equal(says({ a: 1 }), true); assert.equal(says({ a: 0 }), false);
});
test('the spreadsheet: local time with its zone, a column for each answer, and “Not asked”', () => {
  const def = survey([q('a', 'yesno'), q('b', 'text', { showIf: { rules: [{ q: 'a', is: 'is', a: 1 }] } }), q('m', 'multi', { other: true }), q('r', 'rank'), q('g', 'grid', { options: ['No', 'Yes'], rows: ['One', 'Two'] })]);
  const at = Date.UTC(2026, 11, 30, 22, 30), rows = peopleTable(def, [{ n: 'Mia', f: 'k1', t: at, answers: { a: 0, m: [0, 3], 'm:other': 'Films', r: [2, 0, 1], g: [1, -1] } }, { n: 'Leo', f: 'k1', t: at, answers: { a: 1 } }], { place: () => 'B1 Evening', zone: 'Europe/Istanbul' });
  assert.deepEqual(rows[0], ['Name', 'From', 'Answered (Istanbul time)', 'About a?', 'About b?', 'About m?: A', 'About m?: B', 'About m?: C', `About m?: Other`, 'About r?: A', 'About r?: B', 'About r?: C', 'About g?: One', 'About g?: Two']);
  assert.equal(rows[1][2], '2026-12-31 01:30'); assert.equal(rows[1][4], NOT_ASKED); assert.equal(rows[2][4], '', 'asked, and not answered');
  assert.deepEqual(rows[1].slice(5, 8), ['Yes', 'No', 'No']); assert.deepEqual(rows[1].slice(9), [2, 3, 1, 'Yes', '']);
  assert.match(peopleTable(def, [], { place: () => '', zone: 'Nowhere/Atall' })[0][2], /UTC/);
});

test('an anonymous round closes once: everything in, or nothing for ever', async () => {
  const { closeUp } = await import('../functions/surveys/core.js');
  const r = (n, link = 0, more = {}) => ({ n: 1, open: true, count: n + link, by: { k: n }, waiting: { in: n, link }, batch: { in: 0, link: 0 }, ...more });
  for (const n of [0, 1, 4]) { const x = closeUp(r(n), 9); assert.deepEqual([x.few, x.final, x.done], [true, true, undefined], `${n} people`); }
  assert.deepEqual([closeUp(r(5), 9)].map((x) => [x.done, x.final, x.count, x.left, x.by]), [[true, true, 5, undefined, {}]]);
  assert.equal(closeUp(r(6, 2), 9).count, 8, 'the link’s come in with them');
  const link = closeUp(r(1, 5), 9); assert.equal(link.count, 5); assert.equal(link.left, 'in', 'one learner is never read beside the maker’s own five');
  assert.equal(closeUp(r(4, 4), 9).few, true);
  const seen = closeUp({ ...r(1), count: 6, batch: { in: 1, link: 0 } }, 9); assert.equal(seen.count, 5); assert.equal(seen.left, 'late');
});

test('a question everybody in one class answered the same way isn’t compared', async () => {
  const { groupedView } = await import('../functions/surveys/results.js');
  const def = { v: 1, sections: [{ id: 's', questions: [{ id: 'a', type: 'scale', prompt: 'How was it?', max: 5 }, { id: 'b', type: 'yesno', prompt: 'Again?' }] }] };
  const rows = [...Array(6)].map((_, i) => ({ f: 'k1', d: '2026-12-01', a: { a: 1, b: i % 2 } })).concat([...Array(6)].map((_, i) => ({ f: 'k2', d: '2026-12-01', a: { a: 2 + (i % 2), b: 0 } })));
  const v = groupedView(def, rows.map((r) => ({ ...r, answers: r.a })), 'from');
  for (const g of v.groups) { assert.equal(g.questions.a.few, true, g.key); assert.equal(g.questions.a.mean, undefined); assert.equal(g.questions.b.few, true); }
});

test('only people who answered both rounds: with names only', async () => {
  const { needsOf } = await import('../functions/surveys/board.js');
  const rounds = [{ n: 1, at: 1, count: 5 }, { n: 2, at: 2, count: 6 }], board = { blocks: [], compare: 'rounds', where: [], same: true };
  assert.deepEqual(needsOf(board, rounds, false).where, [{ by: 'rounds', keys: ['1', '2'] }]);
  assert.deepEqual(needsOf(board, rounds, true).where, [], 'never for an anonymous survey');
});
