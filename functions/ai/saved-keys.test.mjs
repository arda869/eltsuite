// From a key a super admin saves to the feature that uses it, with a stand-in for Google's key store and for each
// company. Every key here is made up, and nothing is sent anywhere. Run: node --test functions/ai/saved-keys.test.mjs
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { routingLab } from './routing-lab.js';
import { PROVIDER_SECRETS } from './provider-secrets.js';
import { liveModelFor } from './live-routing.js';
import { GATED_ACTIONS } from './models.js';
import { PROVEN_AREAS } from '../pronunciation/areas.js';
import { azureService, checkAzureSpeech, KEY, REGION, regionName, speechService } from '../pronunciation/service.js';
import { NotSetUp } from '../pronunciation/not-set-up.js';
import { readWav, wavOf } from '../pronunciation/measure.js';
import { readSecret } from '../secrets/secret-manager.js';
import { trackedFetch } from '../costs/fetch.js';
import { NEW_PROVIDER_SECRETS, providerSecretConsumers, verifyCredentialBindings } from '../../scripts/verify-ai-routing-release.mjs';

const reply = (status, body = {}) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
const owner = { uid: 'owner', token: { email: 'ardanurioglu@gmail.com', email_verified: true } };
const FIRST = 'made-up-speech-key-one', SECOND = 'made-up-speech-key-two';

// Firestore, as much of it as the callable uses.
function database() {
  const documents = new Map(), at = (o, k) => k.split('.').reduce((v, p) => v?.[p], o);
  const ref = path => ({
    async get() { const value = documents.get(path); return { exists: !!value, data: () => value, get: k => at(value, k) }; },
    async set(value, o) { documents.set(path, o?.merge ? { ...documents.get(path), ...value } : value); },
    async create(value) { documents.set(path, value); }, async update(value) { documents.set(path, { ...documents.get(path), ...value }); },
  });
  let queue = Promise.resolve();
  return { documents, doc: ref,
    runTransaction(work) { const run = queue.then(async () => { const writes = [], put = k => (r, v, o) => { writes.push(() => r[k](v, o)); }; const out = await work({ get: r => r.get(), set: put('set'), create: put('create'), update: put('update') }); for (const w of writes) await w(); return out; }); queue = run.catch(() => {}); return run; },
    collection: name => ({ async get() { return { docs: [...documents].filter(([p]) => p.startsWith(name + '/')).map(([p, v]) => ({ id: p.slice(name.length + 1), get: k => at(v, k) })) }; }, async add(v) { documents.set(name + '/' + documents.size, v); } }) };
}
// Google Secret Manager: slots that exist and are empty, as set-up leaves them. `refuse` makes adding to one fail.
function keyStore() {
  const slots = Object.fromEntries(Object.values(PROVIDER_SECRETS).map(n => [n, []])), store = { slots, refuse: '' };
  store.fetch = async (url, init = {}) => {
    if (url.startsWith('http://metadata.google.internal/')) return reply(200, { access_token: 'made-up-identity' });
    const [, name, rest] = /\/secrets\/([A-Z0-9_]+)(.*)$/.exec(url), list = slots[name], full = i => `projects/1/secrets/${name}/versions/${i + 1}`, last = list.length - 1;
    if (rest === ':addVersion') { if (store.refuse === name) return reply(403); list.push({ state: 'ENABLED', data: JSON.parse(init.body).payload.data }); return reply(200, { name: full(last + 1) }); }
    if (rest.startsWith('/versions?')) return reply(200, { versions: list.map((v, i) => ({ name: full(i), state: v.state })) });
    if (rest.endsWith(':destroy')) { Object.assign(list[Number(/versions\/(\d+)/.exec(rest)[1]) - 1], { state: 'DESTROYED', data: '' }); return reply(200); }
    if (last < 0) return reply(404);
    if (rest === '/versions/latest') return reply(200, { name: full(last), state: list[last].state });
    return list[last].state === 'ENABLED' ? reply(200, { payload: { data: list[last].data } }) : reply(400, { error: { status: 'FAILED_PRECONDITION' } });
  };
  store.now = name => { const v = slots[name].at(-1); return v?.state === 'ENABLED' ? Buffer.from(v.data, 'base64').toString() : null; };
  return store;
}
let db, keys, sent;
// Microsoft, where FIRST belongs to UK South and SECOND to West Europe.
const microsoft = async (url, init) => {
  const region = /^https:\/\/([a-z0-9]+)\.stt\.speech\.microsoft\.com\/speech\/recognition\//.exec(url)?.[1], key = init.headers['Ocp-Apim-Subscription-Key'];
  sent.push({ url, key, region, seconds: readWav(init.body).samples.length / 16000 });
  return { uksouth: FIRST, westeurope: SECOND }[region] === key ? reply(200, { RecognitionStatus: 'InitialSilenceTimeout' }) : reply(401);
};
const lab = (data, fetchImpl = microsoft, auth = owner) => routingLab(db, auth, data, { fetchImpl, secretFetchImpl: keys.fetch });
const save = (key, region, f) => lab({ action: 'connect', provider: 'azureSpeech', key, region }, f);
const service = (fetchImpl = microsoft) => speechService({ read: name => readSecret(name, keys.fetch), fetchImpl });
const refused = status => error => error.details?.credentialStatus === status && !error.message.includes('made-up');
beforeEach(() => { db = database(); keys = keyStore(); sent = []; });

test('a Speech key and its region are checked with a second of silence, saved together, and used for the next recording', async () => {
  assert.deepEqual((await lab({ action: 'status' })).credentials.azureSpeech.stored, false);
  await assert.rejects(service(), NotSetUp);
  const saved = await save(FIRST, 'UK South');
  assert.deepEqual([saved.stored, saved.connected, saved.status, saved.region], [true, true, 'verified', 'uksouth']);
  assert.deepEqual([sent.length, sent[0].region, sent[0].seconds], [1, 'uksouth', 1]);
  assert.deepEqual([keys.now(KEY), keys.now(REGION)], [FIRST, 'uksouth']);
  // What teachers' suggestions use reads the same two slots, with no deployment in between.
  const word = { Word: 'hello', Offset: 0, Duration: 5000000, PronunciationAssessment: { AccuracyScore: 95 }, Phonemes: [] };
  const heard = await (await service(async (url, init) => { await microsoft(url, init); return reply(200, { RecognitionStatus: 'Success', NBest: [{ Words: [word] }] }); })).assess({ audio: wavOf(new Float32Array(32000)), text: 'Hello.' });
  assert.equal(heard.words[0].word, 'hello'); assert.deepEqual([sent.at(-1).key, sent.at(-1).region, sent.at(-1).seconds], [FIRST, 'uksouth', 2]);
  const status = (await lab({ action: 'status' })).credentials.azureSpeech;
  assert.deepEqual([status.stored, status.status, status.region], [true, 'verified', 'uksouth']);
  // Its cost is counted, and the key is nowhere but the key store.
  const cost = [...db.documents].filter(([p]) => p.startsWith('aiCostAttempts/')).map(([, v]) => v);
  assert.deepEqual([cost.length, cost[0].provider, cost[0].status, cost[0].usage], [1, 'azure', 'success', { audioSeconds: 1 }]);
  assert.doesNotMatch(JSON.stringify([saved, status, ...db.documents.values()]), /made-up/);
  assert.ok([...db.documents].some(([p, v]) => p.startsWith('aiRoutingLabAudit/') && v.action === 'connect' && v.provider === 'azureSpeech' && v.by === 'owner'));
});

test('a key for another region is refused, and the pair that works stays', async () => {
  await assert.rejects(save(FIRST, 'westeurope'), refused('invalid'));
  assert.deepEqual([keys.now(KEY), keys.now(REGION)], [null, null]);
  await save(FIRST, 'uksouth');
  await assert.rejects(save(SECOND, 'uksouth'), refused('invalid'));
  assert.deepEqual([keys.now(KEY), keys.now(REGION)], [FIRST, 'uksouth']);
  assert.equal((await lab({ action: 'status' })).credentials.azureSpeech.status, 'verified');
  const changed = await save(SECOND, 'West Europe');
  assert.deepEqual([changed.region, keys.now(KEY), keys.now(REGION)], ['westeurope', SECOND, 'westeurope']);
});

test('when only one of the two can be saved, the pair that was there is put back', async () => {
  keys.refuse = KEY;
  await assert.rejects(save(FIRST, 'uksouth'), refused('storage_error'));
  assert.equal(keys.now(REGION), null); await assert.rejects(service(), NotSetUp);
  keys.refuse = ''; await save(FIRST, 'uksouth'); keys.refuse = KEY;
  await assert.rejects(save(SECOND, 'westeurope'), refused('storage_error'));
  assert.deepEqual([keys.now(KEY), keys.now(REGION)], [FIRST, 'uksouth']);
  keys.refuse = REGION;
  await assert.rejects(save(SECOND, 'westeurope'), refused('storage_error'));
  assert.deepEqual([keys.now(KEY), keys.now(REGION)], [FIRST, 'uksouth']);
});

test('Check connection asks again with the saved pair, and Remove destroys every version of both', async () => {
  await save(FIRST, 'uksouth');
  assert.equal((await lab({ action: 'check', provider: 'azureSpeech' })).region, 'uksouth');
  await assert.rejects(lab({ action: 'check', provider: 'azureSpeech' }, async () => reply(401)), refused('invalid'));
  assert.deepEqual(Object.values((({ stored, connected, status }) => ({ stored, connected, status }))((await lab({ action: 'status' })).credentials.azureSpeech)), [true, false, 'invalid']);
  await save(SECOND, 'westeurope');
  assert.equal((await lab({ action: 'deleteCredential', provider: 'azureSpeech' })).stored, false);
  for (const name of [KEY, REGION]) assert.ok(keys.slots[name].length === 2 && keys.slots[name].every(v => v.state === 'DESTROYED' && !v.data));
  await assert.rejects(service(), NotSetUp);
  const after = (await lab({ action: 'status' })).credentials.azureSpeech;
  assert.deepEqual([after.stored, after.region], [false, undefined]);
});

test('a pair changed outside the screen has to be checked again', async () => {
  await save(FIRST, 'uksouth');
  keys.slots[REGION].push({ state: 'ENABLED', data: Buffer.from('westeurope').toString('base64') });
  const now = (await lab({ action: 'status' })).credentials.azureSpeech;
  assert.deepEqual([now.stored, now.connected, now.status, now.region], [true, false, 'not_checked', undefined]);
});

test('only a super admin signed in as themselves can save, check or remove a key, and nothing is sent for anyone else', async () => {
  const others = [null, { uid: 't', token: { email: 'teacher@example.com', email_verified: true } }, { uid: 'l', token: {} }, { ...owner, token: { ...owner.token, email_verified: false } }, { ...owner, token: { ...owner.token, proxyBy: 'x' } }];
  for (const auth of others) for (const action of ['connect', 'check', 'deleteCredential', 'status'])
    await assert.rejects(lab({ action, provider: 'azureSpeech', key: FIRST, region: 'uksouth' }, microsoft, auth), e => ['unauthenticated', 'permission-denied'].includes(e.code));
  assert.equal(sent.length, 0); assert.equal(keys.now(KEY), null);
  // A region is only ever a name: no part of an address gets through, and it can't be left out.
  for (const region of [undefined, '', 'evil.example/', 'uk-south', 'a@b', '../x', 'x'.repeat(41)]) await assert.rejects(save(FIRST, region), { code: 'invalid-argument' });
  await assert.rejects(save('made-up-key-with-a-“quote', 'uksouth'), { code: 'invalid-argument' });
  await assert.rejects(lab({ action: 'connect', provider: 'azureSpeechRegion', key: FIRST }), { code: 'invalid-argument' });
  assert.equal(sent.length, 0); assert.equal(regionName(' UK South '), 'uksouth');
});

test('each thing that can go wrong at Microsoft is told apart', async () => {
  const told = async (fetchImpl, status) => assert.rejects(checkAzureSpeech({ key: FIRST, region: 'uksouth', fetchImpl }), refused(status));
  await told(async () => reply(401), 'invalid'); await told(async () => reply(403), 'permissions');
  await told(async () => reply(403, { error: { message: 'Out of call volume quota.' } }), 'quota');
  await told(async () => reply(429), 'rate_limited'); await told(async () => reply(500), 'server_error');
  await told(async () => { throw Error('ENOTFOUND ' + FIRST); }, 'connection_error');
  await told(async () => reply(200, {}), 'server_error'); await told(async () => reply(200, { RecognitionStatus: 'Error' }), 'server_error');
  // The spending safeguard stops the check before anything is sent.
  await db.doc('aiCostSettings/control').set({ paused: true });
  await assert.rejects(save(FIRST, 'uksouth'), refused('not_checked')); assert.equal(sent.length, 0);
  assert.throws(() => azureService({ key: FIRST, region: 'evil.example/' }), NotSetUp);
});

test('a saved key proves nothing about suggestions: no area counts as tested because of it', async () => {
  await save(FIRST, 'uksouth');
  assert.deepEqual(PROVEN_AREAS, {});
  assert.equal(db.documents.has('admin/pronunciation'), false); // the switch stays as it was
});

test('the release makes both Speech slots and lets only the two services that need them read them', () => {
  for (const name of [KEY, REGION]) { assert.ok(NEW_PROVIDER_SECRETS.has(name)); assert.deepEqual(providerSecretConsumers().get(name), ['adminAiRoutingLab', 'pronunciationSuggest']); }
  assert.ok(NEW_PROVIDER_SECRETS.has(PROVIDER_SECRETS.anthropic));
  assert.ok(providerSecretConsumers().get(PROVIDER_SECRETS.anthropic).includes('lessonAssistant'));
  verifyCredentialBindings();
});

test('Claude, from pasting its key to a job that runs on it', async () => {
  const key = 'made-up-claude-key', model = 'claude-sonnet-5-5', job = 'outline', asked = [];
  const anthropic = async (url, init) => { asked.push(url); assert.equal(init.headers['x-api-key'], key);
    if (url.endsWith('/count_tokens')) return reply(200, { input_tokens: 12 });
    return reply(200, url.includes('/models') ? { data: [] } : { model, stop_reason: 'end_turn', content: [{ type: 'text', text: '{"ok":true}' }], usage: { input_tokens: 12, output_tokens: 4 } }); };
  const deps = { fetchImpl: anthropic, secretFetchImpl: keys.fetch, providerFetchImpl: (url, init) => trackedFetch(url, init, anthropic) }, act = data => routingLab(db, owner, data, deps);
  assert.equal(GATED_ACTIONS.has(job), false);
  await assert.rejects(act({ action: 'saveRoutes', routes: { [job]: model }, version: 0 }), { code: 'failed-precondition' });
  assert.equal((await act({ action: 'connect', provider: 'anthropic', key })).status, 'verified');
  assert.equal(keys.now('ELT_LAB_ANTHROPIC_API_KEY'), key);
  await act({ action: 'check', provider: 'anthropic' });
  await assert.rejects(act({ action: 'saveRoutes', routes: { [job]: model }, version: 0 }), { code: 'failed-precondition' }); // the model needs its own check
  assert.equal((await act({ action: 'checkModel', model })).models[model].ready, true);
  assert.equal((await act({ action: 'saveRoutes', routes: { [job]: model }, version: 0 })).routes[job], model);
  assert.equal(await liveModelFor(job, undefined, { db }), model);
  // The jobs that make and check tasks still wait for the side-by-side test.
  await assert.rejects(act({ action: 'saveRoutes', routes: { activities: model }, version: 1 }), { code: 'invalid-argument' });
  assert.ok(asked.every(url => url.startsWith('https://api.anthropic.com/v1/')));
  assert.doesNotMatch(JSON.stringify([...db.documents.values()]), /made-up/);
});
