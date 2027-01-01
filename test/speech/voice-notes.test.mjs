// The words of a voice note: when each one is said, whichever service wrote them down, and what is asked of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { begunAt, eachWord, fromSegments, fromWords, langOf, mp3Seconds, scriptOf, textOf, VOICE_LONGEST, wordAt } from '../../functions/messaging/voice-words.js';
import { transcribeAudio } from '../../functions/speech/transcribe.js';
import { writeWords } from '../../functions/messaging/voice-notes.js';
import { saidIn, voiceLine } from '../../functions/messaging/preview.js';
import { MEDIA_ACTIONS } from '../../functions/ai/models.js';

const answer = (body) => { const asked = []; return { asked, fetchImpl: async (url, o) => { asked.push({ url, o }); return { ok: true, json: async () => body }; } }; };

test('each word keeps the time the service gave it, in order and inside the note', () => {
  const said = fromWords([{ type: 'word', text: 'there.', start: 0.9, end: 1.4 }, { type: 'spacing', text: ' ', start: 0.4, end: 0.5 }, { type: 'word', text: 'Hello', start: 0.1, end: 0.4 }, { type: 'word', text: 'late', start: 9, end: 10 }], 1.2);
  assert.deepEqual(said, { w: ['Hello', 'there.'], t: [10, 40, 90, 120] });
});
test('with only lines, no time is made up for a word: a sentence has one time, and sentences share a line by their length', () => {
  const { w, t } = fromSegments([{ text: 'I am extraordinarily happy. Are you?', start: 1, end: 4.5 }], 10);
  assert.deepEqual(w, ['I', 'am', 'extraordinarily', 'happy.', 'Are', 'you?']);
  for (let i = 0; i < 4; i++) assert.deepEqual([t[i * 2], t[i * 2 + 1]], [t[0], t[1]], 'the words of a sentence have its time');
  assert.equal(t[0], 100); assert.equal(t.at(-1), 450); assert.equal(t[8], t[1], 'one sentence follows the other'); assert.deepEqual(t.slice(8, 10), t.slice(10, 12));
  assert.ok(t[1] - t[0] > (t[9] - t[8]) * 2, 'a long sentence is lit for longer');
});
test('words are always lit one by one: a sentence’s time is divided by the length of its words, and real times stay', () => {
  const { w, t } = fromSegments([{ text: 'I am extraordinarily happy. Are you?', start: 1, end: 4.5 }], 10), each = eachWord(w, t);
  for (let i = 0; i < w.length; i++) { assert.ok(each[i * 2 + 1] > each[i * 2], w[i]); if (i) assert.ok(each[i * 2] >= each[i * 2 - 1], 'in order'); }
  assert.equal(each[0], 100); assert.equal(each.at(-1), 450); assert.equal(each[7], t[1], 'the sentence ends when it did');
  assert.ok(each[5] - each[4] > (each[1] - each[0]) * 3, 'a long word is lit for longer');
  assert.deepEqual(w.map((_, i) => wordAt(each, (each[i * 2] + each[i * 2 + 1]) / 200)), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(eachWord(['Hello', 'there.'], [10, 40, 90, 120]), [10, 40, 90, 120]);
  assert.deepEqual(eachWord([], []), []);
});
test('saved to My Files, the words are a script with a line for each sentence', () => {
  assert.deepEqual(scriptOf(['Hello', 'there.', 'See', 'you'], [10, 40, 90, 120, 200, 220, 230, 260]), [{ t: 0.1, e: 1.2, text: 'Hello there.' }, { t: 2, e: 2.6, text: 'See you' }]);
  assert.deepEqual(scriptOf(['你', '好。'], [0, 10, 10, 20], 'zh'), [{ t: 0, e: 0.2, text: '你好。' }]);
  assert.deepEqual(scriptOf([], []), []);
});
const said = (...list) => list.map((x, i) => (typeof x === 'string' ? { type: 'word', text: x, start: i, end: i + 0.5, logprob: 0 } : { type: 'word', start: i, end: i + 0.5, ...x }));
test('um and er are left out, and nothing a learner says is put right', () => {
  const words = (...list) => fromWords(said(...list), 99, { english: true }).w.join(' ');
  assert.equal(words('Um,', 'we', 'goed', 'to', 'to', 'the', 'uh,', 'cinema', 'erm.'), 'We goed to to the cinema.');
  assert.equal(words('I,', 'er,', 'he', 'don’t', 'knows', 'the', 'ER.'), 'I he don’t knows the ER.');
  assert.equal(fromWords(said('Er', 'kommt', 'um', 'acht.'), 99).w.join(' '), 'Er kommt um acht.', 'in another language they are words');
  assert.deepEqual(fromWords(said('Um', 'yes'), 99, { english: true }), { w: ['Yes'], t: [100, 150] }, 'the words keep their own times');
});
test('words the service wasn’t sure of are remembered by their place', () => {
  assert.deepEqual(fromWords(said('I', 'uh', { text: 'sheep', logprob: -1.2 }, { text: 'here', logprob: -0.1 }), 99, { english: true }).u, [1]);
  assert.equal('u' in fromWords(said('I', 'see'), 99), false);
});
test('a language has its short code, and some are written without spaces', () => {
  assert.deepEqual(['eng', 'en', 'tur', 'yue', '', undefined, 'not a code'].map(langOf), ['en', 'en', 'tr', 'yue', '', '', '']);
  assert.equal(textOf(['你', '好'], 'zh'), '你好'); assert.equal(textOf(['Good', 'day']), 'Good day');
});
// The whole of what the server asks, with a stand-in for the service: one answer for each time it listens.
const listen = async (...answers) => {
  const asked = [];
  const out = await writeWords(Buffer.from('x'), 9, { chosen: 'scribe_v2', readSecret: async () => 'k', fetchImpl: async (url, o) => { asked.push(o.body); const a = answers[asked.length - 1]; if (!a) throw Error('asked too often'); return { ok: true, json: async () => a }; } });
  return { out, asked };
};
const heard = (language_code, language_probability, logprob, ...words) => ({ language_code, language_probability, words: said(...words).map((x) => ({ ...x, logprob })) });
test('a voice note is written in the language it is said in, never forced into English', async () => {
  let r = await listen(heard('eng', 0.99, -0.1, 'Um,', 'hello.'));
  assert.deepEqual(r.out, { w: ['Hello.'], t: [100, 150] });
  assert.equal(r.asked.length, 1); assert.equal(r.asked[0].get('language_code'), null); assert.equal(r.asked[0].get('diarize'), 'false');
  assert.equal(r.asked[0].get('no_verbatim'), 'false', 'the service doesn’t tidy what a learner says'); assert.equal(r.asked[0].get('keyterms'), null, 'no names are sent');
  r = await listen(heard('tur', 0.98, -0.1, 'Merhaba', 'hocam.'));
  assert.equal(r.asked.length, 1); assert.equal(r.out.lang, 'tr'); assert.deepEqual(r.out.w, ['Merhaba', 'hocam.']);
});
test('when it isn’t sure of the language it listens once more for English, and the surer words stay', async () => {
  let r = await listen(heard('cym', 0.4, -1.5, 'Helo', 'ticha'), heard('eng', 1, -0.3, 'Hello', 'teacher'));
  assert.deepEqual(r.out.w, ['Hello', 'teacher']); assert.equal('lang' in r.out, false); assert.equal(r.asked[1].get('language_code'), 'en');
  r = await listen(heard('tur', 0.6, -0.2, 'Merhaba', 'hocam.'), heard('eng', 1, -2, 'Mare', 'hubbub', 'hodge', 'arm'));
  assert.equal(r.out.lang, 'tr'); assert.deepEqual(r.out.w, ['Merhaba', 'hocam.']);
  r = await listen(heard('tur', 0.6, -0.2, 'Merhaba')); assert.deepEqual(r.out.w, ['Merhaba'], 'the second listen failing loses nothing');
});
test('the lit word is the one being said', () => {
  const t = [10, 40, 50, 90, 300, 350];
  assert.deepEqual([0, 0.1, 0.3, 0.45, 0.5, 0.89, 2, 3.1, 60].map((s) => wordAt(t, s)), [-1, 0, 0, 0, 1, 1, -1, 2, -1]);
  assert.equal(wordAt([], 1), -1);
  assert.deepEqual([0, 0.1, 0.45, 0.89, 2, 60].map((s) => begunAt(t, s)), [-1, 0, 0, 1, 1, 2], 'what has been said stays said through a silence');
});
test('the length is read from the sound, not from what the page says', () => {
  const mp3 = new Uint8Array(4000 * 12); mp3.set([0xff, 0xf3, 0x40, 0xc0]); // MPEG-2 layer 3, 32 kbps
  assert.equal(Math.round(mp3Seconds(mp3)), 12);
  assert.equal(mp3Seconds(new Uint8Array(5000)), 0);
});
test('the longest note still fits in the four pieces it may have', () => {
  const kbps = Number(readFileSync(new URL('../../src/lib/audioEncode.ts', import.meta.url), 'utf8').match(/VOICE_NOTE = \{ k: 'voice', kbps: (\d+)/)[1]);
  assert.ok(VOICE_LONGEST * kbps * 125 + 4000 < 4 * 450 * 1024);
});
test('a sound asked for in English has a time for each word, and other recordings are asked for as before', async () => {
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
