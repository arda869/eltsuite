// The words in lessons, for Search everything (src/search/lessonWords.ts, engine.ts). Run: node --test test/lesson-words.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
const noFirebase = { name: 'no-firebase', setup(b) {
  b.onResolve({ filter: /\/firebase$/ }, () => ({ path: 'firebase', namespace: 'none' }));
  b.onLoad({ filter: /.*/, namespace: 'none' }, () => ({ contents: 'export const app = {}, db = {}, rtdb = {}, auth = {}, storage = {};' }));
} };
const load = async (file) => { const b = await build({ entryPoints: [file], bundle: true, write: false, outdir: 'unused', format: 'esm', platform: 'browser', logLevel: 'error', loader: { '.css': 'empty', '.woff2': 'empty', '.svg': 'empty', '.png': 'empty', '.webp': 'empty', '.mp3': 'empty' }, define: { 'import.meta.env': '{}' }, plugins: [noFirebase] }); return import('data:text/javascript;base64,' + Buffer.from(b.outputFiles[0].text).toString('base64')); };
const W = await load('src/search/lessonWords.ts'), E = await load('src/search/engine.ts');

const t = (text, mark) => ({ type: 'text', text, ...(mark ? { marks: [{ type: mark }] } : {}) }), p = (...content) => ({ type: 'paragraph', content }), n = (type, attrs, ...content) => ({ type, attrs, ...(content.length ? { content } : {}) });
const doc = (...content) => ({ type: 'doc', content });

test('each task is one line: its name, instruction, text and the words in its questions', () => {
  const words = W.lessonWords([
    { id: 'a', title: 'Warm-up', instructions: 'Talk to your partner.', content: doc(p(t('I missed the '), t('last', 'bold'), t(' ferry.')), { type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: [p(t('a cell'))] }] }] }) },
    { id: 'empty', title: '', instructions: '', content: doc(p()) },
    { id: 'b', title: 'Check', instructions: '', content: doc(n('mcq', { id: 'm', prompt: 'Who was late?', options: ['Ada', 'Tom'], correct: 0 })) },
  ]);
  assert.deepEqual(words.map((w) => w.id), ['a', 'b']);
  assert.equal(words[0].text, 'Warm-up · Talk to your partner. I missed the last ferry. a cell');
  assert.match(words[1].text, /^Check · Who was late\? Ada Tom/);
  assert.ok(words.every((w) => !w.text.includes('\n')));
});
test('a gap reads as its answer where the lesson has it there, and as a line where it doesn’t', () => {
  const gap = (attrs) => [{ id: 'a', title: '', content: doc(p(t('I have '), n('gap', { id: 'g', ...attrs }), t(' him yesterday.'))) }];
  assert.match(W.lessonWords(gap({ answers: ['seen'] }))[0].text, /^I have seen him yesterday\./);
  assert.match(W.lessonWords(gap({ answers: [] }))[0].text, /^I have ___ him yesterday\./);
});
test('a sound’s script and ids are never among them, and a very long lesson stops', () => {
  const s = W.lessonWords([{ id: 'a', title: 'Listen', content: doc(n('media', { id: 'x9', mediaId: 'm77', title: 'At the port', script: [{ text: 'secret words' }], transcript: 'secret words' })) }]);
  assert.equal(s[0].text, 'Listen · At the port');
  const long = W.lessonWords(Array.from({ length: 40 }, (_, i) => ({ id: String(i), title: 'x'.repeat(30_000) })));
  assert.ok(long.reduce((m, w) => m + w.text.length, 0) <= 200_000);
});
test('a lesson is found by a sentence in it, shown under its name, and opens at the task it is in', () => {
  const words = W.lessonWords([{ id: 'one', title: 'Wait… and see…', content: doc(p(t('Nothing here…'))) }, { id: 'two', title: 'Ferry', content: doc(p(t('Hmm… I missed the last ferry home.'))) }]);
  const list = [E.indexed({ key: 'doc:x', group: 'Files', title: 'Snakes and ladders', sub: 'Lesson', to: '/doc/x', icon: 'lesson', ...W.asText(words) })];
  const [hit] = E.search(list, 'missed the last ferry');
  assert.equal(hit.task, 'two');
  assert.equal(hit.snippet.match, 'missed the last ferry');
  assert.equal(hit.snippet.before, 'Ferry · Hmm… I ', 'only the task it is in');
  assert.equal(E.search(list, 'snakes')[0].task, undefined, 'found by its name, it opens as it was');
});
test('words after the text (where it is, its other words) are found without a wrong line under the name', () => {
  const [hit] = E.search([E.indexed({ key: 'a', group: 'Files', title: 'Plan', text: 'One…\nTwo', sub: 'In Evening class', to: '/a', icon: 'lesson' })], 'evening');
  assert.ok(hit);
  assert.equal(hit.snippet, undefined);
});
