// When each sentence is said: the one place that “Say that again” and the script use.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const out = await build({ entryPoints: ['src/lib/sentenceTimes.ts'], bundle: true, write: false, format: 'esm' });
const { againFrom, saidAt, saidLines, sentencesOf, wordsOf } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const lines = [{ t: 1, e: 3, who: 'A', text: 'Hello there.' }, { t: 2, e: 2.4, who: 'B', text: 'Mm.' }, { t: 3.5, e: 13.5, who: 'B', text: 'We came by the sea road. It was long. Then we stopped for tea.' }, { t: null, text: 'No time.' }];
test('a listener’s word inside a line isn’t a line of its own', () => { const s = saidLines(lines, 20); assert.equal(s.length, 3); assert.equal(s[saidAt(s, 2.2)].i, 0); assert.equal(saidAt(s, 0.5), -1); });
test('a long line is several sentences, each a little early', () => { const s = sentencesOf(lines, 20); assert.deepEqual(s.map((x) => x.text), ['Hello there.', 'We came by the sea road.', 'It was long.', 'Then we stopped for tea.']); assert.equal(s[1].a, 3.5); assert.ok(s[2].guess && s[2].a > 6 && s[2].a < 8); assert.ok(s.every((x, i) => !i || x.a > s[i - 1].a)); });
test('Say that again: this sentence, or the one before it when this one has only just begun', () => { const s = sentencesOf(lines, 20); assert.equal(againFrom(s, 0.2), null); assert.equal(againFrom(s, 2.5), 1); assert.equal(againFrom(s, 3.9), 1); assert.equal(againFrom(s, 5.5), 3.5); });
test('no times, no sentences', () => assert.equal(againFrom(sentencesOf([{ t: null, text: 'Hello.' }], 9), 5), null));
test('a word plays from about where it is said, in its own sentence, and a long pause after a line changes nothing', () => {
  const w = wordsOf(lines, 20), s = sentencesOf(lines, 20), tea = w[2]; assert.equal(w.length, 4); assert.deepEqual(w[0].map((x) => x.t !== null && x.t >= 1 && x.t < 3), [true, true]); assert.equal(w[0][0].t, 1); assert.deepEqual(w[3], [{ text: 'No', t: null }, { text: 'time.', t: null }]);
  assert.equal(tea.map((x) => x.text).join(' '), lines[2].text); assert.equal(tea[6].text, 'It'); assert.equal(tea[6].t, Math.round(s[2].a * 100) / 100); assert.ok(tea.every((x, i) => !i || x.t >= tea[i - 1].t));
  const pause = wordsOf([{ t: 0, text: 'One two three.' }, { t: 60, text: 'Four.' }], 70); assert.ok(pause[0][2].t < 2, String(pause[0][2].t));
});
