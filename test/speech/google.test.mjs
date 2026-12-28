import test from 'node:test';
import assert from 'node:assert/strict';
import { GOOGLE_SPEECH_MODELS, googleSpeechBody, googleSpeechPCM, generateGoogleSpeech, checkGoogleSpeechModel } from '../../functions/speech/google.js';
import { GOOGLE_VOICES } from '../../functions/speech/google-voices.js';
import { generateSpeech } from '../../functions/speech/provider.js';
import { getVoiceConfiguration } from '../../functions/speech/voices.js';
import { validateSpeech } from '../../functions/speech/contract.js';
import { MEDIA_ACTIONS, MEDIA_MODELS } from '../../functions/ai/models.js';
import { costContext, newContext } from '../../functions/costs/context.js';

const request = { text: '(softly) Hello. [laughs] Friday.', voice: 'google:Kore', accent: 'British English', direction: 'Friendly.' };
const pcm = Buffer.alloc(48000, 3);
function wav({ rate = 24000, channels = 1, bits = 16, code = 1, data = pcm, extra = false } = {}) {
  const header = Buffer.alloc(44);
  header.write('RIFF'); header.writeUInt32LE(data.length + 36 + (extra ? 10 : 0), 4); header.write('WAVE', 8); header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); header.writeUInt16LE(code, 20); header.writeUInt16LE(channels, 22); header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * channels * bits / 8, 28); header.writeUInt16LE(channels * bits / 8, 32); header.writeUInt16LE(bits, 34);
  header.write('data', 36); header.writeUInt32LE(data.length, 40);
  const junk = Buffer.from([74, 85, 78, 75, 1, 0, 0, 0, 42, 0]);
  return Buffer.concat(extra ? [header.subarray(0, 36), junk, header.subarray(36), data] : [header, data]);
}
const usage = { promptTokenCount: 20, candidatesTokenCount: 25, totalTokenCount: 45,
  promptTokensDetails: [{ modality: 'TEXT', tokenCount: 20 }], candidatesTokensDetails: [{ modality: 'AUDIO', tokenCount: 25 }] };
const body = (modern = true) => ({ candidates: [{ finishReason: 'STOP', content: { parts: [{ inlineData: {
  mimeType: modern ? 'audio/wav' : 'audio/L16;codec=pcm;rate=24000', data: (modern ? wav() : pcm).toString('base64'),
} }] } }], usageMetadata: { ...usage } });
const options = (data = body()) => ({ model: GOOGLE_SPEECH_MODELS[0], project: 'test-project', tokenProvider: async () => 'server-token', fetchImpl: async () => ({ ok: true, json: async () => data }) });

test('all six Google models use their documented payload family and managed global auth', async () => {
  for (const [index, model] of GOOGLE_SPEECH_MODELS.entries()) {
    let call;
    const result = await generateGoogleSpeech(request, { ...options(), model, fetchImpl: async (url, init) => {
      call = { url, init, request: JSON.parse(init.body) }; return { ok: true, json: async () => body(index < 2) };
    } });
    assert.equal(call.url, `https://aiplatform.googleapis.com/v1/projects/test-project/locations/global/publishers/google/models/${model}:generateContent`);
    assert.equal(call.init.headers.Authorization, 'Bearer server-token');
    assert.equal(call.init.headers['x-goog-api-key'], undefined);
    assert.deepEqual(call.init.costMetadata, { action: 'recording_speech' });
    const part = call.request.contents[0].parts[0];
    if (index < 2) {
      assert.equal(part.text, 'Hello. Friday.'); assert.match(part.speechMetadata.style, /softly/);
      assert.deepEqual(call.request.generationConfig.speechConfig.voiceConfig, { voice: 'Kore' });
    } else {
      assert.match(part.text, /Read only this script:\nHello. Friday\.$/); assert.equal(part.speechMetadata, undefined);
      assert.deepEqual(call.request.generationConfig.speechConfig.voiceConfig, { prebuiltVoiceConfig: { voiceName: 'Kore' } });
    }
    assert.deepEqual(call.request.generationConfig.responseModalities, ['AUDIO']);
    assert.equal(call.request.generationConfig.maxOutputTokens, 2048);
    assert.equal(result.rate, 24000); assert.deepEqual(Buffer.from(result.pcm, 'base64'), pcm);
    assert.equal(result.transcript, '', 'a requested script must never masquerade as provider transcription');
  }
});

test('Google native voices are complete and accepted only for the correct live route', async () => {
  assert.equal(GOOGLE_VOICES.length, 30); assert.equal(new Set(GOOGLE_VOICES.map(v => v.id)).size, 30);
  for (const voice of GOOGLE_VOICES) assert.equal(validateSpeech({ ...request, voice: voice.id }).voice, voice.id);
  assert.throws(() => validateSpeech({ ...request, voice: 'google:PrivateClone' }));
  let called = 0;
  const config = await getVoiceConfiguration({ modelResolver: async () => GOOGLE_SPEECH_MODELS[0], readSecret: async () => { throw Error('No key needed'); } });
  assert.equal(config.provider, 'Google Cloud'); assert.equal(config.supportsDirections, true);
  assert.equal(config.voices.some(v => v.previewURL), false, 'never invent voice preview recordings');
  const result = await generateSpeech('never-send-openai-key', { ...request, expectedModel: GOOGLE_SPEECH_MODELS[0] }, {
    modelResolver: async action => { assert.equal(action, 'recording_speech'); return GOOGLE_SPEECH_MODELS[0]; },
    googleProjectId: 'test-project', googleTokenProvider: async () => 'cloud-token',
    openaiSecretProvider: async () => { throw Error('Wrong provider'); }, fetchImpl: async (_url, init) => {
      called++; assert.equal(init.headers.Authorization, 'Bearer cloud-token'); return { ok: true, json: async () => body() };
    },
  });
  assert.equal(result.rate, 24000); assert.equal(called, 1);
  await assert.rejects(generateSpeech('', { ...request, expectedModel: 'gpt-audio-1.5' }, {
    modelResolver: async () => GOOGLE_SPEECH_MODELS[0], fetchImpl: async () => { called++; },
  }), error => error.code === 'speech-route-changed');
  assert.equal(called, 1);
});

test('Google WAV and PCM must be complete 24kHz mono PCM16 and under one minute', () => {
  assert.equal(googleSpeechPCM({ mimeType: 'audio/wav', data: wav({ extra: true }).toString('base64') }).pcm, pcm.toString('base64'));
  for (const invalid of [wav({ rate: 16000 }), wav({ channels: 2 }), wav({ bits: 8 }), wav({ code: 3 }), wav().subarray(0, 70), wav({ data: Buffer.alloc(2_880_002) })]) {
    assert.throws(() => googleSpeechPCM({ mimeType: 'audio/wav', data: invalid.toString('base64') }), error => error.reason === 'output_validation');
  }
  for (const [mimeType, data] of [['audio/mpeg', pcm.toString('base64')], ['audio/l16;rate=16000', pcm.toString('base64')], ['audio/l16', 'bad!'], ['audio/l16', Buffer.alloc(4801).toString('base64')], ['audio/l16', Buffer.alloc(20).toString('base64')], ['audio/l16', Buffer.alloc(2_880_002).toString('base64')]]) {
    assert.throws(() => googleSpeechPCM({ mimeType, data }), error => error.reason === 'output_validation');
  }
});

test('Google checks are real bounded speech requests, never key authentication alone', async () => {
  let requestBody;
  const result = await checkGoogleSpeechModel('gemini-2.5-pro-tts', { ...options(body(false)), fetchImpl: async (_url, init) => {
    requestBody = JSON.parse(init.body); return { ok: true, json: async () => body(false) };
  } });
  assert.equal(result.model, 'gemini-2.5-pro-tts'); assert.equal(result.available, true);
  assert.match(requestBody.contents[0].parts[0].text, /Hello\.$/);
  assert.equal(requestBody.generationConfig.maxOutputTokens, 2048);
});

test('unsafe or incompatible speech input is rejected before authentication and generation', async () => {
  for (const changed of [{ text: 'x'.repeat(1201) }, { voice: 'marin' }, { text: '(quietly)' }, { direction: 'x'.repeat(601) }]) {
    await assert.rejects(generateGoogleSpeech({ ...request, ...changed }, { ...options(), tokenProvider: async () => { throw Error('Should not authenticate'); } }), error => !error.message.includes('Should not authenticate'));
  }
  assert.throws(() => googleSpeechBody('invented-model', request), error => error.reason === 'model_access');
});

test('incomplete, filtered, malformed or over-budget provider output fails with safe reasons', async () => {
  for (const [change, reason] of [
    [data => { data.candidates[0].finishReason = 'MAX_TOKENS'; }, 'output_limit'],
    [data => { data.candidates[0].finishReason = 'SAFETY'; }, 'refusal'],
    [data => { data.candidates[0].finishReason = 'OTHER'; }, 'incomplete'],
    [data => { data.candidates.push(data.candidates[0]); }, 'incomplete'],
    [data => { data.candidates[0].content.parts.push({ text: 'Unexpected text' }); }, 'output_validation'],
    [data => { data.usageMetadata.totalTokenCount++; }, 'usage'],
    [data => { data.usageMetadata.candidatesTokenCount = 2049; data.usageMetadata.totalTokenCount = 2069; }, 'usage'],
    [data => { data.usageMetadata.promptTokenCount = -1; }, 'usage'],
  ]) {
    const data = body(); change(data);
    const context = newContext({});
    await costContext.run(context, () => assert.rejects(generateGoogleSpeech(request, options(data)), error => error.reason === reason));
    assert.equal(context.failed, true, 'a paid provider response with invalid audio is not a successful generation');
  }
});

test('Google transport errors are sanitized and spend guards retain their reason', async () => {
  for (const [status, reason] of [[400, 'request'], [401, 'access'], [403, 'access'], [404, 'model_access'], [429, 'rate_limit'], [500, 'provider']]) {
    await assert.rejects(generateGoogleSpeech(request, { ...options(), fetchImpl: async () => ({ ok: false, status, json: async () => ({ error: { message: 'PRIVATE_ACCOUNT_DATA' } }) }) }), error => error.reason === reason && !error.message.includes('PRIVATE_ACCOUNT_DATA'));
  }
  const guard = Object.assign(Error('Spend guard'), { code: 'resource-exhausted' });
  await assert.rejects(generateGoogleSpeech(request, { ...options(), fetchImpl: async () => { throw guard; } }), error => error === guard);
  await assert.rejects(generateGoogleSpeech(request, { ...options(), tokenProvider: async () => '' }), error => error.reason === 'access');
  await assert.rejects(generateGoogleSpeech(request, { ...options(), fetchImpl: async () => { throw Object.assign(Error('PRIVATE'), { name: 'AbortError' }); } }), error => error.reason === 'timeout');
});

test('Google TTS registry choices are check-gated recorded speech only', () => {
  const action = MEDIA_ACTIONS.find(action => action.id === 'recording_speech');
  for (const id of GOOGLE_SPEECH_MODELS) {
    assert.equal(MEDIA_MODELS[id].api, 'google-speech'); assert.equal(MEDIA_MODELS[id].region, 'global');
    assert.equal(MEDIA_MODELS[id].requiresCheck, true); assert.equal(MEDIA_MODELS[id].requiredKey, undefined);
    assert.equal(action.models.includes(id), true);
    for (const other of MEDIA_ACTIONS.filter(action => !['recording_speech', 'spoken_words'].includes(action.id))) assert.equal(other.models.includes(id), false);
    // The AI voice for words reads out, so it can use them too.
    assert.equal(MEDIA_ACTIONS.find(action => action.id === 'spoken_words').models.includes(id), true);
  }
});
