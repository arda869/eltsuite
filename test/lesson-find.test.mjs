// Find and replace in a whole lesson (src/lib/lessonFind.ts). Run: node --test test/lesson-find.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
const noFirebase = { name: 'no-firebase', setup(b) {
  b.onResolve({ filter: /\/firebase$/ }, () => ({ path: 'firebase', namespace: 'none' }));
  b.onLoad({ filter: /.*/, namespace: 'none' }, () => ({ contents: 'export const app = {}, db = {}, rtdb = {}, auth = {}, storage = {};' }));
} };
const load = async (file) => { const b = await build({ entryPoints: [file], bundle: true, write: false, outdir: 'unused', format: 'esm', platform: 'browser', logLevel: 'error', loader: { '.css': 'empty', '.woff2': 'empty', '.svg': 'empty', '.png': 'empty', '.webp': 'empty', '.mp3': 'empty' }, define: { 'import.meta.env': '{}' }, plugins: [noFirebase] }); return import('data:text/javascript;base64,' + Buffer.from(b.outputFiles[0].text).toString('base64')); };
const F = await load('src/lib/lessonFind.ts'), Q = await load('src/lib/questions.ts');

const t = (text, ...marks) => ({ type: 'text', text, ...(marks.length ? { marks: marks.map((type) => ({ type })) } : {}) }), p = (...content) => ({ type: 'paragraph', content }), n = (type, attrs) => ({ type, attrs });
const doc = (...content) => ({ type: 'doc', content });
const task = (content, more = {}) => ({ id: 'a', words: { title: '', instructions: '', instrDoc: null, content: doc(...content), ...more } });
const find = (query, options = {}) => ({ query, options });
const swap = (tk, from, to, o) => F.replaceInTask(tk, find(from, o), to);

test('finds in titles, instructions, text, tables and the words of questions, in the lesson’s order', () => {
  const list = [task([p(t('The col'), t('our', 'bold'), t(' red.')), { type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: [p(t('colour'))] }] }] }, n('mcq', { id: 'm', prompt: 'Which colour?', options: ['a colour', 'b'], correct: 0 })], { title: 'Colours', instructions: 'Say the colour.' })];
  const spots = F.findInLesson(list, find('colour'));
  assert.deepEqual(spots.map((s) => [s.where, s.path.join('.'), s.field ?? '']), [['title', '', ''], ['instruction', '', ''], ['text', '0', ''], ['text', '1.0.0.0', ''], ['field', '2', 'prompt'], ['field', '2', 'options.0']]);
  assert.equal(F.findInLesson(list, find('colour', { matchCase: true })).length, 5);
  assert.equal(F.findInLesson(list, find('colour', { wholeWord: true })).length, 5);
  assert.equal(F.findInLesson([task([p(t('a'), n('gap', { id: 'g', answers: ['x'] }), t('b'))])], find('a^?b')).length, 0, 'not across a gap');
});
test('marks stay, line breaks and gaps stay, and nothing else in the task changes', () => {
  const tk = task([p(t('The '), t('col', 'bold'), t('our'), { type: 'hardBreak' }, n('gap', { id: 'g', answers: ['x'] }), t(' colour.'))]);
  const { words, done } = swap(tk, 'colour', 'color');
  assert.equal(done, 2);
  assert.deepEqual(words.content.content[0].content, [t('The '), t('color', 'bold'), { type: 'hardBreak' }, n('gap', { id: 'g', answers: ['x'] }), t(' color.')]);
  assert.equal(swap(tk, 'zebra', 'x').words.content, tk.words.content);
});
test('answers change with the text, and every question is still marked the same way', () => {
  const tk = task([
    p(t('Anna and '), n('gap', { id: 'g', answers: ['Anna', 'she'] })),
    n('mcq', { id: 'm', prompt: 'Who?', options: ['Ben', 'Anna'], correct: 1 }),
    n('match', { id: 'x', pairs: [{ left: 'Anna', right: 'doctor' }, { left: 'Ben', right: 'Anna’s friend' }], extras: [] }),
    n('order', { id: 'o', sentence: 'Anna is here' }),
    n('pq', { id: 'f', kind: 'fix', data: { sentence: 'Anna go home', wrong: 'Anna go', fixes: ['Anna goes'] } }),
    n('pq', { id: 'h', kind: 'highlight', data: { text: 'Find {{Anna}} here.' } }),
    n('pq', { id: 'tx', kind: 'gapped', data: { text: 'So {{1}} came with Anna.', removed: ['Anna'], extras: [] } }),
  ]);
  const { words, kept } = swap(tk, 'Anna', 'Maria'), nodes = words.content.content, max = (c) => { const { key } = Q.splitKey(c, true); return Object.fromEntries(Object.entries(key).map(([k, v]) => [k, Q.scoreQuestion(v, undefined).max])); };
  assert.equal(kept, 0); assert.ok(!JSON.stringify(words).includes('Anna'));
  assert.deepEqual(max(words.content), max(tk.words.content));
  assert.equal(nodes[5].attrs.data.text, 'Find {{Maria}} here.'); assert.equal(nodes[6].attrs.data.text, 'So {{1}} came with Maria.');
  assert.deepEqual(Q.splitKey(words.content, true).key.g.answers, ['Maria', 'she']);
});
test('gap numbers inside a text are not words', () => {
  const tk = task([n('pq', { id: 'tx', kind: 'gapped', data: { text: 'In {{1}} there was 1 dog.', removed: ['1'], extras: [] } })]);
  assert.equal(swap(tk, '1', 'one').words.content.content[0].attrs.data.text, 'In {{1}} there was one dog.');
});
test('one part of a question takes the parts that must match it along', () => {
  const tk = task([n('pq', { id: 'f', kind: 'fix', data: { sentence: 'He go home', wrong: 'go', fixes: ['goes'] } })]), f = find('go', { wholeWord: true });
  const one = F.findInLesson([tk], f)[0];
  assert.equal(one.field, 'data.sentence');
  const d = F.replaceInTask(tk, f, 'walk', [one]).words.content.content[0].attrs.data;
  assert.deepEqual([d.sentence, d.wrong], ['He walk home', 'walk']);
});
test('a change that would take a question’s answer away is not made, and is counted', () => {
  const gone = swap(task([p(t('has '), n('gap', { id: 'g', answers: ['has'] }))]), 'has', '');
  assert.deepEqual([gone.done, gone.kept], [1, 1]); assert.deepEqual(gone.words.content.content[0].content.at(-1).attrs.answers, ['has']);
  const split = swap(task([n('pq', { id: 'f', kind: 'fix', data: { sentence: 'He go to home', wrong: 'go', fixes: ['goes'] } })]), 'go to', 'went to');
  assert.deepEqual([split.done, split.kept], [0, 1]);
});
test('bold words kept beside a field change with it', () => {
  const rich = (w) => doc(p(t(w, 'bold')));
  const tk = task([n('mcq', { id: 'm', prompt: 'A red car', options: ['red', 'blue'], correct: 0, richWords: { prompt: rich('A red car'), 'options.0': rich('red'), 'options.1': rich('blue') } }), n('pq', { id: 's', kind: 'sentences', data: { items: ['red one', 'two'] }, richWords: { 'items:red one': rich('red one') } })]);
  const [m, s] = swap(tk, 'red', 'green').words.content.content;
  assert.deepEqual(m.attrs.richWords, { prompt: rich('A green car'), 'options.0': rich('green'), 'options.1': rich('blue') });
  assert.deepEqual(s.attrs.richWords, { 'items:green one': rich('green one') });
});
test('the instruction with marks and its plain copy change together', () => {
  const { words } = swap(task([], { instrDoc: doc(p(t('Work with '), t('Ann', 'bold')), p(t('Then ask Ann.'))), instructions: 'Work with Ann Then ask Ann.' }), 'Ann', 'Sam');
  assert.equal(words.instructions, 'Work with Sam Then ask Sam.'); assert.deepEqual(words.instrDoc.content[0].content[1], t('Sam', 'bold'));
});
