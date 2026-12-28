// The AI voice (spoken-words.js) as a deployed function: who may ask, and the real voices behind it.
import { HttpsError } from 'firebase-functions/v2/https';
import { getFirestore } from 'firebase-admin/firestore';
import { onCall } from '../costs/callable.js';
import { selectCostFeature } from '../costs/context.js';
import { liveMediaModelFor } from '../ai/live-routing.js';
import { readProviderSecret } from '../ai/provider-secrets.js';
import { guestGame, limitSounds } from '../minigames/link.js';
import { generateSpeech } from './provider.js';
import { elevenVoiceOptions } from './elevenlabs.js';
import { transcribeAudio } from './transcribe.js';
import { spokenWordsService, toMp3 } from './spoken-words.js';

let eleven = { until: 0, voices: null };
async function elevenVoices(model) {
  if (Date.now() > eleven.until) eleven = { until: Date.now() + 3600_000, voices: null };
  return eleven.voices ??= await elevenVoiceOptions(await readProviderSecret('elevenlabs'), { model });
}
/** What was heard in a new recording, from the listener chosen for recordings, or the other one when it can't answer. */
export async function listen(bytes, seconds, { model = () => liveMediaModelFor('recording_transcription', 'gpt-4o-transcribe-diarize'), readSecret = readProviderSecret, fetchImpl, openaiSecretProvider } = {}) {
  const chosen = await model(), order = [...new Set([chosen, 'gpt-4o-transcribe-diarize', 'scribe_v2'])];
  let last;
  for (const m of order) try {
    const key = m.startsWith('scribe_') ? await readSecret('elevenlabs') : undefined;
    const { segments } = await transcribeAudio(key, bytes, seconds, { model: m, mime: 'audio/wav', allowEmpty: true, language: 'en', short: true, timeout: 25_000, openaiSecretProvider, ...(fetchImpl ? { fetchImpl } : {}) });
    return segments.map(s => s.text).join(' ');
  } catch (error) { last = error; }
  // Nobody could listen, so nothing is known about the recording: it isn't kept, and the word isn't marked as failed.
  throw Object.assign(Error('The recording could not be checked.', { cause: last }), { why: 'unavailable' });
}
export const realVoices = {
  model: () => liveMediaModelFor('spoken_words', 'gemini-3.8-flash-tts'),
  // Another provider can be asked in place of the chosen one, so the route is given here and not looked up again.
  speak: (model, request) => generateSpeech(undefined, request, { action: 'spoken_words', modelResolver: async () => model, timeout: 25_000 }),
  hear: listen, elevenVoices, pack: toMp3, log: error => console.error('spoken_words_failed', error?.name, error?.reason ?? ''),
};

/** Who is asking. Somebody signed in, a player with a game's own link, who can have that game's words and no others, or a guest, for whom nothing new is made. */
export async function whoAsks(db, req) {
  if (req.data?.code !== undefined) {
    const { owner, says } = await guestGame(db, req.data.code, req.rawRequest?.ip || req.rawRequest?.socket?.remoteAddress || '');
    return { uid: owner, role: 'teacher', may: says };
  }
  const uid = req.auth?.uid;
  // Not signed in (a quiz by its code, a shared page): only what is already kept, which the teacher's own screen had made.
  if (!uid || req.auth.token?.firebase?.sign_in_provider === 'anonymous') { limitSounds(req.rawRequest?.ip || req.rawRequest?.socket?.remoteAddress || '', Date.now()); return { uid: null, role: 'guest' }; }
  const [profile, account] = await Promise.all([db.doc(`users/${uid}`).get(), db.doc(`accounts/${uid}`).get()]);
  if (account.get('suspended') === true) throw new HttpsError('permission-denied', 'This account is paused.');
  return { uid, role: profile.get('role') === 'teacher' ? 'teacher' : 'learner' };
}

// It costs nobody any AI credits: spokenWords is not one of the features with an allowance.
export const spokenWords = onCall({ region: 'us-central1', secrets: [], maxInstances: 20, concurrency: 8, memory: '512MiB', timeoutSeconds: 120, invoker: 'public' }, async req => {
  const db = getFirestore(), who = await whoAsks(db, req);
  if (who.uid) selectCostFeature('spokenWords', who.uid);
  return spokenWordsService(db, who, req.data, realVoices);
});
