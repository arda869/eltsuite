import { HttpsError } from 'firebase-functions/v2/https';

// Only the runtime service account can read these keys. Never return them to a client.
export const PROVIDER_SECRETS = Object.freeze({
  openai: 'OPENAI_API_KEY', googleAIStudio: 'GEMINI_API_KEY', runway: 'RUNWAYML_API_SECRET',
  deepseek: 'ELT_LAB_DEEPSEEK_API_KEY', elevenlabs: 'ELT_LAB_ELEVENLABS_API_KEY',
  anthropic: 'ELT_LAB_ANTHROPIC_API_KEY',
});
const credentialError = (code, message, status) => new HttpsError(code, message, { credentialStatus: status });
function secretName(provider) {
  if (!Object.hasOwn(PROVIDER_SECRETS, provider)) throw credentialError('invalid-argument', 'Choose a supported provider.', 'missing');
  return PROVIDER_SECRETS[provider];
}
function versionNumber(provider, name) {
  const match = typeof name === 'string' && new RegExp('^projects/[a-zA-Z0-9-]+/secrets/' + secretName(provider) + '/versions/([0-9]+)$').exec(name);
  return match ? match[1] : null;
}
const projectId = () => process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT || 'lesson-lit';
async function googleToken(fetchImpl = fetch) {
  const response = await fetchImpl('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', {
    headers: { 'Metadata-Flavor': 'Google' }, signal: AbortSignal.timeout(8000),
  }).catch(() => { throw credentialError('unavailable', 'The server could not reach Secret Manager. Try again shortly.', 'storage_error'); });
  if (!response.ok) throw credentialError('failed-precondition', 'The server cannot access its Secret Manager identity.', 'storage_error');
  const body = await response.json();
  if (typeof body.access_token !== 'string') throw credentialError('failed-precondition', 'The server cannot access its Secret Manager identity.', 'storage_error');
  return body.access_token;
}

async function secretRequest(path, { method = 'GET', body, fetchImpl = fetch } = {}) {
  const token = await googleToken(fetchImpl);
  const response = await fetchImpl('https://secretmanager.googleapis.com/v1/' + path, {
    method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(15000),
  }).catch(() => { throw credentialError('unavailable', 'The server could not reach Secret Manager. Try again shortly.', 'storage_error'); });
  return response;
}

export async function storeProviderSecret(provider, value, fetchImpl = fetch) {
  const name = secretName(provider), parent = `projects/${projectId()}`;
  const response = await secretRequest(`${parent}/secrets/${name}:addVersion`, {
    method: 'POST', body: { payload: { data: Buffer.from(value, 'utf8').toString('base64') } }, fetchImpl,
  });
  if (!response.ok) throw credentialError('failed-precondition', 'The server cannot save the key securely. Check its Secret Manager permissions.', 'storage_error');
  const created = await response.json();
  const version = versionNumber(provider, created.name);
  if (!version) throw credentialError('failed-precondition', 'The saved key version could not be confirmed.', 'storage_error');
  return { version };
}

export async function readProviderSecret(provider, fetchImpl = fetch) {
  const name = secretName(provider);
  const response = await secretRequest(`projects/${projectId()}/secrets/${name}/versions/latest:access`, { fetchImpl });
  if (response.status === 404 || response.status === 400) {
    const body = await response.json().catch(() => ({}));
    if (response.status === 404) throw credentialError('failed-precondition', 'No saved key is available. Add a key to connect this provider.', 'missing');
    if (body.error?.status === 'FAILED_PRECONDITION') {
      const versionResponse = await secretRequest(`projects/${projectId()}/secrets/${name}/versions/latest`, { fetchImpl });
      const version = versionResponse.ok ? await versionResponse.json() : {};
      if (['DESTROYED', 'DESTROY_SCHEDULED'].includes(version.state)) throw credentialError('failed-precondition', 'No saved key is available. Add a key to connect this provider.', 'missing');
      throw credentialError('failed-precondition', 'The saved key version is unavailable or disabled in Secret Manager. Edit the saved key or review its server configuration.', 'storage_error');
    }
  }
  if (!response.ok) throw credentialError('failed-precondition', 'The server cannot read the saved key. Check its Secret Manager permissions.', 'storage_error');
  const body = await response.json();
  const encoded = body.payload?.data;
  if (typeof encoded !== 'string') throw credentialError('failed-precondition', 'The saved key could not be read securely.', 'storage_error');
  return Buffer.from(encoded, 'base64').toString('utf8');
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
  const response = await secretRequest(`projects/${projectId()}/secrets/${secretName(provider)}/versions/latest`, { fetchImpl });
  if (response.status === 404) return { stored: false, status: 'missing', version: null };
  if (!response.ok) throw credentialError('failed-precondition', 'The saved key status could not be checked. Review Secret Manager permissions.', 'storage_error');
  const body = await response.json();
  const version = versionNumber(provider, body.name);
  if (!version) throw credentialError('failed-precondition', 'The saved key status could not be checked securely.', 'storage_error');
  if (['DESTROYED', 'DESTROY_SCHEDULED'].includes(body.state)) return { stored: false, status: 'missing', version };
  if (body.state === 'ENABLED') return { stored: true, status: 'not_checked', version };
  if (body.state === 'DISABLED') return { stored: true, status: 'storage_error', version };
  throw credentialError('failed-precondition', 'The saved key version has an unsupported state.', 'storage_error');
}

export async function destroyProviderSecret(provider, fetchImpl = fetch) {
  const parent = `projects/${projectId()}/secrets/${secretName(provider)}`;
  let pageToken = '', versions = [], seen = 0;
  // Remove previous replacement versions too, so no locally stored copy remains usable.
  do {
    const response = await secretRequest(`${parent}/versions?pageSize=100${pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : ''}`, { fetchImpl });
    if (response.status === 404) return;
    if (!response.ok) throw credentialError('failed-precondition', 'The saved key could not be deleted. Check Secret Manager permissions.', 'storage_error');
    const body = await response.json();
    const page = body.versions || [];
    if (!Array.isArray(page) || page.some(version => typeof version.name !== 'string' || !new RegExp('^projects/[a-zA-Z0-9-]+/secrets/' + secretName(provider) + '/versions/[0-9]+$').test(version.name)))
      throw credentialError('failed-precondition', 'Secret Manager returned an unexpected version. Nothing was marked as deleted.', 'storage_error');
    versions.push(...page.filter(version => version.state !== 'DESTROYED'));
    seen += page.length;
    pageToken = body.nextPageToken || '';
    if (seen > 1000) throw credentialError('failed-precondition', 'There are too many saved key versions to remove in one request. Contact your administrator.', 'storage_error');
  } while (pageToken);
  for (let i = 0; i < versions.length; i += 10) {
    const results = await Promise.all(versions.slice(i, i + 10).map(version => secretRequest(version.name + ':destroy', {
      method: 'POST', body: version.etag ? { etag: version.etag } : {}, fetchImpl,
    })));
    if (results.some(response => !response.ok && response.status !== 404)) throw credentialError('failed-precondition', 'Some saved key versions could not be deleted. Try again; the provider has not been marked as disconnected.', 'storage_error');
  }
}
