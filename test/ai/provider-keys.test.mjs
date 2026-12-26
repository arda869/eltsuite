import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { resolveProviderKey } from '../../functions/ai/provider-secrets.js';
import { countWithinBudget } from '../../functions/ai/token-count.js';
import { generate } from '../../functions/ai/provider.js';
import { routedImageResponse, imageRouteStatus } from '../../functions/ai/image-provider.js';
import { generateSpeech, checkSpeechModel } from '../../functions/speech/provider.js';
import { transcribeAudio, checkTranscriptionModel } from '../../functions/speech/transcribe.js';
import { openSpeakingConnection, hangupSpeakingCall } from '../../functions/speaking/index.js';
import { monitorSpeakingCosts } from '../../functions/costs/realtime.js';

const json = value => ({ ok: true, json: async () => value });
const deleted = error => error.code === 'failed-precondition' && error.details?.credentialStatus === 'missing';
const oldBoundKey = 'synthetic-old-bound-key';
const speechRequest = { text: 'Hello.', voice: 'marin', accent: '', direction: '' };
const schema = { type: 'object', additionalProperties: false, properties: { ok: { type: 'boolean' } }, required: ['ok'] };

function keyState() {
  let current = 'synthetic-first-key';
  return { set(value) { current = value; }, read: async provider => { assert.equal(provider, 'openai'); return current; } };
}

test('OpenAI consumers explicitly clear secret bindings in the Firebase SDK deployment manifest', async () => {
  // Omitting secrets preserves deployed bindings. The manifest must carry []
  // so replacement and deletion remain safe when a function starts cold.
  const modules = {
    '../../functions/ai/assistant.js': ['lessonAssistant'],
    '../../functions/ai/brief-image.js': ['briefImage'],
    '../../functions/ai/media-worker.js': ['prepareLessonMedia'],
    '../../functions/definitions/index.js': ['teachingDefinition'],
    '../../functions/games/index.js': ['classroomGameDraft'],
    '../../functions/help/index.js': ['helpAssistant'],
    '../../functions/learning/reports.js': ['buildLearningReport'],
    '../../functions/linguistics/index.js': ['appliedLinguisticsAnalysis'],
    '../../functions/songs/index.js': ['recordingLyrics'],
    '../../functions/pronunciation/index.js': ['pronunciationSuggest'],
    '../../functions/speaking/index.js': ['speakingTask', 'closeSpeakingAtDeadline'],
    '../../functions/speech/dialogue.js': ['recordingDialogue'],
    '../../functions/speech/index.js': ['recordingSpeech', 'recordingTranscript', 'recordingVoiceOptions'],
  };
  for (const [path, names] of Object.entries(modules)) {
    const exports = await import(path);
    for (const name of names) {
      assert.ok(Object.hasOwn(exports[name].__endpoint, 'secretEnvironmentVariables'), `${name} must explicitly clear deployed bindings`);
      assert.deepEqual(exports[name].__endpoint.secretEnvironmentVariables, [], name);
    }
  }
});

test('production secret resolution reads each latest version and never falls back to a supplied key after deletion', async t => {
  let stored = 'synthetic-first-key', reads = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (String(url).startsWith('http://metadata.google.internal/')) {
      assert.equal(options.headers['Metadata-Flavor'], 'Google'); return json({ access_token: 'synthetic-identity-token' });
    }
    assert.match(url, /\/secrets\/OPENAI_API_KEY\/versions\/latest:access$/);
    assert.equal(options.headers.Authorization, 'Bearer synthetic-identity-token'); reads++;
    return stored === null ? { ok: false, status: 404, json: async () => ({}) } : json({ payload: { data: Buffer.from(stored).toString('base64') } });
  });
  assert.equal(await resolveProviderKey('openai', oldBoundKey, { runtime: true }), stored);
  stored = 'synthetic-replacement-key';
  assert.equal(await resolveProviderKey('openai', oldBoundKey, { runtime: true }), stored);
  stored = null;
  await assert.rejects(resolveProviderKey('openai', oldBoundKey, { runtime: true }), deleted);
  assert.equal(reads, 3);
});

test('token counting uses the replacement key and blocks deleted credentials before an OpenAI request', async () => {
  const state = keyState(), authorizations = [], body = { model: 'gpt-6.1-sol', input: 'test', instructions: 'test', text: { format: { type: 'json_schema', name: 'check', schema } } };
  const options = { apiKey: oldBoundKey, secretProvider: state.read, fetchImpl: async (url, init) => {
    assert.equal(url, 'https://api.openai.com/v1/responses/input_tokens'); authorizations.push(init.headers.Authorization);
    return json({ object: 'response.input_tokens', input_tokens: 100 });
  } };
  assert.equal(await countWithinBudget(body, options), 100);
  state.set('synthetic-replacement-key'); await countWithinBudget(body, options);
  state.set(null); await assert.rejects(countWithinBudget(body, options), deleted);
  assert.deepEqual(authorizations, ['Bearer synthetic-first-key', 'Bearer synthetic-replacement-key']);
});

test('text generation rechecks the current key after token counting and stops on deletion', async () => {
  const state = keyState(), seen = [];
  const options = { apiKey: oldBoundKey, model: 'gpt-6.1-sol', name: 'lesson_revision', schema,
    input: { currentDraft: 'Complete preserved learner material. '.repeat(2800) }, openaiSecretProvider: state.read,
    fetchImpl: async (url, init) => {
      seen.push([new URL(url).pathname, init.headers.Authorization]);
      if (url.endsWith('/input_tokens')) {
        state.set('synthetic-replacement-key'); return json({ object: 'response.input_tokens', input_tokens: 30000 });
      }
      return json({ status: 'completed', output: [{ content: [{ type: 'output_text', text: '{"ok":true}' }] }], usage: { input_tokens: 30000, output_tokens: 10 } });
    } };
  assert.deepEqual((await generate(options)).value, { ok: true });
  assert.deepEqual(seen, [['/v1/responses/input_tokens', 'Bearer synthetic-first-key'], ['/v1/responses', 'Bearer synthetic-replacement-key']]);
  state.set('synthetic-last-key');
  await assert.rejects(generate({ ...options, fetchImpl: async (url, init) => {
    assert.equal(url, 'https://api.openai.com/v1/responses/input_tokens');
    assert.equal(init.headers.Authorization, 'Bearer synthetic-last-key'); state.set(null);
    return json({ object: 'response.input_tokens', input_tokens: 30000 });
  } }), deleted);
});

test('image generation, editing and readiness use the current saved key without a stale fallback', async () => {
  const state = keyState(), seen = [], model = 'gpt-image-2.5-flare';
  const options = { apiKey: oldBoundKey, openaiSecretProvider: state.read, resolvedModel: model,
    request: { model, prompt: 'A classroom map.', n: 1 }, fetchImpl: async (url, init) => { seen.push([new URL(url).pathname, init.headers.Authorization]); return json({ data: [] }); } };
  await routedImageResponse('lesson_image', options);
  state.set('synthetic-replacement-key');
  await routedImageResponse('lesson_image', { ...options, request: { ...options.request, images: [{ image_url: 'data:image/jpeg;base64,dGVzdA==' }] } });
  assert.equal((await imageRouteStatus('lesson_image', options)).ready, true);
  state.set(null);
  await assert.rejects(routedImageResponse('lesson_image', options), deleted);
  assert.deepEqual(await imageRouteStatus('lesson_image', options), { ready: false });
  assert.deepEqual(seen, [['/v1/images/generations', 'Bearer synthetic-first-key'], ['/v1/images/edits', 'Bearer synthetic-replacement-key'], ['/v1/models/gpt-image-2.5-flare', 'Bearer synthetic-replacement-key']]);
});

function speechSocket(authorizations) {
  return class Socket extends EventEmitter {
    constructor(url, options) { super(); assert.match(url, /^wss:\/\/api.openai.com\/v1\/realtime\?model=/); authorizations.push(options.headers.Authorization); queueMicrotask(() => this.emit('message', Buffer.from('{"type":"session.created"}'))); }
    send(raw) {
      const event = JSON.parse(raw);
      if (event.type === 'session.update') queueMicrotask(() => this.emit('message', Buffer.from('{"type":"session.updated"}')));
      if (event.type === 'response.create') queueMicrotask(() => {
        for (const value of [{ type: 'response.output_audio.delta', delta: Buffer.alloc(4800).toString('base64') }, { type: 'response.output_audio_transcript.done', transcript: 'Hello.' }, { type: 'response.done', response: { status: 'completed' } }]) this.emit('message', Buffer.from(JSON.stringify(value)));
      });
    }
    close() { this.emit('close'); }
  };
}

test('speech sockets read the new key on each take and do not connect after deletion', async () => {
  const state = keyState(), authorizations = [], options = { Socket: speechSocket(authorizations), modelResolver: async () => 'gpt-realtime-2.1-mini', openaiSecretProvider: state.read };
  await generateSpeech(oldBoundKey, speechRequest, options);
  state.set('synthetic-replacement-key'); await generateSpeech(oldBoundKey, speechRequest, options);
  state.set(null); await assert.rejects(generateSpeech(oldBoundKey, speechRequest, options), deleted);
  assert.deepEqual(authorizations, ['Bearer synthetic-first-key', 'Bearer synthetic-replacement-key']);
});

test('recording transcription reads the new key on each request and stops after deletion', async () => {
  const state = keyState(), authorizations = [], options = { openaiSecretProvider: state.read, fetchImpl: async (url, init) => {
    assert.equal(url, 'https://api.openai.com/v1/audio/transcriptions'); assert.equal(init.body.get('model'), 'gpt-4o-transcribe-diarize');
    authorizations.push(init.headers.Authorization); return json({ segments: [{ text: 'Hello.', start: 0, end: 1, speaker: 'A' }] });
  } };
  await transcribeAudio(oldBoundKey, Buffer.alloc(100), 1, options);
  state.set('synthetic-replacement-key'); await transcribeAudio(oldBoundKey, Buffer.alloc(100), 1, options);
  state.set(null); await assert.rejects(transcribeAudio(oldBoundKey, Buffer.alloc(100), 1, options), deleted);
  assert.deepEqual(authorizations, ['Bearer synthetic-first-key', 'Bearer synthetic-replacement-key']);
});

test('learner call creation and hangup each use the latest key without exposing it in session data', async () => {
  const state = keyState(), seen = [], session = { type: 'realtime', model: 'gpt-realtime-2.1-mini' };
  const options = { apiKey: oldBoundKey, openaiSecretProvider: state.read, fetchImpl: async (url, init) => {
    seen.push([new URL(url).pathname, init.headers.Authorization]);
    if (new URL(url).pathname.endsWith('/calls')) {
      assert.equal(init.body.get('sdp'), 'v=0'); assert.deepEqual(JSON.parse(init.body.get('session')), session);
      assert.match(init.headers['OpenAI-Safety-Identifier'], /^[a-f0-9]{64}$/);
    }
    return { ok: true };
  } };
  await openSpeakingConnection('v=0', session, 'test-user', options);
  state.set('synthetic-replacement-key'); await openSpeakingConnection('v=0', session, 'test-user', options);
  await hangupSpeakingCall('call-id', options);
  state.set(null);
  await assert.rejects(openSpeakingConnection('v=0', session, 'test-user', options), deleted);
  await assert.rejects(hangupSpeakingCall('call-id', options), deleted);
  assert.deepEqual(seen, [['/v1/realtime/calls', 'Bearer synthetic-first-key'], ['/v1/realtime/calls', 'Bearer synthetic-replacement-key'], ['/v1/realtime/calls/call-id/hangup', 'Bearer synthetic-replacement-key']]);
});

test('realtime cost observers authenticate with the current key and cannot reuse the bound key after deletion', async () => {
  const state = keyState(), authorizations = [], stop = Error('test observer connection');
  const snapshot = { get: name => ({ generationId: 'generation-test', model: 'gpt-realtime-2.1-mini' })[name] };
  const db = { doc: () => ({ id: 'attempt-test', get: async () => snapshot }) };
  class Socket {
    constructor(url, options) { assert.equal(url, 'wss://api.openai.com/v1/realtime?call_id=call-test'); authorizations.push(options.headers.Authorization); throw stop; }
  }
  const options = { db, data: { costAttemptId: 'attempt-test', callId: 'call-test' }, key: oldBoundKey, openaiSecretProvider: state.read, Socket };
  await assert.rejects(monitorSpeakingCosts(options), error => error === stop);
  state.set('synthetic-replacement-key'); await assert.rejects(monitorSpeakingCosts(options), error => error === stop);
  state.set(null); await assert.rejects(monitorSpeakingCosts(options), deleted);
  assert.deepEqual(authorizations, ['Bearer synthetic-first-key', 'Bearer synthetic-replacement-key']);
});

test('admin media checks retain the key locked by the credential check', async () => {
  const authorizations = [];
  await checkSpeechModel('gpt-realtime-2.1-mini', { key: 'synthetic-locked-check-key', Socket: speechSocket(authorizations) });
  for (const model of ['gpt-4o-transcribe-diarize', 'gpt-4o-mini-transcribe']) await checkTranscriptionModel(model, { key: 'synthetic-locked-check-key', fetchImpl: async (_url, options) => {
    authorizations.push(options.headers.Authorization); return json(model === 'gpt-4o-transcribe-diarize' ? { segments: [] } : { text: '' });
  } });
  assert.deepEqual(authorizations, Array(3).fill('Bearer synthetic-locked-check-key'));
});
