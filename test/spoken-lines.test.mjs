// Which of a computer player's lines have the recordings a teacher made before, and which the AI voice says, each player
// in a voice of its own (src/lib/spokenLines.ts). Run with: node --test test/spoken-lines.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
const bundle = await build({ stdin: { contents: "export * from './src/lib/spokenLines.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'neutral' });
const { unrecorded, lineOf } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));

test('Recordings a game already has stay, and the AI voice says the rest', () => {
  const lines = [{ say: 'Yes.', voice: 0, audioId: 'a' }, { say: 'Yes.', voice: 1, audioId: 'b' }, { say: 'Old.', voice: 0, audioId: 'c' }];
  assert.deepEqual(unrecorded(lines, ['Yes.', 'No.'], 2).map(x => `${x.say}${x.voice}`), ['No.0', 'No.1']);
  assert.deepEqual(unrecorded(undefined, ['Yes.', ' Yes. '], 2), [{ say: 'Yes.', voice: 0 }, { say: 'Yes.', voice: 1 }]);
  assert.equal(lineOf(lines, 'Yes.', 1).audioId, 'b');
});
