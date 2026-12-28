// The paragraph styles of a Collab document (src/collab/styles.ts), as pure logic. The browser check is
// test/collab-text-styles-ui.mjs.
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { writeFile, unlink } from 'node:fs/promises';

const built = await build({ stdin: { contents: "export * from './src/collab/styles.ts'; export * from './src/collab/word/paper.ts';", resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', packages: 'external', loader: { '.css': 'empty' }, write: false });
const target = new URL('./.collab-text-styles.mjs', import.meta.url);
await writeFile(target, built.outputFiles[0].text);
const S = await import(target.href);
await unlink(target);

test('older documents: Body and Headings 1 to 3 give the CSS they always gave', () => {
  const css = S.stylesCss({ p: { family: 'Arial' }, h1: { pt: 20, color: 'blue', bold: true } }, 'body', (c) => (c === 'blue' ? '#2f5fa8' : c));
  assert.ok(css.includes("body p{font-family:'Arial',Georgia,serif}"));
  assert.ok(css.includes('body h1{font-size:20pt;color:#2f5fa8;font-weight:700}'));
  assert.ok(!/body h[123]\{/.test(S.stylesCss(undefined, 'body')), 'and nothing when none was chosen');
  assert.ok(!/ p\{/.test(S.stylesCss({}, 'body')));
});
test('which style a paragraph has', () => {
  const own = { 's-a': { name: 'Example', base: 'h2' } };
  assert.equal(S.styleKey('paragraph', {}), 'p'); assert.equal(S.styleKey('heading', { level: 5 }), 'h5');
  assert.equal(S.styleKey('paragraph', { pstyle: 'title' }), 'title'); assert.equal(S.styleKey('heading', { level: 2, pstyle: 's-a' }, own), 's-a');
  assert.equal(S.styleKey('heading', { level: 2, pstyle: 's-gone' }, own), 'h2', 'a deleted style leaves the heading');
  assert.equal(S.styleKey('paragraph', { pstyle: 's-gone' }, own), 'p', 'and other text is Body');
  assert.equal(S.styleKey('paragraph', { pstyle: '"]{}' }), 'p');
});
test('a style of the teacher’s builds on its heading, and what is set by hand wins over it', () => {
  const styles = { h2: { color: '#112233', pt: 18 }, 's-a': { name: 'Example', base: 'h2', pt: 15, before: 6, align: 'center' } };
  assert.deepEqual([S.lookOf('s-a', styles).pt, S.lookOf('s-a', styles).color], [15, '#112233']);
  const css = S.stylesCss(styles, '[data-doc-styles="x"] .ProseMirror', (c) => c, true);
  assert.match(css, /\[data-pstyle="s-a"\]\[data-pstyle\]\{font-size:15pt !important;color:#112233 !important\}/);
  assert.match(css, /\{text-align:center;margin-top:6pt\}/, 'spacing and alignment are not forced');
  assert.equal(S.paragraphAttrs({ textAlign: 'right', lineHeight: '1.15', spaceBefore: 0, pstyle: 's-a' }), ' style="text-align:right;line-height:1.15;margin-top:0pt" data-pstyle="s-a"');
  assert.equal(S.paragraphAttrs({}), '');
});
test('names are never the same twice', () => {
  assert.equal(S.freeName(' Example ', { 's-a': { name: 'example' } }), 'Example 2');
  assert.equal(S.freeName('Title'), 'Title 2'); assert.equal(S.freeName('Example', { 's-a': { name: 'Example' } }, 's-a'), 'Example');
});
test('nothing typed into a style can leave its rule', () => {
  const css = S.stylesCss({ p: { family: "x';}body{display:none}" }, 's-b': { name: '</style>' } }, 'body');
  assert.ok(!/display:none\}/.test(css.replace(/font-family:'[^']*'/g, '')) && !css.includes('</style>'));
});
