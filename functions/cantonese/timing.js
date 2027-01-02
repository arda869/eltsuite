// When each syllable is said in a voice's sound, for a voice that doesn't tell us: its own sound is listened to, once, and
// what was heard says when. Nothing is guessed. Two characters heard as one word have one time, so only the edges of that
// word are known, and `joined` says so.
import { isClosing } from '../ai/model-closings.js';
import { readProviderSecret } from '../ai/provider-secrets.js';
import { trackedFetch } from '../costs/fetch.js';
import { transcribeAudio } from '../speech/transcribe.js';
import { compareHeard, heardChars } from './heard.js';
import { isHan, syllablesOf } from './jyutping.js';
import { useOne } from './owner.js';
import { readingsOf } from './readings.js';

/** words: what was heard, with times. → { spans, joined } or null when it isn't the whole phrase, one character for each syllable.
 *  joined: the syllables that begin inside a word, so that nobody knows where. */
export function timesFrom(words, { text, jyutping }, seconds) {
  const said = (Array.isArray(words) ? words : []).filter(w => (w?.type ?? 'word') === 'word').map(w => ({ w, chars: heardChars([w], readingsOf) })).filter(x => x.chars.length), heard = said.flatMap(x => x.chars), n = syllablesOf(jyutping).length;
  if (!n || heard.length !== n) return null;
  const states = compareHeard({ text, jyutping }, heard);
  if (states.some(s => s.state === 'missing') || states.filter(s => s.state === 'other').length * 4 > n) return null;
  const spans = heard.map(h => ({ start: h.start, end: h.end }));
  if (!spans.every((s, i) => Number.isFinite(s.start) && s.end > s.start && s.end <= seconds + 0.3 && (!i || s.start >= spans[i - 1].end - 0.05))) return null;
  let at = 0; const joined = [];
  for (const { chars } of said) { chars.forEach((_, k) => { if (k) joined.push(at + k); }); at += chars.length; }
  return { spans: spans.map(s => ({ start: Math.round(s.start * 1000) / 1000, end: Math.round(s.end * 1000) / 1000 })), joined };
}

/** Done once for each sound, and once more at most if nothing came of it. The times are kept beside the sound. */
export async function timeSound(db, uid, ref, { fetchImpl = trackedFetch, readKey = readProviderSecret, now = Date.now } = {}) {
  const sound = (await ref.get()).data();
  if (!sound) return false;
  if (sound.spans || sound.timed) return !!sound.spans;
  const model = ['scribe_v2', 'scribe_v3'].find(m => !isClosing(m, now())), key = await readKey('elevenlabs');
  await useOne(db, uid, 'hear', { now: now() });
  const tries = (sound.timeTries ?? 0) + 1, failed = () => ref.set({ timeTries: tries, ...(tries > 1 ? { timed: now() } : {}) }, { merge: true });
  let words;
  const bytes = Buffer.from(sound.audio.slice(sound.audio.indexOf(',') + 1), 'base64');
  try { ({ words } = await transcribeAudio(key, bytes, sound.seconds, { model, fetchImpl, mime: 'audio/wav', language: 'yue', short: true, allowEmpty: true, timeout: 25000, costMetadata: { action: 'recording_transcription' } })); } catch (e) { await failed(); throw e; }
  const got = [...sound.text].some(isHan) ? timesFrom(words, sound, sound.seconds) : null;
  if (!got) { await failed(); return false; }
  await ref.set({ ...got, timed: now() }, { merge: true });
  return true;
}
