// What a learner's screen says about a question, from the renderer itself: notes, numbers, and what they chose
// beside what was right. In plain Node, with nothing signed in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { existsSync } from 'node:fs';
import { unlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';

const built = await build({
  stdin: { resolveDir: process.cwd(), loader: 'ts', contents: `
    export { TaskRenderer } from './src/components/TaskRenderer.tsx';
    export { createElement } from 'react';
    export { MemoryRouter } from 'react-router-dom';
    export { renderToStaticMarkup } from 'react-dom/server';
    export { splitKey } from './src/lib/questions.ts';
    export { textFor } from './src/lib/questionText.ts';
    export { exportLesson, importLesson } from './src/lib/textformat.ts';` },
  bundle: true, platform: 'node', format: 'esm', packages: 'external', write: false, logLevel: 'error', jsx: 'automatic', define: { 'import.meta.env': '{}', __BUILD__: '0' }, loader: { '.css': 'empty', '.svg': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.webp': 'empty' },
  plugins: [{ name: 'app', setup(b) {
    b.onResolve({ filter: /^\./ }, (a) => {
      if (a.kind === 'dynamic-import') return { path: a.path, external: true };
      // Two files can differ only in a capital (lineFocus.ts, LineFocus.tsx), which esbuild mixes up.
      const at = path.resolve(a.resolveDir, a.path), file = ['.ts', '.tsx'].map((x) => at + x).find(existsSync);
      return file ? { path: file } : undefined;
    });
    b.onLoad({ filter: /src\/lib\/firebase\.ts$/ }, () => ({ contents: 'import { initializeApp } from "firebase/app"; import { getFirestore } from "firebase/firestore"; export const app = initializeApp({ projectId: "demo-tasks", apiKey: "none", appId: "none" }), db = getFirestore(app), auth = { currentUser: null }, rtdb = {}, storage = {}, functions = {};' }));
  } }],
});
// A page that does nothing: a few of the app's files look at it as they load.
const nothing = () => {}, el = () => ({ dataset: {}, style: { setProperty: nothing }, classList: { add: nothing, remove: nothing, toggle: nothing }, setAttribute: nothing, appendChild: nothing, addEventListener: nothing, removeEventListener: nothing, querySelector: () => null });
globalThis.document ??= { ...el(), documentElement: el(), head: el(), body: el(), createElement: el, querySelectorAll: () => [], getElementById: () => null };
globalThis.window ??= Object.assign(globalThis, { addEventListener: nothing, removeEventListener: nothing, location: { href: 'http://localhost/', pathname: '/', search: '', hash: '', origin: 'http://localhost', hostname: 'localhost' }, matchMedia: () => ({ matches: false, addEventListener: nothing, removeEventListener: nothing }) });
// Drawn once, as it first stands: what the app keeps outside React is read straight away.
const React = createRequire(import.meta.url)('react'), store = React.useSyncExternalStore;
React.useSyncExternalStore = (subscribe, read, onServer) => store(subscribe, read, onServer ?? read);
React.useLayoutEffect = React.useEffect;
const target = new URL(`./.task-renderer-${process.pid}.mjs`, import.meta.url);
await writeFile(target, built.outputFiles[0].text);
let m;
try { m = await import(target); } finally { await unlink(target); }

const text = (t) => ({ type: 'text', text: t }), para = (...content) => ({ type: 'paragraph', content }), q = (type, attrs) => ({ type, attrs: { id: 'q1', ...attrs } }), doc = (...content) => ({ type: 'doc', content });
/** The task as a learner has it after Check (or the first try of two, with `tryAgain`). */
const checked = (content, responses, { tryAgain = false, ...more } = {}) => {
  const { content: pub, key } = m.splitKey(content);
  return m.renderToStaticMarkup(m.createElement(m.MemoryRouter, null, m.createElement(m.TaskRenderer, { content: pub, responses, results: key, hideAnswers: tryAgain, disabled: true, classId: 'c1', ...more })));
};
const choice = (display, more = {}) => q('choice', { display, options: ['apple', 'carrot', 'pear'], correct: [0, 2], multi: true, ...more });

test('a practice item shows the hint after the first try, and the feedback after Check', () => {
  const item = doc({ type: 'pq', attrs: { id: 'q1', kind: 'transform', hint: 'Think of the time.', feedback: 'Use the present perfect.', data: { first: 'x', keyWord: 'never', before: 'I', after: 'here.', answers: ['have never been'] } } });
  assert.match(checked(item, { q1: 'was' }, { tryAgain: true }), /Think of the time\./);
  const after = checked(item, { q1: 'was' });
  assert.match(after, /Use the present perfect\./);
  assert.doesNotMatch(checked(item, { q1: 'have never been' }), /Use the present perfect/, 'nothing to say about a right answer');
});

test('after Check, a right option the learner missed is told from one they chose', () => {
  for (const display of ['letters', 'radio', 'dropdown']) {
    const html = checked(doc(para(text('Fruit: '), choice(display))), { q1: [0, 1] });
    const states = [...html.matchAll(/class="(?:opt|slash-opt) ([^"]*)"/g)].map((x) => x[1].trim());
    assert.deepEqual(states, ['right', 'wrong', 'missed'], display);
    assert.equal((html.match(/The answer</g) ?? []).length, 1, `${display}: it says it is the answer`); assert.ok(!/class="(?:opt|slash-opt) missed[^>]*>(?:(?!<\/label>|<\/button>).)*class="tick/.test(html), `${display}: no tick on it`);
  }
});

test('a teacher sees the answers of a question nobody has answered filled in', () => {
  const html = checked(doc(para(choice('letters'))), {}, { teacher: true });
  assert.doesNotMatch(html, /missed/);
});

test('matching: either of two options with the same words is shown as right', () => {
  const set = doc(q('match', { pairs: [{ left: 'cat', right: 'animal' }, { left: 'dog', right: 'animal' }, { left: 'rose', right: 'plant' }] }));
  const [a, b, c] = m.splitKey(set).key.q1.map;
  const wrong = (r) => (checked(set, { q1: r }).match(/class="tick bad|class="fix|wrong/g) ?? []).length;
  assert.equal(wrong([b, a, c]), 0);
  assert.ok(wrong([c, a, b]) > 0);
});

test('a numbered list goes on from the question before it on screen', () => {
  const g = (id) => ({ type: 'gap', attrs: { id, answers: [id] } }), li = (id) => ({ type: 'listItem', content: [para(g(id))] });
  assert.match(checked(doc(para(g('a')), para(g('b')), { type: 'orderedList', content: [li('c'), li('d')] }), {}), /<ol[^>]* start="3"/);
});

const wrongIn = (content, r) => { const { content: pub, key } = m.splitKey(content); return m.textFor(pub, 'q1', key, r); };
test('a learner’s mistake says its question, and what they chose in words', () => {
  const one = wrongIn(doc(para(text('Which are fruit?')), para(choice('letters'))), [1]);
  assert.equal(one.prompt, 'Which are fruit?');
  assert.equal(one.wrong, 'carrot');
  assert.match(wrongIn(doc(para(text('They '), q('choice', { display: 'dropdown', options: ['go', 'goes'], correct: 0 }), text(' home.'))), 1).prompt, /^They go \/ goes home\.$/);
  const match = doc(q('match', { pairs: [{ left: 'big', right: 'large' }, { left: 'small', right: 'little' }] })), [a, b] = m.splitKey(match).key.q1.map;
  assert.equal(wrongIn(match, [b, a]).wrong, 'big → little; small → large');
  const mark = wrongIn(doc(q('pq', { kind: 'highlight', data: { text: 'She {{went}} home.' } })), [0]);
  assert.equal(mark.wrong, 'She');
  assert.equal(mark.prompt.endsWith('home.'), true);
  assert.equal(wrongIn(doc(q('pq', { kind: 'fix', data: { sentence: 'He go home', wrong: 'go', fixes: ['goes'] } })), { pick: [2], fix: 'house' }).wrong, 'home → house');
});

test('find the mistake in a lesson downloaded as text: the stars are round the word that is the mistake', () => {
  const data = { sentence: 'He has a car and he has went.', wrong: 'has', at: 6, fixes: ['had'] };
  const out = m.exportLesson('Lesson', [{ title: 'One', content: doc(q('pq', { kind: 'fix', data })) }]);
  assert.match(out, /he \*has\* went/);
  const find = (n) => (n.type === 'pq' ? n : (n.content ?? []).map(find).find(Boolean));
  const { sentence, wrong, at, fixes } = find(m.importLesson(out).tasks[0].content).attrs.data;
  assert.deepEqual({ sentence, wrong, at, fixes }, data);
});
