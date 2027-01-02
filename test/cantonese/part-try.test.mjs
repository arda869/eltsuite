// Saying only a part of a phrase: what is listened for, what it is compared with, and that nothing is said about the rest.
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { say } from './voice.mjs';

const made = await build({ stdin: { contents: "export * from './src/cantonese/partTry'; export { melodyOf, rangeIn, drawVoice } from './src/cantonese/melody'; export { troubleOf, tonesOf } from './src/cantonese/figures';", resolveDir: new URL('../..', import.meta.url).pathname }, bundle: true, write: false, format: 'esm', platform: 'node' });
const m = await import('data:text/javascript;base64,' + Buffer.from(made.outputFiles[0].contents).toString('base64'));
const P = { id: 'a', text: '我想要杯凍檸茶，唔該', jyutping: 'ngo5 soeng2 jiu3 bui1 dung3 ning2 caa4 m4 goi1', english: 'An iced lemon tea, please' }, ALL = P.jyutping.split(' '), R = 16000;
const voiceOf = (how = {}) => { const { samples, spans } = say(P.jyutping, { middle: 205, pace: 0.25, ...how }), x = samples; return { samples: x, heard: x, rate: R, secs: x.length / R, loud: new Float32Array(Math.ceil(x.length / 160)).fill(0.5), ...m.drawVoice(x, R, ALL, spans), known: true, joined: [] }; };
const tryAt = (voice, [a, b], words, { own, ...how } = {}) => { const v = m.partVoice(voice, ALL, [a, b]), mine = say(words, { middle: 112, pace: 0.3, lead: 0.4, seed: 5, ...how }); return m.melodyOf({ voice: v.heard, mine: mine.samples, rate: R, syllables: ALL.slice(a, b + 1), voiceSpans: v.spans, mineSpans: mine.spans, own, partOf: v.partOf }); };
// The speaker's own range, as earlier recordings of whole phrases leave it.
const ownOf = (how = {}) => { const s = say(P.jyutping, { middle: 112, pace: 0.3, ...how }); return m.rangeIn(s.samples, R, ALL, s.spans); };

test('only its own characters and syllables are listened for', () => {
  const w = m.partWords(P, [3, 5]); assert.equal(w.text, '杯凍檸'); assert.equal(w.jyutping, 'bui1 dung3 ning2'); assert.equal(w.other, true); assert.equal(m.partWords(P, [6, 7]).text, '茶唔', 'a mark between them is left out');
  assert.equal(m.partWords({ ...P, text: '茶' }, [0, 1]), null, 'when the characters don’t fit, it isn’t offered');
});
test('it is compared with that piece of the voice alone, and only when its times are known', () => {
  const v = voiceOf(), piece = m.partVoice(v, ALL, [3, 5]); assert.equal(piece.spans.length, 3); assert.ok(piece.secs < v.spans[5].end - v.spans[3].start + 0.2); assert.ok(piece.spans[0].start >= 0 && piece.spans[2].end <= piece.secs + 1e-9); assert.ok(Math.abs(piece.heard.length / R - piece.secs) < 0.001); assert.ok(piece.partOf.wide > 0);
  assert.equal(m.partVoice({ ...v, known: false }, ALL, [3, 5]), null); assert.equal(m.partVoice(v, ALL, [3, 3]), null, 'one alone is too short');
  assert.deepEqual(m.partVoice({ ...v, joined: [1, 5] }, ALL, [3, 5]).joined, [2]);
});
test('a part said right is never called wrong, and one tone said wrong is never called right', () => {
  const voice = voiceOf(), own = ownOf(), parts = [[0, 1], [1, 2], [3, 5], [4, 6], [5, 6], [2, 6], [7, 8]]; let told = 0, all = 0, caught = 0, wrong = 0;
  for (const middle of [95, 112, 190]) for (const [a, b] of parts) {
    const range = middle === 112 ? own : ownOf({ middle }), good = tryAt(voice, [a, b], ALL.slice(a, b + 1).join(' '), { middle, own: range });
    good.tones.forEach((t) => { all++; if (t.verdict === 'clear') told++; assert.notEqual(t.verdict, 'like', `${middle} ${ALL.slice(a, b + 1)}: ${t.syllable} as ${t.as}`); });
    for (const [was, to] of [['1', '4'], ['2', '4'], ['3', '4'], ['4', '1']]) { const k = ALL.slice(a, b + 1).findIndex((s) => s.endsWith(was)); if (k < 0) continue; const bad = tryAt(voice, [a, b], ALL.slice(a, b + 1).map((s, i) => (i === k ? s.slice(0, -1) + to : s)).join(' '), { middle, own: range }); wrong++; assert.notEqual(bad.tones[k].verdict, 'clear', `${ALL.slice(a, b + 1)}: ${bad.tones[k].syllable} said with tone ${to}`); if (bad.tones[k].verdict === 'like') caught++; }
  }
  assert.ok(told / all > 0.6, `${told} of ${all} told`); assert.ok(caught / wrong > 0.4, `${caught} of ${wrong} caught`);
});
test('two syllables from somebody we have never heard: nothing is claimed about the tones', () => {
  const t = tryAt(voiceOf(), [0, 1], 'ngo5 soeng2').tones; assert.ok(t.every((x) => x.verdict !== 'like'), JSON.stringify(t));
});
test('the rest of the phrase stays untouched: nothing is known, heard or found there', () => {
  const melody = tryAt(voiceOf(), [3, 5], 'bui1 dung3 ning2', { own: ownOf() }), said = { at: 1, sound: { secs: 9, spans: melody.mine.spans }, melody, heard: [1, 2, 3].map(() => ({ state: 'clear' })), text: '', checking: false, problem: '' }, whole = m.placed(said, [3, 5], ALL);
  assert.deepEqual(whole.part, [3, 5]); for (const list of [whole.heard, whole.melody.tones, whole.melody.found, whole.melody.mine.spans]) assert.equal(list.length, ALL.length);
  ALL.forEach((s, i) => { const on = i >= 3 && i <= 5; assert.equal(m.about(whole, i), on); assert.equal(whole.melody.found[i], on && melody.found[i - 3]); assert.equal(!!whole.heard[i], on); assert.equal(whole.melody.tones[i].syllable, s); if (!on) { assert.equal(whole.melody.tones[i].verdict, 'unsure'); assert.equal(whole.melody.mine.spans[i].start, whole.melody.mine.spans[i].end); } });
  assert.equal(whole.sound.spans.length, ALL.length, 'and can be cut out of the recording there'); assert.equal(whole.melody.mine.spans[3], melody.mine.spans[0]); assert.ok(m.about(said, 0), 'a try at the whole phrase is about all of it'); assert.equal(m.placed({ ...said, heard: null }, [3, 5], ALL).heard, null);
});
test('a try at a part is no trouble with the phrase, and counts for no tone', () => {
  const e = { at: 1, phrase: 'a', did: 'said-part', result: 'some parts unclear', jyutping: 'bui1 dung3', hard: [{ i: 0, syllable: 'bui1', what: 'tone', tone: 1, sign: 'low' }], unsure: [], seconds: 3 };
  assert.deepEqual(m.troubleOf([e]), []); assert.ok([...m.tonesOf([e]).values()].every((t) => !t.told));
});
