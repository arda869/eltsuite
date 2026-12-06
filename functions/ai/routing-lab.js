import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { getFirestore } from 'firebase-admin/firestore';
import { isGenerationAdmin } from './allowance.js';
import { defineSecret } from 'firebase-functions/params';
import { randomUUID } from 'node:crypto';
import { AI_ACTIONS, AI_ACTION_GROUPS, TEXT_MODELS, ALL_MODELS, JOB_MODEL } from './models.js';
import { LIVE_ROUTING_DOCUMENT } from './live-routing.js';
import { checkGoogleModel } from './google-provider.js';
import { withCosts } from '../costs/callable.js';
import { storeProviderSecret as storeSecret, readProviderSecret as readSecret, destroyProviderSecret as destroySecret } from './provider-secrets.js';
export { destroyProviderSecret as destroySecret } from './provider-secrets.js';
const openaiKey = defineSecret('OPENAI_API_KEY');

const PROVIDERS = {
  deepseek: { secret: 'ELT_LAB_DEEPSEEK_API_KEY', url: 'https://api.deepseek.com/models', header: 'Authorization', prefix: 'Bearer ' },
  elevenlabs: { secret: 'ELT_LAB_ELEVENLABS_API_KEY', url: 'https://api.elevenlabs.io/v1/user', header: 'xi-api-key', prefix: '' },
};
const JOBS = {
  tasks: { live: 'openai:gpt-6.1-sol', candidates: ['deepseek:deepseek-v4-pro', 'deepseek:deepseek-flash'] },
  narration: { live: 'openai:gpt-realtime-2.1-mini', candidates: ['elevenlabs:eleven_v4', 'elevenlabs:eleven_v4_turbo'] },
  transcription: { live: 'openai:gpt-4o-transcribe-diarize', candidates: ['elevenlabs:scribe_v3'] },
  music: { live: 'google:lyria-3.5', candidates: ['elevenlabs:music'] },
  images: { live: 'openai:gpt-image-2.5-flare', candidates: ['google:gemini-3.1-flash-image'] },
};

const NON_ROUTABLE = [
  { id: 'video_rendering', label: 'Video rendering', model: 'Runway Gen 4.5', detail: 'The existing video renderer uses Runway Gen 4.5. Video planning and reference images have separate model choices.' },
  { id: 'song_separation', label: 'Vocal and instrumental separation', model: 'HTDemucs FT', detail: 'Runs a fixed separation model on the server to split generated songs into vocal and instrumental tracks.' },
  { id: 'import_ocr', label: 'Scanned document text recognition', model: 'Tesseract', detail: 'Runs locally in the browser to read scanned pages. Resource interpretation and picture checks have separate model choices.' },
];
const credentialError = (code, message, status) => new HttpsError(code, message, { credentialStatus: status });
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const credentialMetadata = snap => ({
  stored: snap.get('stored') === true || (snap.get('stored') !== false && snap.get('connected') === true),
  connected: snap.get('connected') === true,
  status: snap.get('status') || (snap.get('connected') === true ? 'verified' : 'not_checked'),
  checkedAt: snap.get('checkedAt') || null,
});

async function withCredentialLock(db, provider, work) {
  const ref = db.doc('aiRoutingLabCredentials/' + provider), id = randomUUID(), now = Date.now();
  await db.runTransaction(async transaction => {
    const snap = await transaction.get(ref);
    if (snap.get('operation')?.expiresAt > now) throw new HttpsError('aborted', 'Another key update is in progress. Try again shortly.');
    transaction.set(ref, { operation: { id, expiresAt: now + 180000 } }, { merge: true });
  });
  try { return await work(ref); }
  finally {
    await db.runTransaction(async transaction => {
      const snap = await transaction.get(ref);
      if (snap.get('operation')?.id === id) transaction.set(ref, { operation: null }, { merge: true });
    });
  }
}

const requiresModelCheck = model => model.requiresCheck === true || ['google-cloud', 'google-image', 'deepseek', 'elevenlabs'].includes(model.api);
const keyRevision = snap => snap.get('keyRevision') || 'legacy';
const credentialUsable = snap => credentialMetadata(snap).stored && !['missing', 'invalid'].includes(snap.get('status')) && !(snap.get('operation')?.expiresAt > Date.now());

async function modelAvailability(db) {
  const [checks, credentials] = await Promise.all([db.collection('aiRoutingModelChecks').get(), db.collection('aiRoutingLabCredentials').get()]);
  const credentialMap = new Map(credentials.docs.map(doc => [doc.id, doc]));
  const checkMap = Object.fromEntries(checks.docs.map(doc => [doc.id, {
    status: doc.get('status') === 'verified' ? 'verified' : doc.get('status') === 'unavailable' ? 'unavailable' : 'not_checked',
    checkedAt: doc.get('checkedAt') || null,
    message: typeof doc.get('message') === 'string' ? doc.get('message') : '',
    keyRevision: doc.get('keyRevision') || null,
  }]));
  const models = Object.fromEntries(Object.entries(ALL_MODELS).map(([id, model]) => {
    const needsCheck = requiresModelCheck(model), check = checkMap[id];
    const credential = model.requiredKey && credentialMap.get(model.requiredKey);
    const keyReady = !model.requiredKey || (credential && credentialUsable(credential));
    const sameKey = !model.requiredKey || (credential && check?.keyRevision === keyRevision(credential));
    const ready = !needsCheck || (check?.status === 'verified' && keyReady && sameKey);
    const status = !needsCheck ? 'configured' : !keyReady ? 'key_required' : !sameKey ? 'not_checked' : check?.status || 'not_checked';
    return [id, { ...model, id, label: model.label || id, provider: model.provider || 'OpenAI', ready: !!ready, status, checkedAt: check?.checkedAt || null,
      message: !keyReady ? 'Save a provider key before checking this model.' : !sameKey ? 'Check this model with the current saved key.' : check?.message || '' }];
  }));
  const cloudIds = Object.keys(models).filter(id => models[id].provider === 'Google Cloud');
  const verified = cloudIds.filter(id => models[id].ready).length;
  const attempted = cloudIds.filter(id => checkMap[id]?.checkedAt).length;
  const status = cloudIds.length && verified === cloudIds.length ? 'verified' : verified ? 'partial' : attempted ? 'unavailable' : 'not_checked';
  return { models, credentials: Object.fromEntries(credentials.docs.filter(doc => Object.hasOwn(PROVIDERS, doc.id)).map(doc => [doc.id, credentialMetadata(doc)])), googleCloud: {
    status,
    checkedAt: Math.max(0, ...cloudIds.map(id => checkMap[id]?.checkedAt || 0)) || null,
    message: status === 'verified' ? 'The configured Google Cloud models passed sample requests.' : status === 'partial' ? 'Some models are ready. Check each remaining model before selecting it.' : status === 'unavailable' ? 'The models did not pass their checks. Review model access and permissions.' : 'Check model access before selecting a Google Cloud model.',
    models: Object.fromEntries(cloudIds.map(id => [id, { status: models[id].status, checkedAt: models[id].checkedAt, message: models[id].message }])),
  } };
}

async function probeModel(model, key, deps) {
  const spec = ALL_MODELS[model];
  const cloudOptions = { fetchImpl: deps.googleFetchImpl, tokenProvider: deps.googleTokenProvider, project: projectId() };
  if (spec.api === 'google-cloud' && Object.hasOwn(TEXT_MODELS, model)) return (deps.checkGoogleModel || checkGoogleModel)(model, cloudOptions);
  if (spec.api === 'google-image') return (deps.checkGoogleImageModel || (await import('./image-provider.js')).checkGoogleImageModel)(model, cloudOptions);
  if (spec.api === 'deepseek') return (deps.checkDeepSeekModel || (await import('./deepseek-provider.js')).checkDeepSeekModel)(model, { key, fetchImpl: deps.providerFetchImpl });
  if (spec.modality === 'transcription') return (deps.checkTranscriptionModel || (await import('../speech/transcribe.js')).checkTranscriptionModel)(model, { key: key || deps.openaiKey || openaiKey.value(), fetchImpl: deps.providerFetchImpl });
  if (spec.modality === 'voice') return (deps.checkSpeechModel || (await import('../speech/provider.js')).checkSpeechModel)(model, { key: key || deps.openaiKey || openaiKey.value(), fetchImpl: deps.providerFetchImpl, Socket: deps.Socket });
  if (spec.modality === 'music') return (deps.checkMusicModel || (await import('../songs/provider.js')).checkMusicModel)(model, { key, fetchImpl: deps.providerFetchImpl });
  throw new HttpsError('failed-precondition', 'This model does not have a connection check in this release.');
}

function checkFailureMessage(error) {
  const reason = error?.details?.credentialStatus || error?.reason || error?.code;
  if (['missing', 'invalid'].includes(reason)) return 'Save a valid provider key before checking this model.';
  if (['access', 'permissions', 'permission-denied', 'model_access'].includes(reason)) return 'Enable this model and give the provider key or backend service account access to it.';
  if (['quota', 'billing', 'rate_limit', 'rate_limited', 'spending_limit', 'resource-exhausted'].includes(reason)) return 'A quota or spending safeguard blocked the check. Review provider usage and AI Cost Intelligence.';
  if (['timeout', 'connection', 'connection_error'].includes(reason)) return 'The provider could not complete the request. Try again shortly.';
  if (reason === 'aborted') return 'Another provider key update is in progress. Try the model check again shortly.';
  return 'The model did not return a complete valid sample. Review its availability and access.';
}

async function runModelChecks(db, auth, ids, deps) {
  if (!ids.length || ids.length > 8 || new Set(ids).size !== ids.length || ids.some(id => typeof id !== 'string' || !Object.hasOwn(ALL_MODELS, id) || !requiresModelCheck(ALL_MODELS[id])))
    throw new HttpsError('invalid-argument', 'Choose up to eight supported models to check.');
  const now = Date.now(), day = new Date(now).toISOString().slice(0, 10), limitRef = db.doc(`aiRoutingModelCheckLimits/${auth.uid}_${day}`);
  const operations = ids.map(model => ({ model, id: randomUUID(), ref: db.doc('aiRoutingModelChecks/' + model) }));
  await db.runTransaction(async tx => {
    const [limit, ...checks] = await Promise.all([tx.get(limitRef), ...operations.map(op => tx.get(op.ref))]);
    if (checks.some(snap => snap.get('operation')?.expiresAt > now)) throw new HttpsError('aborted', 'A model check is already running. Wait for it to finish.');
    const count = limit.get('checks') || 0;
    if (count + ids.length > 20) throw new HttpsError('resource-exhausted', 'The daily limit of twenty model samples has been reached. Try again tomorrow.');
    tx.set(limitRef, { checks: count + ids.length, day, uid: auth.uid });
    for (const op of operations) tx.set(op.ref, { operation: { id: op.id, expiresAt: now + 180000 } }, { merge: true });
  });
  await Promise.all(operations.map(async op => {
    let status = 'verified', message = 'Passed a sample generation request.', revision = null;
    try {
      const work = async credentialRef => {
        let key;
        if (credentialRef) {
          const credential = await credentialRef.get();
          if (!credentialMetadata(credential).stored) throw credentialError('failed-precondition', 'Save a provider key before checking this model.', 'missing');
          revision = keyRevision(credential);
          key = await (deps.readSecret || readSecret)(ALL_MODELS[op.model].requiredKey, deps.fetchImpl);
        }
        await withCosts({ uid: auth.uid, feature: 'aiRoutingCheck', db }, () => probeModel(op.model, key, deps));
        if (credentialRef) await credentialRef.set({ stored: true, connected: true, status: 'verified', checkedAt: Date.now(), updatedBy: auth.uid }, { merge: true });
      };
      const provider = ALL_MODELS[op.model].requiredKey;
      if (provider) await withCredentialLock(db, provider, work); else await work();
    } catch (error) { status = 'unavailable'; message = checkFailureMessage(error); }
    await db.runTransaction(async tx => {
      const snap = await tx.get(op.ref);
      if (snap.get('operation')?.id !== op.id) return;
      tx.set(op.ref, { status, checkedAt: Date.now(), message, keyRevision: revision, operation: null, updatedBy: auth.uid }, { merge: true });
    });
  }));
  return modelAvailability(db);
}

const projectId = () => process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT || 'lesson-lit';

export async function checkCredential(provider, key, fetchImpl = fetch) {
  const config = PROVIDERS[provider];
  let response;
  try {
    response = await fetchImpl(config.url, { headers: { [config.header]: config.prefix + key }, signal: AbortSignal.timeout(12000) });
  } catch { throw credentialError('unavailable', 'The provider could not be reached. Try again shortly.', 'connection_error'); }
  if (response.ok) return true;
  const body = await Promise.resolve().then(() => response.json()).catch(() => ({}));
  const detail = isObject(body.detail) ? body.detail : isObject(body.error) ? body.error : {};
  const code = String(detail.code || detail.status || ''), type = String(detail.type || '');
  if (type === 'authentication_error' || ['invalid_api_key', 'invalid_key', 'missing_api_key'].includes(code))
    throw credentialError('failed-precondition', 'The provider rejected this key. Check that it is complete and enabled.', 'invalid');
  // ElevenLabs can return HTTP 401 for an authenticated key lacking user_read.
  if (['missing_permissions', 'missing_permission', 'insufficient_permissions', 'workspace_access_denied', 'ip_not_allowed'].includes(code) || type === 'authorization_error' || response.status === 403) {
    const authenticated = provider === 'elevenlabs' && [401, 403].includes(response.status) && (type === 'authorization_error' || ['missing_permissions', 'missing_permission', 'insufficient_permissions'].includes(code));
    throw new HttpsError('failed-precondition', provider === 'elevenlabs' ? 'This key cannot complete the account check. Check its user_read permission, workspace access and IP restrictions in ElevenLabs.' : 'This key does not have permission to complete the provider check. Review its permissions and IP restrictions.', { credentialStatus: 'permissions', credentialAuthenticated: authenticated });
  }
  if (response.status === 402 || ['quota_exceeded', 'insufficient_credits', 'credit_balance_too_low', 'payment_required'].includes(code))
    throw credentialError('resource-exhausted', 'The provider account has reached its credit or billing limit. Review the account balance.', 'quota');
  if (response.status === 401 || type === 'authentication_error' || ['invalid_api_key', 'invalid_key'].includes(code))
    throw credentialError('failed-precondition', 'The provider rejected this key. Check that it is complete and enabled.', 'invalid');
  if (response.status === 429) throw credentialError('resource-exhausted', 'The provider is limiting requests. Wait a moment and check again.', 'rate_limited');
  throw credentialError('unavailable', 'The provider could not complete the account check. Try again shortly.', 'server_error');
}

const trialSchema = {
  type: 'object', additionalProperties: false,
  properties: {
    title: { type: 'string' }, learnerInstructions: { type: 'string' },
    questions: { type: 'array', items: { type: 'string' } },
    answerKey: { type: 'array', items: { type: 'string' } },
    teacherNotes: { type: 'string' },
  },
  required: ['title', 'learnerInstructions', 'questions', 'answerKey', 'teacherNotes'],
};
const trialPrompt = 'Create one original A2 English information-gap task about two people planning a weekend trip. It must work in pairs and have exactly four questions. Include self-contained learner instructions, the information each learner needs in the question text, a complete answer key and brief teacher notes. Use British English. Do not include real learner data.';
async function trialTaskModel(route, key, fetchImpl = fetch) {
  const [provider, model] = route.split(':');
  const response = await fetchImpl(provider === 'deepseek' ? 'https://api.deepseek.com/responses' : 'https://api.openai.com/v1/responses', {
    method: 'POST', signal: AbortSignal.timeout(90000),
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, store: false, instructions: 'You design original, usable English language activities. Return JSON only. Follow the requested schema.', input: trialPrompt,
      max_output_tokens: 1600, text: { format: { type: 'json_schema', name: 'activity_trial', ...(provider === 'openai' ? { strict: true } : {}), schema: trialSchema } } }),
  });
  if (!response.ok) throw new Error('The provider rejected this trial.');
  const body = await response.json();
  if (body.status !== 'completed') throw new Error('The provider did not finish this trial.');
  const output = (body.output || []).flatMap(item => item.content || []).filter(part => part.type === 'output_text').map(part => part.text).join('');
  let value;
  try { value = JSON.parse(output); } catch { throw new Error('The provider did not return a readable task.'); }
  if (!value || typeof value.title !== 'string' || !Array.isArray(value.questions) || value.questions.length !== 4 || !Array.isArray(value.answerKey) || value.answerKey.length !== 4 || typeof value.learnerInstructions !== 'string' || typeof value.teacherNotes !== 'string')
    throw new Error('The task did not pass the output check.');
  const inputTokens = Number(body.usage?.input_tokens), outputTokens = Number(body.usage?.output_tokens);
  const rates = { 'openai:gpt-6.1-sol': [2, 10], 'deepseek:deepseek-v4-pro': [1.32, 3.96], 'deepseek:deepseek-flash': [0.3, 1.2] };
  const rate = rates[route];
  const maximumListCostUsd = Number.isFinite(inputTokens) && Number.isFinite(outputTokens) && rate ? +(inputTokens * rate[0] / 1e6 + outputTokens * rate[1] / 1e6).toFixed(5) : null;
  return { route, value, usage: { inputTokens, outputTokens }, maximumListCostUsd };
}

export async function routingLab(db, auth, data = {}, deps = {}) {
  if (!auth) throw new HttpsError('unauthenticated', 'Sign in to use the AI routing lab.');
  if (!await isGenerationAdmin(db, auth)) throw new HttpsError('permission-denied', 'Only verified super admins can use the AI routing lab.');
  if (!isObject(data)) throw new HttpsError('invalid-argument', 'Choose an AI routing action.');
  const action = data.action || 'status';
  if (action === 'status') {
    const [routeSnap, liveSnap, availability] = await Promise.all([
      db.doc('aiRoutingLab/control').get(),
      db.doc(LIVE_ROUTING_DOCUMENT).get(), modelAvailability(db),
    ]);
    const saved = liveSnap.get('routes') || {};
    const routes = Object.fromEntries(AI_ACTIONS.map(item => [item.id, typeof saved[item.id] === 'string' ? saved[item.id] : item.defaultModel || JOB_MODEL[item.id]]));
    return { groups: AI_ACTION_GROUPS, actions: AI_ACTIONS, ...availability, routes,
      version: liveSnap.get('version') || 0, updatedAt: liveSnap.get('updatedAt') || null,
      nonRoutable: NON_ROUTABLE,
      // Keep the original private trial API available without confusing it with production routing.
      jobs: JOBS, draft: routeSnap.get('draft') || {}, advanced: { trialOnly: true },
    };
  }
  if (action === 'saveRoutes') {
    if (!isObject(data.routes) || !Object.keys(data.routes).length || !Number.isSafeInteger(data.version) || data.version < 0)
      throw new HttpsError('invalid-argument', 'Send the model choices and the version you loaded.');
    const inventory = new Map(AI_ACTIONS.map(item => [item.id, item]));
    for (const [id, model] of Object.entries(data.routes)) {
      if (!inventory.has(id) || typeof model !== 'string' || !Object.hasOwn(ALL_MODELS, model) || !inventory.get(id).models.includes(model))
        throw new HttpsError('invalid-argument', 'Choose a supported model for every AI action.');
    }
    const ref = db.doc(LIVE_ROUTING_DOCUMENT), updatedAt = Date.now();
    return db.runTransaction(async transaction => {
      const snap = await transaction.get(ref), version = snap.get('version') || 0;
      if (version !== data.version) throw new HttpsError('aborted', 'The AI settings changed in another session. Reload the current settings before saving.', { conflict: true, version });
      const selected = [...new Set(Object.values(data.routes))].filter(id => requiresModelCheck(ALL_MODELS[id]));
      for (const model of selected) {
        const spec = ALL_MODELS[model], check = await transaction.get(db.doc('aiRoutingModelChecks/' + model));
        if (check.get('status') !== 'verified') throw new HttpsError('failed-precondition', 'Check this model connection before selecting it.', { model });
        if (spec.requiredKey) {
          const credential = await transaction.get(db.doc('aiRoutingLabCredentials/' + spec.requiredKey));
          if (!credentialUsable(credential) || check.get('keyRevision') !== keyRevision(credential))
            throw new HttpsError('failed-precondition', 'Check this model with the current saved provider key before selecting it.', { model });
        }
      }
      const routes = { ...(snap.get('routes') || {}), ...data.routes };
      const next = { routes, version: version + 1, updatedAt, updatedBy: auth.uid };
      transaction.set(ref, next);
      transaction.set(db.doc('aiRoutingLabAudit/' + randomUUID()), { action: 'saveRoutes', routes: data.routes, version: next.version, at: updatedAt, by: auth.uid });
      return { routes, version: next.version, updatedAt };
    });
  }
  if (action === 'checkGoogleCloud' || action === 'checkModel') {
    const models = action === 'checkModel' ? [data.model] : Object.keys(TEXT_MODELS).filter(id => TEXT_MODELS[id].api === 'google-cloud');
    return runModelChecks(db, auth, models, deps);
  }
  if (action === 'connect') {
    const provider = data.provider;
    if (!Object.hasOwn(PROVIDERS, provider)) throw new HttpsError('invalid-argument', 'Choose a supported provider.');
    const key = data.key;
    if (typeof key !== 'string' || key.length < 12 || key.length > 500 || /[\r\n\u0000]/.test(key))
      throw new HttpsError('invalid-argument', 'Paste a valid API key.');
    return withCredentialLock(db, provider, async ref => {
      let connected = true;
      try { await checkCredential(provider, key, deps.fetchImpl); }
      catch (error) {
        if (provider !== 'elevenlabs' || error?.details?.credentialAuthenticated !== true) throw error;
        connected = false;
      }
      await (deps.storeSecret || storeSecret)(provider, key, deps.fetchImpl);
      const checkedAt = Date.now(), result = { stored: true, connected, status: connected ? 'verified' : 'permissions', checkedAt };
      await ref.set({ ...result, keyRevision: randomUUID(), updatedBy: auth.uid }, { merge: true });
      await db.collection('aiRoutingLabAudit').add({ action: 'connect', provider, at: checkedAt, by: auth.uid });
      return result;
    });
  }
  if (action === 'check') {
    const provider = data.provider;
    if (!Object.hasOwn(PROVIDERS, provider)) throw new HttpsError('invalid-argument', 'Choose a supported provider.');
    return withCredentialLock(db, provider, async ref => {
      const checkedAt = Date.now(), existing = credentialMetadata(await ref.get());
      let keyFound = false;
      try {
        const key = await (deps.readSecret || readSecret)(provider, deps.fetchImpl); keyFound = true;
        await checkCredential(provider, key, deps.fetchImpl);
        const result = { stored: true, connected: true, status: 'verified', checkedAt };
        await ref.set({ ...result, updatedBy: auth.uid }, { merge: true });
        return result;
      } catch (error) {
        const status = error?.details?.credentialStatus || 'server_error';
        await ref.set({ stored: status === 'missing' ? false : keyFound || existing.stored, connected: false, status, checkedAt, updatedBy: auth.uid }, { merge: true });
        throw error;
      }
    });
  }
  if (action === 'deleteCredential') {
    const provider = data.provider;
    if (!Object.hasOwn(PROVIDERS, provider)) throw new HttpsError('invalid-argument', 'Choose a supported provider.');
    return withCredentialLock(db, provider, async ref => {
      await (deps.destroySecret || destroySecret)(provider, deps.fetchImpl);
      const result = { stored: false, connected: false, status: 'missing', checkedAt: null }, at = Date.now();
      await ref.set({ ...result, keyRevision: randomUUID(), updatedAt: at, updatedBy: auth.uid }, { merge: true });
      await db.collection('aiRoutingLabAudit').add({ action: 'deleteCredential', provider, at, by: auth.uid });
      return result;
    });
  }
  if (action === 'saveDraft') {
    const { job, candidate } = data;
    if (!Object.hasOwn(JOBS, job) || !JOBS[job].candidates.includes(candidate)) throw new HttpsError('invalid-argument', 'Choose a candidate listed for this job.');
    const provider = candidate.split(':')[0];
    if (provider !== 'google') {
      const connected = await db.doc('aiRoutingLabCredentials/' + provider).get();
      if (connected.get('connected') !== true) throw new HttpsError('failed-precondition', 'Connect and check this provider first.');
    }
    const ref = db.doc('aiRoutingLab/control'), at = Date.now();
    await ref.set({ draft: { [job]: candidate }, updatedAt: at, updatedBy: auth.uid }, { merge: true });
    await db.collection('aiRoutingLabAudit').add({ action: 'saveDraft', job, candidate, at, by: auth.uid });
    return { job, candidate, draftOnly: true };
  }
  if (action === 'trialTasks') {
    if ((await db.doc('aiRoutingLabCredentials/deepseek').get()).get('connected') !== true)
      throw new HttpsError('failed-precondition', 'Connect and check DeepSeek before comparing task creators.');
    const day = new Date().toISOString().slice(0, 10), limitRef = db.doc(`aiRoutingLabTrialLimits/${auth.uid}_${day}`);
    await db.runTransaction(async transaction => {
      const snap = await transaction.get(limitRef), count = snap.get('comparisons') || 0;
      if (count >= 5) throw new HttpsError('resource-exhausted', 'Five comparisons have run today. Try again tomorrow.');
      transaction.set(limitRef, { comparisons: count + 1, day, uid: auth.uid });
    });
    const deepseek = await (deps.readSecret || readSecret)('deepseek', deps.fetchImpl);
    const current = deps.openaiKey || openaiKey.value();
    if (!current) throw new HttpsError('failed-precondition', 'The current OpenAI key is not bound to this function.');
    const routes = ['openai:gpt-6.1-sol', 'deepseek:deepseek-v4-pro', 'deepseek:deepseek-flash'];
    const results = await Promise.all(routes.map(async route => {
      try { return await trialTaskModel(route, route.startsWith('openai:') ? current : deepseek, deps.fetchImpl); }
      catch { return { route, error: 'This model did not return a complete valid task. The other results are still available.' }; }
    }));
    const at = Date.now();
    await db.collection('aiRoutingLabTrials').add({ by: auth.uid, at, job: 'tasks', results });
    await db.collection('aiRoutingLabAudit').add({ action: 'trialTasks', at, by: auth.uid });
    return { results, at, trialOnly: true };
  }
  throw new HttpsError('invalid-argument', 'Choose an AI routing lab action.');
}

export const adminAiRoutingLab = onCall({ region: 'us-central1', secrets: [openaiKey], maxInstances: 2, concurrency: 2, memory: '512MiB', timeoutSeconds: 150 }, req =>
  routingLab(getFirestore(), req.auth, req.data));
