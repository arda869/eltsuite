// The trainee's part and the trainer's part of a training form (src/training/whoFills.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { resultOf } from '../functions/learning/assessment.js';
import { versionsAfter } from '../functions/learning/versions.js';
import { questionIds } from '../functions/learning/question-core.js';

const load = async (contents) => import('data:text/javascript;base64,' + Buffer.from((await build({ stdin: { contents, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', write: false, external: ['firebase/*', 'canvas'] })).outputFiles[0].text).toString('base64'));
const M = await load("export * from './src/training/whoFills'; export { mergeMark } from './src/lib/markKeeping'; export { paperAnswers } from './src/lib/learnerPrint';");

const form = (attrs) => ({ type: 'tt', attrs: { id: 'f1', kind: 'observe', mode: 'complete', data: {}, ...attrs } });
const doc = (...content) => ({ type: 'doc', content });
const mixed = form({ trainer: M.OBSERVER_FILLS });

test('every criterion is one question, and an older form is the trainee’s', () => {
  assert.equal(M.formQuestions({ kind: 'observe' }).length, 5 + 12);
  assert.deepEqual(M.trainerQuestions(form({}).attrs), []);
  assert.deepEqual(M.trainerQuestions(form({ trainer: null }).attrs), []);
  assert.deepEqual(M.trainerQuestions(form({ trainer: ['by', 'gone'] }).attrs), ['by'], 'a question that is no longer there is nobody’s');
  assert.deepEqual(M.trainerQuestions(form({ mode: 'model', trainer: ['by'] }).attrs), [], 'a form to read');
});

test('saved fields go to the right part', () => {
  const all = { who: 'Mia', by: 'Ana', 'r.p1': '1', 'c.p1': 'Clear aims', strengths: 'Calm' };
  assert.deepEqual(M.fieldsOf(mixed.attrs, all, 'trainee'), { who: 'Mia' });
  assert.deepEqual(M.fieldsOf(mixed.attrs, all, 'trainer'), { by: 'Ana', 'r.p1': '1', 'c.p1': 'Clear aims', strengths: 'Calm' });
  assert.deepEqual(M.fieldsOf({ kind: 'plan', mode: 'complete', trainer: ['stages'] }, { aim: 'A', n: '2', 's0.aim': 'B' }, 'trainer'), { n: '2', 's0.aim': 'B' });
});

test('a form that is all the trainer’s asks the trainee nothing', () => {
  const all = form({ trainer: M.formQuestions({ kind: 'observe' }) });
  assert.equal(M.asksTrainee(all.attrs), false);
  assert.deepEqual(questionIds(doc(all)), []);
  assert.deepEqual(questionIds(doc(mixed)).map((q) => q.id), ['f1']);
});

test('a form waits for the trainer once it is handed in, and scores nothing', () => {
  const r = resultOf({ content: doc(mixed), key: {}, sharedPicks: {}, forms: ['f1'] }, { f1: { fields: { who: 'Mia' } } }, {});
  assert.deepEqual([r.score, r.total, r.toMark], [0, 0, ['f1']]);
  assert.deepEqual(resultOf({ content: doc(form({})), key: {}, sharedPicks: {} }, {}, {}).toMark, []);
});

test('handing in again keeps the trainer’s answers, and the earlier version has its own', () => {
  const mark = { score: null, comment: '', given: true, fields: { strengths: 'Calm' } };
  const before = { checked: false, submittedAt: 5, responses: { f1: { fields: { who: 'B' } } }, handedIn: { responses: { f1: { fields: { who: 'A' } } } }, marks: { f1: mark } };
  const next = versionsAfter(before, [{ id: 'f1', type: 'tt' }], before.responses, 9, false, ['f1']);
  assert.deepEqual(next.marks.f1, { score: null, comment: '', fields: { strengths: 'Calm' } });
  assert.equal(next.earlier.f1.length, 1);
  assert.deepEqual(next.earlier.f1[0].response, { fields: { who: 'A' } });
  assert.deepEqual(next.earlier.f1[0].mark, mark);
  const same = versionsAfter({ ...before, responses: before.handedIn.responses }, [{ id: 'f1', type: 'tt' }], before.handedIn.responses, 9, false, ['f1']);
  assert.ok(!same.earlier?.f1 && (same.marks?.f1 ?? mark).given, 'nothing changed, so nothing waits again');
});

test('two trainers can fill in different boxes, and the same box asks', () => {
  const m = (fields) => ({ score: null, comment: '', given: true, fields });
  const apart = M.mergeMark(m({ by: 'Ana' }), m({ by: 'Ana', strengths: 'Calm' }), m({ by: 'Ana', actions: 'Wait' }));
  assert.equal(apart.clash, false);
  assert.deepEqual(apart.mark, m({ by: 'Ana', strengths: 'Calm', actions: 'Wait' }));
  const both = M.mergeMark(null, m({ strengths: 'Calm' }), m({ strengths: 'Clear' }));
  assert.deepEqual([both.clash, both.mark.fields.strengths, both.other.fields.strengths], [true, 'Calm', 'Clear']);
  assert.deepEqual(M.mergeMark(null, m({ by: 'Ana' }), null).mark, m({ by: 'Ana' }));
  assert.deepEqual(M.mergeMark(m({ by: 'Ana' }), m({ by: '' }), m({ by: 'Ana' })).mark.fields, {}, 'taken out again');
});

test('paper has the trainee’s part, and the trainer’s once it is there', () => {
  const r = { f1: { fields: { who: 'Mia' } } };
  assert.deepEqual(M.paperAnswers(doc(mixed), r), { f1: { fields: { who: 'Mia' }, trainer: {} } });
  assert.deepEqual(M.paperAnswers(doc(mixed), r, { f1: { fields: { by: 'Ana' } } }).f1.trainer, { by: 'Ana' });
});

test('the plain text of a form says what the trainer fills in, and reads back the same', async () => {
  const P = await (await import('./plain-load.mjs')).loadPlain();
  const back = (node) => P.readBlocks(P.writeBlocks([node])).content.find((n) => n.type === 'tt').attrs;
  assert.deepEqual(back(mixed).trainer, M.OBSERVER_FILLS);
  assert.deepEqual(back({ type: 'tt', attrs: { id: 'p', kind: 'plan', mode: 'complete', data: {}, trainer: ['level', 'stages'] } }).trainer, ['level', 'stages']);
  assert.ok(!back(form({})).trainer);
  const own = back({ type: 'tt', attrs: { id: 'c', kind: 'custom', mode: 'complete', data: {}, trainer: ['b'], def: { id: 'x', name: 'Ours', fields: [{ id: 'a', label: 'My aim', kind: 'short' }, { id: 'b', label: 'Next step', kind: 'long' }] } } });
  assert.deepEqual(own.trainer, [own.def.fields[1].id]);
});
