import { VOICES } from './contract.js';
import { GOOGLE_VOICES } from './google-voices.js';
import { GOOGLE_SPEECH_MODELS } from './google.js';
import { OPENAI_AUDIO_MODELS, OPENAI_AUDIO_VOICES } from './openai-tts.js';
import { MEDIA_ACTIONS } from '../ai/models.js';
import { liveMediaModelFor } from '../ai/live-routing.js';
import { readProviderSecret } from '../ai/provider-secrets.js';
import { ELEVEN_SPEECH_MODELS, elevenVoiceOptions } from './elevenlabs.js';

export async function getVoiceConfiguration({ modelResolver = liveMediaModelFor, readSecret = readProviderSecret, fetchImpl, action = 'recording_speech' } = {}) {
  if (!['recording_speech', 'lesson_speech'].includes(action)) throw Error('The voice action is not supported.');
  const model = await modelResolver(action, 'gpt-realtime-2.1-mini');
  if (!MEDIA_ACTIONS.find(entry => entry.id === action)?.models.includes(model)) throw Error('The selected voice model is not supported for this action.');
  if (ELEVEN_SPEECH_MODELS.includes(model)) {
    const voices = await elevenVoiceOptions(await readSecret('elevenlabs'), { model, fetchImpl });
    if (!voices.length) throw Error('No compatible ElevenLabs voices are available. Ask a super admin to check the voice connection.');
    return { provider: 'ElevenLabs', model, voices, supportsAccent: false, supportsDirections: false };
  }
  if (GOOGLE_SPEECH_MODELS.includes(model)) return { provider: 'Google Cloud', model, voices: GOOGLE_VOICES, supportsAccent: true, supportsDirections: true };
  if (OPENAI_AUDIO_MODELS.includes(model)) return { provider: 'OpenAI', model, voices: OPENAI_AUDIO_VOICES.map(id => ({ id, label: id[0].toUpperCase() + id.slice(1) })), supportsAccent: true, supportsDirections: true };
  if (!['gpt-realtime-2.1-mini', 'gpt-realtime-2.1'].includes(model)) throw Error('The selected voice model is not supported.');
  return { provider: 'OpenAI', model, voices: VOICES.map(id => ({ id, label: id[0].toUpperCase() + id.slice(1) })), supportsAccent: true, supportsDirections: true };
}
