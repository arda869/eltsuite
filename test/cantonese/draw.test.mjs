// What is drawn of a melody: a piece for each syllable, and the live line in a time of its own that never changes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const made = await build({ stdin: { contents: "export * from './src/cantonese/draw';", resolveDir: new URL('../..', import.meta.url).pathname, loader: 'ts' }, bundle: true, write: false, format: 'esm' });
const m = await import('data:text/javascript;base64,' + Buffer.from(made.outputFiles[0].contents).toString('base64'));
// Two syllables that run together: a high one, a slide, a low one.
const curve = Array.from({ length: 40 }, (_, f) => (f < 19 ? 4 : f < 22 ? 4 - (f - 18) * 2 : -4)), cols = [{ left: 0, width: 60, from: 0, to: 0.2 }, { left: 60, width: 60, from: 0.2, to: 0.4 }];

test('the line stops at each syllable’s end, with a little room, and the slide to the next one isn’t drawn', () => {
  const all = m.strokes({ curve }, cols, 0, 100, { pad: 9 });
  assert.equal(all.length, 2);
  const [a, b] = all.map((s) => s.map(([x]) => x));
  assert.ok(Math.max(...a) <= 51 && Math.min(...b) >= 69, `${Math.max(...a)} ${Math.min(...b)}`);
  for (const s of all) { const y = s.map(([, v]) => v); assert.ok(Math.max(...y) - Math.min(...y) < 8, 'no hook at the join'); }
});

test('a syllable with a gap in it is two pieces, and the head of the sound is on the line', () => {
  const broken = curve.map((v, f) => (f > 5 && f < 12 ? null : v));
  assert.equal(m.strokes({ curve: broken }, cols, 0, 100, { pad: 9 }).length, 3);
  assert.equal(m.inside(cols, 0.1, 9), 30);
  assert.equal(m.inside(cols, 0.2, 9), 69);
});

test('the live line keeps one time scale: what was drawn stays where it is, and moves on only at the end', () => {
  const where = (t, gone) => m.liveAt(t, gone, 2);
  assert.equal(where(0.5, 1), where(0.5, 2));
  assert.equal(where(0.5, 1), where(0.5, 3));
  const late = 2 / m.PACE + 1;
  assert.ok(Math.abs(where(late, late) - 2) < 1e-9, 'the newest is at the end');
  assert.ok(Math.abs((where(late, late) - where(late - 0.5, late)) - (where(1, 1) - where(0.5, 1))) < 1e-9, 'the same scale');
});
