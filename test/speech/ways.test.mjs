// The three ways people speak in a listening: the script, what each voice service is told, the turns and the names.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { WAYS, delivery, messyWords, plainWords, ROOM_LEVEL, roomSound, scriptRules, turnGaps, voiceSettings, wayTitle, wordsFor } from '../../functions/speech/ways.js';
import { mixTurns, putTogether, tracksOf, turnStarts } from '../../functions/speech/way-mix.js';
import { listeningAgain, listeningFacts, takeId } from '../../functions/ai/listening-again.js';
import { speechInstructions, validateSpeech } from '../../functions/speech/contract.js';
import { dialogueInstructions } from '../../functions/speech/dialogue.js';
import { googleSpeechBody } from '../../functions/speech/google.js';
import { generateOpenAISpeech } from '../../functions/speech/openai-tts.js';
import { generateElevenSpeech } from '../../functions/speech/elevenlabs.js';
import { generateSpeech } from '../../functions/speech/provider.js';
import { generateLessonSpeechTake, savePrepared, saveTakes } from '../../functions/ai/media-worker.js';
import { preparedScript } from '../../functions/ai/prepared-script.js';
import { taskCreationGuidance } from '../../functions/ai/creation-guidance.js';
import { validateBrief } from '../../functions/ai/contract.js';

const LINES = ['I was going to call you yesterday.', 'The train leaves at half past nine.', 'We can meet at the station, but Leo has the tickets.', 'London is lovely because it never sleeps.', 'It’s cold, so take a coat.', 'Really?', 'Yes, of course.', 'You need to be there by six, OK?'];
const spoken = (text) => text.toLowerCase().match(/[\p{L}\p{N}’']+/gu);

test('only Fast and messy allows hesitations in the script, and keeps tested words clear', () => {
  assert.match(taskCreationGuidance, /Do not script every line or add fillers for effect/);
  for (const way of ['careful', 'natural']) assert.match(scriptRules(way), /(?:No|not add) hesitations, restarts or interruptions/);
  assert.match(scriptRules('messy'), /the rules against fillers do not apply/); assert.match(scriptRules('messy'), /In this script only/);
  assert.match(scriptRules('messy'), /everything that a question tests once, clearly/); assert.match(scriptRules('messy'), /Never cut a word in half/);
  for (const way of WAYS) { assert.match(scriptRules(way), /level as asked/); assert(scriptRules(way).length < (way === 'messy' ? 1500 : 750), 'the rule stays short'); }
  assert.equal(scriptRules(undefined), '');
});
test('the dialogue draft follows the way, and a draft with none is as before', () => {
  assert.match(dialogueInstructions(undefined), /Include a few plausible hesitations/);
  for (const way of WAYS) { assert(dialogueInstructions(way).includes(scriptRules(way))); assert.doesNotMatch(dialogueInstructions(way), /Include a few plausible/); }
});
test('hesitations go in without changing a word, and going back takes them all out', () => {
  let added = 0;
  LINES.forEach((line, n) => { for (let k = 0; k < 4; k++) {
    const messy = messyWords(line, n + k);
    if (messy !== line) added++;
    assert.equal(plainWords(messy), line);
    const words = spoken(messy); for (const w of spoken(line)) assert(words.includes(w));
  } });
  assert(added >= 10, `hesitations are added (${added})`);
  assert.match(messyWords(LINES[0], 0), /^I was— I was going/); assert.match(messyWords(LINES[1], 2), /^Um, the train/); assert.match(messyWords(LINES[2], 1), /but, er, Leo/);
  assert.equal(messyWords('London is lovely today.', 2).includes('london'), false, 'a name keeps its capital');
  assert.equal(messyWords('Yes, of course.', 2), 'Yes, of course.', 'a short answer stays');
});
test('hesitations somebody wrote come out too, and words that only look like them stay', () => {
  assert.equal(plainWords('Um, I was— I was going to, er, call you.'), 'I was going to, call you.');
  assert.equal(plainWords('Erm… the bus is late.'), 'The bus is late.');
  assert.equal(plainWords('The ER is 5 mm away, no… no, thank you.'), 'The ER is 5 mm away, no… no, thank you.');
  assert.equal(plainWords('No, no, that’s mine— that hers?'), 'No, no, that’s mine— that hers?');
  assert.equal(plainWords('Um…'), 'Um…', 'a line is never left empty');
  assert.equal(wordsFor('Um, I agree with you.', 'careful'), 'I agree with you.'); assert.equal(wordsFor('Um, I agree with you.', 'natural'), 'I agree with you.');
  assert.equal(wordsFor('Um, I agree with you.', 'messy'), 'Um, I agree with you.', 'hesitations aren’t added twice');
});

const request = { text: 'We are ready.', voice: 'marin', accent: '', direction: '' };
test('each way has its own delivery, and no way keeps the old one', () => {
  assert.match(delivery('careful'), /slowly and clearly/); assert.match(delivery('natural'), /weak forms/); assert.match(delivery('messy'), /Run words together/); assert.match(delivery('messy'), /short and weak/);
  assert.equal(new Set(WAYS.map(delivery)).size, 3);
  assert.match(speechInstructions(request), /believable conversational rhythm[^.]*announcer voice\. .*Delivery: relaxed, natural conversation\./);
  assert.doesNotMatch(speechInstructions({ ...request, way: 'careful' }), /connected speech|relaxed/);
  assert.match(speechInstructions({ ...request, way: 'messy', direction: 'Whisper.' }), /Delivery: Whisper\./);
  assert.equal(validateSpeech({ ...request, way: 'careful' }).way, 'careful'); assert.equal('way' in validateSpeech(request), false);
  assert.throws(() => validateSpeech({ ...request, way: 'loud' }), /how people speak/);
});
test('every voice service is told the way', async () => {
  for (const way of WAYS) {
    const google = { ...request, voice: 'google:Kore', way };
    assert(googleSpeechBody('gemini-3.8-flash-tts', google).contents[0].parts[0].speechMetadata.style.includes(delivery(way)));
    assert.equal(googleSpeechBody('gemini-3.8-flash-tts', google).contents[0].parts[0].text, 'We are ready.');
    assert(googleSpeechBody('gemini-2.5-pro-tts', google).contents[0].parts[0].text.startsWith(speechInstructions(google)));
    let sent;
    const stop = async (url, o) => { if (o.body) sent = JSON.parse(o.body); throw Error('stop'); };
    await assert.rejects(generateOpenAISpeech(undefined, { ...request, way }, { fetchImpl: stop, openaiSecretProvider: async () => 'k' }));
    assert(sent.messages[0].content.includes(delivery(way)));
    class Socket extends EventEmitter { constructor() { super(); queueMicrotask(() => this.emit('message', '{"type":"session.created"}')); } send(raw) { sent = JSON.parse(raw); queueMicrotask(() => this.emit('close')); } close() {} }
    await assert.rejects(generateSpeech('k', { ...request, way }, { Socket, modelResolver: async () => 'gpt-realtime-2.1-mini' }));
    assert(sent.session.instructions.includes(delivery(way)));
    for (const [model, paced] of [['eleven_multilingual_v2', true], ['eleven_v3', false], ['eleven_v4', false]]) {
      await assert.rejects(generateElevenSpeech('k', { ...request, voice: 'elevenlabs:abcdefghijkl', way }, { model, fetchImpl: stop, verifyVoice: false }));
      assert.equal(sent.text, 'We are ready.'); assert.deepEqual(sent.voice_settings, paced ? voiceSettings(way) ?? undefined : undefined);
    }
  }
  assert(voiceSettings('careful').speed < 1 && voiceSettings('messy').speed > 1);
});
test('a lesson’s listening is read in its way, and the script must still match', async () => {
  const speech = { model: 'gpt-audio-1.5', supportsDirections: true }, pcm = Buffer.alloc(48000).toString('base64');
  let asked;
  const say = (transcript) => async (_, r) => ((asked = r), { pcm, rate: 24000, transcript });
  await generateLessonSpeechTake({ text: 'Um, I agree.' }, speech, 'marin', { way: 'messy', generate: say('Umm, I agree.') }); assert.equal(asked.way, 'messy');
  await assert.rejects(generateLessonSpeechTake({ text: 'Um, I agree.' }, speech, 'marin', { way: 'messy', generate: say('Um, I disagree.') }), /did not match/);
  await assert.rejects(generateLessonSpeechTake({ text: 'I agree.' }, speech, 'marin', { way: 'natural', generate: say('Um, I agree.') }), /did not match/);
  await generateLessonSpeechTake({ text: 'I agree.' }, speech, 'marin', { generate: say('I agree.') }); assert.equal('way' in asked, false);
});

const turns = [['A', 'Where are you going now?'], ['B', 'To the station, I think, but—'], ['A', 'The station is closed today.'], ['B', 'Oh no.'], ['B', 'Is there a bus instead?'], ['A', 'Yes, there is one at ten.'], ['B', 'Then I’ll take that one.'], ['A', 'I can come with you.'], ['B', 'That would be really nice.']].map(([who, text]) => ({ who, text, seconds: 2 }));
test('people talk over each other only in Fast and messy, and never for long', () => {
  assert(turnGaps(turns, 'careful').slice(1).every((g) => g === 0.7)); assert(turnGaps(turns, 'natural').slice(1).every((g) => g === 0.25)); assert(turnGaps(turns).slice(1).every((g) => g === 0.25));
  const gaps = turnGaps(turns, 'messy');
  assert.equal(gaps[0], 0); assert.equal(gaps[2], -0.4, 'cut off'); assert.equal(gaps[3], -0.3, 'a quick reaction'); assert.equal(gaps[4], 0.1, 'nobody talks over themselves');
  assert(gaps.some((g, i) => i > 4 && g < 0), 'and now and then in between'); assert(gaps.every((g) => g >= -0.4));
  for (const g of turnGaps(turns.map((t) => ({ ...t, seconds: 0.5 })), 'messy')) assert(g >= -0.1, 'at most a fifth of a short turn');
});
test('the lesson’s mix: overlapping voices are added, times match, and only messy has a room', () => {
  const lines = [{ speaker: 'A', text: 'I think we should—' }, { speaker: 'B', text: 'Go now, I know.' }], take = Buffer.alloc(96000);
  for (let i = 0; i < 48000; i++) take.writeInt16LE(5000, i * 2);
  const starts = turnStarts([2, 2], lines, 'messy'); assert.deepEqual(starts, [0, 1.6]);
  const pcm = mixTurns([take, take], starts, 'messy'), at = (t) => pcm.readInt16LE(Math.round(t * 24000) * 2);
  assert.equal(pcm.length, Math.round(3.85 * 24000) * 2); assert(Math.abs(at(1.8) - 10000) < 1500); assert(Math.abs(at(3) - 5000) < 1500);
  assert.deepEqual(preparedScript(lines, [2, 2], starts).map((l) => [l.t, l.e]), [[0, 2], [1.6, 3.6]]);
  const calm = turnStarts([2, 2], lines, 'natural'); assert.deepEqual(calm, [0, 2.25]);
  assert.equal(mixTurns([take, take], calm, 'natural').readInt16LE(Math.round(2.1 * 24000) * 2), 0, 'silence between turns');
  const loud = Buffer.alloc(9600); for (let i = 0; i < 4800; i++) loud.writeInt16LE(32000, i * 2);
  assert.equal(mixTurns([loud, loud], [0, 0], 'natural').readInt16LE(200), 32767, 'too loud is held, never wrapped round');
});
test('the room is quiet and repeats without a click', () => {
  const x = roomSound(8000, 4); assert.equal(x.length, 32000);
  const rms = Math.sqrt(x.reduce((n, v) => n + v * v, 0) / x.length); assert(Math.abs(rms - ROOM_LEVEL) < 0.0002);
  let step = 0; for (let i = 1; i < x.length; i++) step = Math.max(step, Math.abs(x[i] - x[i - 1]));
  assert(Math.abs(x[0] - x[x.length - 1]) <= step);
});
test('a new version is named after its way, once', () => {
  assert.equal(wayTitle('At the station', 'careful'), 'At the station (Careful)'); assert.equal(wayTitle('At the station (Careful)', 'messy'), 'At the station (Fast and messy)');
  assert.equal(wayTitle('At the station (Careful)', 'natural', 2), 'At the station, line 2 (Natural)'); assert.equal(wayTitle('At the station (part 1)', 'natural'), 'At the station (part 1) (Natural)'); assert.equal(wayTitle(' ', 'careful'), 'Recording (Careful)');
});
test('a listening not yet in a lesson can be made again, with the same words and takes of its own', async () => {
  const fail = (m) => { throw Error(m); };
  const run = async (data, way) => { let wrote; await listeningAgain({ runTransaction: (f) => f({ get: async () => ({ data: () => data }), update: (_, x) => { wrote = x; } }) }, {}, way, fail); return wrote; };
  const asset = { kind: 'audio', status: 'ready', way: 'messy', round: 1, mediaId: 'm', lines: [{ speaker: 'A', text: 'Um, the train leaves at nine.' }] };
  const calm = await run(asset, 'natural'); assert.deepEqual(calm.lines, [{ speaker: 'A', text: 'The train leaves at nine.' }]); assert.deepEqual([calm.way, calm.round, calm.status, calm.plain], ['natural', 2, 'queued', false]);
  assert.equal((await run(asset, 'messy')).lines[0].text, asset.lines[0].text);
  for (const bad of [{ ...asset, status: 'running' }, { ...asset, existing: true }, { ...asset, kind: 'image' }, { ...asset, way: undefined }]) await assert.rejects(run(bad, 'natural'), /can’t be made again/);
  assert.deepEqual(calm.before, { way: 'messy', plain: false, round: 1, lines: asset.lines }, 'what there was can come back');
  assert.equal(await run({ ...asset, status: 'running', before: calm.before }, 'natural'), undefined, 'a second press does nothing');
  assert.equal((await run({ ...asset, againFailed: { way: 'natural', round: 2 } }, 'natural')).round, 2, 'a go that failed carries on'); assert.equal((await run({ ...asset, againFailed: { way: 'natural', round: 2 } }, 'messy')).round, 3);
  await assert.rejects(run(asset, 'x'), /how people speak/);
  assert.equal(takeId(undefined, 3), '3'); assert.equal(takeId(2, 3), '2_3');
  assert.deepEqual(listeningFacts(asset), { mediaId: 'm', way: 'messy', plain: false, round: 1 }); assert.deepEqual(listeningFacts({ kind: 'image', status: 'ready', mediaId: 'x' }), {});
});
test('a lesson brief keeps the way only when it has one', () => {
  const brief = { objectives: 'Listen for times', context: 'A station', level: 'B1', methodology: 'PPP', duration: 60 };
  assert.equal(validateBrief({ ...brief, listeningWay: 'careful' }).listeningWay, 'careful'); assert.equal('listeningWay' in validateBrief(brief), false); assert.throws(() => validateBrief({ ...brief, listeningWay: 'x' }), /how people speak/);
});
test('a lesson’s tracks are kept: words only where teachers read, and only for the sound they were made for', async () => {
  const docs = {}, db = { collection: (c) => ({ doc: (id) => db.doc(`${c}/${id}`) }), doc: (path) => ({ path, set: async (x) => { docs[path] = x; }, get: async () => ({ exists: false }) }), batch: () => { const all = []; return { set: (r, x) => all.push([r, x]), commit: async () => all.forEach(([r, x]) => { docs[r.path] = x; }) }; } };
  const lines = [{ speaker: 'A', text: 'I think we should—' }, { speaker: 'B', text: 'Go now, I know.' }], takes = [Buffer.alloc(96000), Buffer.alloc(96000)], { starts, pcm } = putTogether(takes, lines, 'messy');
  const meta = { kind: 'audio', title: 'Station', way: 'messy', lines, script: [], v: 7, tracks: tracksOf({ lines, durations: [2, 2], starts, voices: ['marin', 'cedar'], way: 'messy', classId: 'c', mediaId: 'm' }) };
  await saveTakes(db, 'c', takes, meta.tracks); await savePrepared(db, 'c', 'm', pcm, meta);
  assert.equal(docs['classes/c/media/m'].way, 'messy'); assert.equal(docs['classes/c/media/m'].v, 7); assert.equal(docs['classes/c/mediaScripts/m_tracks'].v, 7);
  assert.equal(docs['classes/c/media/m_t1'].kind, 'audio'); assert(docs['classes/c/media/m_t1_p0'].data);
  assert.deepEqual(JSON.parse(docs['classes/c/mediaScripts/m_tracks'].project).sources.map((x) => x.mediaId), ['m_t0', 'm_t1']);
  for (const [path, x] of Object.entries(docs)) if (path.includes('/media/')) assert(!('project' in x) && !('script' in x), 'learners can read this');
  // A listening with no way is saved as it always was.
  await savePrepared(db, 'c', 'old', pcm, { kind: 'audio', title: 'Old', lines, script: [] }); assert.equal('way' in docs['classes/c/media/old'], false); assert.equal('v' in docs['classes/c/media/old'], false);
});
