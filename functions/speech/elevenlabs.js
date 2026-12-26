import { trackedFetch } from '../costs/fetch.js';
import { markCostFailure } from '../costs/context.js';
import { prepareSpeechScript } from './contract.js';
import { voiceSettings } from './ways.js';

export const ELEVEN_SPEECH_MODELS = ['eleven_v4', 'eleven_v3', 'eleven_multilingual_v2', 'eleven_flash_v2_5', 'eleven_flash_v2'];
// The models known to take a speed. The others keep their own pace, and only the turns and the mix change.
const PACED = ['eleven_multilingual_v2', 'eleven_flash_v2_5', 'eleven_flash_v2'];
const voiceId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{10,80}$/.test(value);
const serviceError = () => Error('ElevenLabs could not complete this request. Ask a super admin to check the selected model, key permissions and allowance.');

// Only provider default voices are exposed to teachers. Private voice clones and
// account metadata never leave the server, and OpenAI voice names are not remapped.
export async function elevenVoiceOptions(key, { fetchImpl = trackedFetch, model } = {}) {
  if (!key) throw serviceError();
  const response = await fetchImpl('https://api.elevenlabs.io/v2/voices?page_size=100&voice_type=default&include_custom_rates=false&include_total_count=false', {
    headers: { 'xi-api-key': key }, signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw serviceError();
  const data = await response.json();
  if (!Array.isArray(data.voices)) throw serviceError();
  return data.voices.filter(voice => voiceId(voice.voice_id) && !['BAN', 'CAPTCHA', 'ENTERPRISE_BAN', 'ENTERPRISE_CAPTCHA'].includes(voice.safety_control)
    && (!Array.isArray(voice.high_quality_base_model_ids) || !voice.high_quality_base_model_ids.length || voice.high_quality_base_model_ids.includes(model)))
    .slice(0, 100).map(voice => {
      let previewURL;
      try { const url = new URL(voice.preview_url); if (url.protocol === 'https:') previewURL = url.href; } catch {}
      return { id: `elevenlabs:${voice.voice_id}`, label: String(voice.name || 'ElevenLabs voice').slice(0, 100),
        ...(previewURL ? { previewURL } : {}), ...(typeof voice.labels?.accent === 'string' ? { nativeAccent: voice.labels.accent.slice(0, 80) } : {}) };
    });
}

async function generateElevenTake(key, request, { model, fetchImpl = trackedFetch, timeout = 85000, verifyVoice = true, action = 'recording_speech' } = {}) {
  if (!key || !ELEVEN_SPEECH_MODELS.includes(model)) throw serviceError();
  const id = typeof request.voice === 'string' && request.voice.startsWith('elevenlabs:') ? request.voice.slice(11) : '';
  if (!voiceId(id)) throw Error('The voice provider has changed. Choose an ElevenLabs voice before creating this take.');
  if (verifyVoice && !(await elevenVoiceOptions(key, { fetchImpl, model })).some(voice => voice.id === request.voice)) {
    throw Error('This ElevenLabs voice is no longer available. Choose another voice.');
  }
  const prepared = prepareSpeechScript(request.text);
  if (!prepared.spoken) throw Error('Add words to speak as well as delivery directions.');
  // These APIs do not accept freeform accent/direction instructions. The composer
  // explicitly explains that the selected native voice determines performance.
  // Cues are removed rather than spoken as part of the teacher's script.
  const settings = PACED.includes(model) ? voiceSettings(request.way) : null;
  const response = await fetchImpl(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(id)}/with-timestamps?output_format=pcm_24000`, {
    method: 'POST', headers: { 'xi-api-key': key, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(timeout),
    body: JSON.stringify({ text: prepared.spoken, model_id: model, ...(settings ? { voice_settings: settings } : {}) }),
    costMetadata: { action },
  });
  if (!response.ok) throw serviceError();
  const data = await response.json();
  if (typeof data.audio_base64 !== 'string' || data.audio_base64.length > 3_840_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data.audio_base64)) throw Error('ElevenLabs returned an incomplete take.');
  const pcm = Buffer.from(data.audio_base64, 'base64'), alignment = data.normalized_alignment ?? data.alignment;
  if (pcm.length < 4800 || pcm.length > 2_880_000 || pcm.length % 2) throw Error('ElevenLabs returned an invalid take. Try a shorter line.');
  const chars = alignment?.characters, starts = alignment?.character_start_times_seconds, ends = alignment?.character_end_times_seconds;
  if (!Array.isArray(chars) || !chars.length || chars.length > 12000 || !chars.every(c => typeof c === 'string')
    || !Array.isArray(starts) || !Array.isArray(ends) || chars.length !== starts.length || chars.length !== ends.length
    || starts.some((start, i) => !Number.isFinite(start) || start < 0 || !Number.isFinite(ends[i]) || ends[i] < start || ends[i] > pcm.length / 48000 + 0.5)) {
    throw Error('ElevenLabs did not return usable word timing. Create this take again.');
  }
  const transcript = chars.join('').trim();
  if (!transcript) throw Error('ElevenLabs returned an empty take.');
  return { pcm: pcm.toString('base64'), rate: 24000, transcript };
}

export async function generateElevenSpeech(key, request, options) {
  try { return await generateElevenTake(key, request, options); }
  catch (error) { markCostFailure(); throw error; }
}

export async function checkElevenSpeechModel(model, { key, fetchImpl = trackedFetch, timeout = 45000 } = {}) {
  const voices = await elevenVoiceOptions(key, { fetchImpl, model });
  if (!voices.length) throw Error('No compatible default ElevenLabs voices are available.');
  await generateElevenSpeech(key, { voice: voices[0].id, text: 'Hello.', accent: '', direction: '' }, { model, fetchImpl, timeout, verifyVoice: false });
  return { available: true, model, rate: 24000 };
}
