// While learners write, the teacher changes the task. What a learner is writing in must stay the same field on the
// page, so it keeps its key wherever it goes (src/lib/steadyKeys.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const bundle = await build({ entryPoints: ['src/lib/steadyKeys.ts'], bundle: true, platform: 'neutral', format: 'esm', write: false });
const { steadyKeys } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const text = (t) => ({ type: 'text', text: t }), gap = (id) => ({ type: 'gap', attrs: { id } }), para = (...content) => ({ type: 'paragraph', content }), doc = (...content) => ({ type: 'doc', content });
const line = (id) => para(text('A '), gap(id), text('.'));
/** The keys on the way down to each question. */
const paths = (content, steady) => {
  const out = {}, walk = (n, way) => { const k = [...way, steady.keys.get(n) ?? '-']; if (n.type === 'gap') out[n.attrs.id] = k.join(' '); n.content?.forEach((c) => walk(c, k)); };
  walk(content, []);
  return out;
};

test('a question keeps its key when something is added, moved or taken out around it', () => {
  const a = doc(line('g1'), line('g2'), line('g3')), first = steadyKeys(a, null), was = paths(a, first);
  assert.equal(new Set(Object.values(was)).size, 3);
  const added = doc(para(text('Look again.')), line('g1'), line('g2'), line('g3')), second = steadyKeys(added, first);
  assert.deepEqual(paths(added, second), was, 'a line above');
  const moved = doc(line('g3'), line('g1'), line('g2')), third = steadyKeys(moved, second);
  assert.deepEqual(paths(moved, third), was, 'one moved');
  const fewer = doc(line('g3'), line('g2')), fourth = steadyKeys(fewer, third);
  assert.deepEqual(paths(fewer, fourth), { g2: was.g2, g3: was.g3 }, 'one taken out');
  const bold = doc(line('g3'), para(text('A'), text('very'), text('big '), gap('g2'), text('.')));
  assert.deepEqual(paths(bold, steadyKeys(bold, fourth)), { g2: was.g2, g3: was.g3 }, 'a word made bold before it');
});

test('two questions in one sentence, then in two: each key is used once', () => {
  const one = doc(para(gap('g1'), text(' and '), gap('g2'))), first = steadyKeys(one, null), was = paths(one, first);
  const two = doc(line('g1'), line('g2')), second = steadyKeys(two, first), now = paths(two, second);
  assert.equal(now.g1, was.g1);
  const top = two.content.map((n) => second.keys.get(n));
  assert.equal(new Set(top).size, 2);
  // Joined again, and the same recording twice.
  assert.equal(paths(one, steadyKeys(one, second)).g1, was.g1);
  const twice = doc({ type: 'media', attrs: { media: 'm1' } }, { type: 'media', attrs: { media: 'm1' } }), s = steadyKeys(twice, null);
  assert.equal(new Set(twice.content.map((n) => s.keys.get(n))).size, 2);
});

test('a question in a table keeps its key when a row is added; what holds nothing has none', () => {
  const cell = (...c) => ({ type: 'tableCell', content: [para(...c)] }), row = (...c) => ({ type: 'tableRow', content: c }), table = (...r) => doc({ type: 'table', content: r });
  const a = table(row(cell(text('go')), cell(gap('g1'))), row(cell(text('see')), cell(gap('g2')))), first = steadyKeys(a, null);
  const b = table(row(cell(text('verb')), cell(text('past'))), ...structuredClone(a.content[0].content)), second = steadyKeys(b, first);
  assert.deepEqual(paths(b, second), paths(a, first));
  assert.equal(second.keys.get(b.content[0].content[0]), undefined);
});
