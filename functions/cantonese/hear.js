// What a listener makes of the owner's own recording, set against the phrase. The sound is sent to be listened to and is
// kept nowhere by us. No service gives a mark for a tone, so none is made up here: the page compares the melody itself.
import { isClosing } from '../ai/model-closings.js';
import { readProviderSecret } from '../ai/provider-secrets.js';
import { AI_ASK } from '../ai/permission.js';
import { trackedFetch } from '../costs/fetch.js';
import { readWav } from '../pronunciation/measure.js';
import { askMicrosoft } from '../pronunciation/service.js';
import { transcribeAudio } from '../speech/transcribe.js';
import { compareHeard, heardChars } from './heard.js';
import { isHan, isJyutping, pairUp } from './jyutping.js';
import { okId, say, useOne } from './owner.js';
import { readingsOf } from './readings.js';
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

async function scribe({ bytes, seconds }, { fetchImpl = trackedFetch, readKey = readProviderSecret, now = Date.now }) {
  const key = await readKey('elevenlabs');
  let last;
  for (const model of ['scribe_v2', 'scribe_v3'].filter(m => !isClosing(m, now()))) {
    try { return (await transcribeAudio(key, bytes, seconds, { model, fetchImpl, mime: 'audio/wav', language: 'yue', short: true, allowEmpty: true, timeout: 25000, costMetadata: { action: 'recording_transcription' } })).words ?? []; }
    catch (e) { if (stops(e)) throw e; last = e; }
  }
  throw last ?? Error('No listener');
}
/** Microsoft's mark for each word, from 0 to 100, on the syllables of that word. Null unless the words are the phrase's own. */
export function marksFrom(body, text) {
  const words = body?.RecognitionStatus === 'Success' ? body.NBest?.[0]?.Words : null, want = [...text].filter(isHan), out = [];
  if (!Array.isArray(words)) return null;
  words.forEach((w, n) => {
    const type = w.PronunciationAssessment?.ErrorType ?? w.ErrorType, score = type === 'Omission' ? 0 : Number(w.PronunciationAssessment?.AccuracyScore ?? w.AccuracyScore);
    if (type !== 'Insertion') for (const c of [...String(w.Word ?? '')].filter(isHan)) out.push({ c, i: out.length, score: Math.round(score), word: n });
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
  const sound = recordingIn(data.audio), p = (await db.doc(`cantonese/${uid}/phrases/${data.phrase}`).get()).data();
  if (!p?.text || !isJyutping(p.jyutping) || !pairUp(p.text, p.jyutping).fits) throw say('failed-precondition', 'This phrase isn’t ready yet. It needs its Cantonese and its Jyutping first.');
  await useOne(db, uid, 'hear', { now: (deps.now ?? Date.now)() });
  const [words, marks] = await Promise.allSettled([scribe(sound, deps), second(sound, p.text, deps)]);
  if (words.status === 'rejected') {
    if (stops(words.reason)) throw words.reason;
    if (missing(words.reason)) throw say('failed-precondition', 'Listening isn’t set up yet: it needs the ElevenLabs key. Your recording is still here.', 'not-set-up');
    throw say('unavailable', 'We couldn’t listen to this just now. Your recording is still here. Try again in a moment.');
  }
  const said = words.value.filter(w => (w?.type ?? 'word') === 'word');
  return {
    text: said.map(w => String(w.text ?? '').trim()).join('').slice(0, 200),
    heard: compareHeard({ text: p.text, jyutping: p.jyutping }, heardChars(said, readingsOf)),
    second: marks.status === 'fulfilled' && marks.value ? { service: 'Microsoft', syllables: marks.value } : null,
  };
}
