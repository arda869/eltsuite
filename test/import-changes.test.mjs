// What the second check of an import changed, in words (src/materials/importChanges.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const { outputFiles } = await build({ entryPoints: ['src/materials/importChanges.ts'], bundle: true, write: false, format: 'esm', platform: 'node' });
const { importChanges } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));
const task = (over = {}) => ({ stageId: 's1', title: 'The market', minutes: 10, instructions: 'Read.', input: '', subTasks: [], inlineElements: [{ kind: 'gap', prompt: 'We ___ home.', data: { answers: ['went'] }, needs: [] }], ...over });
test('nothing changed, whatever the order of its parts: nothing to say', () => {
  const t = task(), turned = Object.fromEntries(Object.entries(t).reverse());
  assert.deepEqual(importChanges([t], [turned]), []);
  assert.deepEqual(importChanges([t], [{ ...t, stageId: 's9' }]), []);
});
test('an answer, an instruction and a kind of question are said where they are', () => {
  const now = task({ instructions: 'Read and write.', inlineElements: [{ kind: 'gap', prompt: 'We ___ home.', data: { answers: ['went', 'walked'] }, needs: [] }] });
  assert.deepEqual(importChanges([task()], [now]), [{ where: 'Instruction', was: 'Read.', now: 'Read and write.' }, { where: 'Question 1, answers', was: 'went', now: 'went, walked' }]);
  const [kind] = importChanges([task()], [task({ inlineElements: [{ ...task().inlineElements[0], kind: 'radio' }] })]);
  assert.equal(kind.where, 'Question 1, kind of question'); assert.notEqual(kind.now, 'radio');
});
test('several tasks say which one, and a question that went is named', () => {
  assert.deepEqual(importChanges([task(), task()], [task(), task({ inlineElements: [] })]).map((c) => [c.where, c.now]), [['Task 2, question 1', '']]);
});
