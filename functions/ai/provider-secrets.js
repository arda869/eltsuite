import { secretError, storeSecret, readSecret, secretMetadata, destroySecret } from '../secrets/secret-manager.js';

// Only the runtime service account can read these keys. Never return them to a client.
export const PROVIDER_SECRETS = Object.freeze({
  openai: 'OPENAI_API_KEY', googleAIStudio: 'GEMINI_API_KEY', runway: 'RUNWAYML_API_SECRET',
  deepseek: 'ELT_LAB_DEEPSEEK_API_KEY', elevenlabs: 'ELT_LAB_ELEVENLABS_API_KEY',
  anthropic: 'ELT_LAB_ANTHROPIC_API_KEY',
  // Azure Speech needs its key and the region the key belongs to. functions/pronunciation/service.js reads both.
  azureSpeech: 'ELT_AZURE_SPEECH_KEY', azureSpeechRegion: 'ELT_AZURE_SPEECH_REGION',
});
const credentialError = secretError;
const MISSING = 'No saved key is available. Add a key to connect this provider.';
function secretName(provider) {
  if (!Object.hasOwn(PROVIDER_SECRETS, provider)) throw credentialError('invalid-argument', 'Choose a supported provider.', 'missing');
  return PROVIDER_SECRETS[provider];
}

// The key store itself lives in functions/secrets/secret-manager.js, shared with the stock keys.
// These keep the AI providers' slot names and wording.
export async function storeProviderSecret(provider, value, fetchImpl = fetch) {
  return storeSecret(secretName(provider), value, fetchImpl);
}

export async function readProviderSecret(provider, fetchImpl = fetch) {
  return readSecret(secretName(provider), fetchImpl, { missing: MISSING });
}

// Production always resolves the current saved version, so edits take effect
// without redeployment and deletion cannot fall back to an old bound value.
// Local scripts and tests may supply synthetic keys or an explicit resolver.
export async function resolveProviderKey(provider, suppliedKey, { secretProvider, runtime = !!process.env.K_SERVICE } = {}) {
  const name = secretName(provider);
  const localKey = !runtime && (suppliedKey || process.env[name]);
  const value = secretProvider ? await secretProvider(provider) : runtime || !localKey ? await readProviderSecret(provider) : localKey;
  if (typeof value !== 'string' || !value.trim()) throw credentialError('failed-precondition', 'No saved key is available. Add a key to connect this provider.', 'missing');
  return value;
}

// Presence checks use version metadata only. They never retrieve key payloads.
export async function providerSecretMetadata(provider, fetchImpl = fetch) {
  return secretMetadata(secretName(provider), fetchImpl);
}

export async function destroyProviderSecret(provider, fetchImpl = fetch) {
  return destroySecret(secretName(provider), fetchImpl, { partial: 'Some saved key versions could not be deleted. Try again; the provider has not been marked as disconnected.' });
}
