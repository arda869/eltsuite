import { trackedFetch } from '../costs/fetch.js';
import { markCostFailure } from '../costs/context.js';
import { wavPCM } from './audio.js';
import { resolveProviderKey } from '../ai/provider-secrets.js';
import { GenerationError, httpFailure } from '../ai/errors.js';
import { prepareSpeechScript, speechInstructions, transcriptReadsDirection } from './contract.js';

// The active recorded-audio model uses Chat Completions. The older /audio/speech
// models retire on 6 January 2027 and are deliberately not new routing choices.
// https://developers.openai.com/api/docs/models/gpt-audio-1.5
export const OPENAI_AUDIO_MODELS = ['gpt-audio-1.5'];
export const OPENAI_AUDIO_VOICES = ['marin', 'cedar', 'coral', 'ash', 'sage', 'alloy', 'ballad', 'echo', 'shimmer', 'fable', 'nova', 'onyx'];
const invalidAudio = () => new GenerationError('output_validation');

export { wavPCM as openAIWavPCM } from './audio.js';

async function performOpenAISpeech(key, request, { model = 'gpt-audio-1.5', action = 'recording_speech', fetchImpl = trackedFetch, timeout = 70000, openaiSecretProvider } = {}) {
  if (!OPENAI_AUDIO_MODELS.includes(model)) throw new GenerationError('model_access');
  if (!['recording_speech', 'lesson_speech'].includes(action)) throw new GenerationError('request');
  if (!OPENAI_AUDIO_VOICES.includes(request.voice)) throw Error('The voice provider has changed. Choose a compatible OpenAI voice before creating this take.');
  if (typeof request.text !== 'string' || !request.text.trim() || request.text.length > 1200
    || typeof request.accent !== 'string' || request.accent.length > 100 || typeof request.direction !== 'string' || request.direction.length > 600) throw new GenerationError('input_limit');
  const prepared = prepareSpeechScript(request.text);
  if (!prepared.spoken) throw Error('Add words to speak as well as delivery directions.');
  const currentKey = await resolveProviderKey('openai', key, { secretProvider: openaiSecretProvider });
  let response;
  try {
    response = await fetchImpl('https://api.openai.com/v1/chat/completions', {
      costMetadata: { action }, method: 'POST', headers: { Authorization: `Bearer ${currentKey}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(timeout), body: JSON.stringify({ model, store: false, n: 1, max_completion_tokens: 2048,
        modalities: ['text', 'audio'], audio: { voice: request.voice, format: 'wav' }, messages: [
          { role: 'system', content: speechInstructions(request, prepared.cues) },
          { role: 'user', content: `Perform only this script:\n${prepared.spoken}` },
        ] }),
    });
  } catch (error) {
    if (error?.code === 'resource-exhausted') throw error;
    throw new GenerationError(['TimeoutError', 'AbortError'].includes(error?.name) ? 'timeout' : 'connection');
  }
  let data;
  try { data = await response.json(); } catch { throw new GenerationError(response.ok ? 'incomplete' : 'provider'); }
  if (!response.ok) {
    const error = httpFailure(response.status, data?.error?.code);
    if (error.reason === 'billing') error.code = 'voice-credit-exhausted';
    throw error;
  }
  const choice = data?.choices?.[0];
  if (choice?.finish_reason === 'length') throw new GenerationError('output_limit');
  if (choice?.finish_reason === 'content_filter' || choice?.message?.refusal) throw new GenerationError('refusal');
  if (!Array.isArray(data?.choices) || data.choices.length !== 1 || choice?.finish_reason !== 'stop') throw new GenerationError('incomplete');
  const audio = choice.message?.audio, transcript = audio?.transcript;
  if (typeof transcript !== 'string' || !transcript.trim() || transcript.length > 12000) throw invalidAudio();
  const result = wavPCM(audio?.data);
  // Both the recording editor and automated lesson-media worker consume 24 kHz
  // PCM. A successful probe must verify that contract before the model is ready.
  if (result.rate !== 24000) throw invalidAudio();
  if (transcriptReadsDirection(transcript, prepared.spoken, prepared.cues)) throw Error('The voice read a delivery direction aloud. Create this take again; your script is still here.');
  return { ...result, transcript: transcript.trim() };
}

export async function generateOpenAISpeech(key, request, options) {
  try { return await performOpenAISpeech(key, request, options); }
  catch (error) { markCostFailure(); throw error; }
}

export async function checkOpenAISpeechModel(model, { key, fetchImpl, timeout = 45000 } = {}) {
  const result = await generateOpenAISpeech(key, { text: 'Hello.', voice: 'marin', accent: '', direction: '' }, {
    model, fetchImpl, timeout, openaiSecretProvider: async () => key,
  });
  return { available: true, model, rate: result.rate };
}
