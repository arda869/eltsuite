// The words of a voice note: when each one is said, whichever service wrote them down, and what is asked of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fromSegments, fromWords, mp3Seconds, wordAt } from '../../functions/messaging/voice-words.js';
import { transcribeAudio } from '../../functions/speech/transcribe.js';
import { saidIn, voiceLine } from '../../functions/messaging/preview.js';
import { MEDIA_ACTIONS } from '../../functions/ai/models.js';

const answer = (body) => { const asked = []; return { asked, fetchImpl: async (url, o) => { asked.push({ url, o }); return { ok: true, json: async () => body }; } }; };

test('each word keeps the time the service gave it, in order and inside the note', () => {
  const said = fromWords([{ type: 'word', text: 'there.', start: 0.9, end: 1.4 }, { type: 'spacing', text: ' ', start: 0.4, end: 0.5 }, { type: 'word', text: 'Hello', start: 0.1, end: 0.4 }, { type: 'word', text: 'late', start: 9, end: 10 }], 1.2);
  assert.deepEqual(said, { w: ['Hello', 'there.'], t: [10, 40, 90, 120] });
});
test('with only sentences, the words share the time by their length', () => {
  const { w, t } = fromSegments([{ text: 'I am extraordinarily happy', start: 1, end: 3 }], 10);
  assert.deepEqual(w, ['I', 'am', 'extraordinarily', 'happy']);
  assert.equal(t[0], 100); assert.equal(t.at(-1), 300);
  for (let i = 2; i < t.length; i += 2) assert.ok(Math.abs(t[i] - t[i - 1]) <= 1, 'one word follows the other');
  assert.ok(t[5] - t[4] > (t[1] - t[0]) * 4, 'a long word is lit for longer');
});
test('the lit word is the one being said', () => {
  const t = [10, 40, 50, 90, 300, 350];
  assert.deepEqual([0, 0.1, 0.3, 0.45, 0.5, 0.89, 2, 3.1, 60].map((s) => wordAt(t, s)), [-1, 0, 0, 0, 1, 1, -1, 2, -1]);
  assert.equal(wordAt([], 1), -1);
});
test('the length is read from the sound, not from what the page says', () => {
  const mp3 = new Uint8Array(4000 * 12); mp3.set([0xff, 0xf3, 0x40, 0xc0]); // MPEG-2 layer 3, 32 kbps
  assert.equal(Math.round(mp3Seconds(mp3)), 12);
  assert.equal(mp3Seconds(new Uint8Array(5000)), 0);
});
test('a voice note is asked for in English with a time for each word, and other recordings as before', async () => {
  const body = { words: [{ type: 'word', text: 'Hi', start: 0, end: 0.3, speaker_id: 'a' }] };
  let s = answer(body);
  const said = await transcribeAudio('k', Buffer.from('x'), 2, { model: 'scribe_v2', language: 'en', costMetadata: { action: 'voice_note_transcription' }, fetchImpl: s.fetchImpl });
  assert.equal(said.words.length, 1);
  assert.equal(s.asked[0].o.body.get('language_code'), 'en'); assert.equal(s.asked[0].o.body.get('timestamps_granularity'), 'word');
  assert.deepEqual(s.asked[0].o.costMetadata, { action: 'voice_note_transcription' });
  s = answer(body);
  const old = await transcribeAudio('k', Buffer.from('x'), 2, { model: 'scribe_v2', fetchImpl: s.fetchImpl });
  assert.equal('words' in old, false); assert.equal(s.asked[0].o.body.get('language_code'), null); assert.equal(s.asked[0].o.body.get('diarize'), 'true');
});
test('the job starts on a service that times each word', () => assert.match(MEDIA_ACTIONS.find((a) => a.id === 'voice_note_transcription').defaultModel, /^scribe_/));
test('lists and notifications say how long it is, never what is said', () => {
  assert.equal(voiceLine(24.4), 'Voice note · 0:24'); assert.equal(voiceLine(0.7), 'Voice note · 0:01'); assert.equal(voiceLine(299.6), 'Voice note · 5:00');
  assert.equal(saidIn({ text: '', voice: { secs: 65 } }), 'Voice note · 1:05');
});
