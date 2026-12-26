// What can be measured from a recording itself, with no speech service: whether it can be heard, its picture, how long and
// how strong each word is. Samples are numbers from -1 to 1, one channel. Works in the browser and in the functions.

export const RATE = 16000;
/** The longest recording, in seconds. */
export const LONGEST = 30;
const FRAME = 0.02;
const db = v => 20 * Math.log10(Math.max(v, 1e-6));
const rms = (a, from, to) => { let s = 0; for (let i = from; i < to; i++) s += a[i] * a[i]; return Math.sqrt(s / Math.max(1, to - from)); };

/** How loud each fiftieth of a second is. */
export function frames(samples, rate = RATE) {
  const n = Math.max(1, Math.round(rate * FRAME)), out = [];
  for (let i = 0; i + n <= samples.length; i += n) out.push(rms(samples, i, i + n));
  return out;
}
const at = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(p * (sorted.length - 1))))] ?? 0;

/**
 * Whether a recording can be used: { ok, problem: '' | 'empty' | 'quiet' | 'noisy' | 'cut' | 'short' | 'long', from, to }.
 * `from` and `to` are where the speaking is, in seconds. `words` is how many words the sentence has.
 */
export function quality(samples, rate = RATE, words = 0) {
  const seconds = samples.length / rate, f = frames(samples, rate);
  const no = problem => ({ ok: false, problem, from: 0, to: seconds, seconds });
  if (f.length < 10) return no('empty');
  const sorted = [...f].sort((a, b) => a - b), floor = at(sorted, 0.1), top = at(sorted, 0.95);
  if (db(top) < -62) return no('empty');
  if (db(top) < -42) return no('quiet');
  // Speaking is what stands above the room, and not far below the loudest.
  const line = Math.max(floor * 2, top * 0.06), on = f.map(v => v > line), first = on.indexOf(true), last = on.lastIndexOf(true);
  const talking = on.filter(Boolean).length * FRAME;
  // With no quiet moment at all the first and last frames are speech too: that is a cut, not a noisy room.
  const edge = Math.max(2, Math.round(0.06 / FRAME)), strong = v => db(v) > db(top) - 18;
  const cut = f.slice(0, edge).every(strong) || f.slice(-edge).every(strong);
  if (db(top) - db(floor) < 10) return no(cut && db(floor) > -30 && f.length * FRAME < 1 ? 'cut' : 'noisy');
  if (cut) return no('cut');
  if (words && talking < Math.min(1.2, words * 0.1)) return no('short');
  if (seconds > LONGEST + 1) return no('long');
  return { ok: true, problem: '', from: Math.max(0, first * FRAME - 0.12), to: Math.min(seconds, (last + 1) * FRAME + 0.2), seconds };
}

/** The picture of a recording: `count` bars from 0 to 1, against its own loudest moment. */
export function bars(samples, count, from = 0, to = samples.length) {
  const out = [], step = (to - from) / count;
  for (let i = 0; i < count; i++) out.push(rms(samples, Math.floor(from + i * step), Math.max(Math.floor(from + i * step) + 1, Math.floor(from + (i + 1) * step))));
  const top = Math.max(...out, 1e-6);
  return out.map(v => Math.round(Math.min(1, v / top) * 100) / 100);
}
/** How strong a part of a recording is, against the learner's own average for the whole of it. 1 is the average. */
export function strengthOf(samples, start, end, rate = RATE) {
  const all = frames(samples, rate).filter(v => db(v) > -50), base = all.reduce((s, v) => s + v, 0) / Math.max(1, all.length);
  const here = rms(samples, Math.max(0, Math.round(start * rate)), Math.min(samples.length, Math.round(end * rate)));
  return base ? here / base : 0;
}

/** Adds to a service's words what only the recording knows: how strong each word and each part of a word is, against the
 *  learner's own others, the pauses, and which word stands out. */
export function measureWords(analysis, samples, rate = RATE) {
  const words = analysis.words.map(w => ({ ...w,
    ...(Number.isFinite(w.start) && Number.isFinite(w.end) ? { loudness: strengthOf(samples, w.start, w.end, rate) } : {}),
    ...(w.syllables ? { syllables: w.syllables.map(s => ({ ...s, loudness: strengthOf(samples, s.start, s.end, rate) })) } : {}) }));
  const pauses = [];
  words.forEach((w, i) => { const next = words.slice(i + 1).find(x => !x.missing); if (!w.missing && next && next.start - w.end >= 0.18) pauses.push({ after: i, seconds: next.start - w.end }); });
  return { ...analysis, words, pauses, strongest: strongestOf(words, new Set(pauses.map(p => p.after))) };
}
/** The word that stands out: louder and longer, for its number of sounds, than the learner's other words. */
export function strongestOf(words, before = new Set()) {
  const list = words.map((w, index) => {
    const d = w.end - w.start, n = (w.sounds ?? []).filter(s => s.expected).length || Math.max(2, w.word.length * 0.8);
    if (w.missing || !(d > 0) || !Number.isFinite(w.loudness)) return null;
    return { index, weight: (d / n) / (index === words.length - 1 || before.has(index) ? 1.4 : 1) * w.loudness };
  }).filter(Boolean).sort((a, b) => b.weight - a.weight);
  if (list.length < 3) return null;
  const by = list[0].weight / (list[1].weight || 1e-6);
  return { index: list[0].index, confidence: Math.min(0.98, Math.max(0, 0.5 + (by - 1.05) * 1.2)) };
}

/** A recording as a WAV file, one channel, 16 bits: every browser plays it and every service reads it. */
export function wavOf(samples, rate = RATE) {
  const out = new DataView(new ArrayBuffer(44 + samples.length * 2)), text = (o, s) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); };
  text(0, 'RIFF'); out.setUint32(4, 36 + samples.length * 2, true); text(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
  out.setUint32(24, rate, true); out.setUint32(28, rate * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true); text(36, 'data'); out.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) { const v = Math.max(-1, Math.min(1, samples[i])); out.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true); }
  return new Uint8Array(out.buffer);
}
/** The samples of a WAV file made here, or any plain one-channel or two-channel 16-bit one. */
export function readWav(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), id = o => String.fromCharCode(...bytes.subarray(o, o + 4));
  if (bytes.length < 44 || id(0) !== 'RIFF' || id(8) !== 'WAVE') throw Error('This isn’t a WAV recording.');
  let rate = 0, channels = 1, bits = 0, o = 12;
  while (o + 8 <= bytes.length) {
    const kind = id(o), size = v.getUint32(o + 4, true);
    if (kind === 'fmt ') { if (v.getUint16(o + 8, true) !== 1) throw Error('This kind of WAV recording can’t be read.'); channels = v.getUint16(o + 10, true); rate = v.getUint32(o + 12, true); bits = v.getUint16(o + 22, true); }
    if (kind === 'data') {
      if (bits !== 16 || !rate || channels < 1) throw Error('This kind of WAV recording can’t be read.');
      const n = Math.floor(Math.min(size, bytes.length - o - 8) / 2 / channels), out = new Float32Array(n);
      for (let i = 0; i < n; i++) { let s = 0; for (let c = 0; c < channels; c++) s += v.getInt16(o + 8 + (i * channels + c) * 2, true); out[i] = s / channels / 0x8000; }
      return { samples: out, rate };
    }
    o += 8 + size + (size % 2);
  }
  throw Error('This isn’t a WAV recording.');
}
/** The same sound at another rate, each new sample the average of the ones it covers. */
export function toRate(samples, from, to = RATE) {
  if (from === to) return samples;
  const n = Math.floor(samples.length * to / from), step = from / to, out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = i * step, b = Math.min(samples.length, a + Math.max(1, step)), lo = Math.floor(a), hi = Math.max(lo + 1, Math.ceil(b));
    let s = 0; for (let k = lo; k < hi && k < samples.length; k++) s += samples[k];
    out[i] = s / Math.max(1, Math.min(hi, samples.length) - lo);
  }
  return out;
}
