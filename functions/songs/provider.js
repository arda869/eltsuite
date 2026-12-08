import {trackedFetch} from '../costs/fetch.js';
import { songPrompt } from './contract.js';
import { liveMediaModelFor } from '../ai/live-routing.js';
import { readProviderSecret, resolveProviderKey } from '../ai/provider-secrets.js';
import { ELEVEN_MUSIC_MODELS, generateElevenSong, checkElevenMusicModel } from './elevenlabs.js';
import { HttpsError } from 'firebase-functions/v2/https';
export class SongCreationError extends Error {}
export async function generateSong(apiKey, brief, fetchImpl = trackedFetch, { modelResolver = liveMediaModelFor, readSecret = readProviderSecret, secretProvider, runtime, timeout = 420000 } = {}) {
  const defaultModel = brief.duration === 30 ? 'lyria-3-clip-preview' : 'lyria-3.5';
  const action = brief.duration === 30 ? 'song_music_clip' : 'song_music_full';
  const model = await modelResolver(action, defaultModel);
  const providerFetch = (url, options = {}) => fetchImpl(url, { ...options, costMetadata: { action } });
  if (ELEVEN_MUSIC_MODELS.includes(model)) return generateElevenSong(await readSecret('elevenlabs'), brief, { model, fetchImpl: providerFetch, timeout });
  if (model !== defaultModel) throw new SongCreationError('The selected music model does not support this song length.');
  apiKey = await resolveProviderKey('googleAIStudio', apiKey, { secretProvider, runtime });
  const response = await providerFetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST', headers: {'x-goog-api-key': apiKey, 'Content-Type': 'application/json', 'Api-Revision': '2026-05-20'}, signal: AbortSignal.timeout(timeout),
    body: JSON.stringify({model, input: songPrompt(brief), store: false}),
  }).catch(error => {
    if (error instanceof HttpsError) throw error;
    throw new SongCreationError(['TimeoutError', 'AbortError'].includes(error.name)
      ? 'The music service took too long. Your lyrics are kept.'
      : 'The music service could not be reached. Your lyrics are kept.');
  });
  if (!response.ok) {
    // Never forward provider bodies: they can contain prompt content or credentials.
    const details = await response.json().catch(() => ({}));
    const providerCode = details?.error?.code;
    const blocked = providerCode === 'content_blocked';
    throw new SongCreationError(blocked
      ? 'The music service blocked these lyrics. Try different original wording, then review the lyrics again. Your lyrics are kept.'
      : response.status === 429
        ? 'Song creation is busy or its allowance has been reached. Try later.'
        : [401,403,404].includes(response.status)
          ? 'Song creation needs an administrator to check the service connection and billing.'
          : 'The music service could not create this song. Your lyrics are kept.');
  }
  const data = await response.json().catch(() => { throw new SongCreationError('The music service returned an incomplete song. Your lyrics are kept.'); });
  const blocks = (data.steps ?? []).filter(s => s.type === 'model_output').flatMap(s => s.content ?? []);
  const audio = blocks.filter(b => b.type === 'audio');
  // Lyria returns the complete generated track as one audio block. Do not silently drop chunks.
  if (audio.length !== 1 || typeof audio[0].data !== 'string' || audio[0].data.length > 16_000_000) throw Error('The music service returned an incomplete song. Your lyrics are kept.');
  const bytes = Buffer.from(audio[0].data, 'base64');
  if (bytes.length < 100 || bytes.length > 12_000_000) throw Error('The music service returned an invalid audio file.');
  const mime = audio[0].mime_type ?? audio[0].mimeType ?? 'audio/mpeg';
  if (!['audio/mpeg','audio/mp3','audio/wav','audio/x-wav'].includes(mime)) throw Error('The music service returned an unsupported audio format.');
  return {bytes, mime, providerLyrics: blocks.filter(b=>b.type==='text').map(b=>b.text??'').join('\n').slice(0,12000)};
}

export async function checkMusicModel(model, { key, fetchImpl = trackedFetch, timeout = 90000 } = {}) {
  if (ELEVEN_MUSIC_MODELS.includes(model)) return checkElevenMusicModel(model, { key, fetchImpl, timeout });
  if (!['lyria-3-clip-preview', 'lyria-3.5'].includes(model)) throw new SongCreationError('The selected music model is not supported.');
  const brief = { duration: model === 'lyria-3-clip-preview' ? 30 : 60, lyrics: 'Hello.', style: 'Soft acoustic', delivery: 'Solo singer', audience: 'Adults', level: 'A1', focus: '' };
  // A connection check tests exactly the candidate key, even in a live runtime.
  await generateSong(key, brief, fetchImpl, { modelResolver: async () => model, secretProvider: async () => key, timeout });
  return { available: true, model };
}
