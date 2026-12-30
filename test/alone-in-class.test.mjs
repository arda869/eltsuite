// What an app makes, standing beside the lessons in a class: what the class calls it and when it opens as itself.
// Run with: node --test test/alone-in-class.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const noFirebase = { name: 'no-firebase', setup(b) {
  b.onResolve({ filter: /\/firebase$/ }, () => ({ path: 'firebase', namespace: 'none' }));
  b.onLoad({ filter: /.*/, namespace: 'none' }, () => ({ contents: 'export const app = {}, db = {}, rtdb = {}, auth = {}, storage = {};' }));
} };
const bundle = await build({ stdin: { contents: "export * from './src/lib/itemKind.ts'; export { standsAlone, addName } from './src/tools/model.ts'; export { figureQuestions } from './src/tools/nodes.ts';", resolveDir: process.cwd() },
  bundle: true, write: false, outdir: 'unused', format: 'esm', platform: 'browser', logLevel: 'error', loader: { '.css': 'empty' }, define: { 'import.meta.env': '{}' } });
const m = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));

test('one task on its own is called what it is, and stays self-practice', () => {
  for (const [tool, label] of [['write', 'Writing task'], ['talk', 'AI conversation'], ['say', 'Pronunciation practice']]) {
    const item = { type: 'practice', tool };
    assert.equal(m.toolOf(item), tool); assert.equal(m.kindLabel(item), label); assert.equal(m.groupOf(item.type), 'self'); assert.ok(m.isAlone(item));
  }
  assert.equal(m.kindNoun({ type: 'practice', tool: 'talk' }), 'AI conversation', 'AI keeps its capitals');
  assert.equal(m.kindNoun({ type: 'practice', tool: 'write' }), 'writing task');
  assert.ok(m.isAlone({ type: 'flashcards' }));
});
test('everything made before is what it was', () => {
  for (const item of [{ type: 'practice' }, { type: 'homework' }, { type: 'practice', tool: null }, { type: 'practice', tool: 'toString' }, { type: 'lesson', mode: 'online', tool: 'talk' }, { type: 'exam', tool: 'write' }, null]) {
    assert.equal(m.toolOf(item), null); assert.ok(!m.isAlone(item)); assert.ok(!m.opensAlone(item, [{}]));
  }
});
test('the activity opens as itself only while it is the one task', () => {
  const item = { type: 'practice', tool: 'talk' };
  assert.ok(m.opensAlone(item, [{}])); assert.ok(m.opensAlone(item, [], true), 'nothing flashes while the task is on its way');
  assert.ok(!m.opensAlone(item, [])); assert.ok(!m.opensAlone(item, [{}, {}])); assert.ok(!m.opensAlone(item, [{ kind: 'section' }]));
});
test('only flashcards and AI Language Feedback are offered a place of their own', () => {
  for (const k of ['flash', 'write', 'talk', 'say']) { assert.ok(m.standsAlone(k)); assert.equal(m.addName(k), 'Add to a class'); }
  for (const k of ['map', 'chart', 'minigame', 'pdf', 'recording', 'video', 'task']) { assert.ok(!m.standsAlone(k)); assert.equal(m.addName(k), 'Add to a lesson'); }
});
test('a map or a chart in a lesson makes its own questions', () => {
  const map = { kind: 'map', title: '', lines: [], items: [{ id: 'a', kind: 'marker', label: 'A', x: 0, y: 0 }, { id: 'b', kind: 'marker', label: 'Bank', x: 9, y: 9 }] };
  assert.ok(m.figureQuestions(map).length, 'a letter to label');
  assert.equal(m.figureQuestions({ ...map, items: [map.items[1]] }).length, 0, 'no letters, nothing to ask');
  assert.ok(m.figureQuestions({ kind: 'chart', chart: 'bar', title: '', categories: ['Tea', 'Coffee', 'Milk'], unit: '%', series: [{ name: '2020', values: [10, 40, 25] }] }).length);
});
