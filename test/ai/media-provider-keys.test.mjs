import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { generateSong, checkMusicModel } from '../../functions/songs/provider.js';
import { runway, videoBody } from '../../functions/video/contract.js';
const { HttpsError } = createRequire(new URL('../../functions/package.json', import.meta.url))('firebase-functions/v2/https');

const brief = { duration: 30, lyrics: 'Hello.', style: 'Acoustic', delivery: 'Solo singer', audience: 'Adults', level: 'A1', focus: '' };
const audioResponse = () => ({ ok: true, json: async () => ({ steps: [{ type: 'model_output', content: [{ type: 'audio', data: Buffer.alloc(100).toString('base64'), mime_type: 'audio/mpeg' }] }] }) });
const missing = () => new HttpsError('failed-precondition', 'No saved key is available.', { credentialStatus: 'missing' });

test('Google music reads the current saved key each time and does not fall back after deletion', async () => {
  let current = 'first-private-key', reads = 0;
  const sent = [];
  const options = { runtime: true, modelResolver: async () => 'lyria-3-clip-preview', secretProvider: async provider => {
    assert.equal(provider, 'googleAIStudio'); reads++;
    if (!current) throw missing();
    return current;
  } };
  const fetchImpl = async (_url, request) => { sent.push(request.headers['x-goog-api-key']); return audioResponse(); };
  await generateSong('stale-bound-key', brief, fetchImpl, options);
  current = 'replacement-private-key';
  await generateSong('stale-bound-key', brief, fetchImpl, options);
  current = null;
  await assert.rejects(generateSong('stale-bound-key', brief, fetchImpl, options), error => error.details?.credentialStatus === 'missing');
  assert.equal(reads, 3);
  assert.deepEqual(sent, ['first-private-key', 'replacement-private-key']);
});

test('Runway resolves the latest key for generation, polling and cancellation', async () => {
  let current = 'creation-private-key', reads = 0;
  const requests = [];
  const options = { runtime: true, secretProvider: async provider => {
    assert.equal(provider, 'runway'); reads++;
    if (!current) throw missing();
    return current;
  } };
  const fetchImpl = async (url, request) => {
    requests.push({ url, method: request.method, authorization: request.headers.Authorization });
    return { ok: true, status: request.method === 'DELETE' ? 204 : 200, json: async () => ({ id: 'task', status: 'RUNNING' }) };
  };
  await runway('old-bound-key', 'text_to_video', videoBody({ prompt: 'A classroom', duration: 5, ratio: '1280:720' }), 'POST', fetchImpl, options);
  current = 'poll-private-key';
  await runway('old-bound-key', 'tasks/task', undefined, 'GET', fetchImpl, options);
  current = 'cancel-private-key';
  assert.deepEqual(await runway('old-bound-key', 'tasks/task', undefined, 'DELETE', fetchImpl, options), {});
  current = null;
  await assert.rejects(runway('old-bound-key', 'tasks/task', undefined, 'GET', fetchImpl, options), error => error.details?.credentialStatus === 'missing');
  assert.equal(reads, 4);
  assert.deepEqual(requests.map(r => [r.method, r.authorization]), [['POST', 'Bearer creation-private-key'], ['GET', 'Bearer poll-private-key'], ['DELETE', 'Bearer cancel-private-key']]);
});

test('credential-store failures stop both providers before any external request', async () => {
  const failure = new HttpsError('unavailable', 'The saved key could not be read securely.', { credentialStatus: 'storage_error' });
  const options = { runtime: true, secretProvider: async () => { throw failure; }, modelResolver: async () => 'lyria-3-clip-preview' };
  const fetchImpl = async () => { assert.fail('Provider must not receive a stale key'); };
  await assert.rejects(generateSong('old-private-key', brief, fetchImpl, options), error => error === failure);
  await assert.rejects(runway('old-private-key', 'tasks/task', undefined, 'GET', fetchImpl, options), error => error === failure);
});

test('provider transport and error bodies cannot leak keys into media errors', async () => {
  const key = 'private-key-that-must-not-appear';
  const options = { secretProvider: async () => key, modelResolver: async () => 'lyria-3-clip-preview' };
  for (const fetchImpl of [async () => { throw Error(key); }, async () => ({ ok: false, status: 401, json: async () => ({ error: { message: key } }) }), async () => ({ ok: true, status: 200, json: async () => { throw Error(key); } })]) {
    for (const promise of [generateSong(key, brief, fetchImpl, options), runway(key, 'tasks/task', undefined, 'GET', fetchImpl, options)]) {
      await assert.rejects(promise, error => !error.message.includes(key));
    }
  }
});

test('Lyria readiness checks the supplied candidate key even in a deployed runtime', async () => {
  const prior = process.env.K_SERVICE;
  process.env.K_SERVICE = 'test-live-service';
  try {
    const result = await checkMusicModel('lyria-3-clip-preview', { key: 'candidate-private-key', fetchImpl: async (_url, request) => {
      assert.equal(request.headers['x-goog-api-key'], 'candidate-private-key');
      return audioResponse();
    } });
    assert.deepEqual(result, { available: true, model: 'lyria-3-clip-preview' });
  } finally {
    if (prior === undefined) delete process.env.K_SERVICE; else process.env.K_SERVICE = prior;
  }
});
