import {beginAttempt,settleAttempt} from '../costs/ledger.js';
import {normaliseUsage} from '../costs/pricing.js';
import WebSocket from 'ws';
import { markCostFailure } from '../costs/context.js';
import { GOOGLE_SPEECH_MODELS, generateGoogleSpeech } from './google.js';
import { OPENAI_AUDIO_MODELS, generateOpenAISpeech, checkOpenAISpeechModel } from './openai-tts.js';
import { prepareSpeechScript, speechInstructions, transcriptReadsDirection, VOICES, SPEECH_ACTIONS } from './contract.js';
import { MEDIA_ACTIONS } from '../ai/models.js';
import { liveMediaModelFor } from '../ai/live-routing.js';
import { readProviderSecret, resolveProviderKey } from '../ai/provider-secrets.js';
import { GenerationError } from '../ai/errors.js';
import { trimTake, weakForms } from './talk.js';
import { ELEVEN_SPEECH_MODELS, generateElevenSpeech, checkElevenSpeechModel } from './elevenlabs.js';

export const SPEECH_MODELS = ['gpt-realtime-2.1-mini', 'gpt-realtime-2.1'];

// Realtime failures can arrive as an error event or inside response.done.
// Use fixed categories only; provider messages may contain account details.
function speechProviderFailure(details) {
  const values = [details?.code, details?.type];
  const has = codes => values.some(value => codes.includes(value));
  const reason = has(['credit_balance_exhausted', 'insufficient_quota', 'billing_hard_limit_reached', 'billing_not_active']) ? 'billing'
    : has(['invalid_api_key', 'authentication_error']) ? 'credentials'
    : has(['model_not_found', 'model_not_available']) ? 'model_access'
    : has(['permission_denied', 'permission_error', 'unsupported_country_region_territory']) ? 'access'
    : has(['rate_limit_exceeded', 'rate_limit_error']) ? 'rate_limit'
    : has(['invalid_request_error', 'invalid_request', 'invalid_value', 'invalid_parameter', 'unknown_parameter', 'missing_required_parameter']) ? 'request'
    : 'provider';
  const error = new GenerationError(reason);
  // Preserve the recording editor's existing recovery message.
  if (reason === 'billing') error.code = 'voice-credit-exhausted';
  return error;
}

export { transcriptReadsDirection } from './contract.js';

// One session per utterance keeps speakers' voices independent. PCM is returned without
// lossy encoding; the editor resamples to its project rate and encodes only when saving.
async function generateSpeechTake(key, request, { Socket = WebSocket, timeout = 85000, modelResolver = liveMediaModelFor, fetchImpl, readSecret = readProviderSecret, openaiSecretProvider, googleTokenProvider, googleProjectId, action = 'recording_speech' } = {}) {
  const prepared = prepareSpeechScript(request.text);
  if (!prepared.spoken) throw Error('Add words to speak as well as delivery directions.');
  if (!SPEECH_ACTIONS.includes(action)) throw new GenerationError('request');
  const model = await modelResolver(action, 'gpt-realtime-2.1-mini');
  if (!MEDIA_ACTIONS.find(entry => entry.id === action)?.models.includes(model)) throw new GenerationError('model_access');
  if (request.expectedModel && request.expectedModel !== model) {
    const error = Error('The voice model has changed. Reload the voice choices before creating this take.');
    error.code = 'speech-route-changed'; throw error;
  }
  // Leave room for the voice-catalogue lookup and settlement inside the
  // callable's 100-second deadline.
  if (ELEVEN_SPEECH_MODELS.includes(model)) return generateElevenSpeech(await readSecret('elevenlabs'), request, { model, fetchImpl, action, timeout: Math.min(timeout, 70000) });
  if (GOOGLE_SPEECH_MODELS.includes(model)) return generateGoogleSpeech(request, { model, fetchImpl, action, tokenProvider: googleTokenProvider, project: googleProjectId, timeout: Math.min(timeout, 70000) });
  if (OPENAI_AUDIO_MODELS.includes(model)) return generateOpenAISpeech(key, request, { model, fetchImpl, openaiSecretProvider, action, timeout: Math.min(timeout, 70000) });
  if (!SPEECH_MODELS.includes(model)) throw Error('The selected voice model is not supported by this recording editor.');
  if (!VOICES.includes(request.voice)) throw Error('The voice provider has changed. Choose an OpenAI voice before creating this take.');
  const currentKey = await resolveProviderKey('openai', key, { secretProvider: openaiSecretProvider });
  const attempt=await beginAttempt({provider:'openai',model,ceilingMicroUsd:model === 'gpt-realtime-2.1' ? 500000 : 100000,metadata:{action}});
  let billingResponse;
  return new Promise((resolve, reject) => {
    const socket = new Socket(`wss://api.openai.com/v1/realtime?model=${encodeURIComponent(model)}`, { headers: { Authorization: `Bearer ${currentKey}` } });
    let finished = false, requested = false, bytes = 0, transcript = '';
    const chunks = [];
    const finish = async (error, result) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      socket.close();
      try {await settleAttempt(attempt,{usage:normaliseUsage(model,billingResponse),status:error?'failed':'success',providerRequestId:billingResponse?.id??null,failureCode:error instanceof GenerationError?error.reason:null});error ? reject(error) : resolve(result);} catch {reject(Error('The take could not be saved in AI cost tracking.'));}
    };
    const timer = setTimeout(() => finish(Error('Speech generation timed out. Try a shorter line.')), timeout);
    socket.on('error', () => finish(Error('The voice service could not connect. Please try again.')));
    socket.on('close', () => { if (!finished) finish(Error('The voice connection ended before the take was ready.')); });
    socket.on('message', raw => {
      try {
        const event = JSON.parse(raw.toString());
        if (event.type === 'session.created') socket.send(JSON.stringify({ type: 'session.update', session: {
          type: 'realtime', output_modalities: ['audio'], instructions: speechInstructions(request, prepared.cues),
          audio: { input: { turn_detection: null }, output: { format: { type: 'audio/pcm', rate: 24000 }, voice: request.voice } },
        } }));
        if (event.type === 'session.updated' && !requested) {
          requested = true;
          socket.send(JSON.stringify({ type: 'conversation.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text: `Perform only this script:\n${prepared.spoken}` }] } }));
          socket.send(JSON.stringify({ type: 'response.create', response: { output_modalities: ['audio'], max_output_tokens: 2048 } }));
        }
        if (event.type === 'response.output_audio.delta') {
          const chunk = Buffer.from(event.delta, 'base64');
          bytes += chunk.length;
          if (bytes > 2_880_000) return finish(Error('That take is too long. Split it into shorter utterances.'));
          chunks.push(chunk);
        }
        if (event.type === 'response.output_audio_transcript.done') transcript = event.transcript ?? '';
        if (event.type === 'error') {
          return finish(speechProviderFailure(event.error));
        }
        if (event.type === 'response.done') {
          billingResponse=event.response;
          // A failed response is terminal even when no separate error event was sent.
          // https://developers.openai.com/api/reference/resources/realtime/server-events
          if (event.response?.status === 'failed' && event.response?.status_details?.error) return finish(speechProviderFailure(event.response.status_details.error));
          if (event.response?.status === 'incomplete' && event.response?.status_details?.reason === 'max_output_tokens') return finish(new GenerationError('output_limit'));
          if (event.response?.status === 'incomplete' && event.response?.status_details?.reason === 'content_filter') return finish(new GenerationError('refusal'));
          if (event.response?.status !== 'completed' || bytes < 4800 || bytes % 2) return finish(Error('The voice service did not finish this take. Try a shorter line.'));
          // Audio-only responses should include a transcript. Without it, we cannot
          // check whether a delivery cue was spoken or whether the take matches the script.
          if (!transcript.trim()) return finish(Error('The voice service could not check the spoken words. Create this take again; your script is still here.'));
          if (transcriptReadsDirection(transcript, prepared.spoken, prepared.cues)) return finish(Error('The voice read a delivery direction aloud. Create this take again; your script is still here.'));
          finish(null, { pcm: Buffer.concat(chunks).toString('base64'), rate: 24000, transcript });
        }
      } catch { finish(Error('The voice service returned an unreadable take. Please try again.')); }
    });
  });
}

export async function generateSpeech(key, request, options) {
  try {
    if (request.way !== 'messy') return await generateSpeechTake(key, request, options);
    // Fast and messy: the voice is sent what is really said (gonna), and the quiet at the ends of a take goes, so people
    // can talk over each other. The script everyone reads keeps its normal spelling.
    const take = await generateSpeechTake(key, { ...request, text: weakForms(request.text) }, options);
    return { ...take, pcm: trimTake(Buffer.from(take.pcm, 'base64')).toString('base64') };
  }
  catch (error) { markCostFailure(); throw error; }
}

// An explicit administrator check uses one short, non-private utterance.
export async function checkSpeechModel(model, { key, Socket, fetchImpl, timeout = 45000 } = {}) {
  if (!key) throw Error('The voice service key is not configured.');
  if (OPENAI_AUDIO_MODELS.includes(model)) return checkOpenAISpeechModel(model, { key, fetchImpl, timeout });
  if (ELEVEN_SPEECH_MODELS.includes(model)) return checkElevenSpeechModel(model, { key, fetchImpl, timeout });
  const result = await generateSpeech(key, { text: 'Hello.', voice: 'marin', accent: '', direction: '' }, {
    ...(Socket ? { Socket } : {}), timeout, modelResolver: async () => model, openaiSecretProvider: async () => key,
  });
  return { available: true, model, rate: result.rate };
}
