// A copied task has no exam mode. One that was in exam mode starts hidden, so learners can't open the copy
// and check their way to the exam's answers (src/lib/itemKind.ts, used by copyTask in src/lib/copy.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const bundle = await build({ entryPoints: ['src/lib/itemKind.ts'], bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' });
const kind = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));

test('a copy of an exam-mode task has no exam mode and starts hidden', () => {
  const task = { title: 'Reading, part 1', hidden: false, locked: false, order: 2, exam: { minutes: 30 }, examReleased: false };
  assert.deepEqual(kind.copyOfTask(task), { title: 'Reading, part 1', hidden: true, locked: false, order: 2 });
  // Released or not, timed or not: the copy is closed until the teacher shows it.
  assert.equal(kind.copyOfTask({ exam: { minutes: null }, examReleased: true, hidden: false }).hidden, true);
  assert.equal(kind.copyOfTask({ exam: { minutes: null, single: true } }).hidden, true);
  assert.equal(task.hidden, false, 'the task that was copied keeps what it had');
  assert.deepEqual(task.exam, { minutes: 30 });
});

test('a copy of any other task keeps what it had', () => {
  assert.deepEqual(kind.copyOfTask({ title: 'Gaps', hidden: false, locked: false }), { title: 'Gaps', hidden: false, locked: false });
  assert.deepEqual(kind.copyOfTask({ title: 'Gaps', exam: null, examReleased: false }), { title: 'Gaps' });
  assert.deepEqual(kind.copyOfTask({ title: 'Gaps', hidden: true, locked: true }), { title: 'Gaps', hidden: true, locked: true });
  assert.deepEqual(kind.copyOfTask({ title: 'Gaps' }), { title: 'Gaps' });
});

test('a copied lesson’s tasks lose exam mode only: the new lesson itself starts hidden', () => {
  assert.deepEqual(kind.withoutExam({ title: 'Part 1', hidden: false, exam: { minutes: 30 }, examReleased: true }), { title: 'Part 1', hidden: false });
});
