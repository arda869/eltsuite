// The rules Balloon pop, Fruit catch and Speed sort add: the groups, how things move, and what fits in the frame.
// Run with: node --test test/minigames-more.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const bundle = await build({ stdin: { contents: "export * from './src/minigames/more.ts'; export * from './src/minigames/model.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' });
const m = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const items = (...list) => list.map((x) => { const [w, c] = x.split('|'); return { w, c }; });

test('the three games are in the list after the first three, and Speed sort names its columns', () => {
  assert.deepEqual(m.MINI_GAMES.map((g) => g.k), ['bridge', 'popup', 'maze', 'balloon', 'fruit', 'sort']);
  assert.deepEqual(m.MINI_GAMES.find((g) => g.k === 'sort').labels, { w: 'Word', c: 'Group' });
  assert.equal(m.MINI_GAMES.find((g) => g.k === 'balloon').labels, undefined);
  for (const g of m.MINI_GAMES) assert.ok(g.line.endsWith('.') && g.min >= 1, g.k);
});

test('groups keep the teacher’s spelling and order, whatever the spaces and capitals of the rest', () => {
  const list = items('chair|Noun', 'run|Verb', 'table| noun ', 'eat|VERB', 'café|Noun', '|Adjective', 'blue|');
  assert.deepEqual(m.groupsOf(list), ['Noun', 'Verb']);
  assert.equal(m.groupAt(['Noun', 'Verb'], ' verb'), 1);
  assert.equal(m.groupAt(['Noun', 'Verb'], 'Adverb'), -1);
  assert.deepEqual(m.groupsOf(items('a|In  the box', 'b|in the box', 'c|E\u0301te\u0301', 'd|Été')), ['In the box', 'Été']);
});

test('too few or too many groups is said plainly, and two to four are fine', () => {
  assert.equal(m.sortProblem([]), '');
  assert.match(m.sortProblem(items('a|Noun', 'b|noun')), /at least two groups/);
  assert.equal(m.sortProblem(items('a|1', 'b|2')), '');
  assert.equal(m.sortProblem(items('a|1', 'b|2', 'c|3', 'd|4')), '');
  assert.match(m.sortProblem(items('a|1', 'b|2', 'c|3', 'd|4', 'e|5')), /There are 5 groups/);
});

test('the belt speeds up gently, never past five seconds, and gives long words longer', () => {
  let last = Infinity;
  for (let i = 0; i < 40; i++) { const s = m.beltSeconds(i, 'chair'); assert.ok(s <= last && last - s < 0.5 || i === 0); assert.ok(s >= 5); last = s; }
  assert.equal(last, 5);
  assert.ok(m.beltSeconds(3, 'environmentally friendly') > m.beltSeconds(3, 'chair'));
  assert.ok(m.beltAt(0, 10) > 0 && m.beltAt(0, 10) < 0.3);
  assert.ok(Math.abs(m.beltAt(10, 10) - m.beltAt(0, 10)) < 1e-9, 'it comes round again');
});

test('every balloon comes up within seven seconds, and two in a column are always half the way apart', () => {
  for (let i = 0; i < m.PICKS; i++) {
    const first = Array.from({ length: 200 }, (_, n) => n / 10).find((t) => { const k = m.riseAt(t, i); return k !== null && k > 0.385 && k < 0.9; });
    assert.ok(first <= 7, `balloon ${i}: ${first}`);
  }
  for (let t = 5; t < 60; t += 0.37) for (const [a, b] of [[0, 2], [1, 3]]) { const d = Math.abs(m.riseAt(t, a) - m.riseAt(t, b)); assert.ok(Math.min(d, 1 - d) > 0.49, `${t}`); }
});

test('one fruit at a time flies in each column, every one of them comes, and it lingers at the top', () => {
  const seen = new Set();
  for (let t = 0; t < 40; t += 0.05) {
    for (const col of [[0, 2], [1, 3]]) assert.ok(col.filter((i) => m.flightAt(t, i) !== null).length <= 1, `${t}`);
    if (t < 8) for (let i = 0; i < m.PICKS; i++) if (m.flightAt(t, i) !== null) seen.add(i);
  }
  assert.equal(seen.size, m.PICKS);
  assert.deepEqual([m.arcAt(0).h, m.arcAt(0.5).h, m.arcAt(1).h], [0, 1, 0]);
  assert.ok(m.arcAt(0.25).h > 0.85, 'half of the flight is near the top');
});
