import { HttpsError } from 'firebase-functions/v2/https';

// The server's key store: Google Secret Manager, read and written through REST on each request.
// Nothing here is bound to a function at deploy (secrets: []), so a key can be added, changed or
// removed without a redeploy, and a slot with no key yet never stops a function from starting.
// Only the runtime service account can read the values. Never return them to a browser and never
// log them. Every failure carries details.credentialStatus: 'missing' or 'storage_error'.
//
// Callers name a slot (the secret's id). functions/ai/provider-secrets.js keeps the AI providers'
// slots and wording; functions/stock/keys.js keeps the stock services' slots.

export const secretError = (code, message, status) => new HttpsError(code, message, { credentialStatus: status });

// A slot's name goes into an address and a pattern, so only a plain name is accepted.
const SLOT = /^[A-Za-z0-9_-]{1,255}$/;
function slot(name) {
  if (typeof name !== 'string' || !SLOT.test(name)) throw secretError('invalid-argument', 'Choose a supported key slot.', 'missing');
  return name;
}
const versionPattern = (name, capture) => new RegExp('^projects/[a-zA-Z0-9-]+/secrets/' + slot(name) + '/versions/' + (capture ? '([0-9]+)' : '[0-9]+') + '$');
function versionNumber(name, path) {
  const match = typeof path === 'string' && versionPattern(name, true).exec(path);
  return match ? match[1] : null;
}
export const secretProject = () => process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT || 'lesson-lit';

async function googleToken(fetchImpl = fetch) {
  const response = await fetchImpl('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', {
    headers: { 'Metadata-Flavor': 'Google' }, signal: AbortSignal.timeout(8000),
  }).catch(() => { throw secretError('unavailable', 'The server could not reach Secret Manager. Try again shortly.', 'storage_error'); });
  if (!response.ok) throw secretError('failed-precondition', 'The server cannot access its Secret Manager identity.', 'storage_error');
  const body = await response.json();
  if (typeof body.access_token !== 'string') throw secretError('failed-precondition', 'The server cannot access its Secret Manager identity.', 'storage_error');
  return body.access_token;
}

async function secretRequest(path, { method = 'GET', body, fetchImpl = fetch } = {}) {
  const token = await googleToken(fetchImpl);
  const response = await fetchImpl('https://secretmanager.googleapis.com/v1/' + path, {
    method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(15000),
  }).catch(() => { throw secretError('unavailable', 'The server could not reach Secret Manager. Try again shortly.', 'storage_error'); });
  return response;
}

// Adds a version. Fails with storage_error if the slot does not exist (404) or the server may not
// add versions to it (403): set-up makes the slot and its permissions before the callable is used.
export async function storeSecret(name, value, fetchImpl = fetch) {
  const parent = `projects/${secretProject()}`;
  const response = await secretRequest(`${parent}/secrets/${slot(name)}:addVersion`, {
    method: 'POST', body: { payload: { data: Buffer.from(value, 'utf8').toString('base64') } }, fetchImpl,
  });
  if (!response.ok) throw secretError('failed-precondition', 'The server cannot save the key securely. Check its Secret Manager permissions.', 'storage_error');
  const created = await response.json();
  const version = versionNumber(name, created.name);
  if (!version) throw secretError('failed-precondition', 'The saved key version could not be confirmed.', 'storage_error');
  return { version };
}

export async function readSecret(name, fetchImpl = fetch, { missing = 'No saved key is available.' } = {}) {
  const response = await secretRequest(`projects/${secretProject()}/secrets/${slot(name)}/versions/latest:access`, { fetchImpl });
  if (response.status === 404 || response.status === 400) {
    const body = await response.json().catch(() => ({}));
    if (response.status === 404) throw secretError('failed-precondition', missing, 'missing');
    if (body.error?.status === 'FAILED_PRECONDITION') {
      const versionResponse = await secretRequest(`projects/${secretProject()}/secrets/${name}/versions/latest`, { fetchImpl });
      const version = versionResponse.ok ? await versionResponse.json() : {};
      if (['DESTROYED', 'DESTROY_SCHEDULED'].includes(version.state)) throw secretError('failed-precondition', missing, 'missing');
      throw secretError('failed-precondition', 'The saved key version is unavailable or disabled in Secret Manager. Edit the saved key or review its server configuration.', 'storage_error');
    }
  }
  if (!response.ok) throw secretError('failed-precondition', 'The server cannot read the saved key. Check its Secret Manager permissions.', 'storage_error');
  const body = await response.json();
  const encoded = body.payload?.data;
  if (typeof encoded !== 'string') throw secretError('failed-precondition', 'The saved key could not be read securely.', 'storage_error');
  return Buffer.from(encoded, 'base64').toString('utf8');
}

// Presence checks use version metadata only. They never retrieve key payloads.
// A slot that does not exist yet, or exists with no version yet, reads as no key (404).
export async function secretMetadata(name, fetchImpl = fetch) {
  const response = await secretRequest(`projects/${secretProject()}/secrets/${slot(name)}/versions/latest`, { fetchImpl });
  if (response.status === 404) return { stored: false, status: 'missing', version: null };
  if (!response.ok) throw secretError('failed-precondition', 'The saved key status could not be checked. Review Secret Manager permissions.', 'storage_error');
  const body = await response.json();
  const version = versionNumber(name, body.name);
  if (!version) throw secretError('failed-precondition', 'The saved key status could not be checked securely.', 'storage_error');
  if (['DESTROYED', 'DESTROY_SCHEDULED'].includes(body.state)) return { stored: false, status: 'missing', version };
  if (body.state === 'ENABLED') return { stored: true, status: 'not_checked', version };
  if (body.state === 'DISABLED') return { stored: true, status: 'storage_error', version };
  throw secretError('failed-precondition', 'The saved key version has an unsupported state.', 'storage_error');
}

export async function destroySecret(name, fetchImpl = fetch, { partial = 'Some saved key versions could not be deleted. Try again.' } = {}) {
  const parent = `projects/${secretProject()}/secrets/${slot(name)}`;
  let pageToken = '', versions = [], seen = 0;
  // Remove previous replacement versions too, so no locally stored copy remains usable.
  do {
    const response = await secretRequest(`${parent}/versions?pageSize=100${pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : ''}`, { fetchImpl });
    if (response.status === 404) return;
    if (!response.ok) throw secretError('failed-precondition', 'The saved key could not be deleted. Check Secret Manager permissions.', 'storage_error');
    const body = await response.json();
    const page = body.versions || [];
    if (!Array.isArray(page) || page.some(version => typeof version.name !== 'string' || !versionPattern(name, false).test(version.name)))
      throw secretError('failed-precondition', 'Secret Manager returned an unexpected version. Nothing was marked as deleted.', 'storage_error');
    versions.push(...page.filter(version => version.state !== 'DESTROYED'));
    seen += page.length;
    pageToken = body.nextPageToken || '';
    if (seen > 1000) throw secretError('failed-precondition', 'There are too many saved key versions to remove in one request. Contact your administrator.', 'storage_error');
  } while (pageToken);
  for (let i = 0; i < versions.length; i += 10) {
    const results = await Promise.all(versions.slice(i, i + 10).map(version => secretRequest(version.name + ':destroy', {
      method: 'POST', body: version.etag ? { etag: version.etag } : {}, fetchImpl,
    })));
    if (results.some(response => !response.ok && response.status !== 404)) throw secretError('failed-precondition', partial, 'storage_error');
  }
}
