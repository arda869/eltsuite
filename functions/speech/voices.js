import { VOICES } from './contract.js';
import { liveMediaModelFor } from '../ai/live-routing.js';
import { readProviderSecret } from '../ai/provider-secrets.js';
import { ELEVEN_SPEECH_MODELS, elevenVoiceOptions } from './elevenlabs.js';

export async function getVoiceConfiguration({ modelResolver = liveMediaModelFor, readSecret = readProviderSecret, fetchImpl } = {}) {
  const model = await modelResolver('recording_speech', 'gpt-realtime-2.1-mini');
  if (ELEVEN_SPEECH_MODELS.includes(model)) {
    const voices = await elevenVoiceOptions(await readSecret('elevenlabs'), { model, fetchImpl });
    if (!voices.length) throw Error('No compatible ElevenLabs voices are available. Ask a super admin to check the voice connection.');
    return { provider: 'ElevenLabs', model, voices, supportsAccent: false, supportsDirections: false };
  }
  if (!['gpt-realtime-2.1-mini', 'gpt-realtime-2.1'].includes(model)) throw Error('The selected voice model is not supported.');
  return { provider: 'OpenAI', model, voices: VOICES.map(id => ({ id, label: id[0].toUpperCase() + id.slice(1) })), supportsAccent: true, supportsDirections: true };
}
