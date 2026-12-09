import test from 'node:test';
import assert from 'node:assert/strict';
import { generateLessonSpeechTake } from '../../functions/ai/media-worker.js';
import { generateSpeech } from '../../functions/speech/provider.js';
import { getVoiceConfiguration } from '../../functions/speech/voices.js';

const line = { text: 'We are ready.', speaker: 'Alex' };
const speech = { provider: 'OpenAI', model: 'gpt-audio-1.5', supportsDirections: true };
const take = { pcm: Buffer.alloc(48000).toString('base64'), rate: 24000, transcript: 'We are ready.' };

test('automatic lesson speech uses its own action and the model captured before reservation', async () => {
  let called = 0;
  const result = await generateLessonSpeechTake(line, speech, 'marin', { generate: async (_key, request, options) => {
    called++;
    assert.equal(options.action, 'lesson_speech');
    assert.equal(await options.modelResolver('lesson_speech'), speech.model);
    assert.equal(request.expectedModel, speech.model); assert.equal(request.voice, 'marin');
    assert.equal(request.text, line.text);
    return take;
  } });
  assert.equal(result.length, 48000); assert.equal(called, 1);
  const config = await getVoiceConfiguration({ action: 'lesson_speech', modelResolver: async action => {
    assert.equal(action, 'lesson_speech'); return 'gpt-audio-1.5';
  } });
  assert.equal(config.provider, 'OpenAI'); assert.equal(config.model, 'gpt-audio-1.5');
});

test('automatic speech never pays for an audio-only model or checkpoints unverified speech', async () => {
  let called = 0;
  await assert.rejects(generateLessonSpeechTake(line, { ...speech, model: 'gemini-3.8-flash-tts' }, 'google:Kore', {
    generate: async () => { called++; return take; },
  }), /cannot verify/);
  assert.equal(called, 0);
  for (const changed of [{ transcript: '' }, { transcript: 'We should go.' }, { transcript: undefined }, { rate: 48000 }, { pcm: 'AQ==' }]) {
    await assert.rejects(generateLessonSpeechTake(line, speech, 'marin', { generate: async () => ({ ...take, ...changed }) }));
  }
  await assert.rejects(generateSpeech(undefined, { text: line.text, voice: 'google:Kore' }, {
    action: 'lesson_speech', modelResolver: async () => 'gemini-3.8-flash-tts', googleTokenProvider: async () => { called++; },
  }), error => error.reason === 'model_access');
  assert.equal(called, 0);
  await assert.rejects(getVoiceConfiguration({ action: 'lesson_speech', modelResolver: async () => 'gemini-3.8-flash-tts' }), /not supported/);
});

test('Eleven automatic speech retains its own action in provider cost attribution', async () => {
  let metadata;
  const text = line.text, voice = { voice_id: 'TestVoice123456789012', name: 'Native Voice' };
  const result = await generateSpeech(undefined, { text, voice: `elevenlabs:${voice.voice_id}`, accent: '', direction: '' }, {
    action: 'lesson_speech', modelResolver: async action => { assert.equal(action, 'lesson_speech'); return 'eleven_flash_v2'; },
    readSecret: async () => 'synthetic', fetchImpl: async (url, init) => {
      if (url.includes('/v2/voices')) return { ok: true, json: async () => ({ voices: [voice] }) };
      metadata = init.costMetadata;
      return { ok: true, json: async () => ({ audio_base64: take.pcm, alignment: {
        characters: [...text], character_start_times_seconds: [...text].map((_, i) => i / 100),
        character_end_times_seconds: [...text].map((_, i) => (i + 1) / 100),
      } }) };
    },
  });
  assert.equal(result.transcript, text); assert.deepEqual(metadata, { action: 'lesson_speech' });
});
