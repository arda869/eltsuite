import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { generateSpeech, checkSpeechModel } from '../../functions/speech/provider.js';
import { getVoiceConfiguration } from '../../functions/speech/voices.js';
import { elevenVoiceOptions, generateElevenSpeech } from '../../functions/speech/elevenlabs.js';
import { transcribeAudio, elevenTranscriptSegments, checkTranscriptionModel } from '../../functions/speech/transcribe.js';
import { generateSong, checkMusicModel } from '../../functions/songs/provider.js';
import { elevenMusicPlan } from '../../functions/songs/elevenlabs.js';
import { GenerationError } from '../../functions/ai/errors.js';

const json = body => ({ ok: true, json: async () => body });
const voice = { voice_id: 'TestVoice123456789012', name: 'Actual provider voice', labels: { accent: 'British' }, preview_url: 'https://example.com/voice.mp3' };
const aligned = (text = 'Hello.') => ({ audio_base64: Buffer.alloc(48000).toString('base64'), alignment: {
  characters: [...text], character_start_times_seconds: [...text].map((_, i) => i / 100), character_end_times_seconds: [...text].map((_, i) => (i + 1) / 100),
} });
const request = { text: 'Hello.', voice: 'marin', accent: '', direction: '' };

test('speech uses the selected realtime model and rejects a stale composer before any request', async () => {
  let selectedUrl, created = 0;
  class Socket extends EventEmitter {
    constructor(url) { super(); selectedUrl = url; created++; queueMicrotask(() => this.emit('message', Buffer.from('{"type":"session.created"}'))); }
    send(raw) {
      const event = JSON.parse(raw);
      if (event.type === 'session.update') queueMicrotask(() => this.emit('message', Buffer.from('{"type":"session.updated"}')));
      if (event.type === 'response.create') queueMicrotask(() => {
        for (const e of [{ type: 'response.output_audio.delta', delta: Buffer.alloc(4800).toString('base64') }, { type: 'response.output_audio_transcript.done', transcript: 'Hello.' }, { type: 'response.done', response: { status: 'completed' } }]) this.emit('message', Buffer.from(JSON.stringify(e)));
      });
    }
    close() { this.emit('close'); }
  }
  await generateSpeech('test', request, { Socket, modelResolver: async () => 'gpt-realtime-2.1' });
  assert.equal(new URL(selectedUrl).searchParams.get('model'), 'gpt-realtime-2.1');
  await assert.rejects(generateSpeech('test', { ...request, expectedModel: 'gpt-realtime-2.1-mini' }, { Socket, modelResolver: async () => 'gpt-realtime-2.1' }), e => e.code === 'speech-route-changed');
  assert.equal(created, 1);
});

test('terminal Realtime provider errors retain safe billing and access reasons without partial audio', async () => {
  const cases = [
    [{ code: 'insufficient_quota' }, 'billing'], [{ type: 'insufficient_quota' }, 'billing'],
    [{ code: 'credit_balance_exhausted' }, 'billing'], [{ code: 'invalid_api_key' }, 'credentials'],
    [{ code: 'model_not_found' }, 'model_access'], [{ type: 'permission_error' }, 'access'],
    [{ code: 'rate_limit_exceeded' }, 'rate_limit'], [{ type: 'invalid_request_error' }, 'request'],
    [{ code: 'PRIVATE_ACCOUNT_VALUE', type: 'PRIVATE_ACCOUNT_VALUE' }, 'provider'],
  ];
  for (const [details, reason] of cases) for (const terminalEvent of ['error', 'response.done']) {
    let socket;
    class Socket extends EventEmitter {
      constructor() { super(); socket = this; queueMicrotask(() => this.emit('message', Buffer.from('{"type":"session.created"}'))); }
      send(raw) {
        const event = JSON.parse(raw);
        if (event.type === 'session.update') queueMicrotask(() => this.emit('message', Buffer.from('{"type":"session.updated"}')));
        if (event.type === 'response.create') queueMicrotask(() => {
          this.emit('message', Buffer.from(JSON.stringify({ type: 'response.output_audio.delta', delta: Buffer.alloc(4800).toString('base64') })));
          const error = { ...details, message: 'PRIVATE_ACCOUNT_VALUE' };
          this.emit('message', Buffer.from(JSON.stringify(terminalEvent === 'error' ? { type: 'error', error } : { type: 'response.done', response: { status: 'failed', status_details: { error } } })));
        });
      }
      close() { this.closed = true; this.emit('close'); }
    }
    await assert.rejects(checkSpeechModel('gpt-realtime-2.1', { key: 'test-key', Socket }), error => {
      assert.ok(error instanceof GenerationError); assert.equal(error.reason, reason);
      assert.equal(JSON.stringify(error).includes('PRIVATE_ACCOUNT_VALUE'), false); assert.equal(error.message.includes('PRIVATE_ACCOUNT_VALUE'), false);
      if (reason === 'billing') assert.equal(error.code, 'voice-credit-exhausted');
      return true;
    });
    assert.equal(socket.closed, true);
  }
});

test('terminal Realtime output limits and filtering remain distinct from account access', async () => {
  for (const [cause, reason] of [['max_output_tokens', 'output_limit'], ['content_filter', 'refusal']]) {
    class Socket extends EventEmitter {
      constructor() { super(); queueMicrotask(() => this.emit('message', Buffer.from(JSON.stringify({ type: 'response.done', response: { status: 'incomplete', status_details: { reason: cause } } })))); }
      close() { this.emit('close'); }
    }
    await assert.rejects(checkSpeechModel('gpt-realtime-2.1', { key: 'test-key', Socket }), error => error instanceof GenerationError && error.reason === reason);
  }
});

test('voice catalogue uses actual provider default voices and only returns public casting fields', async () => {
  let sent;
  const result = await elevenVoiceOptions('private', { model: 'eleven_v4', fetchImpl: async (url, opts) => {
    sent = { url, opts }; return json({ voices: [voice, { ...voice, voice_id: 'BlockedVoice12345', safety_control: 'BAN' }, { ...voice, voice_id: 'OtherModel123456', high_quality_base_model_ids: ['eleven_v3'] }] });
  } });
  assert.equal(new URL(sent.url).searchParams.get('voice_type'), 'default');
  assert.equal(sent.opts.headers['xi-api-key'], 'private');
  assert.deepEqual(result, [{ id: 'elevenlabs:' + voice.voice_id, label: voice.name, previewURL: voice.preview_url, nativeAccent: 'British' }]);
  const config = await getVoiceConfiguration({ modelResolver: async () => 'eleven_v4', readSecret: async () => 'private', fetchImpl: async () => json({ voices: [voice] }) });
  assert.equal(config.provider, 'ElevenLabs'); assert.equal(config.supportsAccent, false); assert.equal(config.supportsDirections, false);
  const old = await getVoiceConfiguration({ modelResolver: async () => 'gpt-realtime-2.1-mini' });
  assert.equal(old.voices[0].id, 'marin'); assert.equal(old.supportsDirections, true);
});

test('Eleven speech routes with real voice IDs and strips performance cues from spoken words', async () => {
  let posted, provider;
  const result = await generateSpeech('unused-openai', { ...request, text: '(softly) Hello.', voice: 'elevenlabs:' + voice.voice_id }, {
    modelResolver: async () => 'eleven_v3', readSecret: async p => { provider = p; return 'eleven-test'; },
    fetchImpl: async (url, options) => {
      if (options.method !== 'POST') return json({ voices: [voice] });
      posted = { url, options, data: JSON.parse(options.body) }; return json(aligned());
    },
  });
  assert.equal(provider, 'elevenlabs'); assert.equal(posted.data.text, 'Hello.'); assert.equal(posted.data.model_id, 'eleven_v3');
  assert.equal(posted.options.headers['xi-api-key'], 'eleven-test');
  assert.equal(new URL(posted.url).searchParams.get('output_format'), 'pcm_24000');
  assert.equal(result.rate, 24000); assert.equal(result.transcript, 'Hello.'); assert.equal(Buffer.from(result.pcm, 'base64').length, 48000);
  await assert.rejects(generateElevenSpeech('test', request, { model: 'eleven_v3', fetchImpl: async () => { throw Error('must not be called'); } }), /Choose an ElevenLabs voice/);
});

test('Eleven speech rejects missing timing, malformed audio and provider bodies without exposing keys', async () => {
  for (const response of [{ ...aligned(), alignment: null }, { ...aligned(), audio_base64: 'AA==' }, { ...aligned(), audio_base64: 'not base64!' }, { ...aligned(), alignment: { ...aligned().alignment, character_end_times_seconds: [999] } }]) {
    await assert.rejects(generateElevenSpeech('private', { ...request, voice: 'elevenlabs:' + voice.voice_id }, { model: 'eleven_v4', verifyVoice: false, fetchImpl: async () => json(response) }));
  }
  await assert.rejects(generateElevenSpeech('private', { ...request, voice: 'elevenlabs:' + voice.voice_id }, { model: 'eleven_v4', verifyVoice: false, fetchImpl: async () => ({ ok: false, status: 401, json: async () => ({ detail: 'private provider data' }) }) }), e => !e.message.includes('private'));
});

test('speech readiness checks the actual model with a short non-private utterance', async () => {
  const posts = [];
  const result = await checkSpeechModel('eleven_v4', { key: 'test', fetchImpl: async (_url, opts) => {
    if (opts.method !== 'POST') return json({ voices: [voice] });
    posts.push(JSON.parse(opts.body)); return json(aligned());
  } });
  assert.equal(result.available, true); assert.deepEqual(posts, [{ text: 'Hello.', model_id: 'eleven_v4' }]);
});

test('English Flash v2 reaches the timed PCM adapter with native voices and action attribution', async () => {
  let body, metadata;
  const result = await generateSpeech(undefined, { ...request, voice: `elevenlabs:${voice.voice_id}` }, {
    modelResolver: async () => 'eleven_flash_v2', readSecret: async () => 'synthetic-key',
    fetchImpl: async (url, init) => {
      if (url.includes('/v2/voices')) return json({ voices: [voice] });
      assert.match(url, /\/with-timestamps\?output_format=pcm_24000$/);
      body = JSON.parse(init.body); metadata = init.costMetadata;
      return json(aligned());
    },
  });
  assert.equal(body.model_id, 'eleven_flash_v2'); assert.equal(result.transcript, 'Hello.');
  assert.deepEqual(metadata, { action: 'recording_speech' });
});

test('Scribe preserves speaker turns and finite recording timestamps', async () => {
  const words = [{ type: 'word', text: 'Hello,', start: -0.1, end: .3, speaker_id: 'speaker_1' }, { type: 'word', text: 'Arda.', start: .3, end: .6, speaker_id: 'speaker_1' }, { type: 'word', text: 'Hi.', start: .7, end: 2, speaker_id: 'speaker_2' }, { type: 'audio_event', text: '[laughter]', start: .7, end: 1 }, { type: 'word', text: 'bad', start: NaN, end: 1 }];
  assert.deepEqual(elevenTranscriptSegments({ words }, 1), [{ text: 'Hello, Arda.', speaker: 'speaker_1', start: 0, end: .6 }, { text: 'Hi.', speaker: 'speaker_2', start: .7, end: 1 }]);
  let sent;
  await transcribeAudio('test', Buffer.alloc(100), 1, { model: 'scribe_v3', fetchImpl: async (url, opts) => { sent = { url, opts }; return json({ words }); } });
  assert.equal(sent.url, 'https://api.elevenlabs.io/v1/speech-to-text');
  assert.equal(sent.opts.body.get('model_id'), 'scribe_v3'); assert.equal(sent.opts.body.get('diarize'), 'true');
  assert.equal(sent.opts.body.get('no_verbatim'), 'false'); assert.equal(sent.opts.body.get('tag_audio_events'), 'false');
});

test('transcription checks allow empty synthetic silence but normal transcription does not', async () => {
  let file;
  const result = await checkTranscriptionModel('scribe_v2', { key: 'test', fetchImpl: async (_url, opts) => { file = opts.body.get('file'); return json({ words: [] }); } });
  assert.equal(result.available, true); assert.equal(file.type, 'audio/wav');
  const bytes = Buffer.from(await file.arrayBuffer()); assert.equal(bytes.toString('ascii', 0, 4), 'RIFF'); assert.equal(bytes.length, 48044);
  await assert.rejects(transcribeAudio('test', Buffer.alloc(100), 1, { model: 'scribe_v2', fetchImpl: async () => json({ words: [] }) }), /No speech/);
  await assert.rejects(checkTranscriptionModel('unsupported', { key: 'test', fetchImpl: async () => { throw Error('must not be called'); } }), /not supported/);
});

test('conversation ASR checks use plain JSON without enabling incompatible editor transcript shapes', async () => {
  for (const model of ['gpt-4o-mini-transcribe', 'gpt-4o-transcribe', 'gpt-transcribe']) {
    await checkTranscriptionModel(model, { key: 'test', fetchImpl: async (_url, opts) => {
      assert.equal(opts.body.get('model'), model); assert.equal(opts.body.get('response_format'), 'json'); return json({ text: '' });
    } });
    await assert.rejects(transcribeAudio('test', Buffer.alloc(100), 1, { model, fetchImpl: async () => { throw Error('must not be called'); } }), /not supported/);
  }
});

const brief = { title: 'Teaching song', duration: 180, lyrics: 'First line.\nSecond line.\nThird line.', style: 'Acoustic', delivery: 'Solo singer', audience: 'Adults', level: 'A1', focus: '' };
test('Eleven music plans preserve every lyric once and respect version-specific duration limits', () => {
  for (const model of ['music_v1', 'music_v2', 'music_v2_5']) {
    const plan = elevenMusicPlan(brief, model), parts = plan.sections ?? plan.chunks;
    assert.equal(parts.reduce((sum, part) => sum + part.duration_ms, 0), 180000);
    assert.ok(parts.every(part => part.duration_ms >= 3000 && part.duration_ms <= 120000));
    const lyrics = plan.sections ? parts.flatMap(part => part.lines).join('\n') : parts.map(part => part.text).join('\n');
    assert.equal(lyrics, brief.lyrics);
  }
  const long = elevenMusicPlan({ ...brief, duration: 30, lyrics: Array.from({ length: 80 }, () => 'word').join(' ') }, 'music_v1');
  assert.ok(long.sections.every(s => s.lines.every(line => line.length <= 200)));
  assert.equal(long.sections.flatMap(s => s.lines).join(' '), Array.from({ length: 80 }, () => 'word').join(' '));
  assert.throws(() => elevenMusicPlan({ ...brief, lyrics: 'x'.repeat(201) }, 'music_v1'), /line breaks/);
});

test('saved music routing reaches ElevenLabs with approved lyrics and intact binary output', async () => {
  let action, requestBody, secretProvider;
  const result = await generateSong('unused-google', brief, async (url, opts) => {
    assert.equal(new URL(url).pathname, '/v1/music'); assert.equal(opts.headers['xi-api-key'], 'eleven-test');
    requestBody = JSON.parse(opts.body); return new Response(Buffer.alloc(1000, 1), { headers: { 'content-type': 'audio/mpeg', 'song-id': 'test-song' } });
  }, { modelResolver: async name => { action = name; return 'music_v2_5'; }, readSecret: async p => { secretProvider = p; return 'eleven-test'; } });
  assert.equal(action, 'song_music_full'); assert.equal(secretProvider, 'elevenlabs'); assert.equal(requestBody.model_id, 'music_v2_5');
  assert.equal(requestBody.store_for_inpainting, false); assert.equal(result.bytes.length, 1000); assert.equal(result.mime, 'audio/mpeg'); assert.equal(result.providerLyrics, '');
});

test('music readiness is an explicit small actual generation and unsupported Lyria durations are rejected', async () => {
  let body;
  await checkMusicModel('music_v2', { key: 'test', fetchImpl: async (_url, opts) => { body = JSON.parse(opts.body); return new Response(Buffer.alloc(1000), { headers: { 'content-type': 'audio/mpeg' } }); } });
  assert.equal(body.composition_plan.chunks[0].duration_ms, 3000); assert.equal(body.composition_plan.chunks[0].text, 'Hello.');
  await assert.rejects(generateSong('test', { ...brief, duration: 180 }, async () => { throw Error('must not be called'); }, { modelResolver: async () => 'lyria-3-clip-preview' }), /does not support/);
});
