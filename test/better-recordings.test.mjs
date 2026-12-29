// Tidy up, one sentence recorded again, and the names of new recordings: the sums behind them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const outfile = join(await mkdtemp(join(tmpdir(), 'better-recordings-')), 'm.mjs');
await build({ stdin: { contents: ['tidy', 'mix'].map((f) => `export * from './src/lib/${f}';`).join('\n') + "\nexport { voiceSpans } from './src/lib/listening';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent', plugins: [{ name: 'no-firebase', setup(b) { b.onResolve({ filter: /firebase/ }, (a) => ({ path: a.path, namespace: 'none' })); b.onLoad({ filter: /.*/, namespace: 'none' }, () => ({ contents: 'module.exports = new Proxy({}, { get: () => () => undefined })', loader: 'js' })); } }] });
const M = await import(pathToFileURL(outfile));

let n = 0;
const id = () => 'n' + n++;
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what ?? 'near'}: ${a} is not ${b} (within ${by})`);
const clip = (id, at, len, more = {}) => ({ id, src: 'x', a: 0, b: len, at, gain: 1, fx: '', fadeIn: 0, fadeOut: 0, ...more });
const track = (id, clips, more = {}) => ({ id, name: id, kind: 'voice', clips, gain: 1, mute: false, solo: false, noise: 0, echo: 0, ...more });
const line = (id, tr, a, b, text = id) => ({ id, text, track: tr, a, b });
const project = (tracks, lines = [], markers) => ({ tracks, lines, gain: 1, loud: false, ...(markers ? { markers: markers.map((t, i) => ({ id: 'k' + i, t, name: `Marker ${i + 1}` })) } : {}) });
const said = (spans) => (c) => spans.map(([a, b]) => [c.at + a - c.a, c.at + b - c.a]).filter(([a]) => a >= c.at - 1e-9 && a < M.clipEnd(c));

// ------------------------------------------------------------ Tidy up
test('the silence at both ends goes, with a little left around the words, and every voice is evened out', () => {
  const p = project([track('v', [clip('c', 0, 15)])], [line('l1', 'v', 0, 5), line('l2', 'v', 9, 15)], [0.5, 7, 14.8]), plan = M.tidyPlan(p, said([[2, 5], [9, 12]]));
  near(plan.start, 1.75, 1e-9); near(plan.end, 2.65, 1e-9); assert.deepEqual(plan.even, ['v']);
  const q = M.tidyUp(p, plan, id), [c] = q.tracks[0].clips;
  near(M.projectLen(q), 10.6, 1e-6); near(c.a, 1.75, 1e-6); near(c.b, 12.35, 1e-6); assert.equal(c.at, 0); assert.equal(c.src, 'x', 'the raw sound is still the one played');
  assert.equal(q.tracks[0].even, true); assert.equal(p.tracks[0].even, undefined, 'the project it came from is untouched, so Undo brings it back');
  assert.deepEqual(q.lines.map((l) => [l.a, +l.b.toFixed(2)]), [[0, 3.25], [7.25, 10.6]]); assert.deepEqual(q.markers.map((m) => +m.t.toFixed(2)), [0, 5.25, 10.6], 'a pause point at the very end stays');
  assert.equal(M.tidied(plan), 'Cut 4 seconds of silence. The volume is even now.'); assert.equal(M.toTidy(plan), 'Tidy up cuts 4 seconds of silence and makes the volume even.');
  assert.ok(M.nothingToTidy(M.tidyPlan(q, said([[2, 5], [9, 12]]))), 'a second time there is nothing to do');
});
test('a click of the mouse at either end is not a word', () => {
  const plan = M.tidyPlan(project([track('v', [clip('c', 0, 10)])]), said([[0.02, 0.05], [2, 7], [9.9, 9.96]])); near(plan.start, 1.75, 1e-9); near(plan.end, 2.65, 1e-9);
});
test('music, effects and silences the teacher added are not cut, and words are never lost with the silence', () => {
  const music = project([track('v', [clip('c', 0, 10)]), track('m', [clip('d', 0, 12)], { music: true })]); let plan = M.tidyPlan(music, said([[3, 6]])); assert.deepEqual([plan.start, plan.end, plan.even], [0, 0, ['v']]);
  const gap = project([track('v', [clip('c', 0, 6), clip('s', 6, 4, { src: 'silence', caption: 'Repeat' })])]); plan = M.tidyPlan(gap, said([[3, 6]])); near(plan.start, 2.75, 1e-9); assert.equal(plan.end, 0);
  const p = project([track('v', [clip('c', 0, 10)])], [line('early', 'v', 0, 0.4), line('late', 'v', 9.5, 10)]), q = M.tidyUp(p, M.tidyPlan(p, said([[3, 6]])), id);
  assert.deepEqual(q.lines.map((l) => l.id), ['early', 'late']); assert.ok(q.lines.every((l) => l.b - l.a > 0.29 && l.a >= 0 && l.b <= M.projectLen(q) + 1e-9));
});
test('it says only what it did', () => {
  assert.equal(M.tidied({ start: 1, end: 0, even: [] }), 'Cut 1 second of silence.'); assert.equal(M.tidied({ start: 0, end: 0.4, even: [] }), 'Cut less than a second of silence.'); assert.equal(M.tidied({ start: 0, end: 0, even: ['v'] }), 'The volume is even now.');
  assert.equal(M.tidied({ start: 60, end: 5, even: [] }), 'Cut 1 minute 5 seconds of silence.'); assert.equal(M.toTidy({ start: 0, end: 0, even: [] }), 'The recording has no silence at the ends, and the volume is even.');
  assert.deepEqual(M.tidyPlan(project([track('v', [clip('c', 0, 3)])]), () => []), { start: 0, end: 0, even: ['v'] }, 'a recording with no voice in it is left whole');
});
