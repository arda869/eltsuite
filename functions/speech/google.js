import { trackedFetch } from '../costs/fetch.js';
import { markCostFailure } from '../costs/context.js';
import { googleAccessToken, googleProject } from '../ai/google-provider.js';
import { GenerationError, httpFailure } from '../ai/errors.js';
import { prepareSpeechScript, speechInstructions, validateSpeech } from './contract.js';
import { isGoogleVoice } from './google-voices.js';
import { wavPCM } from './audio.js';

export const GOOGLE_SPEECH_MODELS = [
  'gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts',
  'gemini-3.1-flash-tts-preview', 'gemini-2.5-flash-tts',
  'gemini-2.5-flash-lite-preview-tts', 'gemini-2.5-pro-tts',
];
const modernModels = new Set(GOOGLE_SPEECH_MODELS.slice(0, 2));
const invalidAudio = () => new GenerationError('output_validation');

export function googleSpeechBody(model, request) {
  if (!GOOGLE_SPEECH_MODELS.includes(model)) throw new GenerationError('model_access');
  validateSpeech(request);
  if (!isGoogleVoice(request.voice)) throw Error('The voice provider has changed. Choose a Google voice before creating this take.');
  const prepared = prepareSpeechScript(request.text), voice = request.voice.slice('google:'.length);
  const style = speechInstructions(request, prepared.cues);
  // 3.8 separates verbatim words from delivery metadata. Older models use the
  // documented prompt + transcript format and prebuiltVoiceConfig instead.
  // https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/text-to-speech/overview
  // https://docs.cloud.google.com/text-to-speech/docs/gemini-tts
  const modern = modernModels.has(model);
  return {
    contents: [{ role: 'user', parts: [modern
      ? { text: prepared.spoken, speechMetadata: { style } }
      : { text: `${style}\nRead only this script:\n${prepared.spoken}` }] }],
    generationConfig: {
      responseModalities: ['AUDIO'], maxOutputTokens: 2048,
      speechConfig: { voiceConfig: modern ? { voice } : { prebuiltVoiceConfig: { voiceName: voice } } },
    },
  };
}

export function googleSpeechPCM(inlineData) {
  const encoded = inlineData?.data, mime = inlineData?.mimeType?.toLowerCase();
  if (typeof encoded !== 'string' || encoded.length > 3_900_000 || encoded.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) throw invalidAudio();
  if (mime === 'audio/wav' || mime === 'audio/x-wav') {
    const result = wavPCM(encoded);
    if (result.rate !== 24000) throw invalidAudio();
    return result;
  }
  // Native legacy GenerateContent returns little-endian signed PCM16 at 24kHz.
  // Reject ambiguous or different rates instead of playing them at the wrong speed.
  if (!/^audio\/(?:l16|pcm)(?:;\s*(?:rate=24000|codec=pcm|channels=1))*$/.test(mime ?? '')) throw invalidAudio();
  const pcm = Buffer.from(encoded, 'base64');
  if (pcm.length < 4800 || pcm.length > 2_880_000 || pcm.length % 2) throw invalidAudio();
  return { pcm: pcm.toString('base64'), rate: 24000 };
}

function verifyUsage(data) {
  const usage = data?.usageMetadata;
  const input = usage?.promptTokenCount, output = usage?.candidatesTokenCount, total = usage?.totalTokenCount;
  if (![input, output, total].every(value => Number.isSafeInteger(value) && value >= 0)
    || input > 8192 || output > 2048 || input + output !== total
    || (usage.thoughtsTokenCount ?? 0) !== 0 || (usage.cachedContentTokenCount ?? 0) !== 0) throw new GenerationError('usage');
}

export async function generateGoogleSpeech(request, { model, action = 'recording_speech', fetchImpl = trackedFetch, tokenProvider = googleAccessToken, project, timeout = 70000 } = {}) {
  try {
    const body = googleSpeechBody(model, request);
    // UTF-8 bytes conservatively bound text tokens for this short utterance.
    if (Buffer.byteLength(JSON.stringify(body), 'utf8') > 8000) throw new GenerationError('input_limit');
    const projectId = project ?? googleProject();
    if (typeof projectId !== 'string' || !/^[a-z][a-z0-9-]{4,61}[a-z0-9]$/.test(projectId)) throw new GenerationError('access');
    const deadline = Date.now() + Math.min(Math.max(timeout, 1), 70000);
    let token;
    try { token = await tokenProvider({ timeoutMs: Math.min(8000, deadline - Date.now()) }); }
    catch { throw new GenerationError('access'); }
    if (typeof token !== 'string' || !token) throw new GenerationError('access');
    if (Date.now() >= deadline) throw new GenerationError('timeout');
    let response;
    try {
      response = await fetchImpl(`https://aiplatform.googleapis.com/v1/projects/${projectId}/locations/global/publishers/google/models/${model}:generateContent`, {
        method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body), signal: AbortSignal.timeout(Math.max(1, deadline - Date.now())),
        costMetadata: { action },
      });
    } catch (error) {
      if (error?.code === 'resource-exhausted') throw error;
      throw new GenerationError(['TimeoutError', 'AbortError'].includes(error?.name) ? 'timeout' : 'connection');
    }
    let data;
    try { data = await response.json(); } catch { throw new GenerationError(response.ok ? 'incomplete' : 'provider'); }
    if (!response.ok) throw response.status === 401 || response.status === 403 ? new GenerationError('access')
      : httpFailure(response.status, response.status === 404 ? 'model_not_found' : data?.error?.code);
    const candidate = data?.candidates?.[0];
    if (candidate?.finishReason === 'MAX_TOKENS') throw new GenerationError('output_limit');
    if (data?.promptFeedback?.blockReason || ['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST'].includes(candidate?.finishReason)) throw new GenerationError('refusal');
    if (!Array.isArray(data?.candidates) || data.candidates.length !== 1 || candidate.finishReason !== 'STOP') throw new GenerationError('incomplete');
    const parts = candidate.content?.parts;
    if (!Array.isArray(parts) || parts.length !== 1 || !parts[0]?.inlineData || parts[0]?.text !== undefined) throw invalidAudio();
    verifyUsage(data);
    // The audio provider supplies no independent transcription. Never label the
    // requested script as a verified record of what was actually spoken.
    return { ...googleSpeechPCM(parts[0].inlineData), transcript: '' };
  } catch (error) { markCostFailure(); throw error; }
}

export async function checkGoogleSpeechModel(model, options = {}) {
  const result = await generateGoogleSpeech({ text: 'Hello.', voice: 'google:Kore', accent: '', direction: '' }, {
    ...options, model, timeout: Math.min(options.timeout ?? 45000, 45000),
  });
  return { available: true, model, provider: 'Google Cloud', region: 'global', rate: result.rate };
}
