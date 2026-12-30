import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareSpeakingSession } from '../../functions/speaking/index.js';
import { LIVE_ROUTING_DOCUMENT } from '../../functions/ai/live-routing.js';

const config = { scenario: 'Ask for train directions.', learnerRole: 'traveller', partnerRole: 'station assistant', level: 'A2', seconds: 120, focus: 'Check the platform.' };
const BEFORE = Date.parse('2027-02-18T23:59:59Z'), FROM = Date.parse('2027-02-19T00:00:00Z');
const dbWith = routes => ({ doc(path) { assert.equal(path, LIVE_ROUTING_DOCUMENT); return { get: async () => ({ exists: routes !== null, data: () => ({ routes }) }) }; } });

test('live learner conversation defaults: the model, the guard and the voice of older tasks stay, turns are patient and never cut short', async () => {
  const result = await prepareSpeakingSession(config, { db: dbWith(null), now: BEFORE });
  assert.equal(result.model, 'gpt-realtime-2.1-mini'); assert.equal(result.transcriptionModel, 'gpt-4o-mini-transcribe');
  assert.equal(result.ceilingMicroUsd, 2000000); assert.equal(result.session.max_output_tokens, 700);
  assert.equal(result.session.audio.output.voice, 'marin'); assert.equal(result.session.audio.input.turn_detection.type, 'semantic_vad');
  assert.match(result.session.instructions, /Ask for train directions/);
});

test('saved conversation and ASR choices populate the actual server session payload', async () => {
  const result = await prepareSpeakingSession(config, { db: dbWith({ speaking_conversation: 'gpt-realtime-2.1', speaking_transcription: 'gpt-4o-transcribe' }), now: BEFORE });
  assert.equal(result.session.model, 'gpt-realtime-2.1');
  assert.equal(result.session.audio.input.transcription.model, 'gpt-4o-transcribe');
  assert.equal(result.session.audio.input.transcription.language, 'en');
  assert.equal(result.ceilingMicroUsd, 20000000);
  const asrOnly = await prepareSpeakingSession(config, { db: dbWith({ speaking_transcription: 'gpt-4o-transcribe' }), now: BEFORE });
  assert.equal(asrOnly.model, 'gpt-realtime-2.1-mini'); assert.equal(asrOnly.ceilingMicroUsd, 4000000);
});

test('a file-transcription or unrelated voice model cannot be inserted into a live conversation', async () => {
  for (const routes of [{ speaking_transcription: 'scribe_v3' }, { speaking_conversation: 'eleven_v4' }, { speaking_transcription: 'gpt-4o-transcribe-diarize' }]) await assert.rejects(prepareSpeakingSession(config, { db: dbWith(routes) }), error => error.reason === 'provider');
});

test('the newer transcript model keeps the turns of a conversation, and takes over a week before the older ones close', async () => {
  const chosen = await prepareSpeakingSession(config, { db: dbWith({ speaking_transcription: 'gpt-transcribe' }), now: BEFORE });
  assert.deepEqual(chosen.session.audio.input, { transcription: { model: 'gpt-transcribe', languages: ['en'] }, noise_reduction: { type: 'far_field' }, turn_detection: { type: 'semantic_vad', eagerness: 'low', create_response: true, interrupt_response: true } });
  assert.equal(chosen.ceilingMicroUsd, 4000000);
  for (const routes of [null, { speaking_transcription: 'gpt-4o-mini-transcribe' }, { speaking_transcription: 'gpt-4o-transcribe' }]) {
    const later = await prepareSpeakingSession(config, { db: dbWith(routes), now: FROM });
    assert.equal(later.transcriptionModel, 'gpt-transcribe'); assert.equal(later.session.audio.input.transcription.model, 'gpt-transcribe');
  }
});

test('the voice is the voice of the person drawn, and only the most advanced get a shorter wait', async () => {
  const session = async patch => (await prepareSpeakingSession({ ...config, ...patch }, { db: dbWith(null), now: BEFORE })).session;
  assert.equal((await session({ partner: 'beard' })).audio.output.voice, 'cedar');
  assert.equal((await session({ partner: 'glasses' })).audio.output.voice, 'marin');
  assert.equal((await session({ partner: 'nobody' })).audio.output.voice, 'marin');
  for (const [level, wait] of [['A1', 'low'], ['B2', 'low'], ['', 'low'], ['C1', 'medium']]) assert.equal((await session({ level })).audio.input.turn_detection.eagerness, wait, level);
  for (const partner of ['beard', '']) assert.equal((await session({ partner })).audio.input.turn_detection.interrupt_response, true, 'a learner can always interrupt');
});
