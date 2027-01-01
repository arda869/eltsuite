// Models that their company closes: when our server stops picking them, what super admins hear, and who writes sound down.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MODEL_CLOSINGS, isClosing } from '../../functions/ai/model-closings.js';
import { AI_ACTIONS, ALL_MODELS, actionsNow, closingSoon, defaultModelAt, mediaModelFor } from '../../functions/ai/models.js';
import { listeners, transcribeWithAny } from '../../functions/speech/transcribe.js';
import { providerSecretConsumers } from '../../scripts/verify-ai-routing-release.mjs';
import { build } from 'esbuild';

// The notice itself, without the pages around it: nothing it says about models needs them.
const alone = { name: 'alone', setup(b) {
  b.onResolve({ filter: /^\.\.?\// }, (a) => (a.importer ? { path: a.path, namespace: 'stub' } : null));
  b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export const LIMITS = [], libName = () => "", orgLimit = () => null, orgUsed = () => 0, localDay = () => "", spaceOf = () => 0, hasTeacher = () => true, GB = 1, daysSince = () => 0, millis = () => 0, plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;' }));
} };
const built = await build({ entryPoints: ['src/pages/admin/attention.ts'], bundle: true, format: 'esm', write: false, logLevel: 'error', plugins: [alone] });
const { superAttention } = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'));

const on = (day, time = '00:00:00') => Date.parse(`${day}T${time}Z`), LAST = on('2027-02-18', '23:59:59'), STOP = on('2027-02-19');
const OLD = ['gpt-4o-transcribe-diarize', 'gpt-4o-transcribe', 'gpt-4o-mini-transcribe'];

test('every date is a real day, with its source, for a model we have', () => {
  for (const [model, entry] of Object.entries(MODEL_CLOSINGS)) {
    assert.ok(ALL_MODELS[model], model); assert.match(entry.source, /^https:\/\/(developers\.openai\.com|elevenlabs\.io|ai\.google\.dev|docs\.cloud\.google\.com)\//);
    assert.equal(!!entry.closes, !entry.promisedUntil); assert.match(entry.closes ?? entry.promisedUntil, /^20\d\d-\d\d-\d\d$/); assert.ok(Number.isFinite(on(entry.closes ?? entry.promisedUntil)));
  }
  for (const model of OLD) { assert.equal(isClosing(model, LAST), false); assert.equal(isClosing(model, STOP), true); }
  assert.equal(isClosing('deepseek-v4.1-flash-1017-maas', on('2028-01-01')), false, 'a promise that ran out isn’t a closing day');
});
test('until the week before, a saved choice stands; from then on no job with another model runs on a closing one', () => {
  for (const model of ['gpt-4o-transcribe', 'gpt-4o-mini-transcribe']) {
    assert.equal(mediaModelFor('speaking_transcription', undefined, { speaking_transcription: model }, LAST), model);
    assert.equal(mediaModelFor('speaking_transcription', undefined, { speaking_transcription: model }, STOP), 'gpt-transcribe');
  }
  assert.equal(mediaModelFor('speaking_transcription', undefined, {}, LAST), 'gpt-4o-mini-transcribe');
  assert.equal(mediaModelFor('voice_note_transcription', undefined, { voice_note_transcription: 'gpt-4o-transcribe-diarize' }, STOP), 'scribe_v2');
  assert.equal(mediaModelFor('song_music_full', undefined, { song_music_full: 'music_v1' }, on('2027-01-23')), 'music_v1');
  assert.equal(mediaModelFor('song_music_full', undefined, { song_music_full: 'music_v1' }, on('2027-01-24')), 'lyria-3.5');
  assert.throws(() => mediaModelFor('speaking_transcription', undefined, { speaking_transcription: 'scribe_v3' }, STOP), /invalid/);
  const jobs = actionsNow({ speaking_transcription: 'gpt-4o-transcribe', song_music_clip: 'music_v2' }, STOP);
  assert.equal(jobs.length, AI_ACTIONS.length);
  for (const job of jobs) assert.ok(!job.models.some((m) => isClosing(m, STOP)), job.id);
  assert.deepEqual(jobs.filter((j) => j.setAside).map((j) => [j.id, j.setAside, j.defaultModel]), [['speaking_transcription', 'gpt-4o-transcribe', 'gpt-transcribe']]);
});
test('super admins hear a month before, which job it is and what happens by itself', () => {
  const notices = (routes, now) => closingSoon(routes, now).map((m) => [m.model, m.jobs.map((j) => [j.id, j.saved, j.next])]);
  assert.deepEqual(notices({}, on('2027-01-26')), []);
  assert.deepEqual(notices({}, on('2027-01-28')).find(([m]) => m === 'gpt-4o-mini-transcribe'), ['gpt-4o-mini-transcribe', [['speaking_transcription', false, 'GPT Transcribe']]]);
  assert.deepEqual(notices({ speaking_transcription: 'gpt-4o-transcribe' }, on('2027-03-10')).find(([m]) => m === 'gpt-4o-transcribe'), ['gpt-4o-transcribe', [['speaking_transcription', true, 'GPT Transcribe']]], 'a saved choice is named until it is changed');
  assert.deepEqual(notices({ song_music_full: 'music_v1', research: 'deepseek-v4.1-flash-1017-maas' }, on('2027-01-02')), [['deepseek-v4.1-flash-1017-maas', [['research', true, 'GPT 6.1 Sol']]], ['music_v1', [['song_music_full', true, 'Lyria 3.5']]]]);
  assert.equal(defaultModelAt(AI_ACTIONS.find((a) => a.id === 'speaking_transcription'), STOP), 'gpt-transcribe');
});
test('the notice says it in plain words', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: on('2027-01-28') });
  const said = (routes) => superAttention([], {}, [], [], [], [], null, null, closingSoon(routes, Date.now()).filter((m) => m.jobs.some((j) => j.id === 'speaking_transcription'))).find((i) => i.k === 'aiclosing');
  let item = said({ speaking_transcription: 'gpt-4o-transcribe' });
  assert.equal(item.n, 29); assert.equal(item.title, 'days until an AI model closes'); assert.equal(item.go.tab, 'ai-routing');
  assert.equal(item.text, 'GPT 4o Transcribe closes on 26 February. You chose it for “Learner conversation transcripts”. Choose another model there. From 19 February we use GPT Transcribe instead.');
  t.mock.timers.setTime(on('2027-02-20')); assert.match(said({ speaking_transcription: 'gpt-4o-transcribe' }).text, /We now use GPT Transcribe instead\.$/);
  t.mock.timers.setTime(on('2027-03-02')); item = said({ speaking_transcription: 'gpt-4o-transcribe' }); assert.equal(item.n, 0); assert.equal(item.title, 'An AI model has closed'); assert.match(item.text, /closed on 26 February/);
  assert.equal(said({}), undefined);
});
test('one Scribe stands in for the other, and OpenAI’s until it closes', async () => {
  assert.deepEqual(listeners('scribe_v2', LAST), ['scribe_v2', 'scribe_v3', 'gpt-4o-transcribe-diarize']);
  assert.deepEqual(listeners('scribe_v3', STOP), ['scribe_v3', 'scribe_v2']);
  const words = { words: [{ type: 'word', text: 'Hi', start: 0, end: 0.3, speaker_id: 'a' }] };
  const run = async (answers, { now = STOP, key = async () => 'k', within = 60_000, slow = 0 } = {}) => {
    const asked = []; let clock = now;
    const fetchImpl = async (url, o) => { asked.push(o.body.get('model_id') ?? o.body.get('model')); clock += slow; const body = answers.shift(); return body ? { ok: true, json: async () => body } : { ok: false }; };
    const said = await transcribeWithAny(Buffer.alloc(100), 2, { chosen: 'scribe_v2', readSecret: key, openaiSecretProvider: async () => 'k', timeout: 40_000, within, now: () => clock, fetchImpl }).catch(() => null);
    return [asked, said?.segments.map((s) => s.text) ?? null];
  };
  assert.deepEqual(await run([null, words]), [['scribe_v2', 'scribe_v3'], ['Hi']]);
  assert.deepEqual(await run([null, null]), [['scribe_v2', 'scribe_v3'], null], 'OpenAI’s is never asked in its last week');
  assert.deepEqual(await run([{ words: [] }]), [['scribe_v2'], []], 'silence is an answer');
  const none = async () => { throw Error('no key'); };
  assert.deepEqual(await run([{ segments: [{ text: 'Hi', start: 0, end: 1 }] }], { now: LAST, key: none }), [['gpt-4o-transcribe-diarize'], ['Hi']]);
  assert.deepEqual(await run([], { key: none }), [[], null]);
  assert.deepEqual(await run([null, words], { slow: 50_000 }), [['scribe_v2'], null], 'no second try without the time for it');
});
test('every function that writes sound down may read the ElevenLabs key', () => {
  const may = providerSecretConsumers().get('ELT_LAB_ELEVENLABS_API_KEY');
  for (const name of ['recordingTranscript', 'voiceNoteWritten', 'voiceNoteWords', 'spokenWords']) assert.ok(may.includes(name), name);
});
test('recordings are written down by Scribe, on every day, and OpenAI’s model only when a super admin chose it and it is open', () => {
  const job = 'recording_transcription', old = 'gpt-4o-transcribe-diarize';
  for (const now of [on('2026-12-30'), LAST, STOP, on('2027-06-01')]) assert.equal(mediaModelFor(job, undefined, {}, now), 'scribe_v2');
  assert.equal(mediaModelFor(job, undefined, { [job]: old }, LAST), old); assert.equal(mediaModelFor(job, undefined, { [job]: old }, STOP), 'scribe_v2');
  // No job is left with a model that closes and nothing to take over.
  for (const action of AI_ACTIONS) assert.equal(isClosing(defaultModelAt(action, on('2028-01-01')), on('2028-01-01')), false, action.id);
});
