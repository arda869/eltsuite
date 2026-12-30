// Answer boxes on a PDF in a lesson: which boxes they are, where a new one goes, and what learners' browsers are sent.
// node --test test/pdf-answers.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync } from 'node:fs';
import { unlink, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'esbuild';
// Two files may differ only in the case of their first letter: each import gets its own.
const exact = { name: 'exact', setup(b) { b.onResolve({ filter: /^firebase-(admin|functions)\// }, (a) => (a.importer.includes('/functions/') ? { path: resolve('src/devices/server/shims.ts') } : undefined)); /* as scripts/device-layer.mjs does */ b.onResolve({ filter: /^\.\.?\// }, (a) => { const at = resolve(a.resolveDir, a.path); const path = ['.ts', '.tsx'].map((x) => at + x).find(existsSync); return path && { path }; }); } };
const built = await build({ stdin: { contents: "export * from './src/pdf/answerBox.ts'; export { boxesFor } from './src/pdf/gapBoxes.ts'; export * from './src/lib/questions.ts'; export { handsIn } from './src/lib/lessonEnd.ts'; export { flattenTask } from './src/lib/worksheet.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', packages: 'external', jsx: 'automatic', define: { 'import.meta.env': '{}' }, loader: { '.css': 'text', '.svg': 'text', '.png': 'dataurl', '.jpg': 'dataurl', '.webp': 'dataurl' }, plugins: [exact], logLevel: 'error' });
const target = new URL('./.pdf-answers-built.mjs', import.meta.url);
await writeFile(target, built.outputFiles[0].text);
const { answerIn, gapAt, placeAt, placeDrawn, sheetToHandIn, boxesFor, splitKey, mergeKey, showsTeachersBox, hasUnresolvedActivities, withoutSealedBoxes, isMarkedByHand, handsIn, questionIds, flattenTask } = await import(target.href).finally(() => unlink(target));

const p = (...content) => ({ type: 'paragraph', content }), gap = (id, answers = ['have'], more = {}) => ({ type: 'gap', attrs: { id, answers, ...more } });
const box = (attrs, ...content) => ({ type: 'pdfBox', attrs: { page: 0, x: .1, y: .1, w: .2, h: .03, ...attrs }, content });
const pdf = (...content) => ({ type: 'doc', content: [{ type: 'pdfBlock', attrs: { src: 'media:m', pages: [{ w: 595, h: 842 }] }, content }] });
const writing = { type: 'writing', attrs: { id: 'w', model: 'ZEBRA' } }, words = (t) => ({ type: 'text', text: t });

test('A box with one gap or one piece of writing and a height is an answer box; every other box is as it was', () => {
  assert.equal(answerIn(box({}, p(gap('a')))).attrs.id, 'a');
  assert.equal(answerIn(box({}, writing, p())).attrs.id, 'w', 'the empty line under it is not a second thing');
  for (const other of [box({ h: null }, p(gap('a'))), box({ key: true }, p(gap('a'))), box({}, p(gap('a'), gap('b'))), box({}, p(words('I '), gap('a'))), box({}, p(gap('a', ['x'], { example: true }))), box({}, p(gap('a', ['x'], { letters: true }))), box({}, p())]) assert.equal(answerIn(other), null);
});
test('A PDF with writing on it is handed in; one with only gaps is checked', () => {
  const only = pdf(box({}, p(gap('a')))), both = pdf(box({}, p(gap('a'))), box({}, writing));
  assert.equal(sheetToHandIn(only, isMarkedByHand), false); assert.equal(sheetToHandIn(both, isMarkedByHand), true);
  assert.equal(handsIn(both, questionIds(both)), true); assert.equal(handsIn(only, questionIds(only)), false);
  // The same questions without a PDF keep the button they had.
  const plain = { type: 'doc', content: [p(gap('a')), writing] }; assert.equal(handsIn(plain, questionIds(plain)), false);
});
test('What only teachers see is not in what learners are sent, and comes back whole for the teacher', () => {
  const doc = pdf(box({}, p(gap('a', ['lion']))), box({}, writing), box({ key: true }, p(words('GIRAFFE'))));
  const { content, key, activities } = splitKey(doc);
  assert.doesNotMatch(JSON.stringify(content), /lion|ZEBRA|GIRAFFE/); assert.doesNotMatch(JSON.stringify(key), /GIRAFFE/, 'nor in the key learners get once they have checked');
  const nodes = Object.fromEntries(Object.entries(activities).map(([id, node]) => [id, { kind: 'activity', node }]));
  const back = mergeKey(content, { ...key, ...nodes });
  assert.deepEqual(back.content[0].content[2], doc.content[0].content[2]);
  assert.equal(hasUnresolvedActivities(back), false);
  // Read without the teachers' document, it must never be saved over the box.
  assert.equal(hasUnresolvedActivities(mergeKey(content, key)), true);
  assert.equal(withoutSealedBoxes(content).content[0].content.length, 2);
  // Saved before this: the box is still there to be moved.
  assert.equal(showsTeachersBox(doc), true); assert.equal(showsTeachersBox(content), false);
});
test('A click finds the gap printed there: a line, underscores or dots, and never words', () => {
  const W = 600, H = 100, page = () => ({ data: new Uint8ClampedArray(W * H * 4).fill(255), width: W, height: H });
  const ink = (px, x0, x1, y, step = 1, shade = 40) => { for (let x = x0; x < x1; x += step) { const i = (y * W + x) * 4; px.data[i] = px.data[i + 1] = px.data[i + 2] = shade; } };
  const line = page(); ink(line, 100, 260, 60);
  assert.deepEqual(gapAt(line, 180, 52, 16), { left: 100, right: 260, y: 60 });
  const pale = page(); ink(pale, 100, 260, 60, 1, 190); assert.equal(gapAt(pale, 180, 52, 16).left, 100);
  const dots = page(); ink(dots, 100, 260, 60, 4); const d = gapAt(dots, 180, 52, 16); assert.ok(d.left <= 104 && d.right >= 256);
  const under = page(); ink(under, 100, 260, 60); for (let y = 46; y < 58; y++) ink(under, 100, 260, y, 5); assert.equal(gapAt(under, 180, 52, 16), null, 'underlined words are not a gap');
  assert.equal(gapAt(page(), 180, 52, 16), null);
});
test('A new box stays on the page, sits on the printed gap, and is never too small to write in', () => {
  const size = { w: 595, h: 842 }, on = placeAt('gap', { page: 0, x: .3, y: .2 }, size, 12, { left: .2, right: .4, y: .21 });
  assert.ok(Math.abs(on.x - .198) < .001 && on.y < .21 && on.y + on.h > .21);
  for (const b of [placeAt('gap', { page: 0, x: .99, y: .999 }, size, 12), placeAt('writing', { page: 0, x: .9, y: .98 }, size, 12), placeDrawn(0, { x: .99, y: .99 }, { x: 1, y: 1 }, size)]) assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= 1.0001 && b.y + b.h <= 1.0001 && b.w * 595 >= 23.9 && b.h * 842 >= 11.9, JSON.stringify(b));
});
test('Gaps made in a PDF’s words become answer boxes on the pages kept', () => {
  const made = (page, answer, more = {}, turn = 0) => ({ page, size: 11, gap: { id: 'x', from: 0, to: 4, answer, block: 'b', view: { x: .2, y: .3, w: .1, h: .01, turn }, ...more } });
  let n = 0; const boxes = boxesFor([made(2, 'went', { also: ['had gone'] }), made(1, 'left out'), made(0, 'seen', { first: true }), made(0, 'slanted', {}, 12)], [0, 2], Array(3).fill({ w: 595, h: 842 }), () => 'g' + n++);
  assert.deepEqual(boxes.map((b) => [b.attrs.page, answerIn(b).attrs.answers]), [[0, ['seen', 'een']], [1, ['went', 'had gone']]]);
});
test('On paper an answer box is drawn on its page, not asked again under it, and stays in the answer key', () => {
  const t = flattenTask({ id: 't', title: 'T', instructions: '', content: pdf(box({}, p(gap('a', ['lion']))), box({}, p(gap('b', ['bear']))), box({ h: null }, p(words('Extra '), gap('c', ['wolf'])))) });
  const pic = JSON.stringify(t.blocks); assert.equal((pic.match(/pdfAnswer/g) ?? []).length, 2); assert.equal((pic.match(/"blank"/g) ?? []).length, 1, 'only the older box is under the page');
  assert.deepEqual(t.answers.map((a) => [a.n, a.text]), [[1, 'lion'], [2, 'bear'], [3, 'wolf']]);
});
