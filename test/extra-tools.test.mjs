// The extra tools’ files: what they need before they go in a lesson, and the items they become there.
// Run with: node --test test/extra-tools.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { saidNothing } from '../functions/speaking/contract.js';

const noFirebase = { name: 'no-firebase', setup(b) {
  b.onResolve({ filter: /\/firebase$/ }, () => ({ path: 'firebase', namespace: 'none' }));
  b.onLoad({ filter: /.*/, namespace: 'none' }, () => ({ contents: 'export const app = {}, db = {}, rtdb = {}, auth = {}, storage = {};' }));
} };
const bundle = await build({ stdin: { contents: "export * from './src/tools/model.ts'; export * from './src/tools/nodes.ts'; export * from './src/pronunciation/model.ts'; export * from './src/figures/cells.ts'; export * from './src/tools/writeExamples.ts'; export { WRITE_TEMPLATES } from './src/tools/templates.ts'; export { sentMistakes } from './src/feedback/sent.ts'; export { saidNothing } from './src/speaking/types.ts';", resolveDir: new URL('..', import.meta.url).pathname, loader: 'ts' },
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

test('a pronunciation practice keeps what is being typed: a space at the end, and two new boxes', () => {
  const typed = { ...m.newSay(), title: 'Live ', text: 'They live ', talk: 'Your  week ', pairs: [{ a: 'live ', b: '' }, { a: '', b: '' }] }, kept = m.sayTyped(typed);
  assert.deepEqual([kept.title, kept.text, kept.talk, kept.pairs], ['Live ', 'They live ', 'Your  week ', typed.pairs]);
  assert.deepEqual([m.sayOf(typed).text, m.sayOf(typed).pairs], ['They live', [{ a: 'live', b: '' }]], 'learners get it tidy');
  assert.deepEqual(m.sayTyped(null).pairs, []);
});
test('a practice asks learners to listen only when there is an example to hear', () => {
  const sounds = [{ word: 'live', media: 'x' }, { word: 'leave', media: 'y' }], a = { ...m.newSay(), text: 'They live here.', pairs: [{ a: 'live', b: 'leave' }], sounds };
  assert.match(m.sayAsks(a), /^Listen to the words/);
  assert.equal(m.sayAsks({ ...a, sounds: [] }), 'Say the words. Then record the sentence.');
  assert.equal(m.sayAsks({ ...a, sounds: [], pairs: [{ a: '', b: '' }] }), 'Say the sentence, then record it.');
});
test('a file with no name goes by its own title, and one its teacher named never changes', () => {
  const tool = { figure: { ...chart(['A'], ['Coffee', [1]]), title: 'Coffee and tea in five cities' } };
  assert.equal(m.shownName('Untitled chart', 'chart', tool), 'Coffee and tea in five cities');
  assert.equal(m.shownName('Untitled chart (2)', 'chart', tool), 'Coffee and tea in five cities');
  assert.equal(m.shownName('Drinks', 'chart', tool), 'Drinks');
  assert.equal(m.shownName('Untitled chart for Friday', 'chart', tool), 'Untitled chart for Friday');
  assert.equal(m.shownName('Untitled map', 'map', { figure: { ...map(), title: 'New map' } }), 'Untitled map', 'nothing to call it yet');
  assert.equal(m.shownName('Untitled pronunciation practice', 'say', { say: { ...m.newSay(), title: '', text: 'They live near the station. They leave early.' } }), 'They live near the station');
});
test('figures are read as people write them, and what is not clearly a number is not read', () => {
  for (const [said, n] of [['1,200', 1200], ['1 200', 1200], ['1\u00a0200', 1200], ['12,345,678.5', 12345678.5], ['1.5', 1.5], ['−5', -5], [' 44 ', 44], ['0', 0]]) assert.equal(m.readNumber(said), n, said);
  for (const said of ['1,5', '12,00', 'about 40', '', '1.2.3', '44%', 'n/a']) assert.equal(m.readNumber(said), null, said);
});
test('cells pasted into a chart fill it from there, and a figure that can’t be read stays as it was', () => {
  const f = chart(['A', 'B'], ['Coffee', [1, 2]]), colour = (i) => '#' + i;
  assert.equal(m.cellsIn('1,200'), null, 'one cell is pasted as text');
  const all = m.pasteInto(f, m.cellsIn('\tTea\tMilk\r\nSydney\t1,200\t3\r\nPerth\tabout 5\t4\r\n"New\nYork"\t6\t7\r\n'), 0, -1, colour);
  assert.deepEqual(all.categories, ['Sydney', 'Perth', 'New York']);
  assert.deepEqual(all.series.map((s) => [s.name, s.values]), [['Tea', [1200, 2, 6]], ['Milk', [3, 4, 7]]]);
  assert.deepEqual(all.unread, ['about 5']);
  assert.deepEqual(m.pasteInto(f, [['5'], ['6']], 0, 0, colour).series[0].values, [5, 6]);
  assert.deepEqual(f.series[0].values, [1, 2], 'the chart itself is not changed');
});

test('“They get back” shows a text of the kind the task asks for, with its marks on its own words', () => {
  const E = m.WRITE_EXAMPLES;
  for (const t of m.WRITE_TEMPLATES) assert.equal(m.exampleFor(t.write), E[t.id], t.id);
  assert.equal(m.exampleFor({ prompt: 'Write an email to your teacher about a story you read.' }), E.email);
  assert.equal(m.exampleFor({ prompt: '' }), E.essay);
  for (const [name, e] of Object.entries(E)) {
    const areas = Object.values(e.areas), once = (q) => assert.ok(new RegExp('(^|[^\\p{L}])' + q.replace(/[?.]/g, '\\$&') + '($|[^\\p{L}])', 'u').test(e.text.slice(Math.max(0, e.text.indexOf(q) - 1), e.text.indexOf(q) + q.length + 1)), `${name}: ${q}`);
    [...e.good, ...e.slips, ...areas.flatMap((a) => a.good)].forEach(once);
    assert.deepEqual(Object.keys(e.areas), ['', ...m.AREAS.write], name);
    assert.ok(!/!/.test(JSON.stringify(e)));
  }
});
test('for the next lesson: every code a learner was sent counts, whenever it was put on, and nothing else', () => {
  const text = 'He go home. I am agree with you.', codes = [{ code: 'Agr', meaning: 'Agreement' }, { code: 'Gr', meaning: 'Grammar' }], on = (quote, code, kind = 'code') => ({ kind, code, quote, start: text.indexOf(quote) });
  assert.deepEqual(m.sentMistakes(text, [on('am agree', 'Gr'), on('go', 'Agr'), on('go', 'Agr'), on('home', '✓'), on('you', undefined, 'comment')], codes, [{ quote: 'go', fix: 'goes' }]),
    [{ label: 'Agreement', quote: 'go', fix: 'goes', line: 'He go home.' }, { label: 'Grammar', quote: 'am agree', fix: '', line: 'I am agree with you.' }]);
});
test('a conversation in which the learner said nothing is known as one', () => {
  const t = (role, text) => ({ role, text, at: 1 });
  for (const f of [m.saidNothing, saidNothing]) assert.deepEqual([f([]), f([t('partner', 'Hello.'), t('learner', ' ')]), f([t('learner', 'Hello.')])], [true, true, false]);
});
