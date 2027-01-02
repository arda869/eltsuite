// The sound of a phrase in the voice the owner likes: made once, then kept beside the phrase where only the owner reads it.
import { createHash } from 'node:crypto';
import { readWav, wavOf } from '../pronunciation/measure.js';
import { hasHan, isJyutping, pairUp, tidyJyutping } from './jyutping.js';
import { SAID } from './numbers.js';
import { okId, say, useOne } from './owner.js';
import { timeSound } from './timing.js';
import { listVoices, otherVoice, speakWith, voiceOf } from './voices.js';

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
const once = (key, work) => { if (!going.has(key)) going.set(key, work().finally(() => going.delete(key))); return going.get(key); };
export const AHEAD = 12;
/** Fetched ahead for the rows of a list, a few at a time. One that fails is left for when it is asked for; being too busy stops the rest. */
async function speakMany(db, uid, data, deps) {
  const ids = [...new Set(data.phrases)], sounds = {}, failed = [];
  let made = 0, busy = false, why = null;
  if (!ids.length || ids.length > AHEAD || !ids.every(okId)) throw say('invalid-argument', `Choose up to ${AHEAD} phrases.`);
  const line = async () => {
    for (let id; !busy && (id = ids.shift());) try { const r = await speakPhrase(db, uid, { phrase: id, voice: data.voice }, deps); sounds[id] = r.sound; if (r.made) made++; }
      catch (e) { failed.push(id); if (e?.code === 'resource-exhausted' || e?.details?.why) { busy = true; why = e; } }
  };
  await Promise.all([line(), line(), line()]);
  if (!Object.keys(sounds).length && busy) throw why;
  return { sounds, made, failed: [...failed, ...ids] };
}

export async function speakPhrase(db, uid, data, deps = {}) {
  if (Array.isArray(data?.phrases)) return speakMany(db, uid, data, deps);
  // A number belongs to no phrase. Its sound stays, so that the same one in the same voice is made once.
  const number = data?.number ? numberOf(data.number) : null;
  if (!number && !okId(data?.phrase)) throw say('invalid-argument', 'Choose a phrase to listen to.');
  const home = db.doc(`cantonese/${uid}`), at = number ?? (await home.collection('phrases').doc(data.phrase).get()).data();
  if (!at) throw say('not-found', 'This phrase isn’t here any more.');
  const p = !number && data.other ? besideOf(data.other) : at, of = number ? '' : data.phrase;
  if (!p.text || !isJyutping(p.jyutping)) throw say('failed-precondition', 'This phrase isn’t ready yet. It needs its Cantonese and its Jyutping first.');
  let voice = data.voice ?? (await home.get()).get('voice');
  // A reply is said by somebody else. Which voice that is stays, once it is chosen.
  if (data.second === true) voice = await secondVoice(home, voice, deps);
  if (!voice) {
    const { voices, problems } = await listVoices(deps);
    voice = voices[0]?.id;
    if (!voice) throw say('failed-precondition', problems[0] ?? 'No Cantonese voice is set up yet. Add a key for one in Super Admin, AI keys.', 'not-set-up');
  }
  if (!voiceOf(voice)) throw say('invalid-argument', 'We don’t know this voice. Choose another one.');
  const id = `${number ? 'number' : data.phrase}~${voice}${number || data.other ? '~' + createHash('sha256').update(`${p.text}|${p.jyutping}`).digest('hex').slice(0, 12) : ''}`, ref = home.collection('sounds').doc(id);
  const who = data.second === true ? { voice } : {};
  // Where its syllables are, for a voice that doesn't say: asked for when a part of it is wanted.
  if (data.timing === true) return { sound: id, timed: await once(`${uid}|${id}|timing`, () => timeSound(db, uid, ref, deps)) };
  if (data.again !== true) {
    const kept = (await ref.get()).data();
    if (kept && kept.text === p.text && kept.jyutping === p.jyutping) return { sound: id, ...who, made: false };
  }
  const key = `${uid}|${id}|${p.text}|${p.jyutping}`;
  return { sound: id, ...who, made: await once(key, () => make(db, uid, ref, voice, of, p, deps, data.again === true)) };
}
async function secondVoice(home, first, deps) {
  const was = (await home.get()).get('voice2');
  if (voiceOf(was) && was !== first) return was;
  const { voices } = await listVoices(deps), other = otherVoice(voices, first ?? voices[0]?.id) ?? first ?? voices[0]?.id;
  if (other) await home.set({ voice2: other }, { merge: true });
  return other;
}
/** Cantonese beside a phrase: in its note, a more usual way to say it, or a reply to it. Its sound is kept with the phrase and goes with it. */
export function besideOf(other) {
  const text = typeof other?.text === 'string' ? other.text.trim() : '', jyutping = tidyJyutping(other?.jyutping);
  if (!hasHan(text) || text.length > 60 || !isJyutping(jyutping) || !pairUp(text, jyutping).fits) throw say('invalid-argument', 'We can’t say this. It needs its Cantonese and its Jyutping.');
  return { text, jyutping };
}
/** A number in words: only the characters our own rules use (numbers.js), and the letter of a bus. */
export function numberOf({ text, jyutping } = {}) {
  if (typeof text !== 'string' || text.length > 40 || [...text].some(c => !SAID.has(c) && !/[A-Z，]/.test(c))) throw say('invalid-argument', 'We can’t say this number.');
  return besideOf({ text, jyutping });
}
/** The same words in the same voice, kept with another phrase: that sound is used, not made again. */
async function twin(ref, voice, p) {
  const same = (await ref.parent.where('text', '==', p.text).limit(20).get()).docs.map(d => d.data()).find(s => s.voice === voice && s.jyutping === p.jyutping);
  return same ?? null;
}
async function make(db, uid, ref, voice, phrase, p, deps, again) {
  const now = deps.now ?? Date.now, same = again ? null : await twin(ref, voice, p);
  if (same) { await ref.set({ ...same, phrase }); return false; }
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
  return true;
}
