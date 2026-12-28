import test from 'node:test';
import assert from 'node:assert/strict';
import { generateOpenAISpeech, checkOpenAISpeechModel, openAIWavPCM, OPENAI_AUDIO_VOICES } from '../../functions/speech/openai-tts.js';
import { GenerationError } from '../../functions/ai/errors.js';
import { costContext, newContext } from '../../functions/costs/context.js';
import { generateSpeech, checkSpeechModel } from '../../functions/speech/provider.js';
import { getVoiceConfiguration } from '../../functions/speech/voices.js';
import { validateSpeech } from '../../functions/speech/contract.js';
import { AI_ACTIONS, ALL_MODELS, mediaModelFor } from '../../functions/ai/models.js';

function wav({ rate = 24000, frames = rate, channels = 1, bits = 16 } = {}) {
  const pcm = Buffer.alloc(frames * channels * bits / 8), bytes = Buffer.alloc(44 + pcm.length);
  bytes.write('RIFF', 0); bytes.writeUInt32LE(bytes.length - 8, 4); bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16); bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(channels, 22); bytes.writeUInt32LE(rate, 24);
  bytes.writeUInt32LE(rate * channels * bits / 8, 28); bytes.writeUInt16LE(channels * bits / 8, 32); bytes.writeUInt16LE(bits, 34);
  bytes.write('data', 36); bytes.writeUInt32LE(pcm.length, 40); pcm.copy(bytes, 44);
  return bytes;
}
const request = { text: 'Hello.', voice: 'marin', accent: 'British English', direction: 'Friendly' };
const output = (overrides = {}) => ({ choices: [{ finish_reason: 'stop', message: { audio: { data: wav().toString('base64'), transcript: 'Hello.' } } }], ...overrides });
const json = data => ({ ok: true, status: 200, json: async () => data });

test('recorded OpenAI audio uses the active REST model, bounded audio output and separated directions', async () => {
  let sent;
  const result = await generateOpenAISpeech('test-key', { ...request, text: '(softly) Hello.' }, { fetchImpl: async (url, options) => {
    sent = { url, options, body: JSON.parse(options.body) }; return json(output());
  } });
  assert.equal(sent.url, 'https://api.openai.com/v1/chat/completions');
  assert.equal(sent.options.headers.Authorization, 'Bearer test-key');
  assert.deepEqual(sent.options.costMetadata, { action: 'recording_speech' });
  assert.equal(sent.body.model, 'gpt-audio-1.5'); assert.equal(sent.body.store, false); assert.equal(sent.body.n, 1);
  assert.equal(sent.body.max_completion_tokens, 2048); assert.deepEqual(sent.body.modalities, ['text', 'audio']);
  assert.deepEqual(sent.body.audio, { voice: 'marin', format: 'wav' });
  assert.match(sent.body.messages[0].content, /softly/); assert.match(sent.body.messages[0].content, /British English/);
  assert.equal(sent.body.messages[1].content, 'Perform only this script:\nHello.');
  assert.deepEqual(result, { pcm: Buffer.alloc(48000).toString('base64'), rate: 24000, transcript: 'Hello.' });
});

test('recorded speech validates voice and request limits before key or provider access', async () => {
  for (const [req, model] of [[{ ...request, voice: 'verse' }], [{ ...request, voice: 'elevenlabs:private' }], [{ ...request, text: 'x'.repeat(1201) }], [{ ...request, text: '(softly)' }], [request, 'tts-1']]) {
    await assert.rejects(generateOpenAISpeech('test', req, { model, openaiSecretProvider: async () => assert.fail('No key should be read'), fetchImpl: async () => assert.fail('No provider request') }));
  }
  assert.ok(OPENAI_AUDIO_VOICES.includes('fable')); assert.ok(OPENAI_AUDIO_VOICES.includes('nova')); assert.ok(OPENAI_AUDIO_VOICES.includes('onyx'));
});

test('WAV parsing preserves its actual sample rate and rejects invalid or overlong audio', () => {
  const valid = openAIWavPCM(wav({ rate: 48000 }).toString('base64'));
  assert.equal(valid.rate, 48000); assert.equal(Buffer.from(valid.pcm, 'base64').length, 96000);
  const badHeader = wav(); badHeader.writeUInt32LE(1, 4);
  const badRate = wav(); badRate.writeUInt32LE(1, 28);
  const truncated = wav().subarray(0, 100);
  for (const bytes of [wav({ channels: 2 }), wav({ bits: 8 }), wav({ frames: 10 }), wav({ frames: 24000 * 61 }), badHeader, badRate, truncated]) {
    assert.throws(() => openAIWavPCM(bytes.toString('base64')), error => error instanceof GenerationError && error.reason === 'output_validation');
  }
  for (const bad of ['', 'not base64!', 'YQ==']) assert.throws(() => openAIWavPCM(bad));
});

test('missing transcript, malformed audio, partial audio and refusals cannot become saved takes', async () => {
  for (const [body, reason] of [
    [output({ choices: [] }), 'incomplete'],
    [output({ choices: [{ finish_reason: 'length', message: {} }] }), 'output_limit'],
    [output({ choices: [{ finish_reason: 'content_filter', message: {} }] }), 'refusal'],
    [output({ choices: [{ finish_reason: 'stop', message: { refusal: 'PRIVATE' } }] }), 'refusal'],
    [output({ choices: [{ finish_reason: 'stop', message: { audio: { data: wav().toString('base64'), transcript: '' } } }] }), 'output_validation'],
    [output({ choices: [{ finish_reason: 'stop', message: { audio: { data: 'PRIVATE', transcript: 'Hello.' } } }] }), 'output_validation'],
    [output({ choices: [{ finish_reason: 'stop', message: { audio: { data: wav({ rate: 48000 }).toString('base64'), transcript: 'Hello.' } } }] }), 'output_validation'],
  ]) await assert.rejects(generateOpenAISpeech('test', request, { fetchImpl: async () => json(body) }), error => error.reason === reason && !error.message.includes('PRIVATE'));
});

test('spoken delivery cues are rejected while matching words in the script remain valid', async () => {
  const withTranscript = transcript => json(output({ choices: [{ finish_reason: 'stop', message: { audio: { data: wav().toString('base64'), transcript } } }] }));
  await assert.rejects(generateOpenAISpeech('test', { ...request, text: '(softly) Hello.' }, { fetchImpl: async () => withTranscript('Softly, hello.') }), /read your directions aloud/);
  const result = await generateOpenAISpeech('test', { ...request, text: '(softly) Speak softly.' }, { fetchImpl: async () => withTranscript('Speak softly.') });
  assert.equal(result.transcript, 'Speak softly.');
});

test('HTTP failures retain fixed credential, billing, rate and model access categories without provider secrets', async () => {
  for (const [status, code, reason] of [[401, 'invalid_api_key', 'credentials'], [403, 'permission_denied', 'access'], [404, 'model_not_found', 'model_access'], [429, 'insufficient_quota', 'billing'], [429, 'rate_limit_exceeded', 'rate_limit'], [400, 'bad_request', 'request'], [500, 'PRIVATE', 'provider']]) {
    await assert.rejects(generateOpenAISpeech('PRIVATE', request, { fetchImpl: async () => ({ ok: false, status, json: async () => ({ error: { code, message: 'PRIVATE' } }) }) }), error => {
      assert.equal(error.reason, reason); assert.equal(error.message.includes('PRIVATE'), false);
      if (reason === 'billing') assert.equal(error.code, 'voice-credit-exhausted');
      return true;
    });
  }
});

test('transport errors are sanitized and cost-guard refusals are preserved', async () => {
  const quota = Object.assign(Error('Spending allowance reached.'), { code: 'resource-exhausted' });
  for (const [thrown, reason] of [[Error('PRIVATE'), 'connection'], [Object.assign(Error('PRIVATE'), { name: 'TimeoutError' }), 'timeout']]) {
    await assert.rejects(generateOpenAISpeech('PRIVATE', request, { fetchImpl: async () => { throw thrown; } }), error => error.reason === reason && !error.message.includes('PRIVATE'));
  }
  await assert.rejects(generateOpenAISpeech('test', request, { fetchImpl: async () => { throw quota; } }), error => error === quota);
  await assert.rejects(generateOpenAISpeech('test', request, { fetchImpl: async () => ({ ok: true, json: async () => { throw Error('PRIVATE'); } }) }), error => error.reason === 'incomplete');
});

test('key changes apply to the next request and deletion never uses a previous supplied key', async () => {
  let current = 'first', reads = 0;
  const sent = [], missing = Object.assign(Error('No saved key.'), { code: 'failed-precondition' });
  const options = { openaiSecretProvider: async provider => { assert.equal(provider, 'openai'); reads++; if (!current) throw missing; return current; },
    fetchImpl: async (_url, options) => { sent.push(options.headers.Authorization); return json(output()); } };
  await generateOpenAISpeech('stale', request, options); current = 'second';
  await generateOpenAISpeech('stale', request, options); current = null;
  await assert.rejects(generateOpenAISpeech('stale', request, options), error => error === missing);
  assert.equal(reads, 3); assert.deepEqual(sent, ['Bearer first', 'Bearer second']);
});

test('production readiness checks only a short synthetic utterance with the exact locked key', async () => {
  const prior = process.env.K_SERVICE; process.env.K_SERVICE = 'test-deployed-service';
  try {
    const result = await checkOpenAISpeechModel('gpt-audio-1.5', { key: 'candidate', fetchImpl: async (_url, options) => {
      const body = JSON.parse(options.body);
      assert.equal(options.headers.Authorization, 'Bearer candidate'); assert.equal(body.messages[1].content, 'Perform only this script:\nHello.');
      return json(output());
    } });
    assert.deepEqual(result, { available: true, model: 'gpt-audio-1.5', rate: 24000 });
  } finally { if (prior === undefined) delete process.env.K_SERVICE; else process.env.K_SERVICE = prior; }
});

test('billable but invalid audio marks the operation as failed without losing provider accounting', async () => {
  const context = newContext({ uid: 'test-teacher', feature: 'recordingSpeech' });
  await costContext.run(context, async () => {
    await assert.rejects(generateOpenAISpeech('test', request, { fetchImpl: async () => json(output({ choices: [] })) }));
  });
  assert.equal(context.failed, true);
});

test('recorded audio is an actual compatible route with its voices and a real readiness probe', async () => {
  const config = await getVoiceConfiguration({ modelResolver: async () => 'gpt-audio-1.5' });
  assert.equal(config.provider, 'OpenAI'); assert.deepEqual(config.voices.map(voice => voice.id), OPENAI_AUDIO_VOICES);
  assert.equal(config.supportsAccent, true); assert.equal(config.supportsDirections, true);
  for (const voice of OPENAI_AUDIO_VOICES) assert.equal(validateSpeech({ ...request, voice }).voice, voice);
  const result = await checkSpeechModel('gpt-audio-1.5', { key: 'locked-check-key', fetchImpl: async (_url, options) => {
    assert.equal(options.headers.Authorization, 'Bearer locked-check-key'); return json(output());
  } });
  assert.equal(result.available, true);
  for (const id of ['gpt-audio-1.5', 'gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts', 'gemini-3.1-flash-tts-preview', 'gemini-2.5-flash-tts', 'gemini-2.5-flash-lite-preview-tts', 'gemini-2.5-pro-tts']) {
    assert.equal(mediaModelFor('recording_speech', null, { recording_speech: id }), id);
    assert.equal(ALL_MODELS[id].requiresCheck, true);
    assert.ok(!AI_ACTIONS.find(action => action.id === 'speaking_conversation').models.includes(id));
  }
  assert.equal(mediaModelFor('recording_speech'), 'gpt-realtime-2.1-mini');
});

test('a routing save affects the next take and cannot switch a request already in progress', async () => {
  let selected = 'gpt-audio-1.5', reads = 0, releaseFetch, announceFetch;
  const started = new Promise(resolve => { announceFetch = resolve; });
  const released = new Promise(resolve => { releaseFetch = resolve; });
  const options = { modelResolver: async () => { reads++; return selected; }, fetchImpl: async (_url, opts) => {
    assert.equal(JSON.parse(opts.body).model, 'gpt-audio-1.5'); announceFetch(); await released; return json(output());
  } };
  const inFlight = generateSpeech('test', { ...request, expectedModel: 'gpt-audio-1.5' }, options);
  await started; selected = 'eleven_v4'; releaseFetch();
  assert.equal((await inFlight).transcript, 'Hello.'); assert.equal(reads, 1);
  await assert.rejects(generateSpeech('test', { ...request, expectedModel: 'gpt-audio-1.5' }, options), error => error.code === 'speech-route-changed');
  assert.equal(reads, 2);
});

test('automatic lesson audio inherits only compatible old recording routes until explicitly saved', () => {
  assert.equal(mediaModelFor('lesson_speech'), 'gpt-realtime-2.1-mini');
  assert.equal(mediaModelFor('lesson_speech', null, { recording_speech: 'eleven_flash_v2' }), 'eleven_flash_v2');
  assert.equal(mediaModelFor('lesson_speech', null, { recording_speech: 'gpt-audio-1.5' }), 'gpt-audio-1.5');
  assert.equal(mediaModelFor('lesson_speech', null, { recording_speech: 'gemini-3.8-flash-tts' }), 'gpt-realtime-2.1-mini');
  assert.equal(mediaModelFor('lesson_speech', null, { recording_speech: 'eleven_v4', lesson_speech: 'gpt-audio-1.5' }), 'gpt-audio-1.5');
  assert.throws(() => mediaModelFor('lesson_speech', null, { lesson_speech: 'gemini-3.8-flash-tts' }));
  assert.throws(() => mediaModelFor('lesson_speech', null, { lesson_speech: null }));
});

test('automatic OpenAI speech records its own action while rejecting invented telemetry values', async () => {
  await generateOpenAISpeech('test', request, { action: 'lesson_speech', fetchImpl: async (_url, options) => {
    assert.deepEqual(options.costMetadata, { action: 'lesson_speech' }); return json(output());
  } });
  await assert.rejects(generateOpenAISpeech('test', request, { action: 'PRIVATE_SCRIPT', fetchImpl: async () => assert.fail('No provider request') }), error => error.reason === 'request');
});
