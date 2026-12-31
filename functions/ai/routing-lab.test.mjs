import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { routingLab as actualRoutingLab, adminAiRoutingLab, checkCredential, destroySecret } from './routing-lab.js';
import { AI_ACTIONS, TEXT_MODELS, MEDIA_MODELS } from './models.js';
import { LIVE_ROUTING_DOCUMENT, liveMediaModelFor } from './live-routing.js';
import { GenerationError } from './errors.js';
import { trackedFetch } from '../costs/fetch.js';
import { AI_FEATURES as USAGE_FEATURES, validateLimits } from './feature-usage.js';
import { validateReleases, validateTestingAccess } from './feature-release.js';
import { PROVIDER_SECRETS, providerSecretMetadata, readProviderSecret, resolveProviderKey } from './provider-secrets.js';

const legacyProviders = ['openai', 'googleAIStudio', 'runway'];
test('admin deployment explicitly clears legacy secret bindings', () => {
  assert.equal(Object.hasOwn(adminAiRoutingLab.__endpoint, 'secretEnvironmentVariables'), true);
  assert.deepEqual(adminAiRoutingLab.__endpoint.secretEnvironmentVariables, []);
});
function routingLab(db, auth, data, deps = {}) {
  return actualRoutingLab(db, auth, data, {
    providerSecretMetadata: async provider => {
      const saved = db.documents.get('aiRoutingLabCredentials/' + provider);
      const stored = saved?.stored ?? saved?.connected ?? legacyProviders.includes(provider);
      return { stored, status: stored ? 'not_checked' : 'missing', version: stored ? saved?.secretVersion || '1' : saved?.secretVersion || null };
    },
    readSecret: async provider => provider === 'openai' ? deps.openaiKey || 'openai-test-fixture' : 'test-provider-fixture',
    ...deps,
    ...(deps.storeSecret ? { storeSecret: async (...args) => (await deps.storeSecret(...args)) || { version: String(Number(db.documents.get('aiRoutingLabCredentials/' + args[0])?.secretVersion || 0) + 1) } } : {}),
  });
}

function fakeDb() {
  const documents = new Map();
  const ref = path => ({
    async get() { const value = documents.get(path); return { exists: !!value, data: () => value, get: key => key.split('.').reduce((v, part) => v?.[part], value) }; },
    async set(value, options) {
      const old = documents.get(path) || {};
      const merged = options?.merge ? { ...old, ...value, ...(value.draft ? { draft: { ...old.draft, ...value.draft } } : {}) } : value;
      documents.set(path, merged);
    },
    async create(value) { assert.equal(documents.has(path), false); documents.set(path, value); },
    async update(value) { assert.equal(documents.has(path), true); documents.set(path, { ...documents.get(path), ...value }); },
  });
  let queue = Promise.resolve();
  return { documents, doc: ref, runTransaction(work) {
    const current = queue.then(async () => {
      const writes = [];
      const result = await work({ get: target => target.get(), set: (target, value, options) => { writes.push(() => target.set(value, options)); },
        create: (target, value) => { writes.push(() => target.create(value)); }, update: (target, value) => { writes.push(() => target.update(value)); } });
      for (const write of writes) await write();
      return result;
    });
    queue = current.catch(() => {});
    return current;
  }, collection: name => ({
    async get() { return { docs: [...documents.entries()].filter(([path]) => path.startsWith(name + '/')).map(([path, value]) => ({ id: path.slice(name.length + 1), get: field => value[field] })) }; },
    async add(value) { documents.set(name + '/' + documents.size, value); },
  }) };
}
const admin = { uid: 'admin', token: { email: 'ardanurioglu@gmail.com', email_verified: true } };

test('admin model probes never become teacher allowances or release controls', () => {
  assert.equal(USAGE_FEATURES.some(feature => feature.id === 'aiRoutingCheck'), false);
  assert.throws(() => validateLimits({ aiRoutingCheck: 100 }), { code: 'invalid-argument' });
  assert.throws(() => validateReleases({ aiRoutingCheck: 'live' }), { code: 'invalid-argument' });
  assert.throws(() => validateTestingAccess(['aiRoutingCheck']), { code: 'invalid-argument' });
});

test('keys start absent, are checked without generation, and never enter Firestore', async () => {
  const db = fakeDb();
  const status = await routingLab(db, admin, { action: 'status' });
  assert.equal(Object.keys(status.credentials).length, 7);
  assert.equal(status.credentials.openai.stored, true);
  assert.equal(status.credentials.elevenlabs.stored, false);
  assert.equal(status.jobs.tasks.live, 'openai:gpt-6.1-sol');
  assert.equal(status.actions.length, AI_ACTIONS.length);
  assert.equal(status.version, 0);
  assert.equal(status.googleCloud.status, 'not_checked');
  assert.deepEqual(status.nonRoutable.map(service => service.id), ['video_rendering', 'song_separation', 'import_ocr']);
  assert.equal(status.unavailableModels, undefined);
  let checked = 0, stored;
  const deps = {
    fetchImpl: async (url, init) => { assert.equal(url, 'https://api.deepseek.com/models'); assert.equal(init.headers.Authorization, 'Bearer deepseek-test-key'); checked++; return { ok: true }; },
    storeSecret: async (provider, value) => { stored = [provider, value]; },
  };
  await routingLab(db, admin, { action: 'connect', provider: 'deepseek', key: 'deepseek-test-key' }, deps);
  assert.deepEqual(stored, ['deepseek', 'deepseek-test-key']);
  assert.equal(checked, 1);
  assert.equal(JSON.stringify([...db.documents.values()]).includes('deepseek-test-key'), false);
  const after = await routingLab(db, admin, { action: 'status' });
  assert.equal(after.credentials.deepseek.connected, true);
  assert.equal(after.credentials.deepseek.stored, true);
  assert.equal(after.jobs.tasks.live, 'openai:gpt-6.1-sol');
});

test('failed key and unsigned or proxy accounts cannot change the lab', async () => {
  const db = fakeDb();
  const blocked = { ...admin, token: { ...admin.token, proxyBy: 'real-user' } };
  await assert.rejects(routingLab(db, null, { action: 'status' }), /Sign in to use/);
  await assert.rejects(routingLab(db, blocked, { action: 'status' }), /verified super admins/);
  await assert.rejects(routingLab(db, admin, { action: 'saveDraft', job: 'tasks', candidate: 'deepseek:deepseek-flash' }), /Connect and check/);
  await assert.rejects(routingLab(db, admin, { action: 'connect', provider: 'deepseek', key: 'not-valid-enough' }, {
    fetchImpl: async () => ({ ok: false, status: 401 }), storeSecret: () => { throw Error('must not store'); },
  }), /rejected this key/);
  assert.equal(db.documents.get('aiRoutingLabCredentials/deepseek').operation, null);
  assert.equal(db.documents.get('aiRoutingLabCredentials/deepseek').stored, undefined);
});

test('draft choices remain separate from live routes', async () => {
  const db = fakeDb();
  await db.doc('aiRoutingLabCredentials/deepseek').set({ connected: true });
  await routingLab(db, admin, { action: 'saveDraft', job: 'tasks', candidate: 'deepseek:deepseek-v4-pro' });
  const status = await routingLab(db, admin, { action: 'status' });
  assert.equal(status.draft.tasks, 'deepseek:deepseek-v4-pro');
  assert.equal(status.jobs.tasks.live, 'openai:gpt-6.1-sol');
  await assert.rejects(routingLab(db, admin, { action: 'saveDraft', job: 'tasks', candidate: 'elevenlabs:music' }), /Choose a candidate/);
});

test('one task comparison runs three fixed, structured trials and returns estimated costs', async () => {
  const db = fakeDb();
  await db.doc('aiRoutingLabCredentials/deepseek').set({ connected: true });
  const calls = [];
  const fixture = { title: 'Plan a trip', learnerInstructions: 'Talk to your partner.', questions: ['When?', 'Where?', 'How?', 'Why?'], answerKey: ['Saturday', 'York', 'Train', 'A day out'], teacherNotes: 'Pair learners and check the answers.' };
  const deps = {
    openaiKey: 'openai-test-key', readSecret: async () => 'deepseek-test-key',
    fetchImpl: async (url, init) => {
      const body = JSON.parse(init.body); calls.push({ url, model: body.model, key: init.headers.Authorization, prompt: body.input });
      return { ok: true, json: async () => ({ status: 'completed', output: [{ content: [{ type: 'output_text', text: JSON.stringify(fixture) }] }], usage: { input_tokens: 500, input_tokens_details: { cached_tokens: 0 }, output_tokens: 300, total_tokens: 800 } }) };
    },
  };
  const result = await routingLab(db, admin, { action: 'trialTasks' }, deps);
  assert.equal(result.results.length, 3);
  assert.deepEqual(calls.map(call => call.model), ['gpt-6.1-sol', 'deepseek-v4-pro', 'deepseek-flash']);
  assert.equal(calls.every(call => call.prompt === calls[0].prompt), true);
  assert.equal(result.results[0].maximumListCostUsd, 0.004);
  assert.equal(result.results[1].maximumListCostUsd, 0.00185);
  assert.equal(JSON.stringify([...db.documents.values()]).includes('deepseek-test-key'), false);
  const attempts = [...db.documents.entries()].filter(([path]) => path.startsWith('aiCostAttempts/')).map(([, value]) => value);
  assert.equal(attempts.length, 3);
  assert.deepEqual(attempts.map(record => record.model), calls.map(call => call.model));
  assert.ok(attempts.every(record => record.feature === 'aiRoutingCheck' && record.actorUid === admin.uid && record.status === 'success' && record.settledAt && record.costMicroUsd > 0));
  assert.deepEqual(attempts.map(record => record.provider), ['openai', 'deepseek', 'deepseek']);
  const generations = [...db.documents.entries()].filter(([path]) => path.startsWith('aiCostGenerations/')).map(([, value]) => value);
  assert.equal(generations.length, 3);
  assert.ok(generations.every(record => record.status === 'success' && record.finishedAt));
  assert.equal(result.trialOnly, true);
  assert.equal(db.documents.has(LIVE_ROUTING_DOCUMENT), false);
});

test('legacy task trials obey the global pause and spending safeguards before contacting providers', async () => {
  for (const settings of [{ paused: true }, { dailyGlobalMicroUsd: 1 }, { dailyTeacherMicroUsd: 1 }]) {
    const db = fakeDb();
    await db.doc('aiRoutingLabCredentials/deepseek').set({ connected: true });
    await db.doc('aiCostSettings/control').set(settings);
    let requests = 0;
    const result = await routingLab(db, admin, { action: 'trialTasks' }, { fetchImpl: async () => { requests++; throw Error('must not contact provider'); } });
    assert.equal(requests, 0);
    assert.ok(result.results.every(record => typeof record.error === 'string'));
    assert.equal([...db.documents.keys()].some(path => path.startsWith('aiCostAttempts/')), false);
  }
});

test('failed task trials retain billable attempts, unknown usage and safe errors', async () => {
  const db = fakeDb();
  await db.doc('aiRoutingLabCredentials/deepseek').set({ connected: true });
  const result = await routingLab(db, admin, { action: 'trialTasks' }, { fetchImpl: async (_url, options) => {
    const model = JSON.parse(options.body).model;
    if (model === 'deepseek-flash') throw Error('PRIVATE_PROVIDER_TOKEN');
    if (model === 'deepseek-v4-pro') return { ok: false, status: 429, json: async () => ({ error: { message: 'PRIVATE_PROVIDER_TOKEN' } }) };
    return { ok: true, status: 200, json: async () => ({ status: 'completed', output: [{ content: [{ type: 'output_text', text: '{}' }] }], usage: { input_tokens: 10, output_tokens: 5 } }) };
  } });
  assert.ok(result.results.every(record => typeof record.error === 'string'));
  const attempts = [...db.documents.entries()].filter(([path]) => path.startsWith('aiCostAttempts/')).map(([, value]) => value);
  assert.equal(attempts.length, 3);
  assert.ok(attempts.every(record => record.settledAt));
  assert.ok(attempts.find(record => record.model === 'gpt-6.1-sol').costMicroUsd > 0);
  assert.ok(attempts.filter(record => record.provider === 'deepseek').every(record => record.status === 'failed' && record.costMicroUsd === null));
  const generations = [...db.documents.entries()].filter(([path]) => path.startsWith('aiCostGenerations/')).map(([, value]) => value);
  assert.equal(generations.length, 3);
  assert.ok(generations.every(record => record.status === 'failed' && record.finishedAt));
  assert.doesNotMatch(JSON.stringify([...db.documents.values()]), /PRIVATE_PROVIDER_TOKEN|test-provider-fixture|openai-test-fixture/);
});

test('baseline models support optional real metered checks without requiring an initial check', async () => {
  const db = fakeDb(), requests = [], jpeg = readFileSync(new URL('../../test/fixtures/import-shapes.jpg', import.meta.url)).toString('base64');
  const baseline = ['gpt-6.1-sol', 'gpt-6.1-terra', 'gpt-image-2.5-flare', 'gpt-image-2.5-sunburst', 'gpt-realtime-2.1-mini', 'gpt-4o-transcribe-diarize', 'gpt-4o-mini-transcribe', 'lyria-3-clip-preview', 'lyria-3.5'];
  const before = await routingLab(db, admin, {});
  for (const model of baseline) {
    assert.equal(before.models[model].ready, true, model);
    assert.equal(before.models[model].canCheck, true, model);
    assert.equal(before.models[model].checkStatus, 'not_checked', model);
  }
  class Socket extends EventEmitter {
    constructor(url, options) {
      super(); assert.match(url, /model=gpt-realtime-2.1-mini/); assert.equal(options.headers.Authorization, 'Bearer openai-test-fixture');
      queueMicrotask(() => this.emit('message', Buffer.from('{"type":"session.created"}')));
    }
    send(raw) {
      const event = JSON.parse(raw);
      if (event.type === 'session.update') queueMicrotask(() => this.emit('message', Buffer.from('{"type":"session.updated"}')));
      if (event.type === 'response.create') queueMicrotask(() => {
        for (const message of [{ type: 'response.output_audio.delta', delta: Buffer.alloc(4800).toString('base64') }, { type: 'response.output_audio_transcript.done', transcript: 'Hello.' }, { type: 'response.done', response: { status: 'completed', usage: { input_token_details: { text_tokens: 10, audio_tokens: 0 }, output_token_details: { text_tokens: 2, audio_tokens: 5 } } } }]) this.emit('message', Buffer.from(JSON.stringify(message)));
      });
    }
    close() { this.emit('close'); }
  }
  const deps = { Socket, providerFetchImpl: (url, init) => trackedFetch(url, init, async (actual, options) => {
    requests.push(actual);
    if (actual.includes('generativelanguage')) {
      assert.equal(options.headers['x-goog-api-key'], 'test-provider-fixture');
      const body = JSON.parse(options.body); assert.ok(['lyria-3-clip-preview', 'lyria-3.5'].includes(body.model));
      return response(200, { steps: [{ type: 'model_output', content: [{ type: 'audio', data: Buffer.alloc(100).toString('base64'), mime_type: 'audio/mpeg' }] }] });
    }
    assert.equal(options.headers.Authorization, 'Bearer openai-test-fixture');
    if (actual.endsWith('/input_tokens')) return response(200, { object: 'response.input_tokens', input_tokens: 12 });
    if (actual.endsWith('/images/generations')) {
      const body = JSON.parse(options.body); assert.equal(body.quality, 'low'); assert.equal(body.n, 1); assert.equal(body.size, '1024x1024');
      return response(200, { data: [{ b64_json: jpeg }], usage: { input_tokens_details: { text_tokens: 12, image_tokens: 0 }, output_tokens: 10 } });
    }
    if (actual.endsWith('/audio/transcriptions')) return response(200, { text: '', segments: [], usage: { type: 'duration', seconds: 1.5 } });
    assert.equal(actual, 'https://api.openai.com/v1/responses');
    return response(200, { status: 'completed', output: [{ content: [{ type: 'output_text', text: '{"ok":true}' }] }], usage: { input_tokens: 12, output_tokens: 4 } });
  }) };
  for (const model of baseline) {
    const result = await routingLab(db, admin, { action: 'checkModel', model }, deps);
    assert.equal(result.models[model].checkStatus, 'verified', model + ': ' + result.models[model].message);
    assert.equal(result.models[model].ready, true, model);
    assert.equal(result.models[model].status, 'configured', model);
  }
  const attempts = [...db.documents.entries()].filter(([path]) => path.startsWith('aiCostAttempts/')).map(([, value]) => value);
  assert.equal(attempts.length, baseline.length);
  assert.ok(attempts.every(record => record.feature === 'aiRoutingCheck' && record.status === 'success' && record.settledAt && record.costMicroUsd > 0));
  assert.equal(requests.filter(url => url.endsWith('/input_tokens')).length, 2);
  assert.equal(db.documents.has(LIVE_ROUTING_DOCUMENT), false);
  assert.doesNotMatch(JSON.stringify([...db.documents.values()]), /openai-test-fixture|test-provider-fixture/);
});

test('optional baseline failures are visible separately from legacy readiness and use the same quota', async () => {
  const db = fakeDb(), model = 'lyria-3.5', day = new Date().toISOString().slice(0, 10);
  const result = await routingLab(db, admin, { action: 'checkModel', model }, { checkMusicModel: async () => { throw Error('PRIVATE_PROVIDER_FAILURE'); } });
  assert.equal(result.models[model].checkStatus, 'unavailable');
  assert.equal(result.models[model].ready, true);
  assert.equal(result.models[model].status, 'configured');
  assert.match(result.models[model].message, /did not return a complete valid sample/);
  await db.doc(`aiRoutingModelCheckLimits/${admin.uid}_${day}`).set({ checks: 20 });
  await assert.rejects(routingLab(db, admin, { action: 'checkModel', model }, { checkMusicModel: () => assert.fail('quota must prevent a paid check') }), { code: 'resource-exhausted' });
  assert.doesNotMatch(JSON.stringify([...db.documents.values()]), /PRIVATE_PROVIDER_FAILURE/);
});

test('live routes validate known actions, compatible models and expected versions', async () => {
  const db = fakeDb();
  const first = await routingLab(db, admin, {});
  assert.equal(first.routes.outline, 'gpt-6.1-sol');
  await assert.rejects(routingLab(db, admin, { action: 'saveRoutes', routes: { outline: 'unsupported-model' }, version: 0 }), { code: 'invalid-argument' });
  await assert.rejects(routingLab(db, admin, { action: 'saveRoutes', routes: { unknownAction: 'gpt-6.1-sol' }, version: 0 }), { code: 'invalid-argument' });
  await assert.rejects(routingLab(db, admin, { action: 'saveRoutes', routes: JSON.parse('{"__proto__":"gpt-6.1-sol"}'), version: 0 }), { code: 'invalid-argument' });
  await assert.rejects(routingLab(db, admin, { action: 'saveRoutes', routes: { outline: 'gpt-6.1-terra' } }), { code: 'invalid-argument' });
  const saved = await routingLab(db, admin, { action: 'saveRoutes', routes: { outline: 'gpt-6.1-terra' }, version: 0 });
  assert.equal(saved.version, 1);
  assert.equal(saved.routes.outline, 'gpt-6.1-terra');
  assert.equal(db.documents.get(LIVE_ROUTING_DOCUMENT).routes.outline, 'gpt-6.1-terra');
  const later = await routingLab(db, admin, {});
  assert.equal(later.routes.outline, 'gpt-6.1-terra');
  assert.equal(later.routes.plan, 'gpt-6.1-sol');
  await assert.rejects(routingLab(db, admin, { action: 'saveRoutes', routes: { outline: 'gpt-6.1-sol' }, version: 0 }), error => error.code === 'aborted' && error.details.conflict === true);
  assert.equal(db.documents.get(LIVE_ROUTING_DOCUMENT).routes.outline, 'gpt-6.1-terra');
  assert.equal([...db.documents.values()].filter(value => value.action === 'saveRoutes').length, 1);
});

test('manual voice changes atomically preserve the previous automatic lesson voice', async () => {
  const db = fakeDb(), googleVoice = 'gemini-3.8-flash-tts';
  await db.doc(LIVE_ROUTING_DOCUMENT).set({ routes: { recording_speech: 'eleven_v4' }, version: 4 });
  await db.doc('aiRoutingLabCredentials/elevenlabs').set({ stored: true, connected: true, secretVersion: '1', keyRevision: 'secret:1' });
  await db.doc('aiRoutingModelChecks/' + googleVoice).set({ status: 'verified' });
  const before = await routingLab(db, admin, {});
  assert.equal(before.routes.lesson_speech, 'eleven_v4');
  const inFlightModel = await liveMediaModelFor('lesson_speech', undefined, { db });
  await assert.rejects(routingLab(db, admin, { action: 'saveRoutes', routes: { recording_speech: googleVoice }, version: 3 }), { code: 'aborted' });
  assert.equal(db.documents.get(LIVE_ROUTING_DOCUMENT).routes.lesson_speech, undefined);
  const saved = await routingLab(db, admin, { action: 'saveRoutes', routes: { recording_speech: googleVoice }, version: 4 });
  assert.equal(saved.routes.recording_speech, googleVoice);
  assert.equal(saved.routes.lesson_speech, 'eleven_v4');
  assert.equal(db.documents.get(LIVE_ROUTING_DOCUMENT).routes.lesson_speech, 'eleven_v4');
  assert.equal((await routingLab(db, admin, {})).routes.lesson_speech, 'eleven_v4');
  assert.equal(await liveMediaModelFor('lesson_speech', undefined, { db }), inFlightModel);
  const audit = [...db.documents.entries()].find(([path, value]) => path.startsWith('aiRoutingLabAudit/') && value.action === 'saveRoutes')[1];
  assert.deepEqual(audit.preservedRoutes, { lesson_speech: 'eleven_v4' });
});

test('automatic lesson voice defaults and explicit choices remain independent of manual voice saves', async () => {
  const googleVoice = 'gemini-3.8-flash-tts';
  for (const existing of [{}, { recording_speech: googleVoice }, { recording_speech: 'gpt-realtime-2.1', lesson_speech: 'gpt-realtime-2.1-mini' }]) {
    const db = fakeDb();
    await db.doc(LIVE_ROUTING_DOCUMENT).set({ routes: existing, version: 0 });
    await db.doc('aiRoutingModelChecks/' + googleVoice).set({ status: 'verified' });
    assert.equal((await routingLab(db, admin, {})).routes.lesson_speech, 'gpt-realtime-2.1-mini');
    const saved = await routingLab(db, admin, { action: 'saveRoutes', routes: { recording_speech: googleVoice }, version: 0 });
    assert.equal(saved.routes.lesson_speech, 'gpt-realtime-2.1-mini');
  }
  const db = fakeDb();
  await db.doc(LIVE_ROUTING_DOCUMENT).set({ routes: { recording_speech: 'eleven_v4' }, version: 0 });
  await db.doc('aiRoutingModelChecks/' + googleVoice).set({ status: 'verified' });
  const explicit = await routingLab(db, admin, { action: 'saveRoutes', routes: { recording_speech: googleVoice, lesson_speech: 'gpt-realtime-2.1-mini' }, version: 0 });
  assert.equal(explicit.routes.lesson_speech, 'gpt-realtime-2.1-mini');
  const audit = [...db.documents.entries()].find(([path, value]) => path.startsWith('aiRoutingLabAudit/') && value.action === 'saveRoutes')[1];
  assert.equal(audit.preservedRoutes, undefined);
  await assert.rejects(routingLab(db, admin, { action: 'saveRoutes', routes: { lesson_speech: googleVoice }, version: 1 }), { code: 'invalid-argument' });
});

test('concurrent route saves cannot silently overwrite a newer version', async () => {
  const db = fakeDb();
  const results = await Promise.allSettled([
    routingLab(db, admin, { action: 'saveRoutes', routes: { outline: 'gpt-6.1-terra' }, version: 0 }),
    routingLab(db, admin, { action: 'saveRoutes', routes: { plan: 'gpt-6.1-terra' }, version: 0 }),
  ]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(results.filter(result => result.status === 'rejected' && result.reason.code === 'aborted').length, 1);
  assert.equal(db.documents.get(LIVE_ROUTING_DOCUMENT).version, 1);
});

test('ordinary teachers and proxy sessions cannot read or mutate production routes', async () => {
  const db = fakeDb();
  for (const auth of [null, { uid: 'teacher', token: { email: 'teacher@example.com', email_verified: true } }, { ...admin, token: { ...admin.token, proxyBy: 'other' } }]) {
    await assert.rejects(routingLab(db, auth, { action: 'saveRoutes', routes: { outline: 'gpt-6.1-terra' }, version: 0 }));
    await assert.rejects(routingLab(db, auth, { action: 'checkGoogleCloud' }, { checkGoogleModel: () => { throw Error('must not call'); } }));
  }
  assert.equal(db.documents.size, 0);
});

test('Google models remain unavailable until each passes an actual sample request', async () => {
  const db = fakeDb();
  const ids = Object.keys(TEXT_MODELS).filter(id => TEXT_MODELS[id].provider === 'Google Cloud');
  assert.ok(ids.length >= 2);
  const readyId = ids[0], unavailableId = ids[1];
  const action = AI_ACTIONS.find(item => item.models.includes(readyId));
  assert.ok(action);
  await assert.rejects(routingLab(db, admin, { action: 'saveRoutes', routes: { [action.id]: readyId }, version: 0 }), { code: 'failed-precondition' });
  let calls = 0;
  const checked = await routingLab(db, admin, { action: 'checkGoogleCloud' }, { checkGoogleModel: async model => {
    calls++;
    if (model === unavailableId) throw new GenerationError('access');
    return { model, usage: { inputTokens: 12, outputTokens: 4 } };
  } });
  assert.equal(calls, ids.length);
  assert.equal(checked.googleCloud.status, 'partial');
  assert.equal(checked.models[readyId].ready, true);
  assert.equal(checked.models[unavailableId].ready, false);
  assert.match(checked.googleCloud.models[unavailableId].message, /service account/);
  await routingLab(db, admin, { action: 'saveRoutes', routes: { [action.id]: readyId }, version: 0 });
  const blockedAction = AI_ACTIONS.find(item => item.models.includes(unavailableId));
  await assert.rejects(routingLab(db, admin, { action: 'saveRoutes', routes: { [blockedAction.id]: unavailableId }, version: 1 }), { code: 'failed-precondition' });
  const status = await routingLab(db, admin, {});
  assert.equal(status.models[readyId].ready, true);
  assert.equal(status.routes[action.id], readyId);
});

test('model checks enforce a daily cap and never store raw provider failures', async () => {
  const db = fakeDb(), day = new Date().toISOString().slice(0, 10);
  await routingLab(db, admin, { action: 'checkGoogleCloud' }, { checkGoogleModel: async () => { throw Error('secret-provider-body-token'); } });
  assert.equal(JSON.stringify([...db.documents.values()]).includes('secret-provider-body-token'), false);
  await db.doc(`aiRoutingModelCheckLimits/${admin.uid}_${day}`).set({ checks: 20 });
  await assert.rejects(routingLab(db, admin, { action: 'checkGoogleCloud' }, { checkGoogleModel: () => { throw Error('must not call'); } }), { code: 'resource-exhausted' });
});

test('production model checks record and settle costs through the real provider path', async () => {
  const db = fakeDb(), previous = process.env.K_SERVICE;
  process.env.K_SERVICE = 'routing-test';
  const requests = [];
  try {
    const result = await routingLab(db, admin, { action: 'checkGoogleCloud' }, {
      googleTokenProvider: async () => 'synthetic-test-token',
      googleFetchImpl: (url, init) => trackedFetch(url, init, async (requestUrl, options) => {
        assert.match(requestUrl, /^https:\/\/aiplatform\.googleapis\.com\/v1\/projects\/lesson-lit\/locations\/global\/endpoints\/openapi\/chat\/completions$/);
        const body = JSON.parse(options.body); requests.push(body);
        assert.equal(body.max_tokens, body.model === 'google/gemini-3.1-pro-preview' ? 2048 : 1024);
        assert.equal(options.headers.Authorization, 'Bearer synthetic-test-token');
        return { ok: true, json: async () => ({ model: body.model, choices: [{ finish_reason: 'stop', message: { content: '{"ok":true}' } }], usage: { prompt_tokens: 12, completion_tokens: 4, total_tokens: 16 } }) };
      }),
    });
    assert.ok(Object.keys(TEXT_MODELS).filter(id => TEXT_MODELS[id].api === 'google-cloud').every(id => result.models[id].ready));
    assert.ok(Object.keys(MEDIA_MODELS).filter(id => MEDIA_MODELS[id].api === 'google-image').every(id => !result.models[id].ready));
    assert.equal(requests.length, Object.values(TEXT_MODELS).filter(model => model.api === 'google-cloud').length);
    const attempts = [...db.documents.entries()].filter(([path]) => path.startsWith('aiCostAttempts/')).map(([, value]) => value);
    assert.equal(attempts.length, requests.length);
    for (const attempt of attempts) {
      assert.equal(attempt.feature, 'aiRoutingCheck');
      assert.equal(attempt.actorUid, admin.uid);
      assert.equal(attempt.status, 'success');
      assert.ok(attempt.settledAt);
      assert.ok(attempt.costMicroUsd > 0);
      assert.deepEqual(attempt.usage, { textInput: 12, textCached: 0, textOutput: 4 });
    }
    const generations = [...db.documents.entries()].filter(([path]) => path.startsWith('aiCostGenerations/')).map(([, value]) => value);
    assert.equal(generations.length, requests.length);
    assert.ok(generations.every(record => record.status === 'success' && record.finishedAt));
    assert.equal(JSON.stringify([...db.documents.values()]).includes('synthetic-test-token'), false);
  } finally {
    if (previous === undefined) delete process.env.K_SERVICE; else process.env.K_SERVICE = previous;
  }
});

const response = (status, body = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
test('ElevenLabs permission errors are not misreported as invalid API keys', async () => {
  for (const detail of [{ code: 'missing_permissions', type: 'authorization_error' }, { status: 'missing_permissions' }, { code: 'ip_not_allowed' }]) {
    await assert.rejects(checkCredential('elevenlabs', 'test-key-only', async () => response(401, { detail })), error => error.details.credentialStatus === 'permissions' && /user_read/.test(error.message));
  }
  for (const [status, detail, expected] of [
    [401, { code: 'invalid_api_key' }, 'invalid'],
    [403, {}, 'permissions'],
    [402, {}, 'quota'],
    [401, { status: 'quota_exceeded' }, 'quota'],
    [429, {}, 'rate_limited'],
    [503, {}, 'server_error'],
  ]) await assert.rejects(checkCredential('elevenlabs', 'test-key-only', async () => response(status, { detail: { ...detail, message: 'do-not-expose-api-key' } })), error => error.details.credentialStatus === expected && !error.message.includes('do-not-expose-api-key'));
  await assert.rejects(checkCredential('elevenlabs', 'test-key-only', async () => { throw Error('network response includes key'); }), error => error.details.credentialStatus === 'connection_error' && !error.message.includes('includes key'));
});

test('invalid replacement preserves the existing key and metadata', async () => {
  const db = fakeDb();
  const old = { stored: true, connected: true, status: 'verified', checkedAt: 123 };
  await db.doc('aiRoutingLabCredentials/elevenlabs').set(old);
  let stored = false;
  await assert.rejects(routingLab(db, admin, { action: 'connect', provider: 'elevenlabs', key: 'invalid-test-key' }, {
    fetchImpl: async () => response(401, { detail: { status: 'invalid_api_key' } }), storeSecret: async () => { stored = true; },
  }), { code: 'failed-precondition' });
  assert.equal(stored, false);
  const status = await routingLab(db, admin, {});
  assert.deepEqual(status.credentials.elevenlabs, old);
  assert.equal(JSON.stringify([...db.documents.values()]).includes('invalid-test-key'), false);
});

test('a failed check keeps a legacy saved key editable', async () => {
  const db = fakeDb();
  await db.doc('aiRoutingLabCredentials/elevenlabs').set({ connected: true, checkedAt: 123 });
  await assert.rejects(routingLab(db, admin, { action: 'check', provider: 'elevenlabs' }, {
    readSecret: async () => 'existing-test-key', fetchImpl: async () => response(401, { detail: { status: 'missing_permissions' } }),
  }), error => error.details.credentialStatus === 'permissions');
  const status = await routingLab(db, admin, {});
  assert.equal(status.credentials.elevenlabs.stored, true);
  assert.equal(status.credentials.elevenlabs.connected, false);
  assert.equal(status.credentials.elevenlabs.status, 'permissions');
});

test('delete changes metadata only after the secret deletion succeeds', async () => {
  const db = fakeDb();
  await db.doc('aiRoutingLabCredentials/elevenlabs').set({ stored: true, connected: true, status: 'verified' });
  await assert.rejects(routingLab(db, admin, { action: 'deleteCredential', provider: 'elevenlabs' }, { destroySecret: async () => { throw Error('storage unavailable'); } }));
  assert.equal((await routingLab(db, admin, {})).credentials.elevenlabs.stored, true);
  let removed = false;
  const result = await routingLab(db, admin, { action: 'deleteCredential', provider: 'elevenlabs' }, { destroySecret: async provider => { assert.equal(provider, 'elevenlabs'); removed = true; } });
  assert.equal(removed, true);
  assert.deepEqual(result, { stored: false, connected: false, status: 'missing', checkedAt: null });
  assert.equal((await routingLab(db, admin, {})).credentials.elevenlabs.stored, false);
});

test('provider credential operations cannot overlap', async () => {
  const db = fakeDb();
  let release, entered;
  const started = new Promise(resolve => { entered = resolve; });
  const wait = new Promise(resolve => { release = resolve; });
  const first = routingLab(db, admin, { action: 'connect', provider: 'elevenlabs', key: 'safe-test-key-only' }, {
    fetchImpl: async () => response(200), storeSecret: async () => { entered(); await wait; },
  });
  await started;
  await assert.rejects(routingLab(db, admin, { action: 'deleteCredential', provider: 'elevenlabs' }, { destroySecret: () => { throw Error('must not delete'); } }), { code: 'aborted' });
  release(); await first;
  assert.equal((await routingLab(db, admin, {})).credentials.elevenlabs.stored, true);
});

test('restricted ElevenLabs keys can be stored without claiming account or model readiness', async () => {
  for (const detail of [{ status: 'missing_permissions' }, { code: 'insufficient_permissions', type: 'authorization_error' }]) {
    const db = fakeDb(); let stored;
    const result = await routingLab(db, admin, { action: 'connect', provider: 'elevenlabs', key: 'restricted-test-key' }, {
      fetchImpl: async () => response(401, { detail }), storeSecret: async (provider, key) => { stored = [provider, key]; },
    });
    assert.deepEqual(stored, ['elevenlabs', 'restricted-test-key']);
    assert.equal(result.stored, true); assert.equal(result.connected, false); assert.equal(result.status, 'permissions');
    const status = await routingLab(db, admin, {});
    assert.equal(status.models.eleven_v4.ready, false);
    assert.equal(status.credentials.elevenlabs.stored, true);
    assert.equal(JSON.stringify([...db.documents.values()]).includes('restricted-test-key'), false);
  }
  for (const [httpStatus, detail] of [[401, {}], [403, {}], [401, { status: 'invalid_api_key' }], [401, { code: 'missing_permissions', type: 'authentication_error' }]]) {
    let stored = false;
    await assert.rejects(routingLab(fakeDb(), admin, { action: 'connect', provider: 'elevenlabs', key: 'ambiguous-test-key' }, {
      fetchImpl: async () => response(httpStatus, { detail }), storeSecret: async () => { stored = true; },
    }));
    assert.equal(stored, false);
  }
});

test('media routing requires an actual capability check bound to the current saved key', async () => {
  const db = fakeDb();
  const deps = { fetchImpl: async () => response(401, { detail: { status: 'missing_permissions' } }), storeSecret: async () => {}, readSecret: async () => 'restricted-test-key',
    checkSpeechModel: async (model, options) => { assert.equal(model, 'eleven_v4'); assert.equal(options.key, 'restricted-test-key'); return { model }; } };
  await routingLab(db, admin, { action: 'connect', provider: 'elevenlabs', key: 'restricted-test-key' }, deps);
  const routes = { recording_speech: 'eleven_v4' };
  await assert.rejects(routingLab(db, admin, { action: 'saveRoutes', routes, version: 0 }), { code: 'failed-precondition' });
  const checked = await routingLab(db, admin, { action: 'checkModel', model: 'eleven_v4' }, deps);
  assert.equal(checked.models.eleven_v4.ready, true);
  const revision = db.documents.get('aiRoutingLabCredentials/elevenlabs').keyRevision;
  assert.equal(db.documents.get('aiRoutingModelChecks/eleven_v4').keyRevision, revision);
  await routingLab(db, admin, { action: 'saveRoutes', routes, version: 0 });
  await assert.rejects(routingLab(db, admin, { action: 'saveRoutes', routes: { outline: 'eleven_v4' }, version: 1 }), { code: 'invalid-argument' });
  await routingLab(db, admin, { action: 'connect', provider: 'elevenlabs', key: 'replacement-test-key' }, deps);
  const after = await routingLab(db, admin, {});
  assert.equal(after.models.eleven_v4.ready, false);
  assert.equal(after.models.eleven_v4.status, 'not_checked');
  assert.equal(after.routes.recording_speech, 'eleven_v4');
  assert.notEqual(db.documents.get('aiRoutingLabCredentials/elevenlabs').keyRevision, revision);
  await assert.rejects(routingLab(db, admin, { action: 'saveRoutes', routes, version: 1 }), { code: 'failed-precondition' });
  assert.equal(JSON.stringify([...db.documents.values()]).includes('restricted-test-key'), false);
});

test('Google image checks are dispatched separately and preserve existing default routes', async () => {
  const db = fakeDb(), model = 'gemini-3.1-flash-image';
  const action = AI_ACTIONS.find(action => action.modality === 'image' && action.models.includes(model));
  const before = await routingLab(db, admin, {});
  assert.equal(before.models[action.defaultModel].ready, true);
  let calls = 0;
  const result = await routingLab(db, admin, { action: 'checkModel', model }, {
    checkGoogleModel: () => { throw Error('text probe must not run'); },
    checkGoogleImageModel: async actual => { assert.equal(actual, model); calls++; },
  });
  assert.equal(calls, 1); assert.equal(result.models[model].ready, true);
  assert.equal((await routingLab(db, admin, {})).routes[action.id], action.defaultModel);
  await routingLab(db, admin, { action: 'saveRoutes', routes: { [action.id]: model }, version: 0 });
  assert.equal((await routingLab(db, admin, {})).routes[action.id], model);
});

test('production media checks use real adapters and settle every billed sample', async () => {
  const db = fakeDb(), previous = process.env.K_SERVICE, requests = [];
  process.env.K_SERVICE = 'routing-media-test';
  await db.doc('aiRoutingLabCredentials/elevenlabs').set({ stored: true, connected: true, status: 'verified', keyRevision: 'current-test-version' });
  const fixtureKey = 'media-fixture-key';
  const deps = { readSecret: async () => fixtureKey,
    providerFetchImpl: (url, init) => trackedFetch(url, init, async (actual, options) => {
      assert.equal(options.headers['xi-api-key'], fixtureKey); requests.push(actual);
      if (actual.includes('/v2/voices')) return response(200, { voices: [{ voice_id: 'testvoice123456', name: 'Test voice' }] });
      if (actual.includes('/text-to-speech/')) return response(200, { audio_base64: Buffer.alloc(4800).toString('base64'), alignment: { characters: [...'Hello.'], character_start_times_seconds: [0, 0, 0, 0, 0, 0], character_end_times_seconds: [.1, .1, .1, .1, .1, .1] } });
      if (actual.includes('/speech-to-text')) { assert.equal(options.body.get('model_id'), 'scribe_v3'); return response(200, { words: [] }); }
      if (actual.includes('/v1/music')) {
        const request = JSON.parse(options.body); assert.equal(request.model_id, 'music_v2_5');
        assert.equal(request.composition_plan.chunks.reduce((sum, part) => sum + part.duration_ms, 0), 3000);
        return { ok: true, status: 200, headers: { get: name => name === 'content-type' ? 'audio/mpeg' : null }, arrayBuffer: async () => Buffer.alloc(100).buffer };
      }
      throw Error('Unexpected provider endpoint');
    }),
  };
  try {
    for (const model of ['eleven_v4', 'scribe_v3', 'music_v2_5']) {
      const result = await routingLab(db, admin, { action: 'checkModel', model }, deps);
      assert.equal(result.models[model].ready, true, model);
    }
    assert.equal(requests.length, 4);
    const attempts = [...db.documents.entries()].filter(([path]) => path.startsWith('aiCostAttempts/')).map(([, value]) => value);
    assert.equal(attempts.length, 3);
    assert.ok(attempts.every(record => record.feature === 'aiRoutingCheck' && record.provider === 'elevenlabs' && record.status === 'success' && record.settledAt));
    const generations = [...db.documents.entries()].filter(([path]) => path.startsWith('aiCostGenerations/')).map(([, value]) => value);
    assert.ok(generations.every(record => record.status === 'success' && record.finishedAt));
    assert.equal(JSON.stringify([...db.documents.values()]).includes(fixtureKey), false);
  } finally { if (previous === undefined) delete process.env.K_SERVICE; else process.env.K_SERVICE = previous; }
});

test('new recorded voice checks dispatch all Google and OpenAI adapters with actual usage accounting', async () => {
  const db = fakeDb(), pcm = Buffer.alloc(4800), wav = Buffer.alloc(4844), requests = [];
  wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(24000, 24); wav.writeUInt32LE(48000, 28);
  wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(pcm.length, 40); pcm.copy(wav, 44);
  const googleIds = Object.keys(MEDIA_MODELS).filter(id => MEDIA_MODELS[id].api === 'google-speech');
  assert.equal(googleIds.length, 6);
  const deps = {
    googleTokenProvider: async () => 'managed-cloud-token',
    googleFetchImpl: (url, init) => trackedFetch(url, init, async (actual, options) => {
      const model = /\/models\/([^:]+):generateContent$/.exec(actual)?.[1];
      assert.ok(googleIds.includes(model)); assert.equal(options.headers.Authorization, 'Bearer managed-cloud-token');
      const payload = JSON.parse(options.body); assert.equal(payload.generationConfig.maxOutputTokens, 2048);
      requests.push(model);
      return response(200, { candidates: [{ finishReason: 'STOP', content: { parts: [{ inlineData: {
        mimeType: model.startsWith('gemini-3.8') ? 'audio/wav' : 'audio/L16;codec=pcm;rate=24000',
        data: (model.startsWith('gemini-3.8') ? wav : pcm).toString('base64'),
      } }] } }], usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 25, totalTokenCount: 45,
        promptTokensDetails: [{ modality: 'TEXT', tokenCount: 20 }], candidatesTokensDetails: [{ modality: 'AUDIO', tokenCount: 25 }] } });
    }),
    providerFetchImpl: (url, init) => trackedFetch(url, init, async (actual, options) => {
      assert.equal(actual, 'https://api.openai.com/v1/chat/completions');
      assert.equal(options.headers.Authorization, 'Bearer openai-test-fixture');
      const payload = JSON.parse(options.body); assert.equal(payload.model, 'gpt-audio-1.5');
      assert.equal(payload.messages[1].content, 'Perform only this script:\nHello.'); requests.push(payload.model);
      return response(200, { choices: [{ finish_reason: 'stop', message: { audio: { data: wav.toString('base64'), transcript: 'Hello.' } } }],
        usage: { prompt_tokens: 20, completion_tokens: 25, total_tokens: 45, prompt_tokens_details: { audio_tokens: 0, cached_tokens: 0 }, completion_tokens_details: { audio_tokens: 23 } } });
    }),
  };
  const before = await routingLab(db, admin, {});
  for (const model of [...googleIds, 'gpt-audio-1.5']) {
    assert.equal(before.models[model].canCheck, true); assert.equal(before.models[model].ready, false);
    const after = await routingLab(db, admin, { action: 'checkModel', model }, deps);
    assert.equal(after.models[model].checkStatus, 'verified', model + ': ' + after.models[model].message);
    assert.equal(after.models[model].ready, true);
  }
  assert.deepEqual(requests, [...googleIds, 'gpt-audio-1.5']);
  const attempts = [...db.documents.entries()].filter(([path]) => path.startsWith('aiCostAttempts/')).map(([, value]) => value);
  assert.equal(attempts.length, 7);
  assert.ok(attempts.every(record => record.feature === 'aiRoutingCheck' && record.status === 'success' && record.settledAt && record.costMicroUsd > 0));
  for (const attempt of attempts.filter(record => record.provider === 'google')) assert.deepEqual(attempt.usage, { textInput: 20, audioOutput: 25 });
  assert.doesNotMatch(JSON.stringify([...db.documents.values()]), /managed-cloud-token|openai-test-fixture/);
});

test('live Realtime model checks report quota and access failures with only safe ledger reasons', async () => {
  const previous = process.env.K_SERVICE;
  process.env.K_SERVICE = 'routing-realtime-failure-test';
  try {
    for (const [code, reason, message] of [
      ['insufficient_quota', 'billing', /provider reports.*credits or billing quota/],
      ['model_not_found', 'model_access', /Enable this model/],
      ['permission_denied', 'access', /Enable this model/],
    ]) {
      const db = fakeDb(), model = 'gpt-realtime-2.1';
      class Socket extends EventEmitter {
        constructor(_url, options) {
          super(); assert.equal(options.headers.Authorization, 'Bearer openai-test-fixture');
          queueMicrotask(() => this.emit('message', Buffer.from('{"type":"session.created"}')));
        }
        send(raw) {
          const event = JSON.parse(raw);
          if (event.type === 'session.update') queueMicrotask(() => this.emit('message', Buffer.from('{"type":"session.updated"}')));
          if (event.type === 'response.create') queueMicrotask(() => this.emit('message', Buffer.from(JSON.stringify({
            type: 'response.done', response: { id: 'test-realtime-response', status: 'failed',
              status_details: { error: { code, message: 'PRIVATE_PROVIDER_ACCOUNT_DETAILS' } } },
          }))));
        }
        close() { this.emit('close'); }
      }
      const result = await routingLab(db, admin, { action: 'checkModel', model }, { Socket });
      assert.equal(result.models[model].ready, false); assert.match(result.models[model].message, message);
      assert.equal(db.documents.get('aiRoutingModelChecks/' + model).status, 'unavailable');
      const attempts = [...db.documents.entries()].filter(([path]) => path.startsWith('aiCostAttempts/')).map(([, value]) => value);
      assert.equal(attempts.length, 1); assert.equal(attempts[0].status, 'failed'); assert.equal(attempts[0].failureCode, reason);
      assert.ok(attempts[0].settledAt); assert.equal(attempts[0].costMicroUsd, null);
      const persisted = JSON.stringify([...db.documents.values()]);
      assert.equal(persisted.includes('PRIVATE_PROVIDER_ACCOUNT_DETAILS'), false); assert.equal(persisted.includes('openai-test-fixture'), false);
    }
  } finally { if (previous === undefined) delete process.env.K_SERVICE; else process.env.K_SERVICE = previous; }
});

test('direct DeepSeek checks reuse a legacy saved key and record production usage', async () => {
  const db = fakeDb(), previous = process.env.K_SERVICE;
  process.env.K_SERVICE = 'routing-deepseek-test';
  await db.doc('aiRoutingLabCredentials/deepseek').set({ connected: true });
  let reads = 0;
  try {
    const result = await routingLab(db, admin, { action: 'checkModel', model: 'deepseek-v4-pro' }, {
      readSecret: async provider => { assert.equal(provider, 'deepseek'); reads++; return 'saved-deepseek-fixture'; },
      providerFetchImpl: (url, init) => trackedFetch(url, init, async (actual, options) => {
        assert.equal(actual, 'https://api.deepseek.com/responses');
        assert.equal(options.headers.Authorization, 'Bearer saved-deepseek-fixture');
        assert.equal(JSON.parse(options.body).max_output_tokens, 1024);
        return response(200, { model: 'deepseek-v4-pro', status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: '{"ok":true}' }] }], usage: { input_tokens: 12, input_tokens_details: { cached_tokens: 0 }, output_tokens: 4, total_tokens: 16 } });
      }),
    });
    assert.equal(reads, 1); assert.equal(result.models['deepseek-v4-pro'].ready, true);
    assert.equal(db.documents.get('aiRoutingModelChecks/deepseek-v4-pro').keyRevision, 'secret:1');
    const attempts = [...db.documents.entries()].filter(([path]) => path.startsWith('aiCostAttempts/')).map(([, value]) => value);
    assert.equal(attempts.length, 1); assert.equal(attempts[0].provider, 'deepseek'); assert.equal(attempts[0].status, 'success'); assert.ok(attempts[0].costMicroUsd > 0);
    await routingLab(db, admin, { action: 'saveRoutes', routes: { outline: 'deepseek-v4-pro' }, version: 0 });
    assert.equal(JSON.stringify([...db.documents.values()]).includes('saved-deepseek-fixture'), false);
  } finally { if (previous === undefined) delete process.env.K_SERVICE; else process.env.K_SERVICE = previous; }
});

test('learner ASR checks use the current OpenAI key and stay separate from timed recording transcripts', async () => {
  const db = fakeDb(), model = 'gpt-transcribe';
  const checked = await routingLab(db, admin, { action: 'checkModel', model }, { openaiKey: 'openai-asr-fixture',
    providerFetchImpl: (url, init) => trackedFetch(url, init, async (actual, options) => {
      assert.equal(actual, 'https://api.openai.com/v1/audio/transcriptions');
      assert.equal(options.headers.Authorization, 'Bearer openai-asr-fixture');
      assert.equal(options.body.get('model'), model); assert.equal(options.body.get('response_format'), 'json');
      return response(200, { text: '', usage: { type: 'duration', seconds: 1.5 } });
    }),
  });
  assert.equal(checked.models[model].ready, true);
  await routingLab(db, admin, { action: 'saveRoutes', routes: { speaking_transcription: model }, version: 0 });
  await assert.rejects(routingLab(db, admin, { action: 'saveRoutes', routes: { recording_transcription: model }, version: 1 }), { code: 'invalid-argument' });
  assert.equal(JSON.stringify([...db.documents.values()]).includes('openai-asr-fixture'), false);
});

test('a saved model that is about to close is set aside, shown, refused, and can be taken away', async () => {
  const db = fakeDb();
  await db.doc(LIVE_ROUTING_DOCUMENT).set({ routes: { speaking_transcription: 'gpt-4o-transcribe', outline: 'gpt-6.1-terra' }, thinking: {}, version: 4 });
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-02-18T12:00:00Z') });
  try {
    const job = status => status.actions.find(action => action.id === 'speaking_transcription');
    let status = await routingLab(db, admin, {});
    assert.equal(status.routes.speaking_transcription, 'gpt-4o-transcribe'); assert.equal(job(status).setAside, undefined); assert.ok(job(status).models.includes('gpt-4o-transcribe'));
    assert.equal(status.models['gpt-4o-transcribe'].closesAt, Date.parse('2027-02-26T00:00:00Z'));
    await assert.rejects(routingLab(db, admin, { action: 'forgetClosed', id: 'speaking_transcription', version: 4 }), { code: 'failed-precondition' });
    mock.timers.setTime(Date.parse('2027-02-19T00:00:00Z'));
    status = await routingLab(db, admin, {});
    assert.equal(status.routes.speaking_transcription, 'gpt-transcribe'); assert.equal(job(status).setAside, 'gpt-4o-transcribe'); assert.deepEqual(job(status).models, ['gpt-transcribe']);
    assert.equal(await liveMediaModelFor('speaking_transcription', undefined, { db }), 'gpt-transcribe');
    await assert.rejects(routingLab(db, admin, { action: 'saveRoutes', routes: { speaking_transcription: 'gpt-4o-mini-transcribe' }, version: 4 }), { code: 'failed-precondition' });
    await assert.rejects(routingLab(db, admin, { action: 'forgetClosed', id: 'outline', version: 4 }), { code: 'failed-precondition' });
    await assert.rejects(routingLab(db, admin, { action: 'forgetClosed', id: 'speaking_transcription', version: 3 }), { code: 'aborted' });
    assert.equal((await routingLab(db, admin, { action: 'forgetClosed', id: 'speaking_transcription', version: 4 })).version, 5);
    assert.deepEqual(db.documents.get(LIVE_ROUTING_DOCUMENT).routes, { outline: 'gpt-6.1-terra' });
    status = await routingLab(db, admin, {}); assert.equal(job(status).setAside, undefined); assert.equal(status.routes.speaking_transcription, 'gpt-transcribe');
  } finally { mock.timers.reset(); }
});

test('Anthropic capability checks use the locked saved key and native counted production path', async () => {
  const db = fakeDb(), previous = process.env.K_SERVICE, calls = [];
  process.env.K_SERVICE = 'routing-anthropic-test';
  await db.doc('aiRoutingLabCredentials/anthropic').set({ stored: true, connected: true, secretVersion: '3', keyRevision: 'secret:3' });
  try {
    const result = await routingLab(db, admin, { action: 'checkModel', model: 'claude-sonnet-5-5' }, { readSecret: async provider => { assert.equal(provider, 'anthropic'); return 'anthropic-locked-fixture'; },
      providerFetchImpl: (url, init) => trackedFetch(url, init, async (actual, options) => {
        calls.push(actual); assert.equal(options.headers['x-api-key'], 'anthropic-locked-fixture');
        assert.equal(options.headers['anthropic-version'], '2026-10-21');
        if (actual.endsWith('/count_tokens')) return response(200, { input_tokens: 12 });
        assert.equal(JSON.parse(options.body).max_tokens, 2048);
        return response(200, { model: 'claude-sonnet-5-5', stop_reason: 'end_turn', content: [{ type: 'text', text: '{"ok":true}' }], usage: { input_tokens: 12, output_tokens: 4, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } });
      }),
    });
    assert.equal(result.models['claude-sonnet-5-5'].ready, true);
    assert.deepEqual(calls, ['https://api.anthropic.com/v1/messages/count_tokens', 'https://api.anthropic.com/v1/messages']);
    const attempts = [...db.documents.entries()].filter(([path]) => path.startsWith('aiCostAttempts/')).map(([, value]) => value);
    assert.equal(attempts.length, 1); assert.equal(attempts[0].status, 'success'); assert.ok(attempts[0].costMicroUsd > 0);
    assert.equal(db.documents.get('aiRoutingModelChecks/claude-sonnet-5-5').keyRevision, 'secret:3');
    assert.doesNotMatch(JSON.stringify([...db.documents.values()]), /anthropic-locked-fixture/);
  } finally { if (previous === undefined) delete process.env.K_SERVICE; else process.env.K_SERVICE = previous; }
});

test('new OpenAI model checks count input and use the exact saved key with production accounting', async () => {
  const db = fakeDb(), previous = process.env.K_SERVICE, calls = [];
  process.env.K_SERVICE = 'routing-openai-test';
  try {
    const result = await routingLab(db, admin, { action: 'checkModel', model: 'gpt-6.2-astra' }, { openaiKey: 'locked-openai-fixture',
      providerFetchImpl: (url, init) => trackedFetch(url, init, async (actual, options) => {
        calls.push(actual); assert.equal(options.headers.Authorization, 'Bearer locked-openai-fixture');
        if (actual.endsWith('/input_tokens')) return response(200, { object: 'response.input_tokens', input_tokens: 12 });
        assert.equal(JSON.parse(options.body).max_output_tokens, 1024);
        return response(200, { model: 'gpt-6.2-astra', status: 'completed', output: [{ content: [{ type: 'output_text', text: '{"ok":true}' }] }], usage: { input_tokens: 12, output_tokens: 4, input_tokens_details: { cached_tokens: 0 } } });
      }),
    });
    assert.equal(result.models['gpt-6.2-astra'].ready, true);
    assert.deepEqual(calls, ['https://api.openai.com/v1/responses/input_tokens', 'https://api.openai.com/v1/responses']);
    const attempts = [...db.documents.entries()].filter(([path]) => path.startsWith('aiCostAttempts/')).map(([, value]) => value);
    assert.equal(attempts.length, 1); assert.equal(attempts[0].status, 'success'); assert.ok(attempts[0].costMicroUsd > 0);
    assert.doesNotMatch(JSON.stringify([...db.documents.values()]), /locked-openai-fixture/);
  } finally { if (previous === undefined) delete process.env.K_SERVICE; else process.env.K_SERVICE = previous; }
});

test('model check leases prevent duplicate paid samples and quotas count individual models', async () => {
  const db = fakeDb(), model = 'gemini-3-flash-preview', day = new Date().toISOString().slice(0, 10);
  let release, entered;
  const started = new Promise(resolve => { entered = resolve; }), wait = new Promise(resolve => { release = resolve; });
  const first = routingLab(db, admin, { action: 'checkModel', model }, { checkGoogleModel: async () => { entered(); await wait; } });
  await started;
  await assert.rejects(routingLab(db, admin, { action: 'checkModel', model }, { checkGoogleModel: () => { throw Error('duplicate call'); } }), { code: 'aborted' });
  assert.equal(db.documents.get(`aiRoutingModelCheckLimits/admin_${day}`).checks, 1);
  release(); await first;
  assert.equal(db.documents.get('aiRoutingModelChecks/' + model).operation, null);
  await db.doc(`aiRoutingModelCheckLimits/admin_${day}`).set({ checks: 19 });
  await assert.rejects(routingLab(db, admin, { action: 'checkGoogleCloud' }, { checkGoogleModel: () => { throw Error('cap must prevent all samples'); } }), {
    code: 'resource-exhausted', message: 'The daily limit of twenty model samples has been reached. Try again tomorrow.',
  });
  assert.equal(db.documents.get(`aiRoutingModelCheckLimits/admin_${day}`).checks, 19);
});

test('model checks distinguish provider billing from rate limits at preflight and generation', async () => {
  const model = 'gpt-6.2-sol';
  for (const stage of ['preflight', 'generation']) for (const [providerCode, failureCode, message] of [
    ['insufficient_quota', 'provider_billing', /provider reports.*credits or billing quota/],
    ['rate_limit_exceeded', 'provider_rate_limit', /provider is temporarily limiting requests/],
  ]) {
    const db = fakeDb();
    const result = await routingLab(db, admin, { action: 'checkModel', model }, {
      providerFetchImpl: (url, options) => trackedFetch(url, options, async actual => {
        if (String(actual).endsWith('/input_tokens') && stage === 'generation') return response(200, { object: 'response.input_tokens', input_tokens: 40 });
        return response(429, { error: { code: providerCode, message: 'PRIVATE_PROVIDER_DETAILS' } });
      }),
    });
    assert.equal(result.models[model].checkStatus, 'unavailable');
    assert.equal(result.models[model].checkFailureCode, failureCode);
    assert.match(result.models[model].message, message);
    assert.doesNotMatch(result.models[model].message, /ELT Suite|AI costs|twenty/);
    assert.equal(db.documents.get('aiRoutingModelChecks/' + model).failureCode, failureCode);
    const attempts = [...db.documents.entries()].filter(([path]) => path.startsWith('aiCostAttempts/')).map(([, value]) => value);
    assert.equal(attempts.length, stage === 'generation' ? 1 : 0);
    if (attempts.length) assert.equal(attempts[0].failureCode, 'http_429');
    assert.doesNotMatch(JSON.stringify([...db.documents.values()]), /PRIVATE_PROVIDER_DETAILS|openai-test-fixture/);
    const retried = await routingLab(db, admin, { action: 'checkModel', model }, { checkOpenAIModel: async () => ({ available: true, model }) });
    assert.equal(retried.models[model].checkStatus, 'verified');
    assert.equal(retried.models[model].checkFailureCode, null);
    assert.equal(db.documents.get('aiRoutingModelChecks/' + model).failureCode, null);
  }
});

test('model checks identify ELT Suite pause and spending safeguards without claiming provider rejection', async () => {
  for (const settings of [{ paused: true }, { dailyGlobalMicroUsd: 1 }, { dailyTeacherMicroUsd: 1 }]) {
    const db = fakeDb(), model = 'gpt-6.2-sol', requests = [];
    await db.doc('aiCostSettings/control').set(settings);
    const result = await routingLab(db, admin, { action: 'checkModel', model }, {
      providerFetchImpl: (url, options) => trackedFetch(url, options, async actual => {
        requests.push(String(actual));
        assert.ok(String(actual).endsWith('/input_tokens'), 'Spending guard must block paid generation');
        return response(200, { object: 'response.input_tokens', input_tokens: 40 });
      }),
    });
    assert.equal(result.models[model].checkStatus, 'unavailable');
    assert.equal(result.models[model].checkFailureCode, 'spending_guard');
    assert.match(result.models[model].message, /ELT Suite spending safeguard.*AI costs/);
    assert.doesNotMatch(result.models[model].message, /provider reports|temporarily limiting|twenty/);
    assert.equal(requests.length, 1);
    assert.equal([...db.documents.keys()].some(path => path.startsWith('aiCostAttempts/')), false);
    assert.deepEqual(db.documents.get('aiCostSettings/control'), settings);
  }
});

test('model check failure codes never persist arbitrary provider details or survive a key replacement', async () => {
  const db = fakeDb(), model = 'gpt-6.2-sol';
  const result = await routingLab(db, admin, { action: 'checkModel', model }, {
    checkOpenAIModel: async () => { throw { reason: 'PRIVATE_PROVIDER_DETAILS', message: 'PRIVATE_PROVIDER_DETAILS' }; },
  });
  assert.equal(result.models[model].checkFailureCode, 'invalid_sample');
  assert.doesNotMatch(JSON.stringify([...db.documents.values()]), /PRIVATE_PROVIDER_DETAILS/);
  await db.doc('aiRoutingLabCredentials/openai').set({ stored: true, connected: true, secretVersion: '2', keyRevision: 'secret:2' });
  const changed = await routingLab(db, admin, { action: 'status' });
  assert.equal(changed.models[model].checkStatus, 'not_checked');
  assert.equal(changed.models[model].checkFailureCode, null);
});

test('thinking changes save atomically with routes and clear incompatible overrides explicitly', async () => {
  const db = fakeDb(), initial = await routingLab(db, admin, {});
  assert.equal(initial.thinking.outline, 'low'); assert.equal(initial.thinking.review, 'medium');
  const saved = await routingLab(db, admin, { action: 'saveRoutes', thinking: { outline: 'high' }, version: 0 });
  assert.equal(saved.thinking.outline, 'high'); assert.equal(saved.routes.outline, initial.routes.outline);
  assert.deepEqual(db.documents.get(LIVE_ROUTING_DOCUMENT).routes, {});
  const model = 'deepseek-v4.1-flash-1017-maas';
  await db.doc('aiRoutingModelChecks/' + model).set({ status: 'verified' });
  await assert.rejects(routingLab(db, admin, { action: 'saveRoutes', routes: { outline: model }, version: 1 }), { code: 'invalid-argument' });
  const changed = await routingLab(db, admin, { action: 'saveRoutes', routes: { outline: model }, thinking: { outline: null }, version: 1 });
  assert.equal(changed.thinking.outline, null); assert.equal(changed.routes.outline, model);
  assert.equal(Object.hasOwn(db.documents.get(LIVE_ROUTING_DOCUMENT).thinking, 'outline'), false);
  await assert.rejects(routingLab(db, admin, { action: 'saveRoutes', thinking: { outline: 'high' }, version: 1 }), { code: 'aborted' });
  for (const thinking of [{ invented: 'high' }, { recording_speech: 'low' }, { outline: true }])
    await assert.rejects(routingLab(db, admin, { action: 'saveRoutes', thinking, version: 2 }), { code: 'invalid-argument' });
});

test('all added provider key checks authenticate without generation and never expose account data', async () => {
  const cases = [
    ['openai', 'https://api.openai.com/v1/models', 'Authorization', 'Bearer '],
    ['googleAIStudio', 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', 'x-goog-api-key', ''],
    ['runway', 'https://api.dev.runwayml.com/v1/organization', 'Authorization', 'Bearer '],
    ['anthropic', 'https://api.anthropic.com/v1/models?limit=1', 'x-api-key', ''],
  ];
  for (const [provider, url, header, prefix] of cases) {
    const db = fakeDb(); let writes = 0;
    const result = await routingLab(db, admin, { action: 'connect', provider, key: 'provider-fixture-key' }, {
      fetchImpl: async (actual, init) => {
        assert.equal(actual, url); assert.equal(init.method, undefined); assert.equal(init.body, undefined);
        assert.equal(init.headers[header], prefix + 'provider-fixture-key');
        if (provider === 'runway') assert.equal(init.headers['X-Runway-Version'], '2024-11-06');
        if (provider === 'anthropic') assert.equal(init.headers['anthropic-version'], '2026-10-21');
        return response(200, { account: 'private-account-fixture' });
      }, storeSecret: async () => { writes++; return { version: '7' }; },
    });
    assert.equal(result.stored, true); assert.equal(result.connected, true); assert.equal(writes, 1);
    assert.equal(db.documents.get('aiRoutingLabCredentials/' + provider).secretVersion, '7');
    assert.doesNotMatch(JSON.stringify([...db.documents.values()]), /provider-fixture-key|private-account-fixture/);
    await assert.rejects(routingLab(db, admin, { action: 'connect', provider, key: 'rejected-fixture-key' }, { fetchImpl: async () => response(401), storeSecret: async () => { throw Error('must preserve prior version'); } }));
    assert.equal(db.documents.get('aiRoutingLabCredentials/' + provider).secretVersion, '7');
  }
});

test('existing key discovery never reads payloads and deletion disables established baseline models', async () => {
  const db = fakeDb(), inspected = [];
  const status = await routingLab(db, admin, {}, { providerSecretMetadata: async provider => { inspected.push(provider); return { stored: legacyProviders.includes(provider), status: legacyProviders.includes(provider) ? 'not_checked' : 'missing', version: legacyProviders.includes(provider) ? '4' : null }; } });
  assert.deepEqual(inspected.sort(), Object.keys(PROVIDER_SECRETS).sort());
  assert.equal(status.credentials.openai.stored, true); assert.equal(status.credentials.openai.connected, false);
  assert.equal(status.models['gpt-6.1-sol'].ready, true); assert.equal(status.models['lyria-3.5'].ready, true);
  await routingLab(db, admin, { action: 'deleteCredential', provider: 'openai' }, { destroySecret: async () => {} });
  const after = await routingLab(db, admin, {});
  assert.equal(after.credentials.openai.stored, false); assert.equal(after.models['gpt-6.1-sol'].ready, false);
  await assert.rejects(routingLab(db, admin, { action: 'saveRoutes', routes: { outline: 'gpt-6.1-sol' }, version: 0 }), { code: 'failed-precondition' });
});

test('provider presence uses only version metadata and resolves every canonical secret slot', async () => {
  for (const [provider, name] of Object.entries(PROVIDER_SECRETS)) {
    const calls = [];
    const metadata = await providerSecretMetadata(provider, secretFetch(async (url, init) => {
      calls.push(url); assert.equal(init.method, 'GET'); assert.equal(url.endsWith(':access'), false);
      assert.ok(url.endsWith('/secrets/' + name + '/versions/latest'));
      return response(200, { name: 'projects/123/secrets/' + name + '/versions/9', state: 'ENABLED' });
    }));
    assert.deepEqual(metadata, { stored: true, status: 'not_checked', version: '9' }); assert.equal(calls.length, 1);
  }
  const destroyed = await providerSecretMetadata('openai', secretFetch(async () => response(200, { name: 'projects/123/secrets/OPENAI_API_KEY/versions/9', state: 'DESTROYED' })));
  assert.equal(destroyed.stored, false);
});

test('production key resolution rotates immediately and never falls back after deletion', async () => {
  const previous = globalThis.fetch, previousEnv = process.env.OPENAI_API_KEY; let value = 'current-test-value', reads = 0;
  process.env.OPENAI_API_KEY = 'local-env-fixture';
  globalThis.fetch = secretFetch(async url => {
    assert.match(url, /\/secrets\/OPENAI_API_KEY\/versions\/latest:access$/); reads++;
    return value ? response(200, { payload: { data: Buffer.from(value).toString('base64') } }) : response(404);
  });
  try {
    assert.equal(await resolveProviderKey('openai', 'stale-bound-value', { runtime: true }), 'current-test-value');
    value = 'rotated-test-value';
    assert.equal(await resolveProviderKey('openai', 'stale-bound-value', { runtime: true }), 'rotated-test-value');
    value = '';
    await assert.rejects(resolveProviderKey('openai', 'stale-bound-value', { runtime: true }), error => error.details.credentialStatus === 'missing');
    assert.equal(reads, 3);
    await assert.rejects(resolveProviderKey('openai', 'stale-bound-value', { secretProvider: async () => '' }), error => error.details.credentialStatus === 'missing');
    assert.equal(await resolveProviderKey('openai', 'local-fixture', { runtime: false }), 'local-fixture');
    assert.equal(await resolveProviderKey('openai', undefined, { runtime: false }), 'local-env-fixture');
  } finally { globalThis.fetch = previous; if (previousEnv === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = previousEnv; }
});

function secretFetch(handler) {
  return async (url, init) => {
    if (url.startsWith('http://metadata.google.internal/')) return response(200, { access_token: 'test-metadata-token' });
    assert.equal(init.headers.Authorization, 'Bearer test-metadata-token');
    return handler(url, init);
  };
}
test('deletion destroys all historical versions using numeric IDs and pagination', async () => {
  const calls = [], prefix = 'projects/123456/secrets/ELT_LAB_ELEVENLABS_API_KEY/versions/';
  await destroySecret('elevenlabs', secretFetch(async (url, init) => {
    calls.push({ url, method: init.method });
    if (url.endsWith('pageToken=next')) return response(200, { versions: [{ name: prefix + '3', state: 'DISABLED' }] });
    if (url.includes('?pageSize=100')) return response(200, { versions: [{ name: prefix + '1', state: 'ENABLED', etag: 'one' }, { name: prefix + '2', state: 'DESTROYED' }], nextPageToken: 'next' });
    assert.match(url, /\/versions\/[13]:destroy$/);
    assert.equal(init.method, 'POST');
    return response(200, { state: 'DESTROYED' });
  }));
  assert.equal(calls.filter(call => call.method === 'POST').length, 2);
  assert.equal(calls.some(call => call.url.includes('/latest:destroy')), false);
});

test('deletion does not treat arbitrary server failures or wrong secret paths as success', async () => {
  await assert.rejects(destroySecret('elevenlabs', secretFetch(async () => response(403))), error => error.details.credentialStatus === 'storage_error');
  await assert.rejects(destroySecret('elevenlabs', secretFetch(async (url, init) => {
    if (init.method === 'POST') return response(400);
    return response(200, { versions: [{ name: 'projects/123/secrets/ELT_LAB_ELEVENLABS_API_KEY/versions/7', state: 'ENABLED' }] });
  })), error => error.details.credentialStatus === 'storage_error');
  await assert.rejects(destroySecret('elevenlabs', secretFetch(async () => response(200, { versions: [{ name: 'projects/123/secrets/UNRELATED_KEY/versions/7', state: 'ENABLED' }] }))), error => error.details.credentialStatus === 'storage_error');
  await destroySecret('elevenlabs', secretFetch(async () => response(404)));
});
