import assert from 'node:assert/strict';
import { test } from 'node:test';
import { routingLab, checkCredential, destroySecret } from './routing-lab.js';
import { AI_ACTIONS, TEXT_MODELS, MEDIA_MODELS } from './models.js';
import { LIVE_ROUTING_DOCUMENT } from './live-routing.js';
import { GenerationError } from './errors.js';
import { trackedFetch } from '../costs/fetch.js';
import { AI_FEATURES as USAGE_FEATURES, validateLimits } from './feature-usage.js';
import { validateReleases, validateTestingAccess } from './feature-release.js';

function fakeDb() {
  const documents = new Map();
  const ref = path => ({
    async get() { const value = documents.get(path); return { exists: !!value, get: key => key.split('.').reduce((v, part) => v?.[part], value) }; },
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
  assert.deepEqual(status.credentials, {});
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
      return { ok: true, json: async () => ({ status: 'completed', output: [{ content: [{ type: 'output_text', text: JSON.stringify(fixture) }] }], usage: { input_tokens: 500, output_tokens: 300 } }) };
    },
  };
  const result = await routingLab(db, admin, { action: 'trialTasks' }, deps);
  assert.equal(result.results.length, 3);
  assert.deepEqual(calls.map(call => call.model), ['gpt-6.1-sol', 'deepseek-v4-pro', 'deepseek-flash']);
  assert.equal(calls.every(call => call.prompt === calls[0].prompt), true);
  assert.equal(result.results[0].maximumListCostUsd, 0.004);
  assert.equal(result.results[1].maximumListCostUsd, 0.00185);
  assert.equal(JSON.stringify([...db.documents.values()]).includes('deepseek-test-key'), false);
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
    assert.equal(db.documents.get('aiRoutingModelChecks/deepseek-v4-pro').keyRevision, 'legacy');
    const attempts = [...db.documents.entries()].filter(([path]) => path.startsWith('aiCostAttempts/')).map(([, value]) => value);
    assert.equal(attempts.length, 1); assert.equal(attempts[0].provider, 'deepseek'); assert.equal(attempts[0].status, 'success'); assert.ok(attempts[0].costMicroUsd > 0);
    await routingLab(db, admin, { action: 'saveRoutes', routes: { outline: 'deepseek-v4-pro' }, version: 0 });
    assert.equal(JSON.stringify([...db.documents.values()]).includes('saved-deepseek-fixture'), false);
  } finally { if (previous === undefined) delete process.env.K_SERVICE; else process.env.K_SERVICE = previous; }
});

test('learner ASR checks use the current OpenAI key and stay separate from timed recording transcripts', async () => {
  const db = fakeDb(), model = 'gpt-4o-transcribe';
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
  await assert.rejects(routingLab(db, admin, { action: 'checkGoogleCloud' }, { checkGoogleModel: () => { throw Error('cap must prevent all samples'); } }), { code: 'resource-exhausted' });
  assert.equal(db.documents.get(`aiRoutingModelCheckLimits/admin_${day}`).checks, 19);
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
