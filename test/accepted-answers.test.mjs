// An answer accepted in learners' work gets the mark, and the answer key never shows it as right.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { withoutDesk } from '../scripts/device-layer.mjs';
import { writeFile, unlink } from 'node:fs/promises';

// Two files may differ only in the case of their first letter: each import gets its own (items-on-paper.test.mjs).
const exact = { name: 'exact', setup(b) { b.onResolve({ filter: /^\.\.?\// }, (a) => { const at = resolve(a.resolveDir, a.path), path = ['.ts', '.tsx'].map((x) => at + x).find(existsSync); return path && { path }; }); } };
const built = await build({ stdin: { contents: "export { flattenTask } from './src/lib/worksheet.ts'; export { splitKey, mergeKey, scoreQuestion } from './src/lib/questions.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', packages: 'external', write: false, jsx: 'automatic', loader: { '.css': 'empty', '.svg': 'empty', '.png': 'empty', '.jpg': 'empty', '.webp': 'empty' }, define: { 'import.meta.env': '{}' }, plugins: [withoutDesk(), exact], logLevel: 'silent' });
const file = new URL('./.accepted-answers-test-bundle.mjs', import.meta.url); await writeFile(file, built.outputFiles[0].text);
const { flattenTask, splitKey, mergeKey, scoreQuestion } = await import(file.href).finally(() => unlink(file));

const task = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'The hotel was ' }, { type: 'gap', attrs: { id: 'g', answers: [] } }] }] };
const key = { g: { kind: 'gap', answers: ['expensive', 'dear', 'expensiv'], also: ['expensiv'] } };
const printed = (k) => flattenTask({ id: 't', title: 'Hotels', instructions: '', content: mergeKey(task, k) }).answers.map((a) => a.text);

test('it gets the mark', () => assert.deepEqual(scoreQuestion(key.g, 'expensiv'), { got: 1, max: 1 }));
test('the printed answer key has the teacher’s answers only', () => {
  assert.deepEqual(printed(key), ['expensive / dear']);
  assert.deepEqual(printed({ g: { kind: 'gap', answers: ['expensiv'], also: ['expensiv'] } }), ['expensiv'], 'with nothing else, something is said');
});
test('it is kept when the lesson is opened and saved again, and learners’ copy doesn’t have it', () => {
  const saved = splitKey(mergeKey(task, key)); assert.deepEqual(saved.key, key); assert.ok(!JSON.stringify(saved.content).includes('expensiv'));
  // Taken out of the gap by the teacher, it is right no longer.
  const open = mergeKey(task, key); open.content[0].content[1].attrs.answers = ['expensive', 'dear'];
  assert.deepEqual(splitKey(open).key, { g: { kind: 'gap', answers: ['expensive', 'dear'] } });
});
