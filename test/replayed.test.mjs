// The sentences a class played again most: what counts as going back, and the totals as sentences.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const out = await build({ entryPoints: ['src/lib/replayed.ts'], bundle: true, write: false, format: 'esm' });
const { Replays, replayedMost } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const listen = (from = 0) => { const r = new Replays(() => 5, () => from), got = { played: 0, cells: [] }; return { got, r, run: (a, b) => { for (let t = a; t <= b + 1e-9; t += 0.25) { const x = r.hear(t); got.played += x.played ? 1 : 0; got.cells.push(...x.cells); } return got; } }; };
test('played once is nothing again, and is counted as played once', () => { const l = listen(); l.run(0, 40); assert.deepEqual(l.got, { played: 1, cells: [] }); });
test('going back counts what is heard a second time, up to where they had got to', () => { const l = listen(); l.run(0, 12); l.run(7, 30); assert.deepEqual(l.got.cells, [3, 4, 5].filter((k) => (k + 0.5) * 2 > 7)); assert.equal(l.got.played, 1); });
test('a small step, moving on, and the whole recording once more aren’t going back', () => { const l = listen(); l.run(0, 10); l.run(9.5, 14); l.run(30, 50); l.run(0, 40); assert.deepEqual(l.got.cells, []); });
test('back to the start after a few seconds is going back', () => { const l = listen(); l.run(0, 6); l.run(0, 8); assert.deepEqual(l.got.cells, [0, 1, 2]); });
test('what the teacher moved isn’t the learner’s', () => { const l = listen(); l.run(0, 12); l.r.skip(); l.run(4, 20); assert.deepEqual(l.got.cells, []); });
const said = [{ i: 0, text: 'One.', a: 0, b: 4 }, { i: 1, text: 'Two.', a: 4, b: 8 }, { i: 2, text: 'Three.', a: 8, b: 8.6 }, { i: 3, text: 'Four.', a: 9, b: 14 }];
test('the totals as sentences, most first, three at most, never more than played', () => {
  assert.deepEqual(replayedMost(said, { 2: 9, 3: 5, 0: 1, 4: 20, 5: 2 }, 12).map((x) => [x.text, x.n]), [['Three.', 12], ['Four.', 12], ['Two.', 9]]);
  assert.deepEqual(replayedMost(said, {}, 12), []);
});
test('fewer than three learners: nothing, as a total would say who it was', () => { assert.deepEqual(replayedMost(said, { 2: 2 }, 2), []); assert.equal(replayedMost(said, { 2: 1 }, 3).length, 1); });
test('no script: parts of six seconds', () => assert.deepEqual(replayedMost([], { 4: 3, 5: 1 }, 5), [{ a: 6, b: 12, text: '', n: 3 }]));
