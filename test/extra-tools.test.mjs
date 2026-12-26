// The extra tools’ files: what they need before they go in a lesson, and the items they become there.
// Run with: node --test test/extra-tools.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const noFirebase = { name: 'no-firebase', setup(b) {
  b.onResolve({ filter: /\/firebase$/ }, () => ({ path: 'firebase', namespace: 'none' }));
  b.onLoad({ filter: /.*/, namespace: 'none' }, () => ({ contents: 'export const app = {}, db = {}, rtdb = {}, auth = {}, storage = {};' }));
} };
const bundle = await build({ stdin: { contents: "export * from './src/tools/model.ts'; export * from './src/tools/nodes.ts';", resolveDir: new URL('..', import.meta.url).pathname, loader: 'ts' },
  bundle: true, write: false, outdir: 'unused', format: 'esm', platform: 'browser', logLevel: 'error', loader: { '.css': 'empty' }, define: { 'import.meta.env': '{}' }, plugins: [noFirebase] });
const m = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));

const chart = (categories, ...series) => ({ kind: 'chart', chart: 'bar', title: '', categories, unit: '%', series: series.map(([name, values]) => ({ name, values, color: '#000' })) });
const map = (...labels) => ({ kind: 'map', title: '', items: labels.map((label, i) => ({ id: String(i), kind: 'marker', label, x: 0, y: 0 })), lines: [] });

test('a file says what is missing before it can go in a lesson', () => {
  assert.equal(m.toolMissing('chart', {}), '');
  assert.match(m.toolMissing('talk', undefined), /situation/);
  assert.match(m.toolMissing('talk', { talk: { ...m.newTalk(), scenario: 'In a shop', learnerRole: 'A customer' } }), /two people/);
  const talk = { ...m.newTalk(), scenario: 'In a shop', learnerRole: 'A customer', partnerRole: 'The shop assistant' };
  assert.equal(m.toolMissing('talk', { talk }), '', 'general feedback asks for nothing else');
  assert.notEqual(m.toolMissing('talk', { talk: { ...talk, feedback: { kind: 'areas', areas: [], guide: null } } }), '', 'certain areas need one');
  assert.notEqual(m.toolMissing('talk', { talk: { ...talk, feedback: { kind: 'mark', areas: [], guide: null } } }), '', 'a mark needs a guide');
  assert.match(m.toolMissing('write', { write: m.newWrite() }), /task first/);
});
test('a file made before a choice existed starts with general feedback', () => {
  assert.equal(m.talkOf({ talk: { scenario: 'x' } }).feedback.kind, 'general');
  assert.equal(m.writeOf(null).feedback.kind, 'general');
});
test('where a file is used, newest first', () => {
  const use = (lesson, at) => ({ classId: 'c', className: 'B1 Evening', itemId: 'i', lesson, taskId: 't', nodeId: 'n', at });
  assert.equal(m.usedLine(), 'Not in a lesson yet');
  assert.equal(m.usedLine({ a: use('Directions', 1) }), 'B1 Evening, Directions');
  assert.equal(m.usedLine({ a: use('Directions', 1), b: use('Towns', 2) }), 'B1 Evening, Towns and 1 more');
});
test('questions about a chart have one right answer', () => {
  const qs = m.chartQuestions(chart(['Sydney', 'Hobart', 'Perth'], ['Coffee', [44, 39, 20]], ['Tea', [46, 54, 60]]));
  const [most, least] = qs.filter((q) => q.type === 'mcq').map((q) => q.attrs);
  assert.equal(most.options[most.correct], 'Sydney'); assert.match(most.prompt, /highest number for Coffee/);
  assert.equal(least.options[least.correct], 'Sydney'); assert.match(least.prompt, /lowest number for Tea/);
  const gaps = qs.filter((q) => q.type === 'paragraph').map((q) => q.content[1].attrs.answers);
  assert.deepEqual(gaps, [['39%', '39'], ['24%', '24']], 'with the unit or without it');
  assert.equal(m.chartQuestions(chart(['A', 'B', 'C'], ['', [5, 5, 1]])).some((q) => /highest/.test(q.attrs?.prompt)), false, 'two the same: there is no highest');
  assert.deepEqual(m.chartQuestions(chart(['A'], ['', [5]])), []);
});
test('letters on a map become numbered questions, once each and in order', () => {
  assert.deepEqual(m.lettersOn(map('C', 'A', 'Station', 'A', 'B')), ['A', 'B', 'C']);
  const t = m.figureTask(map('B', 'A'), 'questions');
  assert.equal(t.content[0].type, 'map'); assert.equal(t.nodeId, t.content[0].attrs.id);
  assert.deepEqual(t.content[1].content.map((li) => li.content[0].content[0].text), ['A ', 'B ']);
  assert.equal(m.figureTask(map('A'), 'look').content.length, 1);
  assert.equal(m.figureTask(map('A'), 'write').content[1].type, 'writing');
});
test('a lesson gets a copy of a figure, never the same one', () => {
  const f = chart(['A', 'B'], ['', [1, 2]]), node = m.figureNode(f);
  assert.notEqual(node.attrs.figure, f); node.attrs.figure.categories[0] = 'Z'; assert.equal(f.categories[0], 'A');
});
test('only a mark puts a marking scale on a writing item', () => {
  const guide = { id: 'ielts-writing', name: 'IELTS', scale: 'band', criteria: [{ name: 'Task', max: 9 }, { name: 'Vocabulary', max: 9 }] };
  assert.deepEqual(m.feedbackAttrs({ kind: 'mark', areas: [], guide }).criteria, [{ name: 'Task', max: 9 }, { name: 'Vocabulary', max: 9 }]);
  for (const kind of ['general', 'areas']) {
    const a = m.feedbackAttrs({ kind, areas: kind === 'areas' ? ['Articles'] : [], guide: null });
    assert.equal(a.rubric, 'none'); assert.deepEqual(a.criteria, []);
  }
  assert.deepEqual(m.feedbackAttrs(null), {}, 'an older item is left as it is');
});
test('the AI partner makes room for the chosen areas only when there are some', () => {
  const t = m.talkNode('Shop', { ...m.newTalk(), feedback: { kind: 'areas', areas: ['Polite language', 'Asking questions'], guide: null } });
  assert.equal(t.attrs.focus, 'Polite language, Asking questions');
  assert.match(m.talkFocus({ kind: 'general', areas: [], guide: null }), /say as much as you can/);
});
