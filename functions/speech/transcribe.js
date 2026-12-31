import {trackedFetch} from '../costs/fetch.js';
import {HttpsError } from 'firebase-functions/v2/https';
import {onCall} from '../costs/callable.js';
import { liveStage } from '../ai/live.js';
import { authorizeTeacher, reserveSpeech } from './access.js';
import { liveMediaModelFor } from '../ai/live-routing.js';
import { readProviderSecret, resolveProviderKey } from '../ai/provider-secrets.js';
import { isClosing } from '../ai/model-closings.js';
export const TRANSCRIPTION_MODELS = ['gpt-4o-transcribe-diarize', 'scribe_v2', 'scribe_v3'];
export function validateAudio(data) {
  if (typeof data?.audio !== 'string' || data.audio.length < 100 || data.audio.length > 8_000_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data.audio)) throw Error('Choose a recording of up to 20 minutes.');
  if (!Number.isFinite(data.duration) || data.duration <= 0 || data.duration > 1200) throw Error('Choose a recording of up to 20 minutes.');
  return Buffer.from(data.audio, 'base64');
}
export function transcriptSegments(body, duration) {
  if (!Array.isArray(body?.segments)) throw Error('The transcription service did not return timed lines.');
  return body.segments.filter(s => typeof s.text === 'string' && s.text.trim() && Number.isFinite(s.start) && Number.isFinite(s.end) && s.end > s.start && s.start < duration && s.end > 0)
    .map(s => ({ text: s.text.trim().slice(0, 6000), speaker: String(s.speaker ?? 'A').slice(0, 40), start: Math.max(0, s.start), end: Math.min(duration, s.end) })).sort((a,b) => a.start-b.start).slice(0, 2000);
}

export function elevenTranscriptSegments(body, duration) {
  if (!Array.isArray(body?.words)) throw Error('The transcription service did not return timed words.');
  const words = body.words.filter(word => word.type === 'word' && typeof word.text === 'string' && word.text.trim()
    && Number.isFinite(word.start) && Number.isFinite(word.end) && word.end > word.start && word.start < duration && word.end > 0)
    .sort((a, b) => a.start - b.start);
  const segments = [];
  let current;
  for (const word of words) {
    const speaker = String(word.speaker_id ?? 'A').slice(0, 40), text = word.text.trim();
    const start = Math.max(0, word.start), end = Math.min(duration, word.end);
    if (!current || current.speaker !== speaker || start - current.end > 1.5 || end - current.start > 15 || current.text.length + text.length > 600) {
      current = { text, speaker, start, end }; segments.push(current);
    } else {
      current.text += /^[,.;:!?…]/u.test(text) ? text : ' ' + text;
      current.end = Math.max(current.end, end);
    }
    if (/[.!?]["'”’]?$/u.test(text)) current = null;
  }
  return segments.slice(0, 2000);
}

export async function transcribeAudio(apiKey, bytes, duration, { model = 'gpt-4o-transcribe-diarize', fetchImpl = trackedFetch, timeout = 270000, allowEmpty = false, mime = 'audio/mpeg', openaiSecretProvider, language, oneVoice = false, short = false, costMetadata } = {}) {
  if (!TRANSCRIPTION_MODELS.includes(model)) throw Error('The selected transcription model is not supported.');
  const eleven = model.startsWith('scribe_'), body = new FormData();
  const currentKey = eleven ? apiKey : await resolveProviderKey('openai', apiKey, { secretProvider: openaiSecretProvider });
  if (!currentKey) throw Error('The transcription service is not configured.');
  body.set('file', new Blob([bytes], { type: mime }), mime === 'audio/wav' ? 'recording.wav' : 'recording.mp3');
  if (eleven) {
    body.set('model_id', model); body.set('diarize', 'true'); body.set('timestamps_granularity', 'word');
    body.set('tag_audio_events', 'false'); body.set('no_verbatim', 'false');
    if (language) body.set('language_code', language);
    if (language || oneVoice) body.set('diarize', 'false');
  } else {
    body.set('model', model); body.set('response_format', 'diarized_json');
    // A sound of a word or two is heard whole: looking for where speech starts can lose it. `short` is under 30 seconds.
    if (!short) body.set('chunking_strategy', 'auto');
    if (language) body.set('language', language);
  }
  const response = await fetchImpl(eleven ? 'https://api.elevenlabs.io/v1/speech-to-text' : 'https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST', headers: eleven ? { 'xi-api-key': currentKey } : { Authorization: `Bearer ${currentKey}` }, body, signal: AbortSignal.timeout(timeout), ...(costMetadata ? { costMetadata } : {}),
  });
  if (!response.ok) throw Error('We couldn’t turn your recording into text. The recording is safe. Ask a super admin to check the model, key permissions and allowance.');
  const data = await response.json(), segments = eleven ? elevenTranscriptSegments(data, duration) : transcriptSegments(data, duration);
  if (!segments.length && !allowEmpty) throw Error('No speech heard. Your recording is still here.');
  // A service that gives a time for each word also gives those back, for one voice. With no language asked for (`oneVoice`),
  // it says which one it heard and how sure it is.
  return { segments, ...(eleven && (language || oneVoice) ? { words: data.words } : {}), ...(eleven && oneVoice ? { language: data.language_code, languageSure: data.language_probability } : {}) };
}

/** Who can write a recording down, in the order to ask: the chosen one, the other Scribe, then OpenAI's until it closes. */
export const listeners = (chosen, now = Date.now()) => [...new Set([chosen, 'scribe_v2', 'scribe_v3', 'gpt-4o-transcribe-diarize'])].filter(model => !isClosing(model, now));
/** Writes sound down with the first of `listeners` that answers. `within` is the time for all of them together: another one
 *  isn't asked when too little of it is left. Sound with no words in it is an answer. */
export async function transcribeWithAny(bytes, duration, { chosen, readSecret = readProviderSecret, timeout, within = timeout, now = Date.now, ...options }) {
  const end = now() + within;
  let last;
  for (const model of listeners(chosen, now())) {
    const left = end - now();
    if (last && left < 15_000) break;
    try {
      const key = model.startsWith('scribe_') ? await readSecret('elevenlabs') : undefined;
      return await transcribeAudio(key, bytes, duration, { ...options, model, allowEmpty: true, timeout: Math.min(timeout, left) });
    } catch (error) { last = error; }
  }
  throw last ?? Error('The transcription service is not configured.');
}

export async function checkTranscriptionModel(model, { key, fetchImpl = trackedFetch, timeout = 45000 } = {}) {
  // A locally constructed 1.5-second silent WAV contains no user audio and is
  // never persisted. An empty but correctly shaped transcript is a valid check.
  const duration = 1.5, size = 16000 * duration * 2, wav = Buffer.alloc(44 + size);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + size, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(16000, 24); wav.writeUInt32LE(32000, 28);
  wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(size, 40);
  // Live learner conversations need plain text ASR rather than the recording
  // editor's timed speaker segments. Check their model access without putting
  // them in the incompatible recording-transcription allowlist.
  if (['gpt-4o-mini-transcribe', 'gpt-4o-transcribe', 'gpt-transcribe'].includes(model)) {
    if (!key) throw Error('The transcription service is not configured.');
    const body = new FormData(); body.set('file', new Blob([wav], { type: 'audio/wav' }), 'check.wav');
    body.set('model', model); body.set('response_format', 'json');
    const response = await fetchImpl('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body, signal: AbortSignal.timeout(timeout) });
    if (!response.ok || typeof (await response.json()).text !== 'string') throw Error('The transcription model check failed. Check model access and allowance.');
    return { available: true, model };
  }
  await transcribeAudio(key, wav, duration, { model, fetchImpl, timeout, allowEmpty: true, mime: 'audio/wav', openaiSecretProvider: async () => key });
  return { available: true, model };
}

export const recordingTranscript = onCall({ region: 'us-central1', secrets: [], maxInstances: 3, concurrency: 2, timeoutSeconds: 300, memory: '512MiB' }, async req => {
  const uid = await authorizeTeacher(req);
  let bytes;
  try { bytes = validateAudio(req.data); } catch (e) { throw new HttpsError('invalid-argument', e.message); }
  liveStage('read');
  await reserveSpeech(req.auth, 'transcription', { size: req.data.duration });
  try {
    const chosen = await liveMediaModelFor('recording_transcription');
    liveStage('write');
    const said = await transcribeWithAny(bytes, req.data.duration, { chosen, timeout: 270_000 });
    if (!said.segments.length) throw Error('No speech heard. Your recording is still here.');
    return said;
  } catch (e) { throw new HttpsError('unavailable', e.name === 'TimeoutError' ? 'This clip took too long to turn into text. Try a shorter one. Your recording is safe.' : e.message); }
});
