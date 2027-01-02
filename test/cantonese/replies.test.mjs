// What people would say back to a phrase: suggested, checked, kept beside the owner's own, and said by a second voice.
// Every service is a stand-in. Nothing real is asked.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkReplies, replyId, withReplies } from '../../functions/cantonese/replies-core.js';
import { suggestReplies } from '../../functions/cantonese/replies.js';
import { hearPhrase } from '../../functions/cantonese/hear.js';
import { speakPhrase } from '../../functions/cantonese/speak.js';
import { otherVoice } from '../../functions/cantonese/voices.js';
import { wavOf } from '../../functions/pronunciation/measure.js';
import { memoryDb } from './memory-db.mjs';
import { say } from './voice.mjs';

const at = id => `cantonese/o/phrases/${id}`, none = { k: -1, text: '', jyutping: '', english: '' };
const phrase = (text, jyutping, english, more) => ({ text, jyutping, english, note: '', typed: text, own: {}, tags: [], state: 'ready', made: 1, ...more });
const reply = (text, jyutping, english, when = '', back = none) => ({ text, jyutping, english, when, back });
const eaten = phrase('你食咗飯未呀？', 'nei5 sik6 zo2 faan6 mei6 aa3', 'Have you eaten yet?'), thanks = phrase('唔該', 'm4 goi1', 'Thank you');
const yes = reply('食咗喇', 'sik6 zo2 laa3', 'Yes, I have'), notYet = reply('未呀，你呢？', 'mei6 aa3 nei5 ne1', 'Not yet, and you?', 'Somebody who would like to eat with you.', { k: -1, text: '我都未', jyutping: 'ngo5 dou1 mei6', english: 'Me neither' });

test('a reply is kept only when its Jyutping is right, and three at most', () => {
  const got = { replies: [yes, reply('食咗啦', 'sik6 zo2 laa9', 'x'), reply('Yes', 'yes1', 'Yes'), notYet, reply('食緊', 'sik6 gan2', 'Eating now')] };
  const { replies, issues } = checkReplies({ id: 'a', ...eaten }, got);
  assert.deepEqual(replies.map(r => r.text), ['食咗喇'], 'only the first three are looked at'); assert.equal(issues.length, 2);
  assert.match(checkReplies({ id: 'a' }, { replies: [reply('食飯', 'sik6 min6', 'eat')] }).issues[0], /飯.*faan6/);
  assert.equal(checkReplies({ id: 'a' }, { replies: [yes, yes] }).replies.length, 1, 'no reply twice');
  assert.deepEqual(checkReplies({ id: 'a' }, { replies: [] }), { replies: [], issues: [] }, 'not every phrase has a reply');
  assert.equal(checkReplies({ id: 'a' }, undefined).replies, null);
});
test('what is said back is a phrase of the owner’s when one fits, a short turn, or nothing', () => {
  const mine = [{ id: 'a' }, { id: 'b' }], back = (b) => checkReplies({ id: 'a' }, { replies: [{ ...yes, back: { ...none, ...b } }] }, mine).replies[0].back;
  assert.deepEqual(back({ k: 1 }), { phrase: 'b' }); assert.equal(back({ k: 0 }), null, 'never the same phrase again'); assert.equal(back({ k: 7 }), null); assert.equal(back({}), null);
  assert.deepEqual(back({ text: '我都未', jyutping: 'ngo5 dou1 mei6', english: 'Me neither' }), { text: '我都未', jyutping: 'ngo5 dou1 mei6', english: 'Me neither' });
  assert.equal(back({ text: '我都未', jyutping: 'ngo5 dou1', english: 'Me neither' }), null, 'one with wrong Jyutping is left out');
});
test('what could be said then belongs to that very reply, and so do the meanings it doesn’t have', () => {
  const short = { k: -1, text: '食咗喇', jyutping: 'sik6 zo2 laa3', english: 'Yes, thanks' }, { replies } = checkReplies({ id: 'a' }, { replies: [{ ...yes, not: ['It costs ten dollars', ' ', 'It’s raining', 'More'], back: short }, { ...notYet, back: none }] });
  assert.equal(replies[0].back.text, '食咗喇'); assert.equal(replies[1].back, null, 'the other ends there'); assert.deepEqual(replies[0].not, ['It costs ten dollars', 'It’s raining']);
});
test('what the owner wrote stays, and what the owner deleted doesn’t come back', () => {
  const own = { id: 'h1', text: '食咗喇', jyutping: 'sik6 zo2 laa3', english: 'Yes, thanks', when: '', by: 'hand', back: null }, { replies } = checkReplies({ id: 'a' }, { replies: [yes, notYet] });
  assert.deepEqual(withReplies({ replies: [own] }, replies).map(r => [r.by, r.english]), [['hand', 'Yes, thanks'], ['ai', 'Not yet, and you?']]);
  assert.deepEqual(withReplies({ replies: [], repliesGone: ['未呀你呢'] }, replies).map(r => r.text), ['食咗喇']);
  assert.deepEqual(withReplies({ replies: [{ ...own, by: 'ai', text: '舊' }] }, replies).map(r => r.text), ['食咗喇', '未呀，你呢？'], 'an older suggestion gives way');
  assert.equal(replyId('食咗喇。', 'sik6 zo2 laa3'), replyId('食咗喇', 'sik6 zo2 laa3'));
});
test('a phrase is asked about once, a wrong reading gets one more go, and its words changing asks again', async () => {
  const db = memoryDb({ [at('a')]: eaten, [at('b')]: thanks, [at('h')]: phrase('再見', 'zoi3 gin3', 'Goodbye', { hidden: true }), [at('w')]: phrase('', '', '') }), asked = [];
  const generateImpl = async o => { asked.push(o); return { value: { answers: o.input.phrases.map(p => ({ n: p.n, replies: p.text === '唔該' ? [] : o.input.corrections ? [yes, notYet] : [yes, { ...notYet, jyutping: 'mei6 aa3 nei5 ne9' }] })) } }; };
  assert.deepEqual(await suggestReplies(db, 'o', { phrases: ['a', 'b', 'h', 'w', 'gone'] }, { generateImpl }), { done: ['a', 'b'], failed: [] });
  assert.equal(asked.length, 2); assert.equal(asked[0].name, 'cantonese_replies'); assert.deepEqual(asked[1].input.phrases.map(p => p.text), ['你食咗飯未呀？']); assert.match(asked[1].input.corrections[0].issues[0], /not Jyutping/);
  assert.ok(!JSON.stringify(asked[0].input).includes('再見'), 'a deleted phrase isn’t sent');
  const a = db.all.get(at('a')); assert.deepEqual(a.replies.map(r => r.text), ['食咗喇', '未呀，你呢？']); assert.ok(a.replies.every(r => r.by === 'ai')); assert.equal(a.changed, undefined, 'the phrase itself wasn’t changed');
  assert.deepEqual(db.all.get(at('b')).replies, []); assert.ok(db.all.get(at('b')).repliesFor, 'and isn’t asked about again');
  assert.deepEqual(await suggestReplies(db, 'o', { phrases: ['a', 'b'] }, { generateImpl }), { done: [], failed: [] }); assert.equal(asked.length, 2);
  await suggestReplies(db, 'o', { phrases: ['b'], again: true }, { generateImpl }); assert.equal(asked.length, 3);
  Object.assign(a, { text: '食咗飯未？', jyutping: 'sik6 zo2 faan6 mei6' }); db.all.set(at('a'), a); await suggestReplies(db, 'o', { phrases: ['a'] }, { generateImpl }); assert.equal(asked.length, 5);
});
test('a service that fails changes nothing, and is asked again the next time', async () => {
  const db = memoryDb({ [at('a')]: eaten });
  await assert.rejects(suggestReplies(db, 'o', { phrases: ['a'] }, { generateImpl: async () => { throw Error('down'); }, log() {} }), { code: 'unavailable' });
  assert.deepEqual(db.all.get(at('a')), eaten);
  // The words changed while AI was answering: what comes back belongs to other words.
  assert.deepEqual(await suggestReplies(db, 'o', { phrases: ['a'] }, { generateImpl: async () => { db.all.get(at('a')).text = '早晨'; return { value: { answers: [{ n: 0, replies: [yes] }] } }; } }), { done: [], failed: ['a'] });
  assert.equal(db.all.get(at('a')).replies, undefined);
  for (const phrases of [[], ['a', 'b', 'c', 'd', 'e', 'f'], ['../x']]) await assert.rejects(suggestReplies(db, 'o', { phrases }), { code: 'invalid-argument' });
});

const V = (id, about) => ({ id, name: id, service: '', about });
test('a reply has another voice: one that takes Jyutping, and another kind of speaker', () => {
  const all = [V('google:yue-HK-A', 'Woman'), V('google:yue-HK-B', 'Woman'), V('google:yue-HK-C', 'Man'), V('elevenlabs:d', 'British voice')];
  assert.equal(otherVoice(all, 'google:yue-HK-A'), 'google:yue-HK-C'); assert.equal(otherVoice(all, 'google:yue-HK-C'), 'google:yue-HK-A');
  assert.equal(otherVoice([all[3], all[1]], 'elevenlabs:x'), 'google:yue-HK-B'); assert.equal(otherVoice([all[0]], 'google:yue-HK-A'), null);
});
const wav = Buffer.from(wavOf(Float32Array.from({ length: 24000 }, (_, i) => Math.sin(i / 20) * 0.4), 24000)).toString('base64'), keys = async () => { throw Object.assign(Error('none'), { details: { credentialStatus: 'missing' } }); };
const google = log => async (url, o = {}) => { log.push(String(url)); const body = /voices\?/.test(url) ? { voices: [{ name: 'yue-HK-Standard-A', ssmlGender: 'FEMALE' }, { name: 'yue-HK-Standard-B', ssmlGender: 'MALE' }] } : { audioContent: wav }; return new Response(JSON.stringify(body), { status: 200 }); };
test('the second voice is chosen once and kept, and a sound is made once', async () => {
  const db = memoryDb({ 'cantonese/o': { voice: 'google:yue-HK-Standard-A' }, [at('a')]: eaten }), log = [], deps = { fetchImpl: google(log), readKey: keys, token: async () => 't' }, other = { text: '食咗喇', jyutping: 'sik6 zo2 laa3' };
  const one = await speakPhrase(db, 'o', { phrase: 'a', other, second: true }, deps); assert.equal(one.voice, 'google:yue-HK-Standard-B'); assert.equal(one.made, true); assert.equal(db.all.get('cantonese/o').voice2, one.voice); assert.equal(db.all.get('cantonese/o').voice, 'google:yue-HK-Standard-A');
  assert.equal((await speakPhrase(db, 'o', { phrase: 'a', other, second: true }, deps)).made, false); assert.equal(log.length, 2);
  // The owner takes that voice for the phrases: replies get another one.
  db.all.get('cantonese/o').voice = one.voice; assert.equal((await speakPhrase(db, 'o', { phrase: 'a', other, second: true }, deps)).voice, 'google:yue-HK-Standard-A');
});
test('what is said back can be listened to, though it is no phrase of its own', async () => {
  const db = memoryDb({ [at('a')]: eaten }), { samples, rate } = say('ngo5 dou1 mei6'), audio = `data:audio/wav;base64,${Buffer.from(wavOf(samples, rate)).toString('base64')}`;
  const deps = { readKey: async n => (n === 'elevenlabs' ? 'made-up' : keys()), fetchImpl: async () => new Response(JSON.stringify({ words: [{ type: 'word', text: '我都未', start: 0, end: 1 }] }), { status: 200, headers: { 'content-type': 'application/json' } }) };
  const r = await hearPhrase(db, 'o', { phrase: 'a', audio, other: { text: '我都未', jyutping: 'ngo5 dou1 mei6' } }, deps);
  assert.deepEqual(r.heard.map(h => [h.syllable, h.state]), [['ngo5', 'clear'], ['dou1', 'clear'], ['mei6', 'clear']]);
  await assert.rejects(hearPhrase(db, 'o', { phrase: 'a', audio, other: { text: '我都未', jyutping: 'ngo5' } }, deps), { code: 'invalid-argument' });
});
