// Error alerts: what is kept never has anybody's words in it, one mistake is one record, and the email knows when to go.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { cleanWords, faultOf, isFault, keyOf, linesOf, nextRecord, placeAt, PLACES, titleOf, worthMail } from '../functions/errors/clean.js';
import { mayTell } from '../functions/errors/index.js';
import { faultEmail, mailFaults, changeFault } from '../functions/errors/keep.js';
import { watched } from '../functions/errors/schedule.js';

test('anything a person could have written is taken out, and what helps us stays', () => {
  for (const [said, kept] of [
    ["Cannot read properties of undefined (reading 'title')", "Cannot read properties of undefined (reading 'title')"],
    ['Unexpected token \'M\', "Maria went home" is not valid JSON', 'Unexpected token …, … is not valid JSON'],
    ['Invalid content for node paragraph: <"My father\'s name is \\"Ken\\"">', 'Invalid content for node paragraph: …'],
    ['No user record for ana.lee@school.example today', 'No user record for … today'],
    ['No document to update: projects/lesson-lit/databases/(default)/documents/users/Ab12Cd34Ef56', 'No document to update: …'],
    ['Minified React error #310; visit https://reactjs.org/docs/error-decoder.html?invariant=310 for the full message', 'Minified React error #310; visit … for the full message'],
    ['We couldn’t share the lesson with Maria Lopez', 'We couldn’t share the lesson with …'],
    ['Position 27 out of range', 'Position 27 out of range'],
    ['Call +44 7700 900123 now', 'Call … now'],
    ['Слово not found', '… not found'],
  ]) assert.equal(cleanWords(said), kept);
  assert.equal(cleanWords(undefined), '');
  assert.ok(cleanWords('a '.repeat(3000)).length <= 160);
});
test('no connection, a page that was left and a sound that was refused are not errors', () => {
  for (const m of ['Failed to fetch', 'Load failed', 'NetworkError when attempting to fetch resource.', 'ResizeObserver loop completed with undelivered notifications.', 'Script error.', 'The play() request was interrupted']) assert.equal(isFault('Error', m), false, m);
  assert.equal(isFault('AbortError', 'signal is aborted without reason'), false);
  assert.equal(isFault('NotAllowedError', 'Permission denied'), false);
  assert.equal(isFault('TypeError', "Cannot read properties of null (reading 'x')"), true);
  assert.equal(isFault('FirebaseError', 'Missing or insufficient permissions.', 'permission-denied'), true);
});
test('only our own code is named, without the part that changes with each version', () => {
  const stack = 'TypeError: x\n at a (https://eltsuite.com/assets/LessonEditor-B1x_9aZq.js:12:3456)\n at b (chrome-extension://abc/content.js:1:2)\n at https://eltsuite.com/assets/index-Aa11bb22.js:1:99';
  assert.deepEqual(linesOf(stack), ['LessonEditor.js:12:3456', 'index.js:1:99']);
  assert.deepEqual(linesOf('at x (chrome-extension://abc/content.js:1:2)'), []);
});
test('a page is known by its place only, never by its address', () => {
  assert.equal(placeAt('/class/abc123/lesson/x'), 'class'); assert.equal(placeAt('/'), 'home'); assert.equal(placeAt('/constructor'), 'other'); assert.equal(placeAt('/server'), 'other');
  assert.ok(Object.values(PLACES).every((p) => /^\p{Lu}/u.test(p)));
});
const sent = { kind: 'code', name: 'TypeError', words: 'x is not a function', lines: ['LessonEditor.js:1:2'], place: 'class', who: 'teacher', browser: 'Chrome 142 on Windows', build: 1000 };
test('our server checks again what a browser sends', () => {
  const f = faultOf({ ...sent, words: 'x is "Maria"', lines: ['a.js:1:2', 'https://bad.example/x', 5], place: '__proto__', who: 'boss', browser: '<b>Maria</b>', build: 'x', extra: 'Maria' });
  assert.deepEqual(f, { kind: 'code', name: 'TypeError', words: 'x is …', lines: ['a.js:1:2'], place: 'other', who: 'visitor', browser: '', build: 0 });
  for (const bad of [null, 'x', {}, { ...sent, kind: 'job' }, { ...sent, kind: 'toString' }, { ...sent, words: '', name: '' }]) assert.equal(faultOf(bad), null);
});
test('the same mistake is one record, from any page, browser and version', () => {
  const a = faultOf(sent), b = faultOf({ ...sent, lines: ['LessonEditor.js:9:77'], place: 'lesson-file', browser: 'Safari 26 on Mac', build: 2000, who: 'learner' });
  assert.equal(keyOf(a), keyOf(b));
  assert.notEqual(keyOf(a), keyOf(faultOf({ ...sent, words: 'y is not a function' })));
  const r = nextRecord(nextRecord(null, a, 10, true), b, 20, true);
  assert.deepEqual([r.count, r.people, r.first, r.last, r.build, r.places, r.who, r.lines], [2, 2, 10, 20, 2000, ['lesson-file', 'class'], ['learner', 'teacher'], ['LessonEditor.js:9:77']]);
  assert.equal(titleOf(r), 'Something stopped working: A lesson in My Files and Classes');
});
test('a fixed error stays fixed for people on an old version, and comes back on a newer one', () => {
  const f = faultOf(sent), fixed = { ...nextRecord(null, f, 10, true), state: 'fixed', fixedAt: 50, fixedBuild: 1000, mailedCount: 1 };
  assert.equal(nextRecord(fixed, f, 100, false).state, 'fixed');
  const back = nextRecord(fixed, { ...f, build: 1001 }, 100, false);
  assert.deepEqual([back.state, back.back, back.mailedCount], ['open', true, 0]);
  assert.equal(nextRecord({ ...fixed, state: 'quiet' }, { ...f, build: 5000 }, 100, false).state, 'quiet');
  const job = { ...fixed, kind: 'job', build: 0 };
  assert.equal(nextRecord(job, { ...f, kind: 'job', build: 0 }, 60, false).state, 'fixed');
  assert.equal(nextRecord(job, { ...f, kind: 'job', build: 0 }, 50 + 3600e3 + 1, false).state, 'open');
});
test('an email goes for a page that can’t open at once, for the rest from two people or three times, then at ten times as many', () => {
  const r = { ...nextRecord(null, faultOf(sent), 1, true) };
  assert.equal(worthMail(r), false); assert.equal(worthMail({ ...r, people: 2 }), true); assert.equal(worthMail({ ...r, count: 3 }), true); assert.equal(worthMail({ ...r, kind: 'screen' }), true);
  assert.equal(worthMail({ ...r, count: 29, mailedCount: 3 }), false); assert.equal(worthMail({ ...r, count: 30, mailedCount: 3 }), true);
  assert.equal(worthMail({ ...r, count: 99, state: 'quiet' }), false);
  const m = faultEmail([{ ...r, kind: 'screen', count: 1, people: 1, back: true }]);
  // The email says all the record says, so nobody has to open the page to know what broke.
  const facts = Object.fromEntries(m.errors[0].facts);
  assert.equal(m.errors[0].title, 'A page didn’t open: Classes'); assert.equal(m.subject, 'Something broke on ELT Suite: A page didn’t open: Classes');
  assert.equal(facts.Happened, '1 time, to 1 person'); assert.equal(facts.Before, 'It was marked as fixed, and it’s back.');
  assert.ok(facts.Error.includes(r.words)); assert.equal(facts.Code, r.lines.join('\n')); assert.ok(facts.Browsers && facts.Who && facts.First && facts.Last && facts.Version);
  for (const v of [r.words, r.lines[0]]) assert.ok(m.said[0].includes(v), 'the plain text says it too');
});
test('the emails are an hour apart, and each error is told once', async () => {
  const saved = {}, docs = [{ ...nextRecord(null, faultOf({ ...sent, kind: 'screen' }), 1, true) }].map((data) => ({ data: () => data, get: (k) => data[k], ref: { update: async (u) => Object.assign(data, u) } }));
  const db = { doc: () => ({ get: async () => ({ get: (k) => saved[k] }), set: async (v) => Object.assign(saved, v) }), collection: () => ({ where: () => ({ orderBy: () => ({ limit: () => ({ get: async () => ({ docs }) }) }) }) }) };
  const mails = [], send = async (to) => void mails.push(to), t = 1e12;
  assert.equal(await mailFaults(db, ['a@test.example'], send, t), 1);
  assert.equal(await mailFaults(db, ['a@test.example'], send, t + 2 * 3600e3), 0);
  docs[0].data().count = 10;
  assert.equal(await mailFaults(db, ['a@test.example'], send, t + 60e3), 0);
  assert.equal(await mailFaults(db, ['a@test.example'], send, t + 3600e3), 1);
  assert.equal(mails.length, 2);
});
test('a page that breaks over and over is heard forty times an hour', () => {
  const list = new Map();
  assert.equal(Array.from({ length: 60 }, () => mayTell('ana', 1000, list)).filter(Boolean).length, 40);
  assert.equal(mayTell('ben', 1000, list), true); assert.equal(mayTell('ana', 1000 + 3600e3 + 1, list), true);
});
test('an answer needs a real record and a real choice', async () => {
  for (const d of [null, { id: '../x', state: 'fixed' }, { id: 'a'.repeat(32), state: 'gone' }]) assert.equal(await changeFault({}, d), false);
});
test('a job of our server that fails is kept, and still fails', async () => {
  const kept = [];
  await assert.rejects(watched('Email: invitations', async () => { throw Error('no'); }, async (n, e) => void kept.push([n, e.message]))(), /no/);
  assert.deepEqual(kept, [['Email: invitations', 'no']]);
  assert.equal(await watched('x', async () => 5, async () => assert.fail())(), 5);
});
test('every job our server does by itself is watched', () => {
  const files = readdirSync('functions', { recursive: true }).filter((f) => f.endsWith('.js') && !f.includes('node_modules') && f !== 'errors/schedule.js');
  assert.deepEqual(files.filter((f) => /firebase-functions\/v2\/scheduler/.test(readFileSync(`functions/${f}`, 'utf8'))), []);
});
