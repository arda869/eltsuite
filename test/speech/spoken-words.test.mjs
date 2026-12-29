// The AI voice for words and sentences (functions/speech/spoken-words.js): what is asked for, how a new sound is
// checked, that it is made once, and what stops anybody having too many made. No provider is ever called.
import test from 'node:test';
import assert from 'node:assert/strict';
import { itemKey, pieces, sayItem, sayable } from '../../functions/speech/say-text.js';
import { heardRight } from '../../functions/speech/heard-right.js';
import { CHAIN, DAILY, forgetDown, levelled, soundId, soundsRight, spokenWordsService, toMp3 } from '../../functions/speech/spoken-words.js';
import { googleSpeechBody } from '../../functions/speech/google.js';
import { speechInstructions } from '../../functions/speech/contract.js';
import { listen } from '../../functions/speech/spoken-words-call.js';
import { saysOf } from '../../functions/minigames/play.js';
import { MEDIA_ACTIONS } from '../../functions/ai/models.js';
import { AI_FEATURES } from '../../functions/ai/feature-usage.js';

const RATE = 24000;
const tone = (seconds, loud = 9000) => { const b = Buffer.alloc(Math.round(seconds * RATE) * 2); for (let i = 0; i < b.length / 2; i++) b.writeInt16LE(Math.round(Math.sin(i / 12) * loud), i * 2); return b; };
/** Enough of Firestore for the service: documents, a transaction at a time, and getAll. */
function fakeDb() {
  const docs = new Map([['aiAgreements/teacher', { answer: 'yes' }]]), snap = (path) => ({ exists: docs.has(path), get: (k) => docs.get(path)?.[k], data: () => docs.get(path) });
  let line = Promise.resolve();
  const doc = (path) => ({ path, get: async () => snap(path), set: async (v) => void docs.set(path, structuredClone(v)), delete: async () => void docs.delete(path) });
  return { docs, doc, getAll: async (...refs) => refs.map((r) => snap(r.path)), runTransaction: (f) => (line = line.catch(() => {}).then(() => f({ get: async (r) => snap(r.path), set: (r, v) => docs.set(r.path, structuredClone(v)) }))) };
}
/** Voices that say what they are told, and a listener that hears it. Each can be told to do otherwise. */
function voices(over = {}) {
  const asked = [], heard = [];
  let last = '';
  return { asked, heard, model: async () => 'gemini-3.8-flash-tts', elevenVoices: async () => [{ id: 'elevenlabs:british000001', nativeAccent: 'british' }], sleep: async () => {}, pack: async (pcm) => Buffer.from('mp3:' + pcm.length),
    speak: async (model, request) => { asked.push({ model, ...request }); last = request.text; return { pcm: tone(Math.max(0.5, request.text.length / 14)).toString('base64'), rate: RATE }; },
    hear: async (bytes) => { heard.push(bytes); return last; }, ...over };
}
const teacher = { uid: 'teacher', role: 'teacher' }, learner = { uid: 'learner', role: 'learner' };
const make = (db, who, items, v) => spokenWordsService(db, who, { action: 'make', items: items.map((x) => (typeof x === 'string' ? { text: x } : x)) }, v);
test.beforeEach(forgetDown);

test('only words are read out: no gaps, marks, labels or pronunciations', () => {
  for (const [from, to] of [['read /red/', 'read'], ['colour (n)', 'colour'], ['apologise (to sb) (for sth)', 'apologise to somebody for something'], ['(to) apologise', 'to apologise'], ['mouse (computer)', 'mouse'], ['big/large', 'big, large'], ['I ___ to school.', 'I … to school.'], ['<b>Hi</b> 😀 there', 'Hi there'], ['*went*', 'went'], ['use [juːs]', 'use'], ['???', ''], ['', ''], ['__', '']]) assert.equal(sayable(from), to, from);
  assert.equal(sayable('\uee17'), 'Got it', 'our own emoji by its words');
  assert.equal(sayable(undefined), '');
  assert.match(sayable('The plan (see the note below) works well for all of us.'), /see the note below/, 'brackets in a sentence are part of it');
});
test('a word with two pronunciations is said the way its place means', () => {
  const way = (x) => sayItem(x).way;
  assert.equal(way({ text: 'read' }), 0); assert.equal(way({ text: 'read', ipa: '/red/' }), 1); assert.equal(way({ text: 'Read', ipa: 'riːd' }), 0);
  assert.equal(way({ text: 'record', pos: 'verb' }), 1); assert.equal(way({ text: 'record', pos: 'noun' }), 0); assert.equal(way({ text: 'record', ipa: "/rɪ'kɔːrd/" }), 1);
  assert.equal(way({ text: 'record', stress: 0 }), 0); assert.equal(way({ text: 'record', stress: 1 }), 1);
  for (const [w, pos] of [['live', 'adjective'], ['use', 'noun'], ['close', 'adjective'], ['wind', 'verb'], ['tear', 'verb'], ['minute', 'adjective'], ['present', 'verb'], ['object', 'verb'], ['lead', 'noun'], ['a', 'noun']]) assert.equal(way({ text: w, pos }), 1, `${w}, ${pos}`);
  assert.equal(sayItem({ text: 'live', sentence: 'We saw live music.' }).sentence, 'We saw live music.');
  assert.equal(sayItem({ text: 'library', sentence: 'The library is open.' }).sentence, undefined, 'a sentence is only kept where it matters');
  const key = (x) => itemKey(sayItem(x));
  assert.notEqual(key({ text: 'read', ipa: 'red' }), key({ text: 'read' }));
  assert.equal(key({ text: 'record', ipa: '/ˈrekɔːd/' }), key({ text: 'Record', pos: 'n' }), 'the same sound, asked for in two ways, is one');
  assert.equal(key({ text: 'library.' }), key({ text: ' library ' }));
  for (const x of [{ text: 'read', ipa: '/red/' }, { text: 'live', sentence: 'We saw live music.' }, { text: 'ship', against: ['sheep', 'chip'] }, { text: 'A word, here.' }]) assert.deepEqual(sayItem(sayItem(x)), sayItem(x), 'what the app sends is read the same by the server');
  assert.notEqual(key({ text: 'Polish' }), key({ text: 'polish' }));
  assert.match(speechInstructions({ accent: 'British', exact: { like: 'the past form', ipa: 'red' } }), /the past form: \/red\//);
  const body = googleSpeechBody('gemini-3.8-flash-tts', { text: 'ship', voice: 'google:Kore', accent: 'British', direction: '', exact: { against: ['sheep'] } });
  assert.equal(body.contents[0].parts[0].text, 'ship', 'only the word is in the words to say');
  assert.match(body.contents[0].parts[0].speechMetadata.style, /tell it apart from “sheep”/);
});
test('a longer text is cut where a reader would breathe', () => {
  const text = 'Mr. Brown lives here. He has two dogs, a cat, and a very old car that he never drives. It is red.';
  const cut = pieces(text, 60, 40);
  assert.equal(cut.join(' '), text); assert.equal(cut[0], 'Mr. Brown lives here.');
  assert.ok(pieces('word '.repeat(400)).every((p) => p.length <= 300));
  assert.deepEqual(pieces(''), []);
});
test('what was heard is compared as a listener writes it', () => {
  const yes = (text, heard, x = {}) => assert.ok(heardRight({ text, ...x }, heard), `${text} | ${heard}`), no = (text, heard, x = {}) => assert.ok(!heardRight({ text, ...x }, heard), `${text} | ${heard}`);
  yes('ship', 'Ship.'); no('ship', 'Sheep.'); no('ship', 'Sheep.', { against: ['sheep'] }); yes('two', '2'); yes('sea', 'See'); yes('I can’t swim.', 'I cannot swim'); yes('It’s 7:30.', 'It is seven thirty.');
  yes('in 1984', 'in nineteen eighty-four'); yes('£5', 'Five pounds.'); yes('205', 'two hundred and five'); yes('colour', 'Color.'); yes('ice cream', 'Icecream'); yes('21st', 'twenty-first');
  no('He lives here.', 'He lived here.'); no('I went to the park', 'I went to a park'); yes('read', 'Red.', { way: 1 }); no('read', 'Reed.', { way: 1 }); no('read', 'Red.', { way: 0 }); no('bed', 'bad'); no('hello', ''); no('thirteen', '30'); no('Is it a cat?', 'It is a cat.');
});

test('a sound is made once, and then everybody has it', async () => {
  const db = fakeDb(), v = voices();
  const look = (who, items) => spokenWordsService(db, who, { action: 'look', items }, v);
  assert.deepEqual((await look(learner, [{ text: 'library' }])).sounds, [{}]);
  assert.equal(v.asked.length, 0, 'looking never makes one');
  const first = (await make(db, teacher, ['library'], v)).sounds[0];
  assert.ok(first.sound); assert.equal(v.asked.length, 1); assert.equal(v.heard.length, 1, 'and it is listened to before it is kept');
  assert.deepEqual((await look(learner, [{ text: 'library.' }])).sounds, [first]);
  assert.deepEqual((await make(db, learner, ['library'], v)).sounds, [first]);
  assert.equal(v.asked.length, 1, 'nobody asks a voice for it again');
  const kept = [...db.docs].filter(([p]) => p.startsWith('spokenWords/'));
  assert.equal(kept.length, 1); assert.match(kept[0][0], /^spokenWords\/[0-9a-f]{64}$/); assert.deepEqual(Object.keys(kept[0][1]).sort(), ['at', 'data']);
  assert.ok(!JSON.stringify([...db.docs]).includes('library'), 'no words can be read in any record');
  assert.deepEqual(db.docs.get('spokenWordUse/teacher').made, 1); assert.equal(db.docs.has('spokenWordUse/learner'), false, 'what is already made is free');
  assert.equal([...db.docs.keys()].filter((p) => p.startsWith('spokenWordWork/')).length, 0);
});
test('a teacher who hasn’t agreed to use AI hears what is made already, and nothing of theirs is sent', async () => {
  const db = fakeDb(), v = voices();
  await make(db, teacher, ['ship'], v); db.docs.delete('aiAgreements/teacher');
  const { sounds } = await make(db, teacher, ['ship', 'sheep'], v);
  assert.ok(sounds[0].sound); assert.deepEqual(sounds[1], { why: 'ask' }); assert.equal(v.asked.length, 1);
  // A learner hears their teacher's words without being asked. Words of their own are different.
  assert.ok((await make(db, learner, ['chip'], v)).sounds[0].sound);
  assert.deepEqual((await spokenWordsService(db, learner, { action: 'make', own: true, items: [{ text: 'my own story' }] }, v)).sounds, [{ why: 'ask' }]);
  assert.equal(v.asked.length, 2);
});
test('ten people who press together make one sound', async () => {
  const db = fakeDb(), v = voices(), said = v.speak;
  v.speak = async (...a) => { await new Promise((r) => setTimeout(r, 30)); return said(...a); };
  v.sleep = () => new Promise((r) => setTimeout(r, 10));
  const all = await Promise.all(Array.from({ length: 10 }, (_, i) => make(db, { uid: `l${i}`, role: 'learner' }, ['station'], v)));
  assert.ok(all.every((x) => x.sounds[0].sound)); assert.equal(v.asked.length, 1);
});
test('a wrong take is made again with another voice, and never kept if that is wrong too', async () => {
  const db = fakeDb(), v = voices(), heard = ['sheep', 'ship'];
  v.hear = async () => heard.shift();
  assert.ok((await make(db, teacher, [{ text: 'ship', against: ['sheep'] }], v)).sounds[0].sound);
  assert.equal(v.asked.length, 2); assert.notEqual(v.asked[0].voice, v.asked[1].voice);
  const bad = voices({ hear: async () => 'something else' });
  assert.deepEqual((await make(db, teacher, ['whole'], bad)).sounds, [{ why: 'wrong' }]);
  assert.equal(bad.asked.length, 2, 'two tries, not more');
  assert.equal(db.docs.has(`spokenWords/${soundId(sayItem({ text: 'whole' }))}`), false);
  assert.deepEqual((await make(db, learner, ['whole'], bad)).sounds, [{ why: 'wrong' }]);
  assert.equal(bad.asked.length, 2, 'and it rests before anybody pays for more tries');
});
test('silence, a cut-off word and a long hole are not a recording', () => {
  const item = sayItem({ text: 'library' });
  assert.ok(soundsRight(tone(0.7), item)); assert.ok(!soundsRight(tone(0.7, 0), item)); assert.ok(!soundsRight(tone(0.05), item)); assert.ok(!soundsRight(tone(9), item));
  assert.ok(!soundsRight(Buffer.concat([tone(0.4), Buffer.alloc(RATE * 2 * 1.2), tone(0.4)]), item));
  const loud = (b) => { let m = 0; for (let i = 0; i < b.length; i += 2) m = Math.max(m, Math.abs(b.readInt16LE(i))); return m; };
  assert.ok(Math.abs(loud(levelled(tone(0.6, 1500))) - loud(levelled(tone(0.6, 12000)))) < 300, 'two voices are equally loud');
});
test('when one provider can’t answer, another that is set up does', async () => {
  const refuse = (...no) => async function (model, request) { this.asked.push({ model, ...request }); if (no.some((n) => model.startsWith(n))) throw Object.assign(Error('no'), { reason: 'access' }); return { pcm: tone(0.7).toString('base64'), rate: RATE }; };
  for (const [no, by] of [[['gemini'], 'eleven_multilingual_v2'], [['gemini', 'eleven'], 'gpt-audio-1.5']]) {
    forgetDown();
    const db = fakeDb(), v = voices({ hear: async () => 'library' }); v.speak = refuse(...no).bind(v);
    assert.ok((await make(db, teacher, ['library'], v)).sounds[0].sound); assert.equal(v.asked.at(-1).model, by);
    const before = v.asked.length; await make(db, teacher, ['library', 'libraries'].slice(1), Object.assign(v, { hear: async () => 'libraries' }));
    assert.equal(v.asked.length, before + 1, 'one that has no key isn’t asked for every word');
  }
  forgetDown();
  const v = voices({ hear: async () => 'read' }); v.speak = refuse('gemini').bind(v);
  await make(fakeDb(), teacher, [{ text: 'read', ipa: '/red/' }], v);
  assert.ok(!v.asked.some((a) => a.model.startsWith('eleven')), 'a voice that can’t be told which “read” isn’t asked for it');
  forgetDown();
  const none = voices(), db = fakeDb(); none.speak = refuse('g', 'e').bind(none);
  assert.deepEqual((await make(db, teacher, ['library'], none)).sounds, [{ why: 'unavailable' }]);
  assert.equal(db.docs.get('spokenWordUse/teacher').made, 0, 'nothing was made, so nothing is counted');
  assert.equal([...db.docs.keys()].filter((p) => p.startsWith('spokenWordWork/')).length, 0, 'and it can be tried again at once');
});
test('nobody can listen: the sound isn’t kept, and the word isn’t marked as bad', async () => {
  const db = fakeDb(), v = voices({ hear: async () => { throw Object.assign(Error('x'), { why: 'unavailable' }); } });
  assert.deepEqual((await make(db, teacher, ['library'], v)).sounds, [{ why: 'unavailable' }]);
  assert.ok((await make(db, teacher, ['library'], voices())).sounds[0].sound);
});
test('new sounds are limited for each person, and what is made is not', async () => {
  const db = fakeDb(), v = voices(), day = new Date().toISOString().slice(0, 10);
  await make(db, teacher, ['library'], v);
  db.docs.set('spokenWordUse/learner', { day, made: DAILY.learner.made, letters: DAILY.learner.letters });
  const full = await make(db, learner, ['station', 'library'], v);
  assert.equal(full.limit, true); assert.deepEqual(full.sounds[0], { why: 'limit' }); assert.ok(full.sounds[1].sound);
  assert.deepEqual((await make(db, learner, [{ text: 'A long paragraph.', passing: true }], v)).sounds, [{ why: 'limit' }]);
  db.docs.set('spokenWordUse/learner', { day: '2000-01-01', made: 9999, letters: 9999 });
  assert.ok((await make(db, learner, ['station'], v)).sounds[0].sound, 'a new day');
  await assert.rejects(make(db, teacher, ['a', 'b', 'c', 'd', 'e'], v), { code: 'invalid-argument' });
  await assert.rejects(spokenWordsService(db, teacher, { action: 'list', items: [{ text: 'a' }] }, v), { code: 'invalid-argument' });
  assert.deepEqual((await make(db, teacher, ['x '.repeat(400), '***'], v)).sounds, [{ why: 'wrong' }, { why: 'wrong' }], 'too long, or nothing to say');
});
test('a paragraph that is read aloud is not kept anywhere', async () => {
  const db = fakeDb(), v = voices();
  assert.ok((await make(db, teacher, [{ text: 'Dear Sam, here is the plan for Monday.', passing: true }], v)).sounds[0].sound);
  assert.deepEqual([...db.docs.keys()], ['aiAgreements/teacher', 'spokenWordUse/teacher']); assert.equal(v.heard.length, 0);
});
test('a player with a game’s link has that game’s words and no others', async () => {
  const db = fakeDb(), v = voices(), game = { game: 'safari', items: [{ w: 'ship', c: 'sheep, chip' }, { w: 'live', c: 'leave' }] };
  assert.deepEqual(saysOf(game), [{ text: 'ship', against: ['sheep', 'chip'] }, { text: 'live', against: ['leave'] }]);
  assert.deepEqual(saysOf({ game: 'train', items: [{ w: 'She often gets up late. / Often she gets up late.', c: '' }] }), [{ text: 'She often gets up late.' }]);
  assert.equal(saysOf({ game: 'drums', items: [{ w: 'record', c: 're-CORD' }] })[0].stress, 1);
  assert.deepEqual(saysOf({ game: 'bridge', items: [{ w: 'a', c: 'b' }] }), []);
  const who = { uid: 'owner', role: 'teacher', may: new Set(saysOf(game).map((x) => itemKey(sayItem(x)))) };
  assert.ok((await make(db, who, [{ text: 'ship', against: ['sheep', 'chip'] }], v)).sounds[0].sound);
  assert.deepEqual((await make(db, who, ['anything', { text: 'ship', against: ['sheep', 'chip'], accent: 'en-US' }, { text: 'ship', passing: true }], v)).sounds, [{ why: 'wrong' }, { why: 'wrong' }, { why: 'wrong' }]);
  assert.equal(v.asked.length, 1);
  await make(db, teacher, ['private'], v);
  assert.deepEqual((await spokenWordsService(db, who, { action: 'look', items: [{ text: 'private' }] }, v)).sounds, [{}]);
});
test('the other listener is asked when the chosen one can’t answer', async () => {
  const asked = [];
  const fetchImpl = async (url, o) => { asked.push([new URL(url).hostname, Object.fromEntries([...o.body].filter(([k]) => k !== 'file'))]); return url.includes('openai') ? { ok: false } : { ok: true, json: async () => ({ words: [{ type: 'word', text: 'library', start: 0.5, end: 1 }] }) }; };
  assert.equal(await listen(Buffer.alloc(100), 1.5, { model: async () => 'gpt-4o-transcribe-diarize', readSecret: async () => 'stand-in', openaiSecretProvider: async () => 'stand-in', fetchImpl }), 'library');
  assert.deepEqual(asked.map((a) => a[0]), ['api.openai.com', 'api.elevenlabs.io']);
  assert.equal(asked[0][1].language, 'en'); assert.equal(asked[0][1].chunking_strategy, undefined); assert.equal(asked[1][1].language_code, 'en');
  await assert.rejects(listen(Buffer.alloc(100), 1.5, { model: async () => 'scribe_v2', readSecret: async () => { throw Error('none'); }, openaiSecretProvider: async () => { throw Error('none'); }, fetchImpl }), { why: 'unavailable' });
});
test('the voice is a job of its own, and it isn’t one that talks with people', () => {
  const job = MEDIA_ACTIONS.find((a) => a.id === 'spoken_words');
  assert.match(job.defaultModel, /tts/); assert.ok(CHAIN.every((m) => job.models.includes(m))); assert.equal(CHAIN[0], job.defaultModel);
  assert.ok(!AI_FEATURES.some((f) => f.id === 'spokenWords'), 'it has no place among what a teacher’s AI credits pay for');
});
test('sounds are packed as plain MP3 frames, so pieces can follow one another', async () => {
  const mp3 = await toMp3(levelled(tone(1)));
  assert.equal(mp3[0], 0xff); assert.equal(mp3[1] & 0xe0, 0xe0); assert.ok(mp3.length > 3000 && mp3.length < 12000, `${mp3.length}`);
  assert.ok(!mp3.includes('Xing') && !mp3.includes('Info') && !mp3.includes('TAG'));
});
