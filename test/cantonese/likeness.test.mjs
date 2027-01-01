// The two recordings beside each other, with made-up voices. This shows that the comparison does what it says, not how often
// it is right with real ones.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { syllablesOf } from '../../functions/cantonese/jyutping.js';
import { say } from './voice.mjs';

const made = await build({ stdin: { contents: "export * from './src/cantonese/likeness';", resolveDir: new URL('../..', import.meta.url).pathname, loader: 'ts' }, bundle: true, write: false, format: 'esm' });
const { likenessOf } = await import('data:text/javascript;base64,' + Buffer.from(made.outputFiles[0].contents).toString('base64'));
const WAYS = [{ middle: 95 }, { middle: 120, pace: 0.3 }, { middle: 190, throat: 1.1, pace: 0.2 }];
const like = (want, said, how) => { const v = say(want, { middle: 200, throat: 1.12 }), m = say(said, { seed: 11, ...how }); return likenessOf({ voice: v.samples, mine: m.samples, rate: 16000, syllables: syllablesOf(want), voiceSpans: v.spans, mineSpans: m.spans }); };

test('a phrase said right is never marked, by speakers of other heights and paces', () => {
  for (const how of WAYS) for (const p of ['ngo5 soeng2 sik6 faan6', 'nei5 hou2 maa3', 'gam1 jat6 tin1 hei3 hou2 jit6', 'cing2 man6 sai2 sau2 gaan1 hai2 bin1 dou6']) assert.deepEqual(like(p, p, how), syllablesOf(p).map(() => ''), `${p} ${JSON.stringify(how)}`);
});
test('another vowel of the same phrase is seen, in its place', () => {
  for (const how of WAYS) { const got = like('nei5 hou2 maa3 siu2', 'nei5 hou2 mi3 siu2', how); assert.equal(got[2], 'vowel', JSON.stringify(got)); assert.equal(got[1], ''); }
});
test('a stop that runs on is seen', () => {
  const want = 'ngo5 soeng2 sik6 faan6', v = say(want, { middle: 200 }), m = say('ngo5 soeng2 si6 faan6', { middle: 110 });
  const spans = m.spans.map((s, i) => (i === 2 ? { start: s.start - 0.06, end: s.end + 0.06 } : i === 1 ? { ...s, end: s.end - 0.06 } : i === 3 ? { ...s, start: s.start + 0.06 } : s));
  assert.equal(likenessOf({ voice: v.samples, mine: m.samples, rate: 16000, syllables: syllablesOf(want), voiceSpans: v.spans, mineSpans: spans })[2], 'end');
});
test('too short to compare, or not lined up: no answer', () => { assert.deepEqual(like('m4 goi1', 'm4 goi1', {}), [undefined, undefined]); });
