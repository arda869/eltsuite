// Two teachers marking the same paper, and a mark given without a connection (src/lib/markKeeping.ts), and the time
// limit of an older exam as it is typed (src/lib/examResults.ts).
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';

const load = (f) => import('data:text/javascript;base64,' + Buffer.from(ts.transpileModule(readFileSync(new URL(f, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString('base64'));
const { mergeMark, markSaid, keepMark, forgetMark, marksKept } = await load('../src/lib/markKeeping.ts');
// Bundled: it reads extra time from the same place as the server (functions/learning/extra-time.js).
const { minutesFrom } = await import('data:text/javascript;base64,' + Buffer.from((await build({ entryPoints: ['src/lib/examResults.ts'], bundle: true, format: 'esm', write: false })).outputFiles[0].contents).toString('base64'));
const m = (score, comment = '', more = {}) => ({ score, comment, max: 10, ...more });

test('one teacher’s comment doesn’t take the other’s mark away', () => {
  assert.deepEqual(mergeMark(null, { ...m(null, 'Lovely ending.') }, m(9)), { mark: m(9, 'Lovely ending.'), other: m(9, 'Lovely ending.'), clash: false });
  assert.deepEqual(mergeMark(m(9), m(7), m(9, 'Added since')).mark, m(7, 'Added since'));
  const crit = { crit: { Grammar: 3, Content: 4 } };
  assert.deepEqual(mergeMark(null, m(null, 'Good'), m(7, '', crit)).mark, m(7, 'Good', crit));
});
test('two different marks, or two comments, for the same answer are never settled in silence', () => {
  const both = mergeMark(null, m(8, 'Ada'), m(5, 'Ben'));
  assert.equal(both.clash, true);
  assert.deepEqual([both.mark, both.other], [m(8, 'Ada'), m(5, 'Ben')]);
  const words = mergeMark(m(6), m(6, 'Ada'), m(8, 'Ben'));
  assert.deepEqual([words.clash, words.mark, words.other], [true, m(8, 'Ada'), m(8, 'Ben')], 'the mark only Ben changed stays either way');
  assert.equal(mergeMark(null, m(8, 'Same'), m(8, 'Same')).clash, false);
  assert.equal(markSaid(m(5, 'Check since.')), '5 out of 10, “Check since.”');
});
test('changing a mark nobody else touched just changes it', () => assert.deepEqual(mergeMark(m(8, 'Clear'), m(10, 'Clear'), m(8, 'Clear')), { mark: m(10, 'Clear'), other: m(10, 'Clear'), clash: false }));

test('the name on a mark is the one of the teacher whose mark was kept', () => {
  const by = (score, name, comment = '') => m(score, comment, { by: name });
  assert.equal(mergeMark(null, by(8, 'Tomás'), null).mark.by, 'Tomás'); assert.equal(mergeMark(by(8, 'Arda'), by(9, 'Tomás'), by(8, 'Arda')).mark.by, 'Tomás');
  assert.equal(mergeMark(null, by(null, 'Tomás', 'Good'), by(7, 'Arda')).mark.score, 7); assert.ok(!('by' in mergeMark(null, m(8), null).mark), 'a mark without a name gets none');
});

test('a mark that isn’t in yet stays on the device, for its teacher only, with what they saw at the start', () => {
  const data = new Map();
  const box = { get length() { return data.size; }, key: (i) => [...data.keys()][i] ?? null, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) };
  const g = { classId: 'c', taskId: 't', learnerUid: 'mia', qid: 'w', mark: m(5), was: null, about: 'Mia' };
  keepMark(box, 'ben', g);
  const second = keepMark(box, 'ben', { ...g, mark: m(6), was: m(5) });
  assert.equal(second.was, null);
  assert.deepEqual(marksKept(box, 'ben'), [{ ...g, mark: m(6) }]);
  assert.deepEqual(marksKept(box, 'ada'), []);
  forgetMark(box, 'ben', g);
  assert.equal(marksKept(box, 'ben').length, 1, 'the first one going in doesn’t lose the second');
  forgetMark(box, 'ben', second);
  assert.equal(data.size, 0);
});

test('a time limit is read when it is finished', () => {
  assert.deepEqual(['90', ' 90 min', '', '0', 'x', '6000'].map(minutesFrom), [90, 90, null, undefined, undefined, 600]);
});
