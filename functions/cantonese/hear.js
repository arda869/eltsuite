// What a listener makes of the owner's own recording, set against the phrase. The sound is sent to be listened to and is
// kept nowhere by us. No service gives a mark for a tone, so none is made up here: the page compares the melody itself.
import { isClosing } from '../ai/model-closings.js';
import { readProviderSecret } from '../ai/provider-secrets.js';
import { AI_ASK } from '../ai/permission.js';
import { trackedFetch } from '../costs/fetch.js';
import { readWav } from '../pronunciation/measure.js';
import { askMicrosoft } from '../pronunciation/service.js';
import { transcribeAudio } from '../speech/transcribe.js';
import { besideOf } from './speak.js';
import { compareHeard, heardChars } from './heard.js';
import { isHan, isJyutping, pairUp } from './jyutping.js';
import { okId, say, useOne } from './owner.js';
import { readingsOf } from './readings.js';
import { LIMITS, trialOf, withSounds } from './sounds.js';
import { microsoft } from './voices.js';

const LONGEST = 18.5;
function recordingIn(audio) {
  const m = typeof audio === 'string' && audio.length < 900_000 ? /^data:audio\/(?:x-)?wav;base64,([A-Za-z0-9+/]+={0,2})$/.exec(audio) : null;
  try {
    const bytes = Buffer.from(m[1], 'base64'), { samples, rate } = readWav(bytes), seconds = samples.length / rate;
    if (rate !== 16000 || seconds < 0.1 || seconds > LONGEST) throw Error();
    return { bytes, seconds };
  } catch { throw say('invalid-argument', 'We couldn’t read this recording. Record yourself again, for 18 seconds at most.'); }
}
const stops = e => e?.details?.reason === AI_ASK || e?.code === 'resource-exhausted';
const missing = e => e?.details?.credentialStatus === 'missing';

/** What one or two listeners wrote down. None is told the phrase: then it would hear what it was told. */
async function scribes({ bytes, seconds }, { fetchImpl = trackedFetch, readKey = readProviderSecret, now = Date.now }) {
  const key = await readKey('elevenlabs');
  const all = await Promise.allSettled(['scribe_v2', 'scribe_v3'].filter(m => !isClosing(m, now())).map(async (model, i) =>
    (await transcribeAudio(key, bytes, seconds, { model, fetchImpl, mime: 'audio/wav', language: 'yue', short: true, allowEmpty: true, timeout: i ? 15000 : 25000, costMetadata: { action: 'recording_transcription' } })).words ?? []));
  const got = all.filter(r => r.status === 'fulfilled').map(r => r.value), why = all.filter(r => r.status === 'rejected').map(r => r.reason);
  if (!got.length) throw why.find(stops) ?? why.find(missing) ?? why[0] ?? Error('No listener');
  return got;
}
/** Microsoft's mark for each word, from 0 to 100, on the syllables of that word. Null unless the words are the phrase's own. */
export function marksFrom(body, text) {
  const words = body?.RecognitionStatus === 'Success' ? body.NBest?.[0]?.Words : null, want = [...text].filter(isHan), out = [];
  if (!Array.isArray(words)) return null;
  words.forEach((w, n) => {
    // A mark for each sound under the word. For Cantonese the service gives them no names, so they are only kept with a trial.
    const sounds = (w.Phonemes ?? []).map(x => Number(x.PronunciationAssessment?.AccuracyScore ?? x.AccuracyScore)).filter(Number.isFinite);
    const type = w.PronunciationAssessment?.ErrorType ?? w.ErrorType, score = type === 'Omission' ? 0 : Number(w.PronunciationAssessment?.AccuracyScore ?? w.AccuracyScore);
    if (type !== 'Insertion') for (const c of [...String(w.Word ?? '')].filter(isHan)) out.push({ c, i: out.length, score: Math.round(score), word: n, ...(sounds.length ? { sounds } : {}) });
  });
  return out.length === want.length && out.every((x, i) => x.c === want[i] && x.score >= 0 && x.score <= 100) ? out.map(({ c: _, ...x }) => x) : null;
}
async function second({ bytes, seconds }, text, { fetchImpl, readKey = readProviderSecret }) {
  const { key, region } = await microsoft(readKey);
  const r = await askMicrosoft({ key, region, audio: bytes, seconds, text, locale: 'zh-HK', words: true, fetchImpl: fetchImpl ?? fetch, timeout: 25000 });
  return r.ok ? marksFrom(await r.json(), text) : null;
}

export async function hearPhrase(db, uid, data, deps = {}) {
  if (!okId(data?.phrase)) throw say('invalid-argument', 'Choose a phrase to say.');
  const sound = recordingIn(data.audio), at = (await db.doc(`cantonese/${uid}/phrases/${data.phrase}`).get()).data();
  // What is said back to a reply may be no phrase of its own yet.
  const p = at && data.other ? besideOf(data.other) : at;
  if (!p?.text || !isJyutping(p.jyutping) || !pairUp(p.text, p.jyutping).fits) throw say('failed-precondition', 'This phrase isn’t ready yet. It needs its Cantonese and its Jyutping first.');
  await useOne(db, uid, 'hear', { now: (deps.now ?? Date.now)() });
  const [words, marks] = await Promise.allSettled([scribes(sound, deps), second(sound, p.text, deps)]);
  if (words.status === 'rejected') {
    if (stops(words.reason)) throw words.reason;
    if (missing(words.reason)) throw say('failed-precondition', 'Listening isn’t set up yet: it needs the ElevenLabs key. Your recording is still here.', 'not-set-up');
    throw say('unavailable', 'We couldn’t listen to this just now. Your recording is still here. Try again in a moment.');
  }
  const said = words.value.map(all => all.filter(w => (w?.type ?? 'word') === 'word')), marked = marks.status === 'fulfilled' ? marks.value : null;
  const lists = said.map(all => compareHeard({ text: p.text, jyutping: p.jyutping }, heardChars(all, readingsOf)));
  const answer = {
    text: writtenBy(said[0]), heard: withSounds(lists, marked),
    second: marked ? { service: 'Microsoft', syllables: marked.map(({ sounds: _, ...x }) => x) } : null,
  };
  // A try on purpose, said well or with one sound wrong: what each service answered is kept beside it, never the recording.
  const trial = trialOf(data.trial, p.jyutping);
  if (trial) await db.collection(`cantonese/${uid}/trials`).add({ at: (deps.now ?? Date.now)(), phrase: data.phrase, text: p.text, jyutping: p.jyutping, ...trial, heard: answer.heard, limits: LIMITS, listeners: said.map((all, i) => ({ text: writtenBy(all), heard: lists[i] })), marks: marked });
  return answer;
}
const writtenBy = said => said.map(w => String(w.text ?? '').trim()).join('').slice(0, 200);
