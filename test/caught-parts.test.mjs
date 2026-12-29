// “I didn’t catch that”: which words a press is about, and what most learners didn’t catch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const out = await build({ entryPoints: ['src/lib/caughtParts.ts'], bundle: true, write: false, format: 'esm' });
const { missedParts, partAt, recordingsIn, withCaught } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const said = ['One.', 'Two.', 'Three.', 'Four.', 'Five.'].map((text, i) => ({ text, i, a: i * 4, b: i * 4 + 4 })), who = (list) => list.map((p) => [p.text, p.who.length]);

test('one press is the sentence being said and the one before it', () => {
  assert.deepEqual(partAt(said, 9), { a: 4, b: 12, text: 'Two. Three.' });
  assert.deepEqual(partAt(said, 1), { a: 0, b: 4, text: 'One.' });
  assert.deepEqual(partAt(said, 30, 18), { a: 12, b: 18, text: 'Four. Five.' });
});
test('without times in the script it is the last eight seconds', () => {
  assert.deepEqual(partAt([], 20), { a: 12, b: 20, text: '' });
  assert.deepEqual(partAt([], 3), { a: 0, b: 3, text: '' });
});
test('the hardest part is first, and a learner counts once', () => {
  assert.deepEqual(who(missedParts(said, [{ who: 'a', t: 9 }, { who: 'a', t: 10 }, { who: 'b', t: 13 }, { who: 'c', t: 9 }])), [['Three.', 3]]);
  assert.deepEqual(who(missedParts(said, [{ who: 'a', t: 9 }, { who: 'b', t: 9.5 }, { who: 'c', t: 18 }])), [['Two. Three.', 2], ['Four. Five.', 1]]);
  assert.deepEqual(missedParts(said, []), []);
});
test('without a script the part is where the presses meet', () => {
  const [p] = missedParts([], [{ who: 'a', t: 20 }, { who: 'b', t: 21 }], 40);
  assert.deepEqual([p.who.length, p.a, p.b], [2, 12, 21]);
  assert.equal(missedParts([], [{ who: 'a', t: NaN }]).length, 0);
});
test('the switch is a setting of each recording, never of a video', () => {
  const media = (id, kind) => ({ type: 'media', attrs: { media: id, kind } }), doc = { type: 'doc', content: [media('a', 'audio'), { type: 'paragraph', content: [{ type: 'inlineMedia', attrs: { media: 'b', kind: 'audio' } }] }, media('c', 'video'), media('', 'audio')] };
  assert.deepEqual(recordingsIn(withCaught(doc, true)).map((x) => [x.media, x.caught]), [['a', true], ['b', true]]);
  assert.equal(withCaught(doc, true).content[2].attrs.caught, undefined);
});
