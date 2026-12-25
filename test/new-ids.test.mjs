// A copied item is a new item: Duplicate, paste and a copied table row give every question, card and box in it an
// id of its own, and what points at them inside the copy points at the new ones.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';

const bundle = await build({ stdin: { contents: "export { freshIds, ownClassIds } from './src/lib/clip.ts';", resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node', plugins: [{ name: 'ids', setup(b) {
  b.onResolve({ filter: /^\.\/tasks$/ }, () => ({ path: 'ids', namespace: 'fixture' }));
  b.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'let n=0; export const newId=()=>`fresh-${++n}`;', loader: 'js' }));
} }] });
const { freshIds, ownClassIds } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const ADD = JSON.parse(await readFile(new URL('./fixtures/add-contents.json', import.meta.url), 'utf8'));
const ids = (n, all = []) => { for (const k of ['id', 'activityItemId']) if (n.attrs?.[k]) all.push(n.attrs[k]); n.content?.forEach((c) => ids(c, all)); return all; };
const strings = (v, all = new Set()) => { if (typeof v === 'string') all.add(v); else if (v && typeof v === 'object') Object.values(v).forEach((x) => strings(x, all)); return all; };

test('every item a teacher can add is copied with new ids all the way down', () => {
  const names = Object.keys(ADD);
  assert.ok(names.length > 150);
  let seen = 0;
  for (const name of names) for (const node of ADD[name].content) {
    const old = ids(node), copy = freshIds(node), now = ids(copy), left = strings(copy);
    seen += old.length;
    assert.equal(now.length, old.length, name);
    assert.equal(new Set(now).size, new Set(old).size, `${name}: no two parts share an id`);
    for (const id of old) assert.ok(!left.has(id), `${name}: ${id} is still in the copy`);
  }
  assert.ok(seen > 200);
});
test('the boxes of a copied mind map hang from the boxes of the copy', () => {
  const box = (id, parent) => ({ type: 'diagramCell', attrs: { id, parent }, content: [{ type: 'text', text: id }] });
  const [a, b, c] = freshIds({ type: 'diagram', attrs: { id: 'd' }, content: [box('a', null), box('b', 'a'), box('c', 'b')] }).content;
  assert.equal(b.attrs.parent, a.attrs.id); assert.equal(c.attrs.parent, b.attrs.id);
});
test('a copied task keeps its question ids, and only what the class keeps by an element’s id is new', () => {
  const task = { data: { content: { type: 'doc', content: [{ type: 'survey', attrs: { id: 's1' } }, { type: 'gap', attrs: { id: 'g1' } }] } }, key: { s1: { kind: 'x' }, g1: { kind: 'gap' } } };
  const copy = ownClassIds(task), id = copy.data.content.content[0].attrs.id;
  assert.notEqual(id, 's1'); assert.deepEqual(Object.keys(copy.key), [id, 'g1']);
  assert.equal(copy.data.content.content[1].attrs.id, 'g1');
  const plain = { data: { content: { type: 'doc', content: [] } } };
  assert.equal(ownClassIds(plain), plain);
});
test('right-click Duplicate, the block menu and paste all make the copy the same way', async () => {
  for (const f of ['ContextMenu.tsx', 'BlockMenu.tsx', 'tableOps.ts']) assert.match(await readFile(new URL(`../src/editor/${f}`, import.meta.url), 'utf8'), /renewed\(/, f);
});
