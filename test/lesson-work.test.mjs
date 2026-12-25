// When work is “Handed in”: every task with something to answer that this learner has is done.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const stub = { name: 'stub', setup(b) { b.onLoad({ filter: /[\\/]src[\\/]lib[\\/]firebase\.ts$/ }, () => ({ contents: 'export const db={},app={},rtdb={},auth={},storage={};' })); } };
const out = await build({ stdin: { contents: "export { itemResult, itemProgress } from './src/lib/reports.ts'; export * from './src/lib/lessonWork.ts';", resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node', plugins: [stub], logLevel: 'error', banner: { js: "import { createRequire } from 'module'; const require = createRequire('" + import.meta.url + "');" } });
const { itemResult, itemProgress, lessonWork, sameWork } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));

const doc = (...content) => ({ type: 'doc', content: [{ type: 'paragraph', content }] });
const read = doc({ type: 'text', text: 'Read this.' }), gap = (id) => doc({ type: 'gap', attrs: { id, answers: ['a'] } }), reflect = (id) => ({ type: 'doc', content: [{ type: 'reflect', attrs: { id } }] });
const lesson = (...tasks) => { const n = tasks.filter((t) => t.kind !== 'section' && !t.hidden && !(t.family && t.family !== t.id)).length; return { id: 'i', type: 'practice', taskCount: n, work: lessonWork('i', n, tasks) }; };
const mia = (taskId, o = {}) => ({ learnerUid: 'mia', learnerId: 'M', itemId: 'i', taskId, responses: { g: 'a' }, checked: true, score: 1, total: 1, submittedAt: 5, ...o });

test('a task with nothing to answer is not waited for', () => {
  const r = itemResult(lesson({ id: 'a', content: read }, { id: 'b', content: gap('g') }), [mia('b')], 'M');
  assert.deepEqual([r.status, r.tasksDone, r.tasksTotal], ['submitted', 1, 1]);
  assert.equal(itemResult(lesson({ id: 'b', content: gap('g') }, { id: 'c', content: gap('h') }), [mia('b')], 'M').status, 'in-progress', 'a real one is');
});
test('a task for other learners is not waited for', () => {
  const item = lesson({ id: 'a', content: gap('g') }, { id: 'b', content: gap('h'), restricted: true, allowed: ['L'] });
  assert.deepEqual([itemResult(item, [mia('a')], 'M').status, itemResult(item, [mia('a')], 'M').tasksTotal], ['submitted', 1]);
  assert.equal(itemResult(item, [mia('a', { learnerUid: 'leo', learnerId: 'L' })], 'L').status, 'in-progress');
  assert.deepEqual(itemProgress(item, new Map([['M', [mia('a')]]]), ['M', 'L']), { done: 1, started: 0, of: 2 });
});
test('the versions of a task are one task to do', () => {
  const item = lesson({ id: 'a', family: 'a', content: gap('g'), restricted: true, allowed: ['L'] }, { id: 'a2', family: 'a', content: gap('h'), restricted: true, allowed: ['M'] });
  const r = itemResult(item, [mia('a2')], 'M'); assert.deepEqual([r.status, r.tasksTotal], ['submitted', 1]);
});
test('a task that saves by itself is done when it is answered', () => {
  const item = lesson({ id: 'a', content: gap('g') }, { id: 'b', content: gap('h'), afterCheck: 'none' });
  assert.equal(itemResult(item, [mia('a')], 'M').status, 'in-progress');
  assert.equal(itemResult(item, [mia('a'), mia('b', { checked: false, responses: { h: 'x' } })], 'M').status, 'submitted');
  assert.deepEqual(lesson({ id: 'r', content: reflect('q') }).work.units, [{ t: ['r'], own: 1 }]);
});
test('a lesson that doesn’t say, or a copy that says it of the first one, is counted as before', () => {
  const item = lesson({ id: 'a', content: read }, { id: 'b', content: gap('g') });
  for (const old of [{ ...item, work: undefined }, { ...item, work: { ...item.work, of: 'first' } }, { ...item, taskCount: 3 }]) assert.equal(itemResult(old, [mia('b')], 'M').status, 'in-progress');
  assert.equal(itemResult({ ...item, work: undefined }, [mia('a'), mia('b')], 'M').status, 'submitted');
});
test('it is not worked out before the content has come, and is saved only when it changed', () => {
  assert.equal(lessonWork('i', 1, [{ id: 'a', restricted: true, allowed: ['M'], content: null }]), null);
  const w = lesson({ id: 'a', content: gap('g') }).work; assert.ok(sameWork(w, { units: [{ t: ['a'] }], n: 1, of: 'i' })); assert.ok(!sameWork(w, undefined));
});
