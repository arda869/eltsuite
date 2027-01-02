// The melody: does it hear the right tone, a wrong one, and say so when it can't tell? With made-up voices we know exactly.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { syllablesOf } from '../../functions/cantonese/jyutping.js';
import { say } from './voice.mjs';

const made = await build({ stdin: { contents: "export * from './src/cantonese/melody'; export * from './src/cantonese/pitch';", resolveDir: new URL('../..', import.meta.url).pathname, loader: 'ts' }, bundle: true, write: false, format: 'esm' });
const { melodyOf, pitchOf, splitUp, HOP } = await import('data:text/javascript;base64,' + Buffer.from(made.outputFiles[0].contents).toString('base64'));

const VOICE = { middle: 200, throat: 1.12 };
const PHRASES = ['m4 goi1 nei5', 'ngo5 soeng2 jiu3 jat1 bui1 dung3 ning4 mung1 caa4', 'nei5 hou2 maa3', 'cing2 man6 sai2 sau2 gaan1 hai2 bin1 dou6', 'gam1 jat6 tin1 hei3 hou2 jit6', 'sik1 siu2 siu2'];
const try1 = (jyutping, how = {}, more = {}) => { const v = say(jyutping, VOICE), m = say(jyutping, { middle: 110, pace: 0.3, seed: 11, ...how }); return melodyOf({ voice: v.samples, mine: m.samples, rate: 16000, syllables: syllablesOf(jyutping), voiceSpans: v.spans, ...more }); };

test('the pitch of a steady voice is right for low and high speakers, and never an octave out', () => {
  for (const middle of [85, 120, 200, 290]) {
    const s = say('maa3 maa3 maa3', { middle, sink: 0 }), t = pitchOf(s.samples, 16000), all = [...t.hz].filter(Boolean);
    assert.ok(all.length > 50);
    const out = all.filter(hz => Math.abs(12 * Math.log2(hz / (middle * 2 ** (0.75 / 12)))) > 2).length / all.length;
    assert.ok(out < 0.05, `${middle} Hz: ${out}`);
  }
});

test('a low voice that rises through an open “aa” is followed all the way', () => {
  for (const middle of [95, 112, 200]) for (const word of ['maa2', 'caa2']) {
    const s = say(`jiu3 ${word}`, { middle, pace: 0.29 }), t = pitchOf(s.samples, 16000), { start, end } = s.spans[1], part = [...t.hz].slice(Math.round((start + 0.1) / HOP), Math.round((end - 0.05) / HOP));
    assert.ok(part.every((hz) => hz > middle * 0.8 && hz < middle * 1.35), `${word} at ${middle} Hz: ${part.map(Math.round)}`);
  }
});

test('every tone said right is never called another one, by speakers of every height and range', () => {
  let clear = 0, all = 0;
  for (const how of [{ middle: 90 }, { middle: 120, wide: 0.7 }, { middle: 190, wide: 1.3, throat: 1.15 }, { middle: 260, throat: 1.25, pace: 0.22 }]) for (const p of PHRASES) {
    const { tones } = try1(p, how);
    for (const t of tones) { assert.notEqual(t.verdict, 'like', `${JSON.stringify(how)} ${p}: ${t.syllable} as ${t.as}`); all++; if (t.verdict === 'clear') clear++; }
  }
  assert.ok(clear / all > 0.85, `${clear} of ${all}`);
});

test('a wrong tone inside a phrase is heard as that tone, or, now and then, not judged: never as right, and never as a third tone', () => {
  const wrong = [['ngo5 soeng2 jiu3 jat1 bui1 dung3 ning4 mung1 caa4', 4, 4, 'low'], ['ngo5 soeng2 jiu3 jat1 bui1 dung3 ning4 mung1 caa4', 8, 1, 'high'], ['cing2 man6 sai2 sau2 gaan1 hai2 bin1 dou6', 7, 1, 'high'], ['cing2 man6 sai2 sau2 gaan1 hai2 bin1 dou6', 4, 4, 'low'], ['gam1 jat6 tin1 hei3 hou2 jit6', 2, 2, 'low'], ['gam1 jat6 tin1 hei3 hou2 jit6', 4, 1, 'rise']];
  let found = 0, all = 0;
  for (const middle of [95, 130, 220]) for (const [p, at, as, sign] of wrong) {
    const tones = []; tones[at] = as;
    const got = try1(p, { middle, tones }).tones;
    all++;
    assert.notEqual(got[at].verdict, 'clear', `${middle} ${p} ${at}`);
    if (got[at].verdict === 'like') { found++; if (got[at].as) assert.equal(got[at].as, as, `${middle} ${p} ${at}`); assert.equal(got[at].sign, sign, `${middle} ${p} ${at}`); }
    got.forEach((t, i) => { if (i !== at) assert.notEqual(t.verdict, 'like', `${p}: ${t.syllable} wasn't the wrong one`); });
  }
  assert.ok(found / all >= 0.85, `${found} of ${all}`);
});

test('in a short phrase, one wrong tone does not make the right ones look wrong', () => {
  for (const middle of [100, 180]) for (const [p, at, as] of [['deoi3 m4 zyu6', 1, 1], ['deoi3 m4 zyu6', 0, 1], ['mou5 man6 tai4', 2, 1], ['zou2 san4', 1, 1], ['ngo5 teng1 m4 ming4', 1, 4], ['hou2 hou2 sik6', 2, 1]]) {
    const tones = []; tones[at] = as;
    try1(p, { middle, tones }).tones.forEach((t, i) => { if (i !== at) assert.notEqual(t.verdict, 'like', `${middle} ${p}, ${at} said as ${as}: ${t.syllable} wasn't the wrong one`); else assert.notEqual(t.as, t.tone); });
  }
});

test('what is said about a tone agrees with the picture: a syllable whose line lies on the voice’s is never faulted or left unsure', () => {
  const middleOf = (d, s) => { const v = d.curve.slice(Math.round(s.start / HOP), Math.round(s.end / HOP)).filter(x => x !== null).sort((a, b) => a - b); return v[v.length >> 1]; };
  for (const middle of [95, 130, 180]) for (const [p, at, as] of [['m4 sai2 haak3 hei3', 1, 4], ['m4 sai2 haak3 hei3', 1, 1], ['ngo5 teng1 m4 ming4', 1, 4], ['ngo5 teng1 m4 ming4', 1, 5], ['ngo5 teng1 m4 ming4', 1, 6]]) {
    const tones = []; tones[at] = as;
    const { tones: got, voice, mine } = try1(p, { middle, tones });
    got.forEach((t, i) => {
      if (i === at) assert.notEqual(t.verdict, 'clear', `${middle} ${p}: ${t.syllable} said as ${as}`);
      else if (Math.abs(middleOf(mine, t) - middleOf(voice, voice.spans[i])) < 1) assert.equal(t.verdict, 'clear', `${middle} ${p}, ${at} said as ${as}: ${t.syllable} lies on the line`);
    });
  }
});

test('two wrong tones in a phrase don’t stretch the picture of the right ones', () => {
  let clear = 0, all = 0;
  for (const middle of [112, 150, 220]) {
    const r = try1('ngo5 soeng2 jiu3 bui1 dung3 ning2 caa4', { middle, tones: [undefined, undefined, undefined, 3, undefined, undefined, 2], noise: 0.004, gaps: { 3: 0.22 } });
    assert.ok(r.range.wide > 0.7 && r.range.wide < 1.3, `${middle}: ${r.range.wide}`);
    [0, 1, 2, 4, 5].forEach((i) => { all++; if (r.tones[i].verdict === 'clear') clear++; assert.notEqual(r.tones[i].verdict, 'like'); });
    assert.notEqual(r.tones[3].verdict, 'clear'); assert.notEqual(r.tones[6].verdict, 'clear');
  }
  assert.ok(clear >= all - 1, `${clear} of ${all}`);
});

test('where the voice goes up to the top, so does its line', () => {
  const r = try1('hou2 hou2 jiu3 bui1 caa4'), top = (i) => Math.max(...r.voice.curve.slice(Math.round(r.voice.spans[i].start / HOP), Math.round(r.voice.spans[i].end / HOP)).filter((x) => x !== null));
  assert.ok(top(0) > top(3) - 1.5 && top(1) > top(3) - 1.5, `${top(0)}, ${top(1)}, ${top(3)}`);
});

test('a tone that started too high says so, and how far off each one was', () => {
  const bad = (p, at, as) => { const tones = []; tones[at] = as; return try1(p, { tones }).tones[at]; };
  assert.equal(bad('mou5 man6 tai4', 0, 1).begin, 'high');
  assert.equal(bad('gam1 jat6 tin1 hei3 hou2 jit6', 4, 1).begin, 'high');
  assert.equal(bad('gam1 jat6 tin1 hei3 hou2 jit6', 4, 6).begin, undefined);
  const far = bad('gam1 jat6 tin1 hei3 hou2 jit6', 2, 4), near = bad('gam1 jat6 tin1 hei3 hou2 jit6', 2, 3);
  assert.ok(far.by > near.by, `${far.by} ${near.by}`);
});

test('a noisy room makes it say less, not wrong things', () => {
  for (const noise of [0.01, 0.04, 0.12]) for (const p of PHRASES) for (const t of try1(p, { noise }).tones) assert.notEqual(t.verdict, 'like', `${noise} ${p}: ${t.syllable} as ${t.as}`);
});

test('a creaky tone 4 is a low tone, not a mistake', () => {
  let clear = 0, fours = 0;
  for (const p of ['m4 goi1 nei5', 'ngo5 soeng2 jiu3 jat1 bui1 dung3 ning4 mung1 caa4', 'tung4 ngo5 heoi3 caa4 lau4']) for (const t of try1(p, { creak: true }).tones) { assert.notEqual(t.verdict, 'like', `${p} ${t.syllable} as ${t.as}`); if (t.tone === 4) { fours++; if (t.verdict === 'clear') clear++; } }
  assert.ok(clear >= fours / 2, `${clear} of ${fours}`);
});

test('a phrase of one syllable, or silence, claims nothing it cannot know', () => {
  assert.equal(try1('hou2', { tones: [3] }).tones[0].verdict, 'unsure');
  const v = say('m4 goi1', VOICE), quiet = melodyOf({ voice: v.samples, mine: new Float32Array(16000), rate: 16000, syllables: ['m4', 'goi1'], voiceSpans: v.spans });
  assert.ok(quiet.tones.every(t => t.verdict === 'unsure') && quiet.mine.curve.every(x => x === null));
});

test('a stop the voice does not have is found, and only there; running syllables together is fine', () => {
  const p = 'gam1 jat6 tin1 hei3 hou2 jit6';
  assert.deepEqual(try1(p, { gaps: { 2: 0.45 } }).stops, [2]);
  assert.deepEqual(try1(p).stops, []);
  assert.deepEqual(try1(p, { pace: 0.15 }).stops, []);
});

test('the syllables of the recording are found where they were said, slower or faster', () => {
  const p = 'ngo5 soeng2 jiu3 jat1 bui1 dung3 ning4 mung1 caa4', v = say(p, VOICE);
  for (const pace of [0.18, 0.3, 0.42]) {
    const m = say(p, { middle: 110, pace }), got = melodyOf({ voice: v.samples, mine: m.samples, rate: 16000, syllables: syllablesOf(p), voiceSpans: v.spans }).tones;
    const near = got.filter((t, i) => Math.min(t.end, m.spans[i].end) - Math.max(t.start, m.spans[i].start) > 0.5 * (m.spans[i].end - m.spans[i].start)).length;
    assert.ok(near >= 8, `${pace}: ${near} of 9`);
  }
});

test('with no times from the service, the syllables are still found well enough, and less is claimed', () => {
  const p = 'gam1 jat6 tin1 hei3 hou2 jit6', v = say(p, VOICE), cut = splitUp(v.samples, 16000, 6);
  assert.equal(cut.length, 6);
  assert.ok(cut.filter((s, i) => Math.abs(s.start - v.spans[i].start) < 0.08).length >= 4, JSON.stringify(cut) + JSON.stringify(v.spans));
  for (const q of PHRASES) for (const t of try1(q, {}, { voiceSpans: undefined }).tones) assert.notEqual(t.verdict, 'like', `${q}: ${t.syllable} as ${t.as}`);
  assert.equal(HOP, 0.01);
});

test('where speech to text heard the syllable somewhere else, nothing is said about its tone', () => {
  const p = 'nei5 hou2 maa3', m = say(p, { middle: 110, pace: 0.3, seed: 11 });
  assert.equal(try1(p, {}, { mineSpans: [null, { start: 1.1, end: 1.3 }, m.spans[2]] }).tones[1].verdict, 'unsure');
});

test('the line that is drawn has no wild jumps, even in a noisy room', () => {
  for (const noise of [0.001, 0.08]) { const { mine } = try1(PHRASES[1], { noise, creak: true }); let drawn = 0;
    mine.curve.forEach((v, i) => { const was = mine.curve[i - 1]; if (v !== null) { drawn++; assert.ok(Math.abs(v) < 11); if (was !== null && was !== undefined) assert.ok(Math.abs(v - was) < 2.3); } });
    assert.ok(drawn > 80, `${drawn}`); }
});
