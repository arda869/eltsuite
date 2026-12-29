// Tools → Check this lesson (src/lib/lessonCheck.ts): only what a teacher would agree is wrong.
// Run: node --test test/lesson-check.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { build } from 'esbuild';
const noFirebase = { name: 'no-firebase', setup(b) {
  b.onResolve({ filter: /\/firebase$/ }, () => ({ path: 'firebase', namespace: 'none' }));
  b.onLoad({ filter: /.*/, namespace: 'none' }, () => ({ contents: 'export const app = {}, db = {}, rtdb = {}, auth = {}, storage = {};' }));
} };
const bundle = await build({ entryPoints: ['src/lib/lessonCheck.ts'], bundle: true, write: false, outdir: 'unused', format: 'esm', platform: 'browser', logLevel: 'error', loader: { '.css': 'empty', '.woff2': 'empty', '.svg': 'empty', '.png': 'empty', '.webp': 'empty', '.mp3': 'empty' }, define: { 'import.meta.env': '{}' }, plugins: [noFirebase] });
const C = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));

const t = (text) => ({ type: 'text', text }), p = (...content) => ({ type: 'paragraph', content }), n = (type, attrs) => ({ type, attrs });
const task = (id, content, more = {}) => ({ id, title: id, instructions: '', marked: true, content: { type: 'doc', content }, ...more });
const said = (list, exam) => C.checkTasks(list, exam).map((f) => f.title);

test('a lesson with nothing wrong has nothing to fix', () => {
  assert.deepEqual(said([
    task('text', [p(t('Read this.'))]),
    task('spoken', [{ type: 'paragraph' }], { instructions: 'Talk to your partner.' }),
    task('full', [
      p(t('She '), n('gap', { id: 'g', answers: ['has'] })), n('mcq', { id: 'm', prompt: 'Which?', options: ['a', 'b'], correct: 1 }), n('match', { id: 'x', pairs: [{ left: 'a', right: 'b' }], extras: [] }),
      n('order', { id: 'o', sentence: 'I am here' }), n('writing', { id: 'w' }), n('reflect', { id: 'r', items: [] }), n('upload', { id: 'u' }),
      n('pq', { id: 'f', kind: 'fix', data: { sentence: 'He go home', wrong: 'go', fixes: ['goes'] } }), n('pq', { id: 's', kind: 'speaking', data: { prompt: 'Talk', questions: [] } }),
      n('picture', { id: 'pic', src: '' , generatedBrief: { a: 1 } }),
    ]),
    { id: 'sec', title: 'Reading', instructions: '', marked: true, section: true, content: null },
  ]), []);
});
test('an empty task is found; one with an instruction or a picture is not empty', () => {
  assert.deepEqual(said([task('a', [{ type: 'paragraph' }]), task('b', [n('picture', { src: 'media:1' })]), task('c', [p(t('  '))])]), ['This task is empty', 'This task is empty']);
  assert.deepEqual(said([{ ...task('late', []), content: null }]), [], 'a task still loading is not called empty');
});
test('questions with no answer, only where the site marks them', () => {
  const qs = [
    p(t('She '), n('gap', { id: 'g', answers: [' '] }), t(' been.')), n('mcq', { id: 'm', options: ['a', 'b'], correct: -1 }), n('match', { id: 'x', pairs: [{ left: 'a', right: 'b' }, { left: 'c', right: '' }] }),
    n('order', { id: 'o', sentence: '' }), n('pq', { id: 'f', kind: 'fix', data: { sentence: 'He go home', wrong: 'gone', fixes: ['goes'] } }), n('pq', { id: 'h', kind: 'highlight', data: { text: 'No target here' } }),
    n('pq', { id: 'c', kind: 'matching', data: { options: ['A', 'B'], statements: [{ text: 'one', answer: 0 }, { text: 'two', answer: -1 }] } }),
  ];
  const found = C.checkTasks([task('q', qs)]);
  assert.deepEqual(found.map((f) => f.at.id), ['g', 'm', 'x', 'o', 'f', 'h', 'c']);
  assert.equal(found[0].text, 'She ___ been.', 'the line it is in');
  assert.equal(found[2].title, 'A pair has only one side');
  assert.deepEqual(said([task('q', qs, { marked: false })]), [], 'not marked by the site: nothing to say');
  const open = qs.map((q) => (q.attrs ? { ...q, attrs: { ...q.attrs, noCorrectAnswer: true } } : { ...q, content: q.content.map((x) => (x.attrs ? { ...x, attrs: { ...x.attrs, noCorrectAnswer: true } } : x)) }));
  assert.deepEqual(said([task('q', open)]), [], 'set as “no correct answer”');
  assert.deepEqual(said([task('q', [p(n('gap', { id: 'e', example: true, answers: [''] }))])]), [], 'an example is not a question');
});
test('activities, games and card sets that can’t be played yet', () => {
  const found = C.checkTasks([task('a', [n('miniGame', { id: 'mg', mini: { game: 'popup', items: [{ w: 'one', c: '' }] } }), n('flashDeck', { id: 'd', deck: null }), { type: 'communicativeActivity', attrs: { id: 'ca', kind: 'opinion', settings: {} }, content: [] }])]);
  assert.deepEqual(found.map((f) => f.at.id), ['mg', 'd', 'ca']);
  assert.ok(found.every((f) => f.fix));
});
test('an exam with no time limit, once', () => {
  assert.deepEqual(said([task('a', [p(t('x'))]), task('b', [p(t('x'))])], { minutes: null }), ['This exam has no time limit']);
  assert.deepEqual(said([task('a', [p(t('x'))], { exam: { minutes: null } })]), ['This exam has no time limit']);
  assert.deepEqual(said([task('a', [p(t('x'))], { exam: { minutes: 20 } })], { minutes: 40 }), []);
});
test('sounds and pictures: which to try, which were never chosen, and the order of the list', () => {
  const list = [task('a', [n('media', { media: '', kind: 'audio' }), n('media', { media: 'm1', kind: 'video', space: 'user:x' }), n('picture', { src: 'https://x.y/z.png', alt: 'A cat' }), n('picture', { src: 'data:image/png;base64,AA' })])];
  const s = C.sourcesIn(list, 'class1');
  assert.deepEqual(s.empty.map((f) => f.title), ['No sound has been chosen']);
  assert.deepEqual(s.try.map((x) => [x.what, x.space, x.ref]), [['video', 'user:x', 'm1'], ['picture', 'class1', 'https://x.y/z.png']]);
  const all = C.inLessonOrder([...s.try.map(C.brokenSource).reverse(), ...s.empty, ...s.empty], list);
  assert.deepEqual(all.map((f) => f.title), ['No sound has been chosen', 'A video won’t open', 'A picture won’t open']);
});
test('what to do names the thing, and never says “address” or “it”', () => {
  const fixes = [...readFileSync('src/lib/lessonCheck.ts', 'utf8').matchAll(/'([A-Z][^'\n]*\.)'/g)].map((m) => m[1]);
  assert.ok(fixes.length > 15); assert.deepEqual(fixes.filter((x) => /\b(address|it|its|them)\b/i.test(x)), []);
});
