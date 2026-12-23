// Borders and shading round paragraphs (src/collab/box.ts), as pure logic. The browser check is test/collab-text-box-ui.mjs.
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { writeFile, unlink } from 'node:fs/promises';

const built = await build({ entryPoints: ['src/collab/box.ts'], bundle: true, platform: 'node', format: 'esm', packages: 'external', write: false });
const target = new URL('./.collab-text-box.mjs', import.meta.url);
await writeFile(target, built.outputFiles[0].text);
const B = await import(target.href);
await unlink(target);

const edge = { w: 1, c: '#262420', s: 'solid' }, all = { t: edge, r: edge, b: edge, l: edge }, P = (box, more = {}) => ({ type: 'paragraph', attrs: { box, ...more } });
test('what a paragraph carries is made safe', () => {
  assert.equal(B.readBox(null), null); assert.equal(B.readBox('{"x":'), null); assert.equal(B.readBox({}), null); assert.equal(B.readBox({ pad: 4 }), null, 'space alone is no box');
  assert.deepEqual(B.readBox('{"t":{"w":99,"c":"red;}","s":"wavy"},"fill":"url(x)"}'), { t: { w: 12, c: '#262420', s: 'solid' } });
});
test('one paragraph: its sides, its space and its colour, with words that can be read on it', () => {
  const css = B.boxCss(P({ ...all, fill: '#102030', pad: 6 }));
  for (const k of ['top', 'right', 'bottom', 'left']) assert.ok(css.includes(`border-${k}:1pt solid #262420;padding-${k}:6pt`));
  assert.match(css, /background-color:#102030;color:#ffffff/); assert.equal(B.boxCss(P(null)), '');
  assert.match(B.boxCss(P({ fill: '#fbf1c9' })), /color:#262420/);
  assert.ok(!B.boxCss(P({ b: edge })).includes('padding-top'), 'a line under a paragraph moves nothing else');
});
test('neighbours that match are one box; the space between them is inside it', () => {
  const [a, b, c] = [P(all), P(all, { spaceBefore: 9 }), P(all)], doc = { type: 'doc', content: [a, b, c] }, css = B.boxesOf(doc);
  assert.match(css.get(a), /border-top/); assert.ok(!css.get(a).includes('border-bottom')); assert.match(css.get(a), /margin-bottom:0;padding-bottom:9pt/);
  assert.ok(!css.get(b).includes('border-top') && !css.get(b).includes('border-bottom') && css.get(b).includes('border-left'));
  assert.match(css.get(c), /margin-top:0/); assert.match(css.get(c), /border-bottom/);
});
test('and are not when anything differs, or a page starts between them', () => {
  for (const other of [P({ ...all, fill: '#dfe8f5' }), P(all, { indentPx: 48 }), P(all, { breakBefore: true }), P(null), { type: 'table', attrs: { box: all } }]) assert.match(B.boxCss(P(all), null, other), /border-bottom/);
});
