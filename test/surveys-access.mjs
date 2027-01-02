// The Surveys app against the emulator: who can open, answer and see what (firestore.rules and functions/surveys/core.js),
// what is kept with an anonymous answer, links, limits, rounds, and that everything goes when it should.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, collectionGroup, deleteDoc, doc, getDoc, getDocs, onSnapshot, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { textKey } from '../functions/surveys/results.js';
import { MOST_ASKED, clearClassSurveys, clearPersonsAnswers, clearTeacherSurveys, forThemes, keepSuggestion, surveyDeskFor, surveyDoorFor, surveyPolicy, tidySurveyRecords } from '../functions/surveys/core.js';
import { translateSaid } from '../functions/surveys/said-job.js';
import { checkedNow, linedUp, withLines } from '../functions/surveys/translation.js';
import { cleanSurvey } from '../functions/surveys/model.js';
import { LANGUAGES, openLanguages } from '../functions/surveys/languages.js';
import { purgeFileBin } from '../scripts/file-bin-cleanup.mjs';
// The app offers only the languages a native speaker has checked; the rules are tried with them all.
for (const l of LANGUAGES) openLanguages.add(l.code);

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const projectId = process.env.GCLOUD_PROJECT || 'demo-ai-access';
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
await env.clearFirestore();
const deps = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp, deleteApp } = deps('firebase-admin/app'), { getFirestore } = deps('firebase-admin/firestore');
const app = initializeApp({ projectId }, 'surveys'), db = getFirestore(app);
const T = 'sv-teacher', OTHER = 'sv-other', CO = 'sv-co', PAUSED = 'sv-paused', NOW = Date.now(), DAY = 864e5;
const fails = (code, promise, reason) => assert.rejects(promise, e => e?.code === code && (!reason || e.details?.reason === reason), `should be refused as ${code} ${reason ?? ''}`);
const desk = (uid, what, more = {}, id = 'sv', now) => surveyDeskFor({ db, caller: uid && { uid, token: {} }, data: { do: what, id, ...more }, now });
const door = (uid, data, now, ip = '') => surveyDoorFor({ db, uid, data, now, ip });
let turn = 0;
const once = () => `answer-number-${String(++turn).padStart(6, '0')}`;
const look = async (uid, data, now) => door(uid, { do: 'look', ...data }, now);
async function answer(uid, where, answers, more = {}, now) { const l = await look(uid, where, now); return door(uid, { do: 'send', ...where, answers, anonymous: l.about?.anonymous, round: l.about?.round, form: l.form, once: once(), ...more }, now); }
const state = async (id = 'sv') => (await db.doc(`surveys/${id}`).get()).data();
const Q = [{ id: 'a', type: 'yesno', prompt: 'Did you enjoy it?', needed: true }, { id: 'b', type: 'text', prompt: 'Why not?', showIf: { rules: [{ q: 'a', is: 'is', a: 1 }] } }, { id: 'c', type: 'single', prompt: 'Which part?', options: ['Songs', 'Games', 'Reading'], points: [1, 2, 3] }];
const file = (owner, more = {}, anonymous = false) => ({ owner, ownerName: 'T', kind: 'survey', title: 'After the lesson', members: {}, memberIds: [], survey: { intro: 'Hello', anonymous, sections: [{ id: 's1', questions: Q }], score: { on: true, show: false, profiles: [{ id: 'p', from: 1, to: 3, name: 'Private range', text: 'x' }] }, note: 'PRIVATE NOTE' }, ...more });

try {
  for (const [uid, role] of [[T, 'teacher'], [OTHER, 'teacher'], [CO, 'teacher'], [PAUSED, 'teacher']]) await db.doc(`users/${uid}`).set({ role, displayName: uid === T ? 'Pat Maker' : `Name of ${uid}`, email: `${uid}@private.example` });
  await db.doc(`accounts/${PAUSED}`).set({ suspended: true });
  const klass = async (id, n, more = {}) => { await db.doc(`classes/${id}`).set({ name: `Class ${id}`, teacherId: T, status: 'active', themeColor: 'teal', coTeachers: { [CO]: { role: 'co' }, [PAUSED]: { role: 'co' } }, ...more }); for (let i = 0; i < n; i++) { await db.doc(`classes/${id}/members/${id}-l${i}`).set({ learnerId: `x${i}`, name: `Learner ${i}` }); await db.doc(`users/${id}-l${i}`).set({ role: 'learner', classId: id, displayName: `Learner ${i}` }); } };
  await klass('k1', 14); await klass('k2', 8); await klass('small', 4); await klass('theirs', 6, { teacherId: OTHER, coTeachers: {} });
  await db.doc('sharedDocs/sv').set(file(T)); await db.doc('sharedDocs/anon').set(file(T, {}, true));

  // Its maker is told when a survey is opened for the first time, on a page that was open before. Until then there is nothing
  // to tell, and that isn't a refusal: a listener that is refused never hears again.
  const heard = [];
  const stopHearing = onSnapshot(doc(env.authenticatedContext(T, { email: `${T}@example.com` }).firestore(), 'surveys/sv'), s => heard.push(s.exists()), e => heard.push(e.code));
  for (let i = 0; i < 50 && !heard.length; i++) await new Promise(r => setTimeout(r, 100));
  assert.deepEqual(heard, [false], 'not opened yet, and still listening');

  // ---- whose it is
  await fails('unauthenticated', desk(null, 'start'));
  for (const uid of [OTHER, CO, PAUSED, 'k1-l0']) for (const what of ['start', 'stop', 'results', 'table', 'sheet', 'link', 'to']) await fails('permission-denied', desk(uid, what, { on: true, classes: [] }));
  await fails('permission-denied', surveyDeskFor({ db, caller: { uid: T, token: { proxyBy: 'x' } }, data: { do: 'start', id: 'sv' } }));
  await fails('failed-precondition', desk(T, 'results'), 'none');
  assert.deepEqual(await look(T, { id: 'sv' }), { open: false, why: 'gone' }, 'nothing to answer before it is opened');
  await desk(T, 'start');
  for (let i = 0; i < 50 && heard.at(-1) !== true; i++) await new Promise(r => setTimeout(r, 100));
  assert.equal(heard.at(-1), true, 'the page that was open hears that it is open'); stopHearing();
  await fails('permission-denied', desk(T, 'to', { classes: ['theirs'] }));
  await fails('invalid-argument', desk(T, 'to', { people: ['k1-l0'] }));
  await desk(T, 'to', { classes: ['k1', 'small'] });

  // ---- what the rules say, whatever the server does
  const as = uid => env.authenticatedContext(uid, { email: `${uid}@example.com` }).firestore(), nobody = env.unauthenticatedContext().firestore();
  await assertSucceeds(getDoc(doc(as(T), 'surveys/sv')));
  await assertSucceeds(getDocs(query(collection(as(T), 'surveys'), where('owner', '==', T))));
  for (const d of [as(OTHER), as(CO), as(PAUSED), as('k1-l0'), nobody]) { await assertFails(getDoc(doc(d, 'surveys/sv'))); await assertFails(getDocs(collection(d, 'surveys'))); }
  await answer('k1-l0', { id: 'sv' }, { a: 0, c: 1 });
  for (const d of [as(T), as(OTHER), as(CO), as(PAUSED), as('k1-l0'), nobody]) {
    for (const p of ['forms', 'packs', 'given', 'views', 'private', 'themes']) { await assertFails(getDocs(collection(d, `surveys/sv/${p}`))); await assertFails(setDoc(doc(d, `surveys/sv/${p}/x`), { a: 1 })); }
    await assertFails(getDocs(query(collectionGroup(d, 'packs'), where('uids', 'array-contains', T))));
    await assertFails(updateDoc(doc(d, 'surveys/sv'), { anonymous: true })); await assertFails(deleteDoc(doc(d, 'surveys/sv'))); await assertFails(setDoc(doc(d, 'surveys/new'), { owner: T }));
    await assertFails(getDocs(collection(d, 'surveyLimits')));
  }
  // The questions are a file like any other: learners who only answer never read it, and an editor can write them but not see answers.
  for (const d of [as('k1-l0'), as(OTHER), nobody]) await assertFails(getDoc(doc(d, 'sharedDocs/sv')));
  await db.doc('sharedDocs/sv').update({ members: { [OTHER]: { role: 'edit' } }, memberIds: [OTHER] });
  await assertSucceeds(updateDoc(doc(as(OTHER), 'sharedDocs/sv'), { survey: file(T).survey }));
  await assertFails(updateDoc(doc(as(OTHER), 'sharedDocs/sv'), { owner: OTHER }));
  // How it looks: only what we know, from its maker or an editor, and never on a file made with something else.
  for (const [d, ok] of [[as(T), true], [as(OTHER), true], [as('k1-l0'), false]]) await (ok ? assertSucceeds : assertFails)(updateDoc(doc(d, 'sharedDocs/sv'), { survey: { ...file(T).survey, look: 'letter', art: 'boat' } }));
  for (const bad of [{ look: 'neon' }, { look: 3 }, { art: 'https://x.example/p.png' }, { art: null }]) await assertFails(updateDoc(doc(as(T), 'sharedDocs/sv'), { survey: { ...file(T).survey, ...bad } }));
  const made = { ...file(T), createdBy: T }; await assertFails(setDoc(doc(as(T), 'sharedDocs/lk'), { ...made, survey: { ...made.survey, look: 'neon' } })); await assertSucceeds(setDoc(doc(as(T), 'sharedDocs/lk'), { ...made, survey: { ...made.survey, look: 'bold', art: 'tools' } }));
  // Something wrong already in a file, however it got there, is never sent on.
  await db.doc('sharedDocs/lk').update({ 'survey.look': 'neon', 'survey.art': { a: 1 } }); await desk(T, 'start', {}, 'lk'); await desk(T, 'to', { classes: ['k1'] }, 'lk');
  { const l = await look('k1-l0', { id: 'lk' }); assert.equal(l.open, true); assert.ok(!('look' in l.survey) && !('art' in l.survey)); }
  // A look changes at once for people who are asked, before and after answers; the round and its questions are as they were.
  await answer('k1-l0', { id: 'lk' }, { a: 0 }); { const was = await state('lk'), old = (await look('k1-l1', { id: 'lk' })).survey; await assertSucceeds(updateDoc(doc(as(T), 'sharedDocs/lk'), { 'survey.look': 'paper', 'survey.art': 'boat', 'survey.colour': 'plum', 'survey.intro': 'Not yet sent out' }));
    const l = await look('k1-l1', { id: 'lk' }), { look: lk, art, colour, ...rest } = l.survey, { colour: _c, ...before } = old; assert.deepEqual([lk, art, colour, l.about.colour], ['paper', 'boat', 'plum', 'plum']); assert.deepEqual(rest, before, 'nothing but the look'); assert.deepEqual(await state('lk'), was); }
  await db.doc('sharedDocs/lk').delete(); await db.recursiveDelete(db.doc('surveys/lk')); await db.doc('sharedDocs/sv').update({ survey: file(T).survey });
  await fails('permission-denied', desk(OTHER, 'results'));

  // ---- what somebody answering gets
  const seen = await look('k1-l1', { id: 'sv' }), said = JSON.stringify(seen);
  assert.equal(seen.open, true); assert.equal(seen.about.anonymous, false); assert.equal(seen.about.by, 'Pat Maker'); assert.equal(seen.asksName, false);
  assert.ok(!/PRIVATE|Private range|points|score|private\.example|sv-teacher"/.test(said), said);
  for (const uid of ['k2-l0', OTHER, null, 'theirs-l0']) assert.equal((await look(uid, { id: 'sv' })).why, 'gone', String(uid));
  assert.equal((await look(T, { id: 'sv' })).why, 'yours');
  await db.doc('classes/k1').update({ status: 'archived' }); assert.equal((await look('k1-l1', { id: 'sv' })).why, 'gone'); await db.doc('classes/k1').update({ status: 'active' });

  // ---- an answer
  await fails('invalid-argument', answer('k1-l1', { id: 'sv' }, { c: 1 }), 'missing');
  await fails('invalid-argument', answer('k1-l1', { id: 'sv' }, 'x'));
  await fails('failed-precondition', answer('k1-l1', { id: 'sv' }, { a: 0 }, { anonymous: true }), 'changed');
  await fails('failed-precondition', answer('k1-l1', { id: 'sv' }, { a: 0 }, { form: 9 }), 'changed');
  await fails('failed-precondition', door('k2-l0', { do: 'send', id: 'sv', answers: { a: 0 }, anonymous: false, round: 1, form: 1, once: once() }));
  // New words while somebody is answering: what they send still counts. New choices: it doesn’t.
  const early = await look('k1-l13', { id: 'sv' }); await db.doc('sharedDocs/word').set(file(T)); await desk(T, 'start', {}, 'word'); await desk(T, 'to', { classes: ['k1'] }, 'word');
  const again1 = (uid, form) => door(uid, { do: 'send', id: 'word', answers: { a: 0 }, anonymous: false, round: 1, form, once: once() });
  await db.doc('sharedDocs/word').update({ 'survey.intro': 'New words' }); await desk(T, 'start', {}, 'word'); assert.equal((await state('word')).rounds[0].form, 2); await again1('k1-l13', early.form);
  await db.doc('sharedDocs/word2').set(file(T)); await desk(T, 'start', {}, 'word2'); await desk(T, 'to', { classes: ['k1'] }, 'word2'); await db.doc('sharedDocs/word2').update({ 'survey.sections': [{ id: 's1', questions: [{ ...Q[2], options: ['X', 'Y'] }] }] }); await desk(T, 'start', {}, 'word2');
  await fails('failed-precondition', door('k1-l13', { do: 'send', id: 'word2', answers: { a: 0 }, anonymous: false, round: 1, form: 1, once: once() }), 'changed');
  await answer('k1-l1', { id: 'sv' }, { a: 0, b: 'they were never asked this', c: 2, hacked: { x: 1 } });
  let t = await desk(T, 'table'); assert.equal(t.n, 2); assert.deepEqual(t.rows.find(r => r.name === 'Learner 1').answers, { a: 0, c: 2 });
  assert.deepEqual((await look('k1-l1', { id: 'sv' })).mine, { a: 0, c: 2 }, 'their own answers come back to them');
  assert.equal((await answer('k1-l1', { id: 'sv' }, { a: 1, b: 'Too long' })).changed, true);
  t = await desk(T, 'table'); assert.equal(t.n, 2, 'changed, not counted twice'); assert.equal((await state()).rounds[0].count, 2);
  assert.match((await desk(T, 'sheet')).text, /Learner 1,Class k1/);
  // Named: any filter, also of one person.
  assert.equal((await desk(T, 'results', { where: [{ by: 'q:a', keys: ['1'] }] })).view.n, 1);
  assert.equal((await desk(T, 'results', { by: 'from' })).view.groups[0].n, 2);
  await desk(T, 'drop', { answer: t.rows.find(r => r.name === 'Learner 0').id }); assert.equal((await desk(T, 'results')).view.n, 1); assert.equal((await state()).rounds[0].by.k1, 1);

  // ---- with names or anonymous is decided for good by the first answer
  await db.doc('sharedDocs/sv').update({ 'survey.anonymous': true });
  assert.equal((await desk(T, 'start')).anonymous, false); assert.equal((await look('k1-l2', { id: 'sv' })).about.anonymous, false);

  // ---- when it closes
  await desk(T, 'when', { closesAt: NOW + 3600e3 }); assert.equal((await look('k1-l2', { id: 'sv' }, NOW + 7200e3)).why, 'date');
  await fails('failed-precondition', door('k1-l2', { do: 'send', id: 'sv', answers: { a: 0 }, anonymous: false, round: 1, form: (await state()).rounds[0].form, once: once() }, NOW + 7200e3), 'date');
  await desk(T, 'when', { closesAt: null, most: 3 });
  const rush = await Promise.allSettled([2, 3, 4, 5, 6].map(i => answer(`k1-l${i}`, { id: 'sv' }, { a: 0 })));
  assert.equal(rush.filter(x => x.status === 'fulfilled').length, 2, 'five at once, and only the two places left are filled'); assert.equal((await state()).rounds[0].count, 3);
  assert.equal((await look('k1-l7', { id: 'sv' })).why, 'full');
  await fails('invalid-argument', desk(T, 'when', { closesAt: NOW - 1 })); await fails('invalid-argument', desk(T, 'when', { most: 0 }));
  await desk(T, 'stop'); assert.equal((await look('k1-l7', { id: 'sv' })).why, 'closed');

  // ---- a new round, and a question that changed
  await db.doc('sharedDocs/sv').update({ 'survey.sections': [{ id: 's1', questions: [Q[0], { ...Q[2], options: ['Songs', 'Films'] }] }] });
  await desk(T, 'again'); await answer('k1-l0', { id: 'sv' }, { a: 0, c: 1 });
  const [r1, r2] = [await desk(T, 'results', { round: 1 }), await desk(T, 'results', { round: 2 })];
  assert.equal(r1.sigs.a, r2.sigs.a); assert.notEqual(r1.sigs.c, r2.sigs.c); assert.equal(r1.view.n, 3); assert.equal(r2.view.n, 1);
  await fails('failed-precondition', desk(T, 'results', { round: 7 }));

  // The same people in both rounds, by who signed in: Learner 1 answers both, Learner 0 only the second. What is new is counted from the last look.
  await answer('k1-l1', { id: 'sv' }, { a: 0, c: 1 });
  { const both = [{ by: 'rounds', keys: ['1', '2'] }]; for (const round of [1, 2]) { const v = await desk(T, 'results', { round, where: both }); assert.equal(v.view.n, 1, `round ${round}`); } await fails('failed-precondition', desk(T, 'results', { where: [{ by: 'rounds', keys: ['1', '9'] }] }));
    assert.deepEqual((await state()).seen, { n: 0, count: 0 }); await desk(T, 'seen'); assert.deepEqual((await state()).seen, { n: 2, count: 2 }); await fails('permission-denied', desk(OTHER, 'seen')); }

  // ---- anonymous: what is kept
  await desk(T, 'start', {}, 'anon');
  await fails('failed-precondition', desk(T, 'to', { classes: ['small'] }, 'anon'), 'small');
  await fails('failed-precondition', desk(T, 'to', { people: [OTHER, CO] }, 'anon'), 'small');
  await desk(T, 'to', { classes: ['k1', 'k2'] }, 'anon');
  assert.equal((await look('k1-l0', { id: 'anon' })).about.anonymous, true);
  const send = i => answer(`k1-l${i}`, { id: 'anon' }, { a: i % 2, b: `Words ${i}`, c: i % 3 }); // half of them are asked b
  for (let i = 0; i < 4; i++) await send(i);
  assert.equal((await answer('k1-l0', { id: 'anon' }, { a: 1 }, { anonymous: true, round: 1, form: 1 }).catch(e => e)).already, true, 'one answer each'); assert.equal((await db.doc('surveys/anon/private/r1').get()).get('count'), 4);
  assert.equal((await look('k1-l0', { id: 'anon' })).why, 'done');
  const everything = async id => { const out = []; for (const c of await db.doc(`surveys/${id}`).listCollections()) for (const d of (await c.get()).docs) out.push([d.ref.path, d.data()]); return out; };
  const packs = (await everything('anon')).filter(([p]) => p.includes('/packs/')), rows = packs.flatMap(([, d]) => JSON.parse(d.rows));
  assert.equal(rows.length, 4);
  for (const r of rows) { assert.deepEqual(Object.keys(r).sort(), ['a', 'd', 'f']); assert.match(r.d, /^\d{4}-\d\d-\d\d$/); }
  assert.ok(!/k1-l\d|Learner|private\.example/.test(JSON.stringify(await everything('anon'))), 'no name, no account, anywhere under the survey');
  assert.ok(packs.every(([, d]) => !('uids' in d)));
  // ---- anonymous: what shows
  // Nothing its maker reads moves when somebody answers: not the survey, not a count, not when it last changed.
  const quietState = JSON.stringify(await state('anon')), when0 = (await db.doc('surveys/anon').get()).updateTime.valueOf();
  let v = await desk(T, 'results', {}, 'anon'); assert.equal(v.view, null); assert.equal(v.why, 'open'); assert.equal(v.count, 0); assert.ok(!('waiting' in v));
  for (const uid of [T, 'k1-l0', OTHER]) for (const path of ['surveys/anon/private/r1', 'surveys/anon/packs/x']) await assertFails(getDoc(doc(as(uid), path)));
  for (let i = 4; i < 9; i++) { await send(i); v = await desk(T, 'results', {}, 'anon'); assert.equal(v.view, null, 'open, it shows nothing, however many have answered'); assert.equal(v.least, 0, 'and says no number on the day itself'); }
  assert.equal(JSON.stringify(await state('anon')), quietState); assert.equal((await db.doc('surveys/anon').get()).updateTime.valueOf(), when0);
  await fails('invalid-argument', desk(T, 'when', { closesAt: null, most: 40 }, 'anon'), 'anonymous'); await fails('invalid-argument', desk(T, 'results', { where: [{ by: 'rounds', keys: ['1'] }] }, 'anon')); await desk(T, 'seen', {}, 'anon'); assert.deepEqual((await state('anon')).seen, { n: 1, count: 0 }, 'looking says nothing about how many');
  for (const w of ['table', 'drop']) await fails('permission-denied', desk(T, w, { answer: 'a'.repeat(16) }, 'anon'), 'anonymous');
  await fails('invalid-argument', desk(T, 'results', { where: [{ by: 'from', keys: ['k1'] }] }, 'anon'));
  assert.equal((await desk(T, 'results', { by: 'from' }, 'anon')).view, null, 'no comparing while it is open');
  for (const w of ['sheet', 'themes']) assert.doesNotMatch(JSON.stringify(await desk(T, w, { q: 'b' }, 'anon').catch(e => ({ code: e.code }))), /Words \d/);
  await send(9); for (let i = 0; i < 8; i++) await answer(`k2-l${i}`, { id: 'anon' }, { a: 0, c: 0 });
  // The next day a number may be said: five people or more behind it.
  const tomorrow = await surveyDeskFor({ db, caller: { uid: T, token: {} }, data: { id: 'anon', do: 'results' }, now: Date.now() + 864e5 }); assert.equal(tomorrow.view, null); assert.equal(tomorrow.least, 18);
  await desk(T, 'stop', {}, 'anon'); v = await desk(T, 'results', {}, 'anon'); assert.equal(v.view.n, 18, 'closed, every answer is in'); assert.ok(!v.left); assert.equal(v.view.questions.b.answers?.length ?? v.view.questions.b.n, 5, 'the five who wrote something');
  { const r = (await state('anon')).rounds[0]; assert.deepEqual([r.done, r.count, r.by, r.hidden], [true, 18, {}, undefined]); }
  assert.equal((await desk(T, 'results', { by: 'day' }, 'anon')).why, 'small', 'everyone answered on one day, so there is nothing to compare');
  const g = await desk(T, 'results', { by: 'from' }, 'anon'); assert.deepEqual(g.view.groups.map(x => [x.key, x.n]), [['k1', 10], ['k2', 8]]);
  const ways = await desk(T, 'splits', { ways: ['from', 'q:a', 'q:c', 'q:b'] }, 'anon');
  for (const by of ['q:a', 'q:c', 'q:b']) if (!ways.ways.includes(by)) assert.equal((await desk(T, 'results', { by }, 'anon')).why, 'small');
  assert.ok(!ways.ways.includes('q:c'), 'class and part together would make groups under five');
  await fails('failed-precondition', desk(T, 'start', {}, 'anon'), 'final'); await desk(T, 'when', { closesAt: Date.now() + 864e5, most: null }, 'anon'); assert.equal((await look('k1-l12', { id: 'anon' })).why, 'closed', 'a round whose results were seen never opens again');
  const csv = (await desk(T, 'sheet', {}, 'anon')).text; assert.ok(/^Question,Answer/.test(csv) && !/Learner|Class k1|20\d\d-/.test(csv));

  // ---- a link
  await desk(T, 'link', { on: true }); const { link } = await state(), token = link.token; assert.match(token, /^[\w-]{43}$/);
  assert.equal((await look(null, { token })).asksName, true);
  assert.ok(!said.includes(token));
  for (const bad of ['', 'x'.repeat(43), token.slice(1), null, { a: 1 }]) assert.equal((await look(null, { token: bad })).why, 'gone');
  await fails('invalid-argument', answer(null, { token }, { a: 0 }), 'name');
  const again = once(); for (let i = 0; i < 2; i++) await answer(null, { token }, { a: 0 }, { name: ' Mia\u202e ', once: again });
  t = await desk(T, 'table'); assert.equal(t.rows.filter(r => r.name === 'Mia' && r.from === 'link').length, 1, 'sent twice, it counts once');
  // Somebody signed in who comes with the link is nobody in particular too.
  await answer('k2-l0', { token }, { a: 0 }, { name: 'Zed' }); assert.ok(!JSON.stringify(await everything('sv')).includes('k2-l0'));
  await desk(T, 'link', { on: false }); assert.equal((await look(null, { token })).why, 'gone');
  await desk(T, 'link', { on: true }); assert.notEqual((await state()).link.token, token, 'on again, it is a new one'); assert.equal((await look(null, { token })).why, 'gone');
  const t2 = (await state()).link.token;
  await db.doc('surveys/sv').update({ link: { ...(await state()).link, day: new Date(NOW).toISOString().slice(0, 10), dayN: 1000 } });
  await fails('resource-exhausted', answer(null, { token: t2 }, { a: 0 }, { name: 'Late' }, NOW));
  // Answers from a link are never the ones that hide somebody who signed in.
  await db.doc('sharedDocs/mix').set(file(T, {}, true)); await desk(T, 'start', {}, 'mix'); await desk(T, 'to', { classes: ['k1'] }, 'mix'); await desk(T, 'link', { on: true }, 'mix');
  const mix = (await state('mix')).link.token; for (let i = 0; i < 4; i++) await answer(null, { token: mix }, { a: 1 }); await answer('k1-l0', { id: 'mix' }, { a: 0 });
  await desk(T, 'stop', {}, 'mix'); v = await desk(T, 'results', {}, 'mix'); assert.equal(v.view, null, 'four of the maker’s own and one learner’s don’t open the results'); assert.equal(v.why, 'few'); assert.equal(v.count, 0, 'and nothing says how many'); assert.equal((await state('mix')).rounds[0].count, 0);
  // Told “fewer than five”, its maker can't open it and add answers they know until one shows. Asking again starts from nothing.
  await fails('failed-precondition', desk(T, 'start', {}, 'mix'), 'final'); await desk(T, 'again', {}, 'mix'); for (let i = 0; i < 5; i++) await answer(null, { token: mix }, { a: 1 }); await answer('k1-l0', { id: 'mix' }, { a: 0 }); assert.equal((await desk(T, 'results', { round: 1 }, 'mix')).view, null, 'the first round stays closed to everybody'); await desk(T, 'stop', {}, 'mix'); v = await desk(T, 'results', {}, 'mix'); assert.deepEqual(v.view.questions.a.counts, [0, 5], 'the link’s five only'); assert.equal(v.left, 'in'); await fails('failed-precondition', desk(T, 'start', {}, 'mix'), 'final');
  // Nobody was asked by name or in a class: there is nobody to say anything about, here or on the dashboard that is shared.
  await db.doc('sharedDocs/only').set(file(T, {}, true)); await desk(T, 'start', {}, 'only'); await desk(T, 'link', { on: true }, 'only'); const only = (await state('only')).link.token; for (let i = 0; i < 6; i++) await answer(null, { token: only }, { a: 1 });
  await desk(T, 'stop', {}, 'only'); v = await desk(T, 'results', {}, 'only'); assert.deepEqual(v.view.questions.a.counts, [0, 6]); assert.equal(v.left, undefined, 'no line about people asked by name');
  // A round from before, whose results were seen while it was open: one late answer never joins them, five do.
  for (const [id, late, n, left] of [['old1', 1, 5, 'late'], ['old5', 5, 10, undefined]]) {
    await db.doc(`sharedDocs/${id}`).set(file(T, {}, true)); await desk(T, 'start', {}, id); await desk(T, 'to', { classes: ['k1'] }, id); for (let i = 0; i < 5 + late; i++) await answer(`k1-l${i}`, { id }, { a: i < 5 ? 1 : 0 });
    const s = await state(id), packs = (await db.collection(`surveys/${id}/packs`).get()).docs, rows = packs.flatMap(d => JSON.parse(d.get('rows'))), one = rows.find(r => r.a.a === 1), early = rows.filter(r => r.a.a === 1), after = rows.filter(r => r.a.a === 0); assert.ok(one);
    for (const d of packs) await d.ref.delete(); await db.doc(`surveys/${id}/packs/1_in0_0`).set({ round: 1, side: 'in', batch: 0, rows: JSON.stringify(early) }); await db.doc(`surveys/${id}/packs/1_in1_1`).set({ round: 1, side: 'in', batch: 1, rows: JSON.stringify(after) });
    await db.doc(`surveys/${id}/private/r1`).delete(); const { hidden: _hidden, ...r } = s.rounds[0]; await db.doc(`surveys/${id}`).set({ ...s, locked: true, rounds: [{ ...r, count: 5 + late, packs: 2, by: { k1: 5 + late }, batch: { in: 1, link: 0 }, waiting: { in: late, link: 0 } }] });
    assert.equal((await desk(T, 'results', {}, id)).view, null, 'the new rule counts at once'); await desk(T, 'stop', {}, id); v = await desk(T, 'results', {}, id); assert.equal(v.view.n, n); assert.equal(v.left, left); assert.equal((await db.collection(`surveys/${id}/packs`).get()).size, 2, 'nothing saved is deleted');
  }
  // Closed by its date, it settles before anybody looks; asked again, it settles too, without a word about whether anyone answered.
  await db.doc('sharedDocs/dated').set(file(T, {}, true)); await desk(T, 'start', {}, 'dated'); await desk(T, 'to', { classes: ['k1'] }, 'dated'); for (let i = 0; i < 6; i++) await answer(`k1-l${i}`, { id: 'dated' }, { a: 0 });
  await db.doc('surveys/dated').update({ rounds: (await state('dated')).rounds.map(r => ({ ...r, closesAt: Date.now() - 1000 })) }); v = await desk(T, 'results', {}, 'dated'); assert.equal(v.view.n, 6); assert.equal((await state('dated')).rounds[0].done, true);
  await desk(T, 'again', {}, 'dated'); await answer('k1-l0', { id: 'dated' }, { a: 0 }); await desk(T, 'again', {}, 'dated'); { const s = await state('dated'); assert.deepEqual(s.rounds.map(r => [!!r.done, !!r.few, r.count]), [[true, false, 6], [false, true, 0], [false, false, 0]]); }
  assert.deepEqual((await look('k1-l0', { id: 'dated' })).open, true);
  // A teacher who looks at a learner's page can't answer for them, or learn whether they have answered.
  { const seen = await surveyDoorFor({ db, uid: 'k1-l1', data: { id: 'old5', do: 'look' }, proxy: true }).catch(e => e); assert.doesNotMatch(JSON.stringify(seen), /"done"/); await assert.rejects(surveyDoorFor({ db, uid: 'k1-l8', data: { id: 'dated', do: 'send', answers: { a: 0 }, once: once() }, proxy: true }), e => e.code === 'permission-denied'); }
  // Too many from one connection.
  let stopped = 0; for (let i = 0; i < MOST_ASKED.send + 60; i++) { const r = await door(null, { do: 'send', token: t2, answers: { a: 0 }, once: once() }, NOW, '203.0.113.9').catch(e => e); if (r.code === 'resource-exhausted' && /connection/.test(r.message)) stopped++; }
  assert.ok(stopped > 0); const limits = (await db.collection('surveyLimits').get()).docs; assert.ok(limits.length && !JSON.stringify(limits.map(d => [d.id, d.data()])).includes('203.0'), 'the address itself is never written down');

  // ---- what an organisation allows
  assert.deepEqual([{}, { outside: 'org' }, { policy: { docLinks: 'org' } }, { policy: { surveys: 'class' } }, { outside: 'org', policy: { surveys: 'anyone' } }].map(surveyPolicy), ['anyone', 'org', 'org', 'class', 'anyone']);
  await db.doc('orgs/o1').set({ name: 'North School', teachers: { [T]: {}, [CO]: {} }, policy: { docLinks: 'org' }, adminEmails: ['x@x.x'] }); for (const u of [T, CO]) await db.doc(`accounts/${u}`).set({ org: 'o1' });
  assert.equal((await look(null, { token: t2 })).why, 'gone', 'the link stops when the organisation says so');
  await fails('permission-denied', desk(T, 'link', { on: true }), 'policy');
  await fails('permission-denied', desk(T, 'to', { people: [OTHER] }), 'policy');
  await desk(T, 'to', { org: true }); assert.equal((await look(CO, { id: 'sv' })).open, true); assert.equal((await look(OTHER, { id: 'sv' })).why, 'gone');
  await answer(CO, { id: 'sv' }, { a: 0 });
  await db.doc('orgs/o1').update({ 'policy.surveys': 'class' }); assert.equal((await look(CO, { id: 'sv' })).why, 'gone'); await fails('permission-denied', desk(T, 'to', { org: true }), 'policy');
  await db.doc('orgs/o1').update({ 'policy.surveys': 'org' });

  // ---- a paused maker, a file in the bin
  await db.doc(`accounts/${T}`).set({ org: 'o1', suspended: true }); assert.equal((await look('k1-l9', { id: 'sv' })).why, 'gone'); await fails('permission-denied', desk(T, 'start')); assert.ok((await desk(T, 'results')).view, 'a paused teacher still reads what is theirs'); await db.doc(`accounts/${T}`).set({ org: 'o1' });
  await db.doc('sharedDocs/sv').update({ deletedAt: NOW }); assert.equal((await look('k1-l9', { id: 'sv' })).why, 'gone'); await fails('permission-denied', desk(T, 'results')); await db.doc('sharedDocs/sv').update({ deletedAt: 0 }); assert.equal((await look('k1-l9', { id: 'sv' })).open, true);

  // ---- a dashboard for others: only what its maker put there, to read only, and never about fewer than five
  await klass('kb', 14); await klass('kc', 7); await db.doc('orgs/o1').set({ name: 'School', teachers: { [T]: {}, [OTHER]: {} }, policy: { surveys: 'anyone' } }); await db.doc(`accounts/${T}`).set({ org: 'o1' }); await db.doc(`accounts/${OTHER}`).set({ org: 'o1' }); await db.doc(`accounts/${CO}`).set({ org: 'elsewhere' });
  for (const [id, anonymous] of [['bd', false], ['bda', true]]) {
    await db.doc(`sharedDocs/${id}`).set(file(T, {}, anonymous));
    await fails('failed-precondition', desk(T, 'board', { link: true }, id), 'none');
    await desk(T, 'start', {}, id); await desk(T, 'to', { classes: ['kb', 'kc'] }, id);
    for (const uid of [OTHER, CO, PAUSED, 'kb-l0', null]) await fails(uid ? 'permission-denied' : 'unauthenticated', desk(uid, 'board', { link: true, words: true }, id));
    for (let i = 0; i < 4; i++) await answer(`kb-l${i}`, { id }, { a: 1, b: `secret words ${i}`, c: i % 2 });
    await desk(T, 'board', { link: true, people: [OTHER, CO] }, id);
    const token = (await state(id)).board.link.token, open = (uid, where) => door(uid, { do: 'board', ...where });
    const few = await open(null, { token }); assert.equal(few.open, true); assert.equal(few.reading.all, null); assert.equal(few.reading.why, anonymous ? 'open' : 'few'); assert.ok(!/secret words|"counts"/.test(JSON.stringify(few)), 'nothing about four people');
    for (let i = 4; i < 12; i++) await answer(`kb-l${i}`, { id }, { a: 0, c: 0 });
    for (let i = 0; i < 7; i++) await answer(`kc-l${i}`, { id }, { a: 0, c: 1 });
    // Open, an anonymous dashboard has nothing for anybody. Closed, it has everything at once.
    if (anonymous) { const still = await open(null, { token }); assert.equal(still.reading.all, null); assert.equal(still.reading.why, 'open'); assert.ok(!/secret words|"counts"/.test(JSON.stringify(still))); await desk(T, 'stop', {}, id); }
    const seen = await open(null, { token }), all = JSON.stringify(seen);
    assert.ok(seen.reading.all.n >= 15); assert.ok(!/secret words|Learner|sv-teacher|kb-l|private\.example|"token"|points/.test(all), all);
    assert.deepEqual((await open(OTHER, { id })).reading.all, seen.reading.all, 'a colleague sees the same');
    await db.doc(`sharedDocs/${id}`).update({ 'survey.look': 'bold', 'survey.art': 'boat' }); { const now = await open(null, { token }); assert.deepEqual([now.reading.form.look, now.reading.form.art], ['bold', 'boat']); assert.deepEqual({ ...now, reading: { ...now.reading, form: 0 } }, { ...seen, reading: { ...seen.reading, form: 0 } }, 'only the look is new'); }
    for (const [uid, where] of [[PAUSED, { id }], ['kb-l0', { id }], [null, { id }], [null, { token: 'x'.repeat(43) }], [null, { token: (await state(id)).link?.token ?? 'y'.repeat(43) }]]) assert.deepEqual(await open(uid, where), { open: false, why: 'gone' }, `${uid} ${JSON.stringify(where)}`);
    assert.equal((await open(T, { id })).why, 'yours');
    // Words only when the maker says so, and still not when only a few wrote any.
    await desk(T, 'board', { words: true }, id); assert.ok(!/secret words/.test(JSON.stringify(await open(null, { token }))), 'four people wrote something, so it stays hidden');
    // A question that isn’t on the dashboard isn’t sent, and what a visitor asks for changes nothing.
    await db.doc(`sharedDocs/${id}`).update({ dash: { v: 1, compare: 'from', where: [], blocks: [{ id: 'x', kind: 'chart', q: 'a', show: 'bars', w: 2, h: 1 }, { id: 'y', kind: 'text', text: 'What we heard', w: 4, h: 1 }] } });
    const one = await door(null, { do: 'board', token, by: 'q:c', where: [{ by: 'from', keys: ['kc'] }], round: 1, words: true, blocks: ['c'] }); assert.deepEqual(Object.keys(one.reading.all.questions), ['a']); assert.equal(one.reading.all.n, seen.reading.all.n); assert.deepEqual(one.board.blocks.map(b => b.id), ['x', 'y']); assert.deepEqual(one.board.where, []);
    // Looking never splits an anonymous round: only its maker decides that, and then it is over.
    if (anonymous) { assert.deepEqual(one.reading.groups, []); assert.deepEqual((await state(id)).rounds[0].splits, []); await desk(T, 'results', { by: 'from' }, id); }
    const split = await open(null, { token }); assert.deepEqual(split.reading.groups.map(g => g.name).sort(), ['Class kb', 'Class kc'], JSON.stringify(split.reading)); for (const g of split.reading.groups) assert.ok(g.n >= 5);
    // Everybody less one class would be four people: with names the parts aren’t shown then.
    if (!anonymous) { await db.doc(`sharedDocs/${id}`).update({ 'dash.compare': 'q:a' }); const x = await open(null, { token }); assert.equal(x.reading.compare, 'small'); assert.deepEqual(x.reading.groups, []); assert.equal((await desk(T, 'results', { by: 'q:a' }, id)).view.groups.length, 2, 'its maker still sees them'); }
    // Who still has to answer is known with names only.
    if (anonymous) await fails('permission-denied', desk(T, 'answered', {}, id), 'anonymous'); else assert.equal((await desk(T, 'answered', {}, id)).people.length, 19);
    // Off means off, and the organisation’s rule counts at once.
    await desk(T, 'board', { link: false, people: [] }, id); assert.equal((await open(null, { token })).why, 'gone'); assert.equal((await open(OTHER, { id })).why, 'gone');
    await desk(T, 'board', { link: true }, id); const next = (await state(id)).board.link.token; assert.notEqual(next, token);
    await db.doc('orgs/o1').update({ 'policy.surveys': 'org' }); assert.equal((await open(null, { token: next })).why, 'gone'); await fails('permission-denied', desk(T, 'board', { link: true }, id), 'policy'); await fails('permission-denied', desk(T, 'board', { people: [CO] }, id), 'policy'); await db.doc('orgs/o1').update({ 'policy.surveys': 'anyone' });
    await fails('invalid-argument', desk(T, 'board', { people: ['kb-l0'] }, id));
    await db.doc(`sharedDocs/${id}`).update({ deletedAt: NOW }); assert.equal((await open(null, { token: next })).why, 'gone');
  }
  await db.doc(`sharedDocs/bd`).update({ deletedAt: 0, members: { [OTHER]: { role: 'edit' } }, memberIds: [OTHER] });
  await assertFails(updateDoc(doc(as(OTHER), 'sharedDocs/bd'), { dash: { v: 1, blocks: [] } })); await assertSucceeds(updateDoc(doc(as(T), 'sharedDocs/bd'), { dash: { v: 1, blocks: [], compare: '', where: [] } }));

  // ---- themes: the maker's alone until they are checked, never few people in an anonymous survey, and AI only where it may
  await db.doc('orgs/o1').update({ 'policy.surveyThemes': true }); const written = [Q[0], { id: 'w', type: 'text', prompt: 'What would help you?' }], keyOf = (x, re) => Object.fromEntries(x.answers.filter(y => re.test(y.t)).map(y => [y.k, 't1']));
  for (const [id, anonymous] of [['th', false], ['tha', true]]) {
    await db.doc(`sharedDocs/${id}`).set({ ...file(T, {}, anonymous), survey: { anonymous, sections: [{ id: 's1', questions: written }] } }); await desk(T, 'start', {}, id); await desk(T, 'to', { classes: ['kb', 'kc'] }, id);
    assert.equal((await look('kb-l0', { id })).about.ai, true, 'they are told before they start');
    await db.doc('aiAgreements/kb-l1').set({ answer: 'later' });
    for (let i = 0; i < 14; i++) await answer(`kb-l${i}`, { id }, { a: 0, w: i < 9 ? `Speak more ${i} with Learner ${i}` : i < 12 ? `Fewer tests ${i}` : `Other ${i}` });
    if (anonymous) { for (const what of ['themes', 'sort']) await fails('failed-precondition', desk(T, what, { q: 'w', themes: [], of: {} }, id), 'open'); await fails('failed-precondition', forThemes({ db, caller: { uid: T, token: {} }, data: { id, round: 1, q: 'w' } }), 'open'); await desk(T, 'stop', {}, id); }
    const may = await forThemes({ db, caller: { uid: T, token: {} }, data: { id, round: 1, q: 'w' } }); assert.ok(!may.texts.some(t => /Speak more 1 /.test(t)), 'the words of a learner who turned AI off stay here'); assert.ok(may.texts.length >= 9);
    for (const uid of [OTHER, CO, PAUSED, 'kb-l0', null]) { for (const what of ['themes', 'sort']) await fails(uid ? 'permission-denied' : 'unauthenticated', desk(uid, what, { q: 'w', themes: [], of: {} }, id)); await fails(uid ? 'permission-denied' : 'unauthenticated', forThemes({ db, caller: uid && { uid, token: {} }, data: { id, q: 'w' } })); }
    await fails('invalid-argument', desk(T, 'themes', { q: 'a' }, id));
    await keepSuggestion(db, may, { themes: [{ id: 't1', name: 'UNCHECKED' }], of: keyOf({ answers: may.texts.map(t => ({ t, k: textKey(t) })) }, /Speak/), keys: may.texts.map(textKey) });
    await desk(T, 'board', { link: true, words: false }, id); const token = (await state(id)).board.link.token, others = async () => JSON.stringify(await door(null, { do: 'board', token }));
    assert.doesNotMatch(await others(), /UNCHECKED/); assert.doesNotMatch(JSON.stringify(await desk(T, 'results', {}, id)), /UNCHECKED/, 'not in the results either'); assert.equal((await desk(T, 'themes', { q: 'w' }, id)).draft.themes[0].name, 'UNCHECKED');
    const x = await desk(T, 'themes', { q: 'w' }, id), of = { ...keyOf(x, /Speak/), ...Object.fromEntries(x.answers.filter(y => /tests/.test(y.t)).map(y => [y.k, 't2'])), 'made.up': 't1' };
    await desk(T, 'sort', { q: 'w', themes: [{ id: 't1', name: 'More time to speak' }, { id: 't2', name: 'Fewer tests' }], of }, id);
    const mine = (await desk(T, 'results', {}, id)).view.questions.w.themes, theirs = await others(); assert.equal(mine.list[0].name, 'More time to speak');
    assert.match(theirs, /More time to speak/); assert.doesNotMatch(theirs, /Fewer tests|Speak more|Learner/, 'others see a theme of five or more, without the words');
    if (anonymous) { assert.deepEqual(mine.list.length, 1); assert.ok(mine.rest === 0 || mine.rest >= 5); await fails('invalid-argument', desk(T, 'results', { where: [{ by: 'from', keys: ['kb'] }] }, id)); }
    else { assert.equal(mine.list.length, 2); assert.equal((await desk(T, 'results', { where: [{ by: 'from', keys: ['kc'] }] }, id)).view.n, 0); await clearPersonsAnswers(db, 'kb-l0'); assert.equal((await desk(T, 'results', {}, id)).view.questions.w.themes.list[0].n, 8, 'somebody who goes is out of the theme too'); }
    await db.doc('orgs/o1').update({ 'policy.surveyThemes': false }); await fails('permission-denied', forThemes({ db, caller: { uid: T, token: {} }, data: { id, q: 'w' } }), 'policy'); await db.doc('orgs/o1').update({ 'policy.surveyThemes': true });
    await db.doc(`surveys/${id}`).update({ rounds: (await state(id)).rounds.map(r => ({ ...r, ai: false })) }); await fails('failed-precondition', forThemes({ db, caller: { uid: T, token: {} }, data: { id, q: 'w' } }), 'untold');
  }
  // In a new round nobody has been sorted, and an organisation that hasn’t said yes tells nobody that AI may help.
  await db.doc('orgs/o1').update({ 'policy.surveyThemes': false }); await desk(T, 'again', {}, 'th'); assert.equal((await look('kb-l0', { id: 'th' })).about.ai, false);

  // ---- asks for something it shouldn’t
  await db.doc('sharedDocs/bad').set(file(T, { survey: { sections: [{ id: 's', questions: [{ id: 'p', type: 'short', prompt: 'Type your password' }] }] } })); await fails('failed-precondition', desk(T, 'start', {}, 'bad'), 'secret');
  await db.doc('sharedDocs/bad').set(file(T, { survey: { anonymous: true, sections: [{ id: 's', questions: [{ id: 'p', type: 'short', prompt: 'What is your name?' }] }] } })); await fails('failed-precondition', desk(T, 'start', {}, 'bad'), 'who');
  await db.doc('sharedDocs/bad').set(file(T, { survey: {} })); await fails('failed-precondition', desk(T, 'start', {}, 'bad'), 'empty');

  // ---- asked through something in the class: hiding, locking or deleting it closes the survey for that class, on the server
  {
    await klass('pl', 14); await klass('pm', 9); const at = 'classes/pl', set = (p, x) => db.doc(p).set(x, { merge: true }), node = id => ({ type: 'doc', content: [{ type: 'box', content: [{ type: 'askSurvey', attrs: { survey: id } }] }] });
    const item = (id, title, more = {}) => ({ type: 'material', tool: 'survey', title, hidden: false, locked: false, topicId: null, survey: { survey: id }, ...more });
    const isShut = async (uid, id, itemId, why = 'paused') => { const l = await look(uid, { id, classId: 'pl', itemId }); assert.equal(l.open, false, `${id} from ${itemId}`); assert.equal(l.why, why); assert.ok(!('survey' in l)); };
    const isOpen = async (uid, id, itemId) => assert.equal((await look(uid, { id, classId: 'pl', itemId })).open, true, `${id} from ${itemId}`);
    const raw = (uid, id, itemId, anonymous, form = 1) => door(uid, { do: 'send', id, classId: 'pl', itemId, answers: { a: 0 }, anonymous, round: 1, form, once: once() });
    await db.doc('sharedDocs/pn').set(file(T)); await db.doc('sharedDocs/pa').set(file(T, {}, true)); for (const id of ['pn', 'pa']) await desk(T, 'start', {}, id);
    const via = (id, itemId, more = {}) => desk(T, 'to', { classes: ['pl'], via: { classId: 'pl', itemId }, ...more }, id);
    await fails('invalid-argument', desk(T, 'to', { classes: ['pl'], via: { classId: 'theirs', itemId: 'i1' } }, 'pn')); await fails('invalid-argument', desk(T, 'to', { classes: ['pl'], via: { classId: 'pl', itemId: '../x' } }, 'pn')); await fails('permission-denied', desk(CO, 'to', { classes: ['pl'], via: { classId: 'pl', itemId: 'i1' } }, 'pn'));
    await via('pn', 'i1'); await isShut('pl-l0', 'pn', 'i1'); // asked, and nothing is there yet
    await db.doc(`${at}/items/i1`).set(item('pn', 'One')); await isOpen('pl-l0', 'pn', 'i1'); await isOpen('pl-l0', 'pn'); await answer('pl-l0', { id: 'pn', classId: 'pl', itemId: 'i1' }, { a: 0 });
    // Hidden, locked, and its topic: no new answer, no changed one, however it is sent. Shown again, it takes them again.
    await db.doc(`${at}/topics/t1`).set({ title: 'Unit', hidden: false, locked: false }); await set(`${at}/items/i1`, { topicId: 't1' });
    for (const [where, how] of [[`${at}/items/i1`, 'hidden'], [`${at}/items/i1`, 'locked'], [`${at}/topics/t1`, 'hidden'], [`${at}/topics/t1`, 'locked']]) {
      await set(where, { [how]: true });
      await isShut('pl-l1', 'pn', 'i1'); await isShut('pl-l1', 'pn'); await isShut('pl-l1', 'pn', 'made-up'); await isShut('pl-l0', 'pn', 'i1', 'done');
      for (const [uid, i] of [['pl-l1', 'i1'], ['pl-l1', undefined], ['pl-l1', 'made-up'], ['pl-l0', 'i1']]) await fails('failed-precondition', raw(uid, 'pn', i, false), 'paused');
      assert.equal((await door('pl-l1', { do: 'picture', id: 'pn', classId: 'pl', itemId: 'i1', media: 'm1' })).data, null); assert.equal((await desk(T, 'results', {}, 'pn')).view.n, 1, 'the answers it has stay');
      await set(where, { [how]: false }); await isOpen('pl-l1', 'pn', 'i1');
    }
    // An item that holds another survey, or is in another class, opens nothing.
    await set(`${at}/items/i1`, { hidden: true }); await db.doc(`${at}/items/other`).set(item('pa', 'Other')); await isShut('pl-l1', 'pn', 'other'); await db.doc('classes/pm/items/far').set(item('pn', 'Far')); await isShut('pl-l1', 'pn', 'far');
    // A second item that is open keeps the class open; so does being asked from Share, which stays whatever is added later.
    await via('pn', 'i2'); await db.doc(`${at}/items/i2`).set(item('pn', 'Two')); await isOpen('pl-l1', 'pn', 'i2'); await isOpen('pl-l1', 'pn', 'i1'); await db.doc(`${at}/items/i2`).delete(); await isShut('pl-l1', 'pn', 'i2');
    await desk(T, 'to', { classes: ['pl', 'pm'] }, 'pn'); await isShut('pl-l1', 'pn', 'i1'); assert.equal((await look('pm-l0', { id: 'pn' })).open, true, 'another class is asked as before'); // asking one more class changes nothing for this one
    await desk(T, 'to', { classes: ['pl', 'pm'], direct: ['pl'] }, 'pn'); await isOpen('pl-l1', 'pn'); await via('pn', 'i1'); await isOpen('pl-l1', 'pn', 'i1'); await desk(T, 'to', { classes: [] }, 'pn'); await isShut('pl-l1', 'pn', 'i1', 'gone');
    // In a lesson: the lesson, its topic and its task. The lesson being taught stays open when only its topic is hidden.
    await via('pn', 'les'); await db.doc(`${at}/items/les`).set({ type: 'lesson', title: 'L', hidden: false, locked: false, topicId: 't1' }); await isShut('pl-l1', 'pn', 'les'); const task = `${at}/items/les/tasks/k`;
    await db.doc(task).set({ kind: 'task', hidden: false, locked: false, content: node('pa') }); await isShut('pl-l1', 'pn', 'les'); await set(task, { content: node('pn') }); await isOpen('pl-l1', 'pn', 'les');
    for (const [where, how] of [[`${at}/items/les`, 'hidden'], [`${at}/items/les`, 'locked'], [`${at}/topics/t1`, 'hidden'], [task, 'hidden'], [task, 'locked']]) { await set(where, { [how]: true }); await isShut('pl-l1', 'pn', 'les'); await fails('failed-precondition', raw('pl-l1', 'pn', 'les', false), 'paused'); await set(where, { [how]: false }); await isOpen('pl-l1', 'pn', 'les'); }
    await set(`${at}/topics/t1`, { hidden: true }); await db.doc(`${at}/live/state`).set({ itemId: 'les', updatedAt: new Date() }); await isOpen('pl-l1', 'pn', 'les'); await db.doc(`${at}/live/state`).set({ itemId: 'les', updatedAt: new Date(Date.now() - 4 * 3600e3) }); await isShut('pl-l1', 'pn', 'les'); await set(`${at}/topics/t1`, { hidden: false });
    // A copy of the lesson in the class works from where the learner is. Hidden, the first one doesn't close the copy.
    await db.doc(`${at}/items/copy`).set({ type: 'lesson', title: 'C', hidden: false, locked: false, topicId: null }); await db.doc(`${at}/items/copy/tasks/k`).set({ hidden: false, locked: false, content: node('pn') }); await set(`${at}/items/les`, { hidden: true }); await isOpen('pl-l1', 'pn', 'copy'); await isShut('pl-l1', 'pn', 'les');

    // Anonymous: hiding it in the class after each answer isn't closing it, so nothing shows.
    await via('pa', 'ia'); await db.doc(`${at}/items/ia`).set(item('pa', 'Anonymous')); await db.doc(`${at}/items/other`).delete(); const ia = `${at}/items/ia`, seen = [];
    for (let i = 0; i < 11; i++) {
      await set(ia, { hidden: false }); await answer(`pl-l${i}`, { id: 'pa', classId: 'pl', itemId: 'ia' }, { a: i % 2, b: `Said ${i}`, c: 0 }); await set(ia, { [i % 2 ? 'locked' : 'hidden']: true });
      await isShut(`pl-l${i}`, 'pa', 'ia', 'done'); await isShut('pl-l13', 'pa', 'ia'); await fails('failed-precondition', raw(`pl-l${i}`, 'pa', 'ia', true), 'paused'); await set(ia, { hidden: false, locked: false });
      const got = await desk(T, 'results', {}, 'pa'); seen.push(got.view?.n ?? 0); assert.ok(!JSON.stringify(got).includes('Said'));
      for (const what of ['table', 'answered', 'sheet']) { const out = await desk(T, what, {}, 'pa').catch(() => null); assert.ok(!/pl-l\d|Learner \d/.test(JSON.stringify(out) ?? '')); }
    }
    assert.deepEqual(seen, Array(11).fill(0), 'nothing before it closes, however often it is hidden');
    const kept = (await db.collection('surveys/pa/packs').get()).docs.flatMap(d => JSON.parse(d.get('rows'))); assert.ok(kept.every(r => Object.keys(r).every(k => ['a', 'd', 'f'].includes(k)) && r.f === 'pl'), 'nothing says which item, or when it was open');
    // A task for a few chosen learners would say whose the next answer is, so it takes no anonymous answers. With names it may.
    await db.doc(ia).delete(); await isShut('pl-l12', 'pa', 'ia'); await set(`${at}/items/les`, { hidden: false }); await set(task, { content: node('pa'), restricted: true, allowed: ['one'] }); await isShut('pl-l12', 'pa', 'les'); await fails('failed-precondition', raw('pl-l12', 'pa', 'les', true), 'paused');
    await set(task, { allowed: ['1', '2', '3', '4', '5'] }); await isOpen('pl-l12', 'pa', 'les'); await set(task, { content: node('pn'), allowed: ['one'] }); await isOpen('pl-l1', 'pn', 'les');
    // A colleague who teaches the class hides and shows it, and still reads nothing of the survey. A paused one can't even do that.
    await assertSucceeds(updateDoc(doc(as(CO), `${at}/items/les`), { hidden: true })); await isShut('pl-l1', 'pn', 'les'); await assertSucceeds(updateDoc(doc(as(CO), `${at}/items/les`), { hidden: false })); await assertFails(updateDoc(doc(as(PAUSED), `${at}/items/les`), { hidden: true })); await assertFails(updateDoc(doc(as('pl-l1'), `${at}/items/les`), { hidden: false }));
    for (const u of [CO, PAUSED]) for (const id of ['pn', 'pa']) { await assertFails(getDoc(doc(as(u), `surveys/${id}`))); await assertFails(getDoc(doc(as(u), `sharedDocs/${id}`))); await assertFails(getDocs(collection(as(u), `surveys/${id}/packs`))); for (const what of ['results', 'table', 'words', 'sheet', 'answered', 'splits', 'themes', 'to', 'stop']) await fails('permission-denied', desk(u, what, {}, id)); assert.equal((await look(u, { id, classId: 'pl', itemId: 'les' })).why, 'gone'); }
  }

  // ---- several languages, and written answers in English
  {
    await db.doc(`aiAgreements/${T}`).set({ answer: 'yes' }); await db.doc('orgs/o1').update({ 'policy.surveyThemes': true }); await klass('la', 14);
    const inTurkish = (f, bare = cleanSurvey({ ...f.survey, sections: [{ id: 's1', questions: [Q[0], { id: 'b', type: 'text', prompt: 'Why not?' }, Q[2]] }] })) => { const w = checkedNow(withLines(bare, f.title, 'tr', Object.fromEntries(linedUp(bare, f.title, { code: 'tr', words: {} }).map(l => [l.key, `TR ${l.text}`]))), f.title, 'tr'); return { ...f, survey: { ...w, langs: [...w.langs, { code: 'ar', checked: false, words: {} }] } }; };
    let calls = []; const gen = (fail = () => false) => async a => { calls.push(a); if (fail(a)) throw Error('down'); return { value: { answers: a.input.answers.flatMap(x => (/xyzzy/.test(x.text) ? [] : [{ n: x.n, language: 'tr', text: `EN ${x.text.replace(/\D/g, '')}` }])) }, usage: { inputTokens: 10, outputTokens: 10 } }; };
    const go = (id, g = gen(), now = Date.now()) => translateSaid(id, { db, generateImpl: g, now, who: async uid => ({ uid, token: { email: 'pat@example.org', email_verified: true } }) }), due = async id => (await db.doc(`surveyDue/${id}`).get()).data(), view = id => desk(T, 'results', { round: 1 }, id);
    for (const [id, anonymous] of [['ln', false], ['lx', true]]) { await db.doc(`sharedDocs/${id}`).set(inTurkish(file(T, {}, anonymous))); await desk(T, 'langs', { start: 'tr', of: { la: 'en+tr' } }, id); await desk(T, 'start', {}, id); await desk(T, 'to', { classes: ['la'] }, id); }
    const seen = await look('la-l0', { id: 'ln' }); assert.deepEqual(seen.about.langs, ['en', 'tr'], 'one that isn’t checked is never offered'); assert.equal(seen.about.start, 'en+tr'); assert.ok(seen.about.tr); assert.match(JSON.stringify(seen), /TR After the lesson/);
    // With names: one by one, and nobody waits for it.
    await answer('la-l0', { id: 'ln' }, { a: 0, b: 'Türkçe cevap 1', c: 1 }, { lang: 'tr' }); await answer('la-l1', { id: 'ln' }, { a: 0, b: 'I like the games', c: 1 }, { lang: 'xx' }); await answer('la-l2', { id: 'ln' }, { a: 0, b: 'xyzzy Türkçe', c: 1 }, { lang: 'en+tr' });
    assert.ok(await due('ln')); await go('ln', gen(() => true)); assert.equal((await due('ln')).why, 'failed'); assert.ok((await due('ln')).at > Date.now(), 'tried again later');
    assert.equal((await view('ln')).said.why, 'failed'); assert.match(JSON.stringify((await view('ln')).view), /Türkçe cevap 1/, 'what was written shows meanwhile');
    calls = []; for (let i = 1; i < 6; i++) await go('ln', gen(), Date.now() + i * DAY); const sent = calls.flatMap(c => c.input.answers.map(x => x.text)); assert.ok(sent.every(t => /Türkçe/.test(t)), 'English isn’t sent'); assert.equal(sent.filter(t => /cevap 1/.test(t)).length, 1, 'never the same words twice'); assert.equal(sent.filter(t => /xyzzy/.test(t)).length, 3, 'three tries, then no more');
    assert.doesNotMatch(JSON.stringify(calls.map(c => c.input)), /Learner|la-l|After the lesson|Class la|"ln"/); assert.deepEqual([...new Set(calls.flatMap(c => Object.keys(c.input)))].sort(), ['answers', 'into']);
    const named = await view('ln'), b = named.view.questions.b; assert.deepEqual(named.spoken, { tr: 1, en: 1, 'en+tr': 1 }); assert.equal(b.from[b.texts.indexOf('EN 1')], 'Türkçe cevap 1'); assert.equal(b.from[b.texts.indexOf('xyzzy Türkçe')], 1);
    // The answer goes, and its translation with it.
    const said = async id => JSON.stringify((await db.collection(`surveys/${id}/said`).get()).docs.map(d => d.data())); assert.match(await said('ln'), /EN 1/); await clearPersonsAnswers(db, 'la-l0'); await go('ln', gen(), Date.now() + 9 * DAY); assert.doesNotMatch(await said('ln'), /EN 1/);
    for (const d of [as(T), as(OTHER), as('la-l1'), nobody]) { await assertFails(getDocs(collection(d, 'surveys/ln/said'))); await assertFails(getDoc(doc(d, 'surveyDue/ln'))); await assertFails(setDoc(doc(d, 'surveyDue/ln'), { at: 0 })); }
    // Anonymous: nothing is sent before it closes; then all of a question at once, in English only, and no language named.
    calls = []; for (let i = 0; i < 9; i++) await answer(`la-l${i}`, { id: 'lx' }, { a: i % 2, b: i < 3 ? `Türkçe cevap ${i}` : `I like the games ${i}`, c: 0 }, { lang: i < 3 ? 'tr' : 'en' });
    await go('lx'); assert.equal(calls.length, 0, 'nothing leaves while it is open'); await desk(T, 'stop', {}, 'lx'); const held = await view('lx'); assert.equal(held.said.waiting, 1); assert.equal(held.view.questions.b.texts, undefined); assert.doesNotMatch(JSON.stringify(held), /Türkçe|spoken/);
    await fails('failed-precondition', desk(T, 'themes', { round: 1, q: 'b' }, 'lx'), 'wait');
    await go('lx'); assert.equal(calls.length, 1); const open = await view('lx'); assert.equal(open.view.questions.b.texts.length, 9); assert.doesNotMatch(JSON.stringify(open), /Türkçe|"from":\[|spoken/); assert.doesNotMatch(JSON.stringify(await desk(T, 'sheet', { round: 1 }, 'lx')), /Türkçe|Turkish/);
    assert.doesNotMatch(JSON.stringify(await desk(T, 'results', { round: 1, by: 'lang' }, 'lx').catch(() => null)), /"key":"tr"/, 'three in Turkish are never a group');
    // Its language for results is settled: a second one would show which answers changed.
    await desk(T, 'into', { to: 'fr' }, 'lx').catch(() => 0); assert.equal((await view('lx')).said.to, 'en');
    for (const id of ['ln', 'lx']) await db.doc(`sharedDocs/${id}`).update({ deletedAt: NOW - 31 * DAY }); await purgeFileBin(db, {}); for (const id of ['ln', 'lx']) { assert.deepEqual(await everything(id), []); assert.equal(await due(id), undefined); }
  }

  // ---- everything goes
  const names = async id => (await db.collection(`surveys/${id}/packs`).get()).docs.flatMap(d => JSON.parse(d.get('rows'))).map(r => r.n);
  assert.ok((await names('sv')).includes(`Name of ${CO}`)); await clearPersonsAnswers(db, CO); assert.ok(!(await names('sv')).includes(`Name of ${CO}`)); assert.ok((await names('sv')).length > 0);
  const before = (await names('anon')).length; await clearClassSurveys(db, 'k1'); assert.ok(!(await names('sv')).some(n => /Learner/.test(n))); assert.equal((await names('anon')).length, before, 'an anonymous answer can’t be found, so it stays'); assert.deepEqual((await state()).classIds, ['small']);
  await db.doc('sharedDocs/anon').update({ deletedAt: NOW - 31 * DAY }); await purgeFileBin(db, {});
  assert.equal((await db.doc('surveys/anon').get()).exists, false); assert.deepEqual(await everything('anon'), [], 'deleted for good, nothing of it is left');
  await db.doc('surveys/lost').set({ owner: T, rounds: [], to: { classes: {} }, classIds: [] }); await db.doc('surveys/lost/packs/x').set({ rows: '[]' }); assert.equal((await tidySurveyRecords(db, NOW + DAY)).gone >= 1, true); assert.deepEqual(await everything('lost'), []); assert.equal((await db.collection('surveyLimits').get()).size, 0);
  await clearTeacherSurveys(db, T); for (const id of ['sv', 'mix', 'th', 'tha']) assert.deepEqual(await everything(id), []);
  console.log('Surveys: access, answers, anonymity, links, rounds and deletion checked');
} finally { await env.cleanup(); await deleteApp(app); }
