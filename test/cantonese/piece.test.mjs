// A part of a phrase: what a press chooses, and how the syllables are cut out of a sound.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { build } from 'esbuild';
import { say } from './voice.mjs';

const made = await build({ stdin: { contents: "export * from './src/cantonese/piece';", resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node' });
const file = new URL(`./.piece-${process.pid}.mjs`, import.meta.url); fs.writeFileSync(file, made.outputFiles[0].contents);
const m = await import(file.href).finally(() => fs.rmSync(file, { force: true }));
const PHRASE = 'ngo5 soeng2 jiu3 bui1 dung3 ning2 caa4', soundOf = how => { const { samples, spans } = say(PHRASE, { middle: 200, ...how }); return { heard: samples, spans, secs: samples.length / 16000 }; };
const loud = (x, a, b) => { let s = 0; for (let i = Math.round(a); i < b; i++) s += x[i] ** 2; return Math.sqrt(s / (b - a)); };

test('a press chooses one, a second press everything between, and a press inside lets go', () => {
  assert.deepEqual(m.pressed(null, 3), [3, 3]); assert.equal(m.pressed([3, 3], 3), null); assert.deepEqual(m.pressed([3, 3], 5), [3, 5]); assert.deepEqual(m.pressed([3, 3], 1), [1, 3]);
  assert.equal(m.pressed([2, 4], 3), null); assert.deepEqual(m.pressed([2, 4], 6), [6, 6], 'beside several it starts again'); assert.deepEqual(m.partOf(5, 2), [2, 5]);
});
test('a part that would begin or end inside a word heard as one takes the whole word', () => {
  assert.deepEqual(m.widened([2, 2], []), [2, 2]); assert.deepEqual(m.widened([2, 2], [2]), [1, 2]); assert.deepEqual(m.widened([1, 1], [2]), [1, 2]); assert.deepEqual(m.widened([1, 1], [2, 3]), [1, 3]); assert.deepEqual(m.widened([2, 3], [5]), [2, 3]);
});
test('every part is where it was said: nothing of the next syllable, and hardly anything lost', () => {
  for (const how of [{}, { pace: 0.3 }, { gaps: { 2: 0.2 } }]) {
    const s = soundOf(how), n = s.spans.length;
    for (let a = 0; a < n; a++) for (let b = a; b < n; b++) {
      const { from, to } = m.pieceIn(s, [a, b]), on = s.spans[a].start, off = s.spans[b].end;
      assert.ok(from >= (a ? s.spans[a - 1].end - 0.021 : 0), `${a}-${b} begins in the one before: ${from} ${on}`); assert.ok(from <= on + 0.026); assert.ok(to <= (b < n - 1 ? s.spans[b + 1].start : s.secs) + 1e-6, `${a}-${b} runs into the next`); assert.ok(to >= off - 0.041, `${a}-${b} ends early: ${to} ${off}`);
    }
  }
  const s = soundOf({ gaps: { 2: 0.3 } }), p = m.pieceIn(s, [2, 2]); assert.ok(p.to < s.spans[2].end + 0.11, 'a silence is not a part of it');
});
test('no click at either end: it comes in and goes out from nothing, and the middle is untouched', () => {
  const { samples, rate, spans } = say(PHRASE, { rate: 24000, middle: 200 }), s = { heard: say(PHRASE, { middle: 200 }).samples, spans, secs: samples.length / rate };
  for (let i = 0; i < spans.length; i++) {
    const { from, to } = m.pieceIn(s, [i, i]), x = m.cutOut(samples, rate, from, to), step = Math.max(...x.slice(1).map((v, k) => Math.abs(v - x[k])));
    assert.ok(Math.abs(x[0]) < 1e-6 && Math.abs(x.at(-1)) < 1e-6); assert.ok(loud(x, 0, 48) < 0.06 && loud(x, x.length - 48, x.length) < 0.06); const k = x.length >> 1; assert.equal(x[k], samples[Math.round(from * rate) + k]); assert.ok(step < 0.6);
  }
  assert.ok(m.ends(new Float32Array(3).fill(1), 24000).every(Number.isFinite), 'a scrap is no trouble'); const before = samples[Math.round(spans[1].start * rate) + 50]; m.cutOut(samples, rate, spans[1].start, spans[1].end); assert.equal(samples[Math.round(spans[1].start * rate) + 50], before, 'the sound itself stays whole');
});
