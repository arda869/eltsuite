// What learners do without a lesson being taught: surveys, boards and feedback to a classmate, and the marks a
// teacher types. Run: node --test test/practice-shared.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';

const stub = { name: 'stub', setup(b) { b.onLoad({ filter: /[\\/]src[\\/]lib[\\/]firebase\.ts$/ }, () => ({ contents: 'export const db={},app={},rtdb={},auth={},storage={};' })); } };
const built = await build({ stdin: { contents: "export * from './src/lib/surveyWork.ts'; export { itemResult } from './src/lib/reports.ts'; export * from './src/lib/boardPen.ts'; export * from './src/lib/feedbackOutbox.ts'; export { markFrom, markShown, outOf } from './src/lib/rubric.ts'; export { countWords, shortWriting, splitWords } from './src/lib/questions.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', packages: 'external', write: false, define: { 'import.meta.env': '{}' }, plugins: [stub], logLevel: 'error' });
const file = new URL('./.practice-shared.mjs', import.meta.url);
writeFileSync(file, built.outputFiles[0].text);
const M = await import(file.href).finally(() => unlinkSync(file));

const item = { id: 'i', type: 'practice', taskCount: 1 };
const sent = (o = {}) => ({ id: 's_mia', surveyId: 's', itemId: 'i', taskId: 't', uid: 'mia', learnerId: 'L', answers: { q: 'More songs' }, at: { toMillis: () => 50 }, ...o });

test('a survey sent in self-practice is work handed in, with no score', () => {
  const r = M.itemResult(item, M.withSurveyWork([], [sent({ more: false })]));
  assert.deepEqual([r.status, r.tasksDone, r.pct, r.submittedAt], ['submitted', 1, null, 50]);
  const older = M.withSurveyWork([{ learnerUid: 'mia', learnerId: 'L', itemId: 'i', taskId: 't', responses: {}, checked: false }], [sent()]);
  assert.equal(older.length, 1, 'one record for each task');
  assert.equal(M.itemResult(item, older).status, 'submitted', 'also a survey sent before this was kept');
});
test('questions beside the survey still have to be handed in', () => {
  assert.equal(M.itemResult(item, M.withSurveyWork([], [sent({ more: true })])).status, 'in-progress');
  const checked = { learnerUid: 'mia', learnerId: 'L', itemId: 'i', taskId: 't', responses: { a: 'x' }, checked: true, score: 1, total: 2 };
  assert.deepEqual(M.withSurveyWork([checked], [sent({ more: true })]), [checked], 'their score stays');
});
test('a survey with names hidden, or a poll, says nothing about anyone', () => {
  const none = [];
  assert.equal(M.withSurveyWork(none, [sent({ uid: undefined, learnerId: undefined }), sent({ itemId: '', taskId: '' })]), none);
});
test('answers to a survey that aren’t sent yet are kept as they were', () => {
  const text = JSON.stringify({ q: 'More songs', gone: 3, r: [0, 2] });
  assert.deepEqual(M.readSurveyDraft(text, [{ id: 'q' }, { id: 'r' }]), { q: 'More songs', r: [0, 2] });
  assert.equal(M.readSurveyDraft('', [{ id: 'q' }]), null);
  assert.equal(M.readSurveyDraft('not it', [{ id: 'q' }]), null);
});

test('unlocking a drawing board gives the pen back to who had it', () => {
  for (const pen of ['all', 'teacher', 'uid1']) { const locked = M.lockedPen(pen); assert.ok(M.penLocked(locked)); assert.equal(M.unlockedPen(locked, false), pen); }
  assert.equal(M.unlockedPen('locked', false), 'teacher', 'a board locked before this');
  assert.equal(M.unlockedPen('locked', true), null);
  assert.equal(M.penLocked('all'), false);
});
test('the board of a self-practice is one the database lets learners draw on until it is locked', () => {
  const rules = JSON.parse(readFileSync('database.rules.json', 'utf8').replace(/^\s*\/\/.*$/gm, ''));
  const write = rules.rules.sessions.$classId.board.$taskId.strokes.$sid['.write'];
  assert.match(write, /\$taskId\.contains\('~'\) && .*child\('pen'\)\.val\(\) !== 'locked'/);
  assert.match(readFileSync('src/components/BoardTask.tsx', 'utf8'), /me\.practice && scope === 'class' \? `\$\{a\.id\}~all`/);
});

test('feedback to a classmate written just before the page closes goes the next time', async () => {
  const map = new Map(), box = { get length() { return map.size; }, key: i => [...map.keys()][i], getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: k => map.delete(k) };
  const w = (words, fromUid = 'mia') => ({ classId: 'c', f: { taskId: 't', blockId: 'b', from: 'L', fromName: 'Mia', fromUid, to: 'Leo', ratings: { q: words } } });
  M.keepWaiting(box, w('Good')); M.keepWaiting(box, w('Good idea')); M.keepWaiting(box, w('Mine', 'ana'));
  assert.deepEqual(M.waitingFor(box, 'mia').map(x => x.f.ratings.q), ['Good idea'], 'the last words, and only her own');
  await assert.rejects(M.deliver(box, w('Good idea'), async () => { throw Error('offline'); }));
  assert.equal(M.waitingFor(box, 'mia').length, 1, 'not sent: still kept');
  await M.deliver(box, w('Good idea'), async () => M.keepWaiting(box, w('Good idea!')));
  assert.deepEqual(M.waitingFor(box, 'mia').map(x => x.f.ratings.q), ['Good idea!'], 'more was written meanwhile');
  await M.deliver(box, w('Good idea!'), async () => {});
  assert.equal(M.waitingFor(box, 'mia').length, 0);
});

test('a mark can be a half, typed one key at a time', () => {
  let typed = '', score = null;
  for (const k of '3.5') { typed = M.markShown(typed, score, 5) + k; score = M.markFrom(typed, 5); }
  assert.deepEqual([typed, score, M.markShown(typed, score, 5)], ['3.5', 3.5, '3.5']);
  assert.equal(M.markFrom('3,5', 5), 3.5);
  assert.deepEqual([M.markFrom('9', 5), M.markShown('9', 5, 5)], [5, '5'], 'no more than the marks there are');
  assert.deepEqual([M.markFrom('', 5), M.markFrom('.', 5), M.markFrom('0', 5)], [null, null, 0]);
  assert.equal(M.markShown('', 4, 5), '4');
});

test('a mark by criteria is out of all of them together, for the learner as for the teacher', () => {
  assert.equal(M.outOf({ rubric: 'custom', points: 5, criteria: [{ name: 'Content', max: 5 }, { name: 'Language', max: 5 }] }), 10);
  assert.equal(M.outOf({ rubric: 'cambridge', points: 5 }), 20);
  assert.deepEqual([M.outOf({ rubric: 'none', points: 8 }), M.outOf(undefined)], [8, 5]);
  assert.match(readFileSync('src/components/TaskRenderer.tsx', 'utf8'), /teacherMarks\[id\]\.max \?\? outOf\(node\.attrs\)/);
});

test('a dash on its own is not a word, and a jumbled sentence still keeps it', () => {
  assert.equal(M.countWords('I like it – a lot!'), 5);
  assert.deepEqual(M.splitWords('Come – now'), ['Come', '–', 'now']);
  assert.deepEqual(M.shortWriting({ type: 'subTask', content: [{ type: 'writing', attrs: { id: 'w', minWords: 5 } }] }, { w: 'a – b – c' }), { words: 3, min: 5 });
});

// The start pages' styles stay loaded after the page is left, so no other screen may use one of their names by chance:
// the marking window did (.mk-paper), and long writing in it was cut off and couldn't be selected.
test('a class of the start pages’ pictures is used only there', () => {
  const css = readFileSync('src/startPages/start-pages.css', 'utf8'), names = new Set([...css.matchAll(/\.(mk-[\w-]+)/g)].map(m => m[1]));
  assert.ok(names.has('mk-paper'));
  const used = [], look = dir => { for (const e of readdirSync(dir, { withFileTypes: true })) { const p = `${dir}/${e.name}`; if (e.isDirectory()) { if (e.name !== 'startPages') look(p); }
    // Other start pages draw the same cards.
    else if (/^(startCards|recording-start|AppFiles|app-files|PdfList)\.(tsx|css)$/.test(e.name)) continue; else if (/\.(tsx|css)$/.test(e.name)) for (const n of names) if (new RegExp(`(?<![\\w-])${n}(?![\\w-])`).test(readFileSync(p, 'utf8'))) used.push(`${p}: ${n}`); } };
  look('src');
  assert.deepEqual(used, []);
});
