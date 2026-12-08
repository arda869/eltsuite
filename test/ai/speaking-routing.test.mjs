import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareSpeakingSession } from '../../functions/speaking/index.js';
import { LIVE_ROUTING_DOCUMENT } from '../../functions/ai/live-routing.js';

const config = { scenario: 'Ask for train directions.', learnerRole: 'traveller', partnerRole: 'station assistant', level: 'A2', seconds: 120, focus: 'Check the platform.' };
const dbWith = routes => ({ doc(path) { assert.equal(path, LIVE_ROUTING_DOCUMENT); return { get: async () => ({ exists: routes !== null, data: () => ({ routes }) }) }; } });

test('live learner conversation defaults retain their previous session settings and guard', async () => {
  const result = await prepareSpeakingSession(config, { db: dbWith(null) });
  assert.equal(result.model, 'gpt-realtime-2.1-mini'); assert.equal(result.transcriptionModel, 'gpt-4o-mini-transcribe');
  assert.equal(result.ceilingMicroUsd, 2000000); assert.equal(result.session.max_output_tokens, 250);
  assert.equal(result.session.audio.output.voice, 'marin'); assert.equal(result.session.audio.input.turn_detection.type, 'semantic_vad');
  assert.match(result.session.instructions, /Ask for train directions/);
});

test('saved conversation and ASR choices populate the actual server session payload', async () => {
  const result = await prepareSpeakingSession(config, { db: dbWith({ speaking_conversation: 'gpt-realtime-2.1', speaking_transcription: 'gpt-4o-transcribe' }) });
  assert.equal(result.session.model, 'gpt-realtime-2.1');
  assert.equal(result.session.audio.input.transcription.model, 'gpt-4o-transcribe');
  assert.equal(result.session.audio.input.transcription.language, 'en');
  assert.equal(result.ceilingMicroUsd, 20000000);
  const asrOnly = await prepareSpeakingSession(config, { db: dbWith({ speaking_transcription: 'gpt-4o-transcribe' }) });
  assert.equal(asrOnly.model, 'gpt-realtime-2.1-mini'); assert.equal(asrOnly.ceilingMicroUsd, 4000000);
});

test('a file-transcription or unrelated voice model cannot be inserted into a live conversation', async () => {
  for (const routes of [{ speaking_transcription: 'scribe_v3' }, { speaking_conversation: 'eleven_v4' }, { speaking_transcription: 'gpt-4o-transcribe-diarize' }]) await assert.rejects(prepareSpeakingSession(config, { db: dbWith(routes) }), error => error.reason === 'provider');
});
