// What a learner hasn't read of their teacher's feedback, work that stays done, and which lesson is next. No browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// Nothing here reads or writes: Firebase's own names, each doing nothing.
const named = async (path) => Object.keys(await import(path)).filter((n) => n !== 'default').map((n) => `export const ${n} = function () {};`).join('');
const stub = { name: 'stub', setup(b) {
  b.onLoad({ filter: /[\\/]src[\\/]lib[\\/]firebase\.ts$/ }, () => ({ contents: 'export const db={},app={},rtdb={},auth={},storage={};' }));
  b.onResolve({ filter: /^(@capacitor|firebase\/)/ }, (a) => ({ path: a.path, namespace: 'none' }));
  b.onLoad({ filter: /.*/, namespace: 'none' }, async (a) => ({ contents: a.path.startsWith('firebase') ? await named(a.path) : 'export const Capacitor = {}, registerPlugin = () => ({});' }));
} };
const out = await build({ stdin: { contents: `export { partsOf, unread } from './src/lib/newFeedback'; export { stillDone, tasksDone } from './src/lib/lessonWork'; export { mistakesDue } from './src/lib/mistakes'; export { classWithNext } from './src/lib/sessions';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'browser', define: { 'process.env.NODE_ENV': '"test"', 'import.meta.env': '{}' }, loader: { '.css': 'empty' }, treeShaking: true, plugins: [stub] });
const m = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const T0 = 1000, answer = (o = {}) => ({ itemId: 'i', taskId: 't', learnerUid: 'u', learnerId: 'l', checked: true, submittedAt: 2000, responses: { w: 'one two three four five six seven eight' }, ...o });
const seenNow = (a, n = 0) => ({ t: { m: m.partsOf(a, T0).map((p) => p.is), n } });

test('a mark is new until it is read, and new again when it changes', () => {
  const a = answer({ marks: { w: { score: 4, max: 5, comment: 'Good' } } });
  assert.deepEqual(m.unread([a], [], {}, T0), [{ itemId: 'i', taskId: 't', qid: 'w', is: 'writing' }]);
  const seen = seenNow(a); assert.deepEqual(m.unread([a], [], seen, T0), []);
  // The same mark with its fields in another order.
  assert.deepEqual(m.unread([answer({ marks: { w: { comment: 'Good', max: 5, score: 4 } } })], [], seen, T0), []);
  assert.equal(m.unread([answer({ marks: { w: { score: 5, max: 5, comment: 'Good' } } })], [], seen, T0).length, 1);
  assert.deepEqual(m.unread([answer()], [], seen, T0), [], 'a mark taken away is nothing to read');
});
test('a comment still being written, old work and what the learner sent back are not news', () => {
  assert.deepEqual(m.unread([answer({ marks: { w: { score: null, comment: 'Dra' } } })], [], {}, T0), []);
  assert.deepEqual(m.unread([answer({ submittedAt: 500, marks: { w: { score: 4, comment: '' } } })], [], {}, T0), []);
  assert.deepEqual(m.unread([answer({ corrections: { w: { status: 'resubmitted', at: 3000 } } })], [], {}, T0), []);
  assert.equal(m.unread([answer({ corrections: { w: { status: 'open', at: 3000 } } })], [], {}, T0).length, 1);
});
test('a note, and a teacher’s reply in it, are new; the learner’s own reply is not', () => {
  const note = (...replies) => [{ taskId: 't', qid: 'w', at: { toMillis: () => 3000 }, replies }];
  assert.equal(m.unread([answer()], note(), {}, T0).length, 1); const seen = seenNow(answer(), 3000); assert.deepEqual(m.unread([answer()], note({ at: 4000 }), seen, T0), []);
  assert.equal(m.unread([answer()], note({ at: 4000, teacher: true }), seen, T0).length, 1);
});
test('what there is to read says who wrote it, and an older mark says nobody', () => {
  const by = (a, notes = []) => m.unread([a], notes, {}, T0).map((x) => x.by);
  assert.deepEqual(by(answer({ marks: { w: { score: 4, comment: '', by: 'Tomás Silva' } } })), ['Tomás Silva']); assert.deepEqual(by(answer({ marks: { w: { score: 4, comment: '' } } })), [undefined]);
  assert.deepEqual(by(answer({ corrections: { w: { status: 'open', at: 3000, by: 'Arda Uz' } } })), ['Arda Uz']);
  // A mark that only gains the name of whoever gave it is the same mark.
  const was = seenNow(answer({ marks: { w: { score: 4, comment: '' } } })); assert.deepEqual(m.unread([answer({ marks: { w: { score: 4, comment: '', by: 'Arda Uz' } } })], [], was, T0), []);
});
test('self-practice done again stays done; a lesson’s task opened again does not', () => {
  const units = [{ t: ['t'] }], again = [answer({ checked: false, attempts: 1 })], never = [answer({ checked: false })];
  assert.equal(m.tasksDone(units, m.stillDone({ type: 'practice' }, again)).done, 1); assert.equal(m.tasksDone(units, m.stillDone({ type: 'practice' }, never)).done, 0); assert.equal(m.tasksDone(units, m.stillDone({ type: 'lesson' }, again)).done, 0);
});
test('only mistakes that can be practised now are counted', () => {
  assert.deepEqual(m.mistakesDue([{ id: 'a', nextAt: 5 }, { id: 'b', nextAt: 50 }, { id: 'c', nextAt: 5, done: true }], 10).map((x) => x.id), ['a']);
});
test('with no time set, the class with the newest lesson that has no date comes first', () => {
  const at = (n) => ({ toMillis: () => n }), les = (id, n, more) => ({ id, type: 'lesson', order: 0, createdAt: at(n), ...more });
  assert.equal(m.classWithNext([{ id: 'a' }, { id: 'b' }, { id: 'c' }], { a: [les('1', 5)], b: [les('2', 9)], c: [les('3', 99, { schedule: { at: 1 } })] }).id, 'b'); assert.equal(m.classWithNext([{ id: 'a' }], { a: [] }), undefined);
});

test('a PDF given back is news, and given back again is news again; older marks read as before', () => {
  const copy = (at) => m.partsOf({ marks: { _pen: { score: null, comment: '', given: true, at } }, updatedAt: { toMillis: () => Date.UTC(2027, 0, 1) } });
  assert.equal(copy(1).length, 1); assert.notEqual(copy(1)[0].is, copy(2)[0].is);
});
