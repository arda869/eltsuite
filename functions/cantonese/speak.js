// The sound of a phrase in the voice the owner likes: made once, then kept beside the phrase where only the owner reads it.
import { readWav, wavOf } from '../pronunciation/measure.js';
import { isJyutping, pairUp } from './jyutping.js';
import { okId, say, useOne } from './owner.js';
import { listVoices, speakWith, voiceOf } from './voices.js';

const LONGEST = 20, FINE = 10; // seconds: with less than FINE it is kept at 24 kHz

/** Fewer samples a second, with what the new rate can't hold taken out first. */
export function slower(samples, from, to) {
  if (from <= to) return { samples, rate: from };
  const half = 16, cut = to / from, step = from / to, out = new Float32Array(Math.floor(samples.length / step));
  for (let k = 0; k < out.length; k++) {
    const at = k * step, first = Math.ceil(at - half * step / 2), last = Math.floor(at + half * step / 2);
    let sum = 0, all = 0;
    for (let i = first; i <= last; i++) {
      const x = i - at, w = 0.5 + 0.5 * Math.cos(Math.PI * x / (half * step / 2)), y = Math.PI * x * cut, h = (Math.abs(y) < 1e-9 ? 1 : Math.sin(y) / y) * w;
      all += h; if (i >= 0 && i < samples.length) sum += samples[i] * h;
    }
    out[k] = sum / all;
  }
  return { samples: out, rate: to };
}
function soundIn({ bytes, pcm, rate }) {
  if (pcm) { const n = pcm.length >> 1, samples = new Float32Array(n); for (let i = 0; i < n; i++) samples[i] = pcm.readInt16LE(i * 2) / 0x8000; return { samples, rate }; }
  const head = Buffer.from(bytes);
  // A sound sent while it was still being made has no length in its header yet.
  const d = head.indexOf('data', 12, 'latin1');
  if (d > 0 && d + 8 <= head.length && !head.readUInt32LE(d + 4)) head.writeUInt32LE(head.length - d - 8, d + 4);
  return readWav(head);
}

const going = new Map(); // the same sound asked for twice at once is made once
export async function speakPhrase(db, uid, data, deps = {}) {
  if (!okId(data?.phrase)) throw say('invalid-argument', 'Choose a phrase to listen to.');
  const home = db.doc(`cantonese/${uid}`), d = await home.collection('phrases').doc(data.phrase).get(), p = d.data();
  if (!p) throw say('not-found', 'This phrase isn’t here any more.');
  if (!p.text || !isJyutping(p.jyutping)) throw say('failed-precondition', 'This phrase isn’t ready yet. It needs its Cantonese and its Jyutping first.');
  let voice = data.voice ?? (await home.get()).get('voice');
  if (!voice) voice = (await listVoices(deps)).voices[0]?.id;
  if (!voice) throw say('failed-precondition', 'No Cantonese voice is set up yet.', 'not-set-up');
  if (!voiceOf(voice)) throw say('invalid-argument', 'We don’t know this voice. Choose another one.');
  const id = `${data.phrase}~${voice}`, ref = home.collection('sounds').doc(id);
  if (data.again !== true) {
    const kept = (await ref.get()).data();
    if (kept && kept.text === p.text && kept.jyutping === p.jyutping) return { sound: id, made: false };
  }
  const key = `${uid}|${id}|${p.text}|${p.jyutping}`;
  if (!going.has(key)) going.set(key, make(db, uid, ref, voice, data.phrase, p, deps).finally(() => going.delete(key)));
  await going.get(key);
  return { sound: id, made: true };
}
async function make(db, uid, ref, voice, phrase, p, deps) {
  const now = deps.now ?? Date.now;
  await useOne(db, uid, 'speak', { now: now() });
  const got = await speakWith(voice, { text: p.text, jyutping: p.jyutping }, deps);
  let sound;
  try { sound = soundIn(got); } catch { sound = null; }
  const seconds = sound ? sound.samples.length / sound.rate : 0, loud = sound?.samples.some(x => Math.abs(x) > 0.01);
  if (!(seconds >= 0.15) || !loud) throw say('unavailable', 'The sound came back empty. Try again, or choose another voice.');
  if (seconds > LONGEST) throw say('failed-precondition', 'This phrase is too long for one sound. Divide it into two phrases.');
  const small = slower(sound.samples, sound.rate, seconds > FINE ? 16000 : 24000);
  const spans = got.spans?.length === pairUp(p.text, p.jyutping).pieces.filter(x => x.han).length && got.spans.every(s => s.end <= seconds + 0.3) ? got.spans : null;
  await ref.set({
    phrase, voice, text: p.text, jyutping: p.jyutping, audio: `data:audio/wav;base64,${Buffer.from(wavOf(small.samples, small.rate)).toString('base64')}`,
    seconds: Math.round(seconds * 1000) / 1000, spans, read: got.read, made: now(),
  });
}
