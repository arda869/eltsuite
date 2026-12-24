// One take of several sentences, cut at the silences (src/lib/splitLines.ts), and which sentences still need a
// recording (src/lib/spokenLines.ts). Run with: node --test test/split-lines.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
const bundle = await build({ stdin: { contents: "export * from './src/lib/splitLines.ts'; export * from './src/lib/spokenLines.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node' });
const { splitLines, trimSound, unrecorded, keepLines, lineOf } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const RATE = 24000;
/** A take: each part is [seconds of sound] or a negative number of seconds of silence. */
const take = parts => { const out = []; for (const s of parts) for (let i = 0; i < Math.abs(s) * RATE; i++) out.push(s > 0 ? 0.4 * Math.sin(i / 9) : 0.0003 * Math.sin(i / 5)); return Float32Array.from(out); };
const secs = x => x.length / RATE;

test('A clear take is cut into its sentences, however long the pauses inside one', () => {
  const texts = ['Do you have Omar’s bike?', 'Yes, here you are.', 'No, sorry.'];
  const parts = splitLines(take([-0.3, 1.2, -1, 0.4, -0.2, 0.5, -1.1, 0.6, -0.4]), RATE, texts);
  assert.equal(parts.length, 3);
  for (const [n, want] of [[0, 1.2], [1, 1.1], [2, 0.6]]) assert.ok(Math.abs(secs(parts[n]) - want) < 0.35, `sentence ${n + 1} is ${secs(parts[n])} s`);
});
test('A take that isn’t clear is refused, so its sentences are recorded one at a time', () => {
  const two = ['Do you have Omar’s bike?', 'Do you have Omar’s hat?'];
  assert.equal(splitLines(take([1.2, -0.1, 1.2]), RATE, two), null, 'no silence between them');
  assert.equal(splitLines(take([1.2, -0.5, 1, -0.5, 1]), RATE, two), null, 'more pauses than sentences');
  assert.equal(splitLines(take([3, -1, 0.1]), RATE, two), null, 'one part far too short for its words');
  assert.equal(splitLines(take([-2]), RATE, two), null, 'silence');
  assert.equal(trimSound(take([-1]), RATE).length, 0);
});
test('Only new words are recorded: the others keep their recordings', () => {
  const lines = [{ say: 'Yes.', voice: 0, audioId: 'a' }, { say: 'Yes.', voice: 1, audioId: 'b' }, { say: 'Old.', voice: 0, audioId: 'c' }];
  assert.deepEqual(unrecorded(lines, ['Yes.', 'No.'], 2).map(x => `${x.say}${x.voice}`), ['No.0', 'No.1']);
  assert.deepEqual(keepLines(lines, ['Yes.'], 1).map(x => x.audioId), ['a']);
  assert.equal(lineOf(lines, 'Yes.', 1).audioId, 'b');
});
