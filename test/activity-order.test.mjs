// An activity prints where it stands in its task (worksheet.ts, worksheetHtml.ts). Run: node --test test/activity-order.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { writeFile, unlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { withoutDesk } from '../scripts/device-layer.mjs';

// Two files may differ only in the case of their first letter (PageExtras.tsx, pageExtras.ts): each import gets its own.
const exact = { name: 'exact', setup(b) { b.onResolve({ filter: /^\.\.?\// }, (a) => { const at = resolve(a.resolveDir, a.path); const path = ['.ts', '.tsx'].map((x) => at + x).find(existsSync); return path && { path }; }); } };
const built = await build({ stdin: { contents: "export { flattenTask } from './src/lib/worksheet.ts'; export { worksheetHtml, sheetParts, worksheetsOf, wordBlocks, inlineWorksheetHtml } from './src/lib/worksheetHtml.ts'", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', packages: 'external', write: false, jsx: 'automatic', loader: { '.css': 'text', '.svg': 'text', '.png': 'dataurl', '.jpg': 'dataurl', '.webp': 'dataurl' }, define: { 'import.meta.env': '{}' }, plugins: [withoutDesk(), exact], logLevel: 'error' });
const target = new URL('./.activity-order.mjs', import.meta.url);
await writeFile(target, built.outputFiles[0].text);
const { flattenTask, worksheetHtml, sheetParts, worksheetsOf, wordBlocks, inlineWorksheetHtml } = await import(target.href).finally(() => unlink(target));

const p = (text) => ({ type: 'paragraph', content: [{ type: 'text', text }] });
const ranking = (id, word) => ({ type: 'communicativeActivity', attrs: { id, kind: 'ranking', instruction: '', settings: {} }, content: [1, 2, 3].map((n) => ({ type: 'pickCard', attrs: { activityItemId: id + n, title: `${word}${n}` }, content: [{ type: 'paragraph' }] })) });
const grid = (id, word) => ({ ...ranking(id, word), attrs: { id, kind: 'findSomeone', instruction: '', settings: {} } });
const picture = { type: 'paragraph', content: [{ type: 'picture', attrs: { src: 'data:image/png;base64,CAT', size: 's', alt: 'A cat' } }] };
const task = (content, more = {}) => ({ id: 't1', title: 'T', instructions: 'Do it.', content: { type: 'doc', content }, ...more });
const flat = (content, more, style) => flattenTask(task(content, more), style);
const print = (t, opts = {}) => worksheetHtml('L', [{ kind: 'task', task: t }], { header: true, key: true, ...opts });
const learner = (html) => html.slice(html.indexOf('<template id="u-main"'), html.indexOf('</template>', html.indexOf('<template id="u-main"')));
const inOrder = (html, words) => words.reduce((at, w) => { const next = html.indexOf(w, at + 1); assert.ok(next > at, `${w} is missing or out of its place`); return next; }, -1);

test('a picture under an activity prints under it, in Cozy, Dense and every style', () => {
  for (const style of ['adult', 'young', 'exam']) for (const density of ['cozy', 'dense']) {
    const page = learner(print(flat([p('Before it'), grid('a', 'Find'), picture, p('After it')], {}, style), { lessonStyle: style, density }));
    inOrder(page, ['Before it', 'pa-piece', 'base64,CAT', 'After it']);
    assert.match(page, /class="unit task"[^>]*data-wide="1"/, 'it still has the width of the page');
  }
});

test('several activities each stand in their own place, and the task may go on to the next page', () => {
  const page = learner(print(flat([ranking('a', 'First'), p('Between them'), ranking('b', 'Second'), p('The end')])));
  inOrder(page, ['First1', 'Between them', 'Second1', 'The end']);
  assert.match(page, /data-flow="1"/);
});

test('one in a box, a part or a column is in it', () => {
  const box = learner(print(flat([{ type: 'textBox', attrs: { style: 'box', tone: 'grey', label: 'Try it' }, content: [p('In the box'), ranking('a', 'Rank'), p('Still in it')] }, p('Out of it')])));
  inOrder(box, ['Try it', 'In the box', 'Rank1', 'Still in it', 'Out of it']);
  const parts = learner(print(flat([{ type: 'subTask', attrs: { id: 's', instr: 'Part one' }, content: [ranking('a', 'Rank')] }, { type: 'subTask', attrs: { id: 's2', instr: 'Part two' }, content: [p('Words')] }])));
  inOrder(parts, ['Part one', 'Rank1', 'Part two', 'Words']);
  const columns = (one) => learner(print(flat([one, p('Under it'), { type: 'columnBreak' }, p('Beside it')])));
  assert.match(columns(ranking('a', 'Rank')), /ws-two[\s\S]*Rank1[\s\S]*Under it[\s\S]*Beside it/);
  assert.ok(!columns(grid('a', 'Rank')).includes('class="ws-two'), 'one that needs the width of the page: the columns go one under the other');
});

test('one that ends its task prints as it did: after everything, the words with a definition too', () => {
  const said = { type: 'paragraph', content: [{ type: 'text', text: 'harbour', marks: [{ type: 'definition', attrs: { data: { meaning: 'where boats stay' } } }] }] };
  const t = flat([said, ranking('a', 'Rank')]);
  assert.deepEqual(t.blocks.map((b) => b.kind), ['p', 'glossary', 'activity']);
  inOrder(learner(print(t)), ['harbour', 'where boats stay', 'Rank1']);
  const columns = learner(print(flat([p('Left'), { type: 'columnBreak' }, p('Right'), ranking('a', 'Rank')])));
  assert.match(columns, /ws-two[\s\S]*Right<\/p><\/div><\/div><div class="pa-piece">/, 'under both columns');
});

test('one on a worksheet of its own leaves nothing in its place, and the task says which', () => {
  const t = flat([p('Before it'), { type: 'textBox', attrs: { style: 'box', tone: 'grey', label: '' }, content: [grid('a', 'Find')] }, p('After it')], { print: { place: 'sheet' } });
  const page = learner(print(t));
  inOrder(page, ['Worksheet 1', 'Before it', 'After it']);
  assert.ok(!page.includes('pa-piece') && !page.includes('ws-box'), 'no empty box');
  assert.equal(worksheetsOf([{ kind: 'task', task: t }]).length, 1);
  assert.deepEqual(wordBlocks(t).map((b) => b.kind), ['p', 'p']);
});

test('the Paper view, Collab documents, versions and Word keep the order; slides have their own', () => {
  const content = [p('Before it'), ranking('a', 'Rank'), p('After it')], t = flat(content), want = ['Before it', 'Rank1', 'After it'];
  inOrder(sheetParts('L', [{ kind: 'task', task: t }], { header: true, key: false }).pieces[0], want);
  inOrder(inlineWorksheetHtml(t), want);
  assert.deepEqual(wordBlocks(t).map((b) => b.kind), ['p', 'activity', 'p']);
  const pair = ['A', 'B'].map((variant, n) => ({ kind: 'task', task: flat(content, { id: 'v' + n, family: 'f', variant }) }));
  for (const s of worksheetsOf(pair)[0].sheets()) inOrder(s.html, want);
  assert.ok(!flat(content, { keyed: true }).blocks.some((b) => b.kind === 'activity'));
});

test('partners’ halves: learner A’s stands in its place, and the others’ are at the end', () => {
  const spot = { type: 'communicativeActivity', attrs: { id: 'x', kind: 'compareAccounts', instruction: '', settings: {} }, content: [1, 2].map((n) => ({ type: 'pickCard', attrs: { activityItemId: 'x' + n, title: 'Fact' + n, side: n === 1 ? 'A' : 'B' }, content: [p('Account' + n)] })) };
  const html = print(flat([p('Before it'), spot, p('After it')]));
  inOrder(learner(html), ['Before it', 'pa-piece', 'After it']);
  assert.match(html, /data-half="t1:x:B"/);
});
