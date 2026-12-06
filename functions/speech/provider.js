import {beginAttempt,settleAttempt} from '../costs/ledger.js';
import {normaliseUsage} from '../costs/pricing.js';
import WebSocket from 'ws';
import { prepareSpeechScript, speechInstructions, VOICES } from './contract.js';
import { liveMediaModelFor } from '../ai/live-routing.js';
import { readProviderSecret, resolveProviderKey } from '../ai/provider-secrets.js';
import { ELEVEN_SPEECH_MODELS, generateElevenSpeech, checkElevenSpeechModel } from './elevenlabs.js';

export const SPEECH_MODELS = ['gpt-realtime-2.1-mini', 'gpt-realtime-2.1'];

export function transcriptReadsDirection(transcript, spoken, cues) {
  const tokens = value => (value.toLowerCase().match(/[\p{L}]+/gu) || []);
  const heard = tokens(transcript), expected = tokens(spoken);
  const occurrences = (source, phrase) => source.reduce((count, word, index) =>
    count + (word === phrase[0] && phrase.every((part, offset) => source[index + offset] === part) ? 1 : 0), 0);
  const wordCount = (source, word) => source.filter(part => part === word).length;
  return cues.some(({ direction }) => {
    const cue = tokens(direction);
    if (!cue.length) return false;
    if (occurrences(heard, cue) > occurrences(expected, cue)) return true;
    // The voice can read only part of a multi-word direction. Compare cue words
    // with the script so a legitimate use of the same word is still accepted.
    return cue.some(word => word.length >= 4 && wordCount(heard, word) > wordCount(expected, word));
  });
}

// One session per utterance keeps speakers' voices independent. PCM is returned without
// lossy encoding; the editor resamples to its project rate and encodes only when saving.
export async function generateSpeech(key, request, { Socket = WebSocket, timeout = 85000, modelResolver = liveMediaModelFor, fetchImpl, readSecret = readProviderSecret, openaiSecretProvider } = {}) {
  const prepared = prepareSpeechScript(request.text);
  if (!prepared.spoken) throw Error('Add words to speak as well as delivery directions.');
  const model = await modelResolver('recording_speech', 'gpt-realtime-2.1-mini');
  if (request.expectedModel && request.expectedModel !== model) {
    const error = Error('The voice model has changed. Reload the voice choices before creating this take.');
    error.code = 'speech-route-changed'; throw error;
  }
  // Leave room for the voice-catalogue lookup and settlement inside the
  // callable's 100-second deadline.
  if (ELEVEN_SPEECH_MODELS.includes(model)) return generateElevenSpeech(await readSecret('elevenlabs'), request, { model, fetchImpl, timeout: Math.min(timeout, 70000) });
  if (!SPEECH_MODELS.includes(model)) throw Error('The selected voice model is not supported by this recording editor.');
  if (!VOICES.includes(request.voice)) throw Error('The voice provider has changed. Choose an OpenAI voice before creating this take.');
  const currentKey = await resolveProviderKey('openai', key, { secretProvider: openaiSecretProvider });
  const attempt=await beginAttempt({provider:'openai',model,ceilingMicroUsd:model === 'gpt-realtime-2.1' ? 500000 : 100000});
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
      try {await settleAttempt(attempt,{usage:normaliseUsage(model,billingResponse),status:error?'failed':'success',providerRequestId:billingResponse?.id??null});error ? reject(error) : resolve(result);} catch {reject(Error('The take could not be saved in AI cost tracking.'));}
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
          if (event.error?.code === 'credit_balance_exhausted' || event.error?.type === 'insufficient_quota') {
            const failure = Error('The voice service has run out of credit.');
            failure.code = 'voice-credit-exhausted';
            return finish(failure);
          }
          return finish(Error('The voice service rejected this take. Please try again later.'));
        }
        if (event.type === 'response.done') {
          billingResponse=event.response;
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

// An explicit administrator check uses one short, non-private utterance.
export async function checkSpeechModel(model, { key, Socket, fetchImpl, timeout = 45000 } = {}) {
  if (!key) throw Error('The voice service key is not configured.');
  if (ELEVEN_SPEECH_MODELS.includes(model)) return checkElevenSpeechModel(model, { key, fetchImpl, timeout });
  const result = await generateSpeech(key, { text: 'Hello.', voice: 'marin', accent: '', direction: '' }, {
    ...(Socket ? { Socket } : {}), timeout, modelResolver: async () => model, openaiSecretProvider: async () => key,
  });
  return { available: true, model, rate: result.rate };
}
