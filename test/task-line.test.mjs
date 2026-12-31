// The quiet line under a task: which buttons it has, and how a change comes into the task and out again.
// Run: node --test test/task-line.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
// Firebase is never reached: every name it exports does nothing.
const mock = { name: 'firebase', setup(b) { b.onResolve({ filter: /^firebase\// }, (a) => ({ path: a.path, namespace: 'fb' })); b.onLoad({ filter: /.*/, namespace: 'fb' }, async (a) => ({ contents: 'const any = new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => "" : k === "then" ? undefined : any, apply: () => any, construct: () => any });' + Object.keys(await import(a.path)).filter((k) => k !== 'default').map((k) => `export { any as ${k} };`).join(''), loader: 'js' })); } };
const bundle = await build({ stdin: { contents: "export * from './src/lib/taskLine.ts'; export { mergeKey } from './src/lib/questions.ts'; export * from './src/ai/inPlace/pages.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic', plugins: [mock], define: { 'import.meta.env': '{}' }, loader: { '.css': 'empty', '.svg': 'empty', '.png': 'empty', '.webp': 'empty' }, banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(" + JSON.stringify(import.meta.url) + ');' } });
const L = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));

const t = (text) => ({ type: 'text', text }), p = (...c) => ({ type: 'paragraph', content: c.map((x) => (typeof x === 'string' ? t(x) : x)) }), doc = (...content) => ({ type: 'doc', content });
const list = (...items) => ({ type: 'orderedList', content: items.map((i) => ({ type: 'listItem', content: [i] })) });
let n = 0;
const gap = (...answers) => ({ type: 'gap', attrs: { id: 'g' + n++, answers } }), choice = (options, correct = 0) => ({ type: 'choice', attrs: { id: 'c' + n++, options, correct } });
const gaps = (many, ...answers) => Array.from({ length: many }, (_, i) => p(`On day ${i} we `, gap(...answers), ' to the old market.'));
const task = (content, more = {}) => ({ title: 'Weekend', instructions: 'Complete the sentences.', content, ...more });
const has = (x, ...want) => assert.deepEqual(L.lineButtons(x), want);

test('nothing is offered for an empty task, or one with nothing to go on', () => {
  has({ title: '', instructions: '', content: doc() }); has({ title: 'New task', instructions: '', content: doc(p()) }); has({ title: 'New task', instructions: '', content: null });
  has({ title: 'New task', instructions: 'Read.', content: doc(p()) });
  has(task(doc(p('x'.repeat(L.MOST_LETTERS)))));
});
test('an instruction with nothing under it, and a set that has just begun, can be finished', () => {
  has(task(doc(p())), 'finish');
  has(task(doc(...gaps(2, 'went'))), 'finish');
  has(task(doc(...gaps(3, 'went'))), 'finish', 'check');
  has(task(doc(...gaps(6, 'went'))), 'check', 'version');
  assert.ok(!L.unfinished(task(doc(p('Last summer we stayed at a small hotel near the beach and every morning we ', gap('walked'), ' to the harbour, where we ', gap('bought'), ' fresh bread and fruit before the shops were busy.')))), 'gaps in a text of their own are a whole task');
});
test('a place left for the next question, and words that stop in the middle', () => {
  for (const c of [doc(list(p('Do you cook at home?'), p('Who cooks best?'), p('What did you eat today?'), p())), doc(p('1. Do you cook at home?'), p('2. Who cooks best?'), p('3. What do you eat?'), p('4.')), doc(p('Useful words:')), doc(p('Mina opened a stall and the')), doc(choice(['went', '']))]) assert.ok(L.unfinished(task(c)), JSON.stringify(c));
  for (const c of [doc(p('Mina opened a stall at the night market.')), doc(p('bread, milk, cheese'), p('eggs, rice, fish')), doc({ type: 'writing', attrs: { id: 'w', prompt: 'Write an email to a friend about your weekend.' } }), doc(list(p('Do you cook at home?'), p('Who cooks best?'), p('What did you eat today?')))]) assert.ok(!L.unfinished(task(c, { instructions: 'Do this.' })), JSON.stringify(c));
});
test('a number in the instruction counts only when it says what is there', () => {
  assert.equal(L.promised('Answer the six questions.'), 6); assert.equal(L.promised('Read the 8 short sentences.'), 8);
  for (const s of ['Write five sentences about it.', 'Ask three questions.', 'Use at least four words from the box.', 'Work in pairs.']) assert.equal(L.promised(s), 0, s);
  assert.ok(L.unfinished(task(doc(...gaps(5, 'went')), { instructions: 'Complete the eight sentences.' }))); assert.ok(!L.unfinished(task(doc(...gaps(8, 'went')), { instructions: 'Complete the eight sentences.' })));
});
test('the answer key is offered only while a question has no answer', () => {
  has(task(doc(...gaps(6))), 'key', 'check', 'version'); has(task(doc(...gaps(6, 'went'))), 'check', 'version');
  has(task(doc(...gaps(5, 'went'), p('We ', choice(['go', 'went'], -1), ' home.'))), 'key', 'check', 'version');
  const free = gap(); free.attrs.noCorrectAnswer = true; const shown = gap(); shown.attrs.example = true;
  assert.ok(!L.lineButtons(task(doc(...gaps(6, 'went'), p('My name is ', free), p('We ', shown)))).includes('key'));
  assert.ok(!L.lineButtons(task(doc({ type: 'writing', attrs: { id: 'w', prompt: 'Write an email to a friend about your weekend and what you would like to do next time you meet.' } }))).includes('key'), 'writing has no one answer');
});
test('never more than three: with four that fit, the version waits', () => {
  const x = task(doc(...gaps(5)), { instructions: 'Complete the eight sentences.' });
  has(x, 'finish', 'key', 'check');
  assert.ok([1, 2, 3, 4, 5, 6, 7].every((k) => L.lineButtons(task(doc(...gaps(k)))).length <= L.MOST_BUTTONS));
});
test('one goes when its work is done, and another comes', () => {
  const whole = doc(...gaps(6, 'went'));
  has(task(whole, { justChecked: true }), 'version'); has(task(whole, { justChecked: true, hasVersion: true })); has(task(whole, { hasVersion: true }), 'check');
  assert.ok(!L.lineButtons(task(doc({ type: 'media', attrs: { media: 'm' } }, ...gaps(6, 'went')))).includes('version'), 'a recording takes longer than fits here');
});

// ---- how a change goes into the open task
const page = (content, more = {}) => ({ title: 'Weekend', instructions: 'Complete the sentences.', content, ...more }), said = (x) => (x.text ?? '') + (x.content ?? []).map(said).join('');
const same = (c) => c;
test('a change goes in beside what somebody else wrote meanwhile, and never over it', () => {
  const was = doc(p('We went to the lake.'), p('We came home.')), to = doc(p('We went to the lake.'), p('We came home.'), p('It rained.')), mine = doc(p('We all went to the lake.'), p('We came home.'));
  const got = L.withChange({ title: 'Weekend', instructions: 'Complete the sentences.', content: mine }, page(was), page(to), same);
  assert.deepEqual(got.content.content.map(said), ['We all went to the lake.', 'We came home.', 'It rained.']);
  assert.equal(L.withChange({ title: 'Weekend', instructions: 'Complete the sentences.', content: doc(p('We went to the sea.'), p('We came home.')) }, page(was), page(doc(p('We drove to the lake.'), p('We came home.'))), same), null, 'both changed the same words, and one was chosen');
});
test('an instruction keeps its look when a word in it is corrected', () => {
  const bold = doc({ type: 'paragraph', content: [{ type: 'text', text: 'Complte', marks: [{ type: 'bold' }] }, t(' the sentences.')] });
  const got = L.instrWith(bold, 'Complte the sentences.', 'Complete the sentences.');
  assert.equal(said(got), 'Complete the sentences.'); assert.equal(got.content[0].content[0].marks[0].type, 'bold');
});
test('new answers are found and marked, and every answer a gap takes is shown', () => {
  const g = gap(), id = g.attrs.id, c = doc(p('We ', g, ' home.')), from = page(c, { key: {} }), to = page(c, { key: { [id]: { kind: 'gap', answers: ['went', 'came'] } } });
  assert.deepEqual([...L.newAnswers(from, to)], [id]); assert.equal(L.withNewAnswers(c, new Set([id])).content[0].content[1].type, 'aiLive');
  assert.deepEqual(L.shownAnswers(to.key)[id].answers, ['went / came']); assert.deepEqual(to.key[id].answers, ['went', 'came']);
});
test('the empty line at the end, where the next question goes, is neither new nor taken away', () => {
  assert.equal(L.withoutTail(doc(list(p('One'), p('Two'), p()))).content[0].content.length, 2); assert.equal(L.withoutTail(doc(p('One'), p())).content.length, 1); assert.equal(L.withoutTail(doc(p())).content.length, 1);
});
