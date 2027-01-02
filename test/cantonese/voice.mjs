// A made-up voice for the tests: pulses through a few resonances, so it has vowels, consonants and a melody we know exactly.
// It is nobody's voice and nobody would call it speech; the pitch and the line-up code hear it as they hear a person.
import { partsOf, syllablesOf } from '../../functions/cantonese/jyutping.js';

/** The six tones in semitones from the speaker's middle, [time, height] through the syllable. */
export const CONTOURS = { 1: [[0, 4.5], [1, 4.8]], 2: [[0, -2], [0.4, -1.6], [0.9, 4.8], [1, 5]], 3: [[0, 1], [1, 0.5]], 4: [[0, -3.2], [0.5, -5.2], [1, -6.6]], 5: [[0, -2.8], [0.45, -2.6], [1, 0.2]], 6: [[0, -1.5], [1, -2.2]] };
const VOWELS = { aa: [850, 1300, 2600], a: [680, 1350, 2500], e: [560, 1900, 2600], i: [300, 2250, 3000], o: [560, 880, 2500], u: [330, 750, 2400], yu: [300, 1900, 2300], oe: [520, 1450, 2350], eo: [480, 1400, 2350], m: [250, 1000, 2200] };
const HISS = { s: 1, z: 0.5, c: 0.9, h: 0.35, f: 0.5, t: 0.4, k: 0.4, p: 0.35, kw: 0.4, d: 0.15, b: 0.12, g: 0.15, gw: 0.15 };
const at = (points, t) => { for (let i = 1; i < points.length; i++) if (t <= points[i][0]) { const [a, x] = points[i - 1], [b, y] = points[i]; return x + (y - x) * (t - a) / (b - a); } return points.at(-1)[1]; };
const random = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 31 - 1; };

/**
 * say('m4 goi1', { middle: 120 }) → { samples, rate, spans }. middle: the voice's middle in Hz. wide: how far it goes up and down.
 * tones: say these tones in place of the right ones. pace: seconds a syllable. gaps: { 1: 0.3 } a silence after that syllable.
 * noise: how loud the room is. creak: tone 4 breaks up, as it often does. throat: a longer or shorter one (1 is ordinary).
 */
export function say(jyutping, { middle = 120, wide = 1, tones = [], pace = 0.24, gaps = {}, noise = 0.001, creak = false, throat = 1, sink = 1, rate = 16000, seed = 7, lead = 0.25 } = {}) {
  const all = syllablesOf(jyutping), rand = random(seed), spans = [], marks = [];
  let clock = lead;
  all.forEach((s, i) => { const long = pace * (/[ptk][1-6]$/.test(s) ? 0.7 : 1) * (i === all.length - 1 ? 1.3 : 1); spans.push({ start: clock, end: clock + long }); marks.push({ ...partsOf(s), tone: tones[i] ?? partsOf(s).tone }); clock += long + (gaps[i] ?? 0); });
  const n = Math.round((clock + lead) * rate), out = new Float32Array(n), state = [[0, 0], [0, 0], [0, 0]];
  let phase = 0, was = null, jolt = 1;
  for (let k = 0; k < n; k++) {
    const t = k / rate, i = spans.findIndex(s => t >= s.start && t < s.end);
    let x = 0, f = VOWELS.m;
    if (i >= 0) {
      const p = marks[i], along = (t - spans[i].start) / (spans[i].end - spans[i].start), nucleus = /^(aa|yu|oe|eo|[aeiou])/.exec(p.rime)?.[0] ?? 'm', tail = p.rime.slice(nucleus.length);
      const want = at(CONTOURS[p.tone], along) * wide - sink * t / clock, goal = middle * 2 ** (want / 12);
      // The voice slides from one syllable into the next, as it has to.
      was = was === null ? goal : was + (goal - was) * (1 - Math.exp(-1 / (rate * 0.014)));
      const first = { l: 'm', n: 'm', m: 'm', ng: 'm', j: 'i', w: 'u' }[p.onset], a = VOWELS[first ?? nucleus] ?? VOWELS.a, b = VOWELS[nucleus], c = VOWELS[{ i: 'i', u: 'u', m: 'm', n: 'm', ng: 'm' }[tail] ?? nucleus] ?? b;
      const mix = (u, v, w) => u.map((q, j) => (q + (v[j] - q) * w) * throat);
      f = along < 0.25 ? mix(a, b, along * 4) : mix(b, c, Math.max(0, (along - 0.6) / 0.4));
      const hiss = HISS[p.onset] ?? 0, breath = hiss && along < 0.22, stop = /[ptk]$/.test(p.rime) && along > 0.85, broken = creak && p.tone === 4 && along > 0.1;
      phase += was * (broken ? 0.45 * jolt : 1) / rate;
      let source = 0;
      if (phase >= 1) { phase -= 1; jolt = 1 + rand() * (broken ? 0.55 : 0); source = broken ? 0.7 + 0.5 * rand() : 1; }
      const loud = stop ? 0.04 : Math.min(1, along * 9, (1 - along) * 9 + 0.25) * (first && along < 0.25 ? 0.55 : 1);
      x = breath ? rand() * 0.06 * hiss : source * loud + rand() * 0.004;
    } else was = null;
    let y = 0;
    f.forEach((hz, j) => { const r = Math.exp(-Math.PI * (70 + 45 * j) / rate), cos = Math.cos(2 * Math.PI * hz / rate), v = x * (1 - r) + 2 * r * cos * state[j][0] - r * r * state[j][1]; state[j] = [v, state[j][0]]; y += v * [1, 0.7, 0.4][j]; });
    out[k] = y * 4;
  }
  const top = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0) || 1;
  for (let k = 0; k < n; k++) out[k] = out[k] / top * 0.5 + rand() * noise;
  return { samples: out, rate, spans };
}
