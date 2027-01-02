// A syllable's line, and what is said about its tone, come from its own steady part: nothing of the slide to the next one.
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { say } from './voice.mjs';

const made = await build({ stdin: { contents: "export * from './src/cantonese/melody'; export * from './src/cantonese/draw'; export { partVoice } from './src/cantonese/partTry';", resolveDir: new URL('../..', import.meta.url).pathname, loader: 'ts' }, bundle: true, write: false, format: 'esm' });
const m = await import('data:text/javascript;base64,' + Buffer.from(made.outputFiles[0].contents).toString('base64'));
const R = 16000, TOP = 0, HIGH = 1440, UNIT = HIGH / (m.HIGH - m.LOW); // a hundred steps to a semitone
const PHRASES = ['ngo5 soeng2 jiu3 bui1 dung3 ning2 caa4', 'm4 goi1 maai4 daan1', 'ngo5 dei6 ting1 jat6 heoi3 bin1 dou6', 'hou2 noi6 mou5 gin3', 'ngo5 teng1 m4 ming4'];
const tone = (s) => +s.slice(-1);
/** How far each level tone's line wanders, in semitones, as it is drawn. */
function wander(melody, all) {
  const cols = melody.mine.spans.map((s, i) => ({ left: i * 100, width: 100, from: s.start, to: s.end }));
  return all.map((s, i) => { if (![1, 3, 6].includes(tone(s))) return 0; const y = m.strokes({ curve: melody.mine.curve }, [cols[i]], TOP, HIGH, { pad: 9 }).flat().map((p) => p[1] / UNIT); return y.length ? Math.max(...y) - Math.min(...y) : 0; });
}
test('the line of a level tone stays level: said slower or faster, by high and low voices', () => {
  const bad = []; let all = 0, drawn = 0;
  for (const phrase of PHRASES) for (const pace of [0.2, 0.25, 0.3]) for (const middle of [100, 200]) for (const shift of [0, 0.03, -0.03]) {
    const names = phrase.split(' '), v = say(phrase, { middle: 205, pace: 0.25 }), mine = say(phrase, { middle, pace, lead: 0.4, seed: 5 + Math.round(pace * 100) });
    // Speech to text is a little early or late, as it is.
    const melody = m.melodyOf({ voice: v.samples, mine: mine.samples, rate: R, syllables: names, voiceSpans: v.spans.map((s) => ({ start: Math.max(0, s.start + shift), end: s.end + shift })), mineSpans: mine.spans });
    wander(melody, names).forEach((w, i) => { all++; if (w > 1.7) bad.push(`${phrase} ${pace} ${middle} ${shift}: ${names[i]} ${w.toFixed(1)}`); });
    drawn += names.filter((_, i) => m.strokes({ curve: melody.mine.curve }, [{ left: 0, width: 100, from: melody.mine.spans[i].start, to: melody.mine.spans[i].end }], TOP, HIGH).flat().length >= 6).length;
  }
  assert.ok(drawn / all > 0.95, `each still has its line: ${drawn} of ${all}`); assert.deepEqual(bad.slice(0, 12), [], `${bad.length} of ${all}`);
});
test('so it does in a part said by itself', () => {
  const names = PHRASES[0].split(' '), v = say(PHRASES[0], { middle: 205, pace: 0.25 }), voice = { samples: v.samples, heard: v.samples, rate: R, secs: v.samples.length / R, loud: new Float32Array(400), known: true, joined: [], ...m.drawVoice(v.samples, R, names, v.spans) };
  for (const [a, b] of [[3, 5], [4, 5], [2, 4]]) for (const pace of [0.2, 0.29, 0.35]) { const some = names.slice(a, b + 1), p = m.partVoice(voice, names, [a, b]), mine = say(some.join(' '), { middle: 112, pace, lead: 0.5, seed: 11 }); wander(m.melodyOf({ voice: p.heard, mine: mine.samples, rate: R, syllables: some, voiceSpans: p.spans, mineSpans: mine.spans, partOf: p.partOf }), some).forEach((w, i) => assert.ok(w <= 1.7, `${some} ${pace}: ${some[i]} ${w}`)); }
});
test('while somebody speaks, the line breaks between two tones and doesn’t fall from one to the next; a rise stays whole', () => {
  // A point every 30 ms, and the listening smears a step over two of them.
  const live = (heights) => { const points = heights.map((v, k) => ({ t: k * 0.03, hz: v === null ? 0 : 100 * 2 ** (v / 12), loud: -20 })), { curve } = m.liveCurve(points, 300, (t) => t * m.PACE, (hz) => 12 * Math.log2(hz / 100)); return m.strokes({ curve }, [{ left: 0, width: 3000, from: 0, to: 3 }], TOP, HIGH, { joined: true }).map((r) => { const y = r.map((q) => q[1] / UNIT); return Math.max(...y) - Math.min(...y); }); };
  const step = live([4.7, 4.7, 4.8, 4.7, 4.7, 4.7, 3.3, 1.9, 0.8, 0.7, 0.7, 0.7, 0.6, 0.7]); assert.equal(step.length, 2, `${step}`); assert.ok(step.every((w) => w < 0.6), `${step}`);
  const rise = live([-2.4, -2.3, -2, -1.5, -0.8, 0, 0.9, 1.8, 2.6, 3.2]); assert.equal(rise.length, 1); assert.ok(rise[0] > 5);
});
test('a rise stays a rise, and a fall a fall: only the slide to the next one goes', () => {
  for (const pace of [0.2, 0.3]) { const names = PHRASES[0].split(' '), v = say(PHRASES[0], { middle: 205 }), mine = say(PHRASES[0], { middle: 112, pace, seed: 3 }), x = m.melodyOf({ voice: v.samples, mine: mine.samples, rate: R, syllables: names, voiceSpans: v.spans, mineSpans: mine.spans });
    for (const i of [1, 5]) { const s = x.mine.spans[i], c = x.mine.curve.slice(Math.round(s.start * 100), Math.round(s.end * 100)).filter((y) => y !== null); assert.ok(c.at(-1) - c[0] > 2.5, `${names[i]} at ${pace}: ${c.at(-1) - c[0]}`); } }
});
