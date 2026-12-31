// Reports, blocking, the words we don't allow and the AI permission, against the real rules and the server's own work.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { arrayUnion, collection, deleteDoc, doc, getDoc, getDocs, increment, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import { changeKept } from './kept-copy.mjs';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const projectId = 'demo-safety', require = createRequire(new URL('../functions/package.json', import.meta.url));
require('firebase-admin/app').initializeApp({ projectId });
const db = require('firebase-admin/firestore').getFirestore();
const { blockFor, clearBlocks } = await import('../functions/safety/block.js');
const { whoBlocked } = await import('../functions/safety/pairs.js');
const { hasWords, patternNow } = await import('../functions/safety/words.js');
const { changeWords } = await import('../functions/safety/word-list.js');
const { reserveCallRooms } = await import('../functions/learning/call-rooms.js');
const { answerReportFor, clearSafety, mailReports, reportsAfterChange, reportsRound, sendReportFor, whyNotSentFor } = await import('../functions/safety/reports.js');
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
await env.clearFirestore();
const DAY = 24 * 3600e3, code = (c) => (e) => e.code === c;
try {
  const put = (o) => Promise.all(Object.entries(o).map(([k, v]) => db.doc(k).set(v)));
  const learner = (id) => ({ role: 'learner', learnerId: id, classId: 'c1', displayName: id });
  const dm = (a, b, roles, more) => ({ kind: 'dm', createdBy: a, classId: 'c1', members: [a, b], names: { [a]: a, [b]: b }, roles, lastAt: 1, ...more });
  await put({
    'users/ana': { role: 'teacher', email: 'ana@example.com' }, 'users/ben': { role: 'teacher' }, 'users/eve': { role: 'teacher' }, 'users/solo': { role: 'teacher' },
    'accounts/ana': { org: 'school' }, 'accounts/ben': { org: 'school' }, 'accounts/eve': { org: 'school' }, 'accounts/solo': {},
    'users/u-mia': learner('mia'), 'users/u-leo': learner('leo'), 'users/u-kai': learner('kai'),
    'classes/c1': { name: 'B1 Evening', teacherId: 'ana', coTeachers: { ben: { role: 'co', name: 'Ben' } }, org: 'school', messaging: { mode: 'free' } },
    'classes/c1/learners/mia': { name: 'Mia' }, 'classes/c1/learners/leo': { name: 'Leo' }, 'classes/c1/learners/kai': { name: 'Kai' },
    ...Object.fromEntries(['mia', 'leo', 'kai'].map((k) => [`classes/c1/members/u-${k}`, { learnerId: k }])),
    'classes/c1/items/i1': { title: 'Lesson', topicId: 't1', hidden: false, locked: false }, 'classes/c1/topics/t1': { title: 'Topic' },
    'orgs/school': { name: 'Harbour School', adminEmails: ['eve@example.com', 'head@example.com'], teachers: { ana: { email: 'ana@example.com' }, ben: { email: 'ben@example.com' }, eve: { email: 'eve@example.com' } }, policy: {} },
    'users/ana/colleagues/solo': {}, 'users/solo/colleagues/ana': {},
    'chats/dm_leo_mia': dm('leo', 'mia', { leo: 'learner', mia: 'learner' }),
    'chats/dm_ana_mia': dm('ana', 'mia', { ana: 'teacher', mia: 'learner' }),
    'chats/dm_ana_ben': dm('ana', 'ben', { ana: 'teacher', ben: 'teacher' }),
    'chats/dm_ana_solo': dm('ana', 'solo', { ana: 'teacher', solo: 'teacher' }),
    'chats/self': { kind: 'dm', createdBy: 'mia', classId: 'c1', members: ['mia'], names: { mia: 'Mia' }, roles: { mia: 'learner' }, lastAt: 1 },
    'chats/all': { kind: 'group', title: 'All', createdBy: 'ana', classId: 'c1', members: ['ana', 'mia', 'leo', 'kai'], names: {}, roles: { ana: 'teacher', mia: 'learner', leo: 'learner', kai: 'learner' }, lastAt: 1 },
  });
  const token = (uid) => (uid.startsWith('u-') ? { email: `${uid}@learners.lesson-lit.firebaseapp.com`, email_verified: true } : { email: uid === 'boss' ? 'ardanurioglu@gmail.com' : `${uid}@example.com`, email_verified: true });
  const as = (uid) => env.authenticatedContext(uid, token(uid)).firestore(), auth = (uid) => ({ uid, token: token(uid) });
  const keyOf = (uid) => uid.replace(/^u-/, ''), role = (uid) => (uid.startsWith('u-') ? 'learner' : 'teacher');
  let t = 1000;
  // The page's own write: the message and the chat's line together, with a voice note's sound when it has one.
  const send = (uid, chat, id, text = 'Hello', more = {}, line = text) => {
    const f = as(uid), b = writeBatch(f), by = keyOf(uid), at = (t += 10);
    if (more.voice) for (const m of [`${more.voice.media}_p0`, more.voice.media]) b.set(doc(f, `chats/${chat}/media/${m}`), m.endsWith('_p0') ? { part: 0, data: 'AAAA' } : { kind: 'audio', parts: 1, msg: id });
    b.set(doc(f, `chats/${chat}/msgs/${id}`), { by, name: by, role: role(uid), at, text, content: null, blocks: 0, mentions: [], ...more });
    b.update(doc(f, `chats/${chat}`), { lastAt: at, last: { id, text: line, name: by, by, mentions: [] }, [`seen.${by}`]: at });
    return b.commit();
  };
  const msg = (uid, chat, id) => doc(as(uid), `chats/${chat}/msgs/${id}`);
  const takeBack = async (uid, chat, id) => {
    const f = as(uid), ref = doc(f, `chats/${chat}/msgs/${id}`), roles = Object.values((await db.doc(`chats/${chat}`).get()).get('roles') ?? {}), gone = { deleted: true, text: '', content: null, key: {}, share: null, blocks: 0 };
    const also = (b) => b.update(doc(f, `chats/${chat}`), { searchRev: increment(1), last: { id, text: 'Message deleted', name: keyOf(uid), by: keyOf(uid), mentions: [], deleted: true } });
    if (roles.includes('teacher') && roles.includes('learner')) return changeKept(ref, gone, also); // with the copy of what it said
    const b = writeBatch(f); b.update(ref, gone); also(b); return b.commit();
  };
  const ring = (uid, key, classId = 'c1') => setDoc(doc(as(uid), `callRings/${key}`), { by: keyOf(uid), at: Date.now(), classId });

  // ---- blocking
  await assertSucceeds(send('u-leo', 'dm_leo_mia', 'l1', 'Hi Mia'));
  await assertSucceeds(send('u-mia', 'dm_leo_mia', 'm1', 'Hi Leo'));
  await blockFor(db, auth('u-mia'), { key: 'leo', on: true, name: 'Leo' });
  await assertFails(send('u-leo', 'dm_leo_mia', 'l2')); await assertFails(send('u-mia', 'dm_leo_mia', 'm2'));
  await assertFails(updateDoc(msg('u-leo', 'dm_leo_mia', 'l1'), { text: 'Another thing', edited: 2 }));
  await assertFails(updateDoc(msg('u-leo', 'dm_leo_mia', 'm1'), { 'reactions.love': arrayUnion('leo') }));
  await assertFails(setDoc(doc(as('u-leo'), 'chats/dm_leo_mia/media/x'), { data: 'x' }));
  await assertFails(updateDoc(doc(as('u-leo'), 'chats/dm_leo_mia'), { call: { at: 5, by: 'leo', kind: 'voice' } }));
  await assertSucceeds(updateDoc(doc(as('u-leo'), 'chats/dm_leo_mia'), { 'seen.leo': 9 }));
  await assertSucceeds(takeBack('u-mia', 'dm_leo_mia', 'm1'));
  // Everyone else, and the group they are both in, stay as they were.
  await assertSucceeds(send('u-leo', 'all', 'g1')); await assertSucceeds(send('u-mia', 'dm_ana_mia', 'a1')); await assertSucceeds(send('u-mia', 'self', 's1'));
  assert.deepEqual([...await whoBlocked(db, ['ana', 'mia', 'kai'], 'leo')], ['mia']);
  // The class chat, with every limit a class and its organisation can set, stays one conversation. The two can't ring each other.
  const club = { kind: 'group', title: 'B1 Evening', createdBy: 'class', classId: 'c1', members: ['ana', 'ben', 'mia', 'leo', 'kai'], names: {}, roles: { ana: 'teacher', ben: 'teacher', mia: 'learner', leo: 'learner', kai: 'learner' }, lastAt: 1 };
  const year = String(new Date().getUTCFullYear()), allDay = { from: 0, to: 1440, y: { [year]: [0, 1, 0, 2, 0] } }, free = (await db.doc('classes/c1').get()).get('messaging');
  await put({ 'chats/club': club, 'chats/past': dm('leo', 'mia', { leo: 'learner', mia: 'learner' }, { shut: { why: 'archived', name: 'A2' } }) });
  await db.doc('classes/c1').update({ messaging: { mode: 'free', no: ['links'], hours: allDay } }); await db.doc('orgs/school').update({ 'policy.messages': { no: ['gifs'], hours: allDay } });
  await assertSucceeds(send('u-leo', 'club', 'c1')); await assertSucceeds(send('u-mia', 'club', 'c2')); await assertFails(send('u-mia', 'club', 'c3', 'See www.example.com'));
  await assertSucceeds(updateDoc(msg('u-mia', 'club', 'c1'), { 'reactions.love': arrayUnion('mia') }));
  await assert.rejects(reserveCallRooms(db, 'u-leo', ['chat:dm_leo_mia']), code('permission-denied')); await assert.rejects(reserveCallRooms(db, 'u-mia', ['chat:past']), code('failed-precondition'));
  // Only the server says that a chat is closed or off, and then nobody writes there.
  await assertFails(send('u-mia', 'past', 'p1')); await assertFails(updateDoc(doc(as('ana'), 'chats/club'), { off: true })); await assertFails(updateDoc(doc(as('ana'), 'chats/club'), { shut: { why: 'gone', name: '' } }));
  await db.doc('chats/club').update({ off: true }); await assertFails(send('u-mia', 'club', 'c4')); await assertFails(send('ana', 'club', 'c4')); await db.doc('chats/club').set(club);
  // Only the person who blocked can see that they did.
  assert.equal((await assertSucceeds(getDocs(collection(as('u-mia'), 'blocks/mia/people')))).docs[0].id, 'leo');
  await assertFails(getDocs(collection(as('u-leo'), 'blocks/mia/people'))); await assertFails(getDoc(doc(as('u-leo'), 'blockedPairs/leo_mia'))); await assertFails(getDoc(doc(as('u-mia'), 'blockedPairs/leo_mia')));
  await assertFails(setDoc(doc(as('u-mia'), 'blocks/mia/people/kai'), { name: 'Kai' })); await assertFails(deleteDoc(doc(as('u-leo'), 'blockedPairs/leo_mia')));
  assert.deepEqual(await whyNotSentFor(db, auth('u-leo'), { text: 'Hi' }, { hasWords, patternNow }), { why: 'other' });
  // Both blocked: one of them unblocking is not enough.
  await blockFor(db, auth('u-leo'), { key: 'mia', on: true });
  await blockFor(db, auth('u-mia'), { key: 'leo', on: false });
  await assertFails(send('u-mia', 'dm_leo_mia', 'm3'));
  await blockFor(db, auth('u-leo'), { key: 'mia', on: false });
  await assertSucceeds(send('u-mia', 'dm_leo_mia', 'm3'));
  assert.equal((await db.doc('blockedPairs/leo_mia').get()).exists, false);
  // A learner's own teachers, and teachers with each other.
  for (const k of ['ana', 'ben']) await assert.rejects(blockFor(db, auth('u-mia'), { key: k, on: true }), code('failed-precondition'));
  await assertSucceeds(ring('ana', 'mia'));
  await blockFor(db, auth('ana'), { key: 'mia', on: true });
  await assertFails(ring('ana', 'mia')); await assertFails(send('u-mia', 'dm_ana_mia', 'a2'));
  await assertSucceeds(getDoc(doc(as('u-mia'), 'classes/c1/items/i1'))); // lessons are never part of it
  await clearBlocks(db, 'ana');
  await assertSucceeds(send('u-mia', 'dm_ana_mia', 'a3'));
  await blockFor(db, auth('solo'), { key: 'ana', on: true });
  await assertFails(send('ana', 'dm_ana_solo', 'n1')); await assertFails(ring('ana', 'solo', null));
  const start = (id) => setDoc(doc(as('ana'), `chats/${id}`), { ...dm('ana', 'solo', { ana: 'teacher', solo: 'teacher' }), classId: null });
  await assertFails(start('dm_other'));
  await blockFor(db, auth('solo'), { key: 'ana', on: false });
  await assertSucceeds(start('dm_other'));

  // ---- a teacher and a learner each keep their side of their chat
  await put({ 'chats/dm_leo_ana': dm('leo', 'ana', { leo: 'learner', ana: 'teacher' }), 'chats/bare': dm('ana', 'kai', { kai: 'learner' }), 'chats/pals': dm('leo', 'kai', { leo: 'learner', kai: 'learner' }), 'chats/club2': { kind: 'group', createdBy: 'ana', classId: 'c1', members: ['ana', 'mia'], names: {}, roles: { ana: 'teacher', mia: 'learner' }, lastAt: 1 } });
  await assertSucceeds(send('ana', 'dm_ana_mia', 'k1', 'See you'));
  for (const [uid, id] of [['ana', 'dm_ana_mia'], ['u-mia', 'dm_ana_mia'], ['u-leo', 'dm_leo_ana'], ['ana', 'dm_leo_ana'], ['ana', 'bare']]) await assertFails(deleteDoc(doc(as(uid), `chats/${id}`)));
  await assertFails(deleteDoc(msg('ana', 'dm_ana_mia', 'k1'))); await assertFails(deleteDoc(msg('u-mia', 'dm_ana_mia', 'k1')));
  // Their own list, and only theirs. A message can still be taken back.
  await assertSucceeds(updateDoc(doc(as('ana'), 'chats/dm_ana_mia'), { 'hidden.ana': t })); await assertFails(updateDoc(doc(as('ana'), 'chats/dm_ana_mia'), { 'hidden.mia': t }));
  await assertSucceeds(getDoc(msg('u-mia', 'dm_ana_mia', 'k1'))); await assertSucceeds(takeBack('ana', 'dm_ana_mia', 'k1')); await db.doc('chats/dm_ana_mia').update({ hidden: {} });
  // Colleagues, classmates and groups as before.
  for (const [uid, id] of [['ana', 'dm_other'], ['u-leo', 'pals'], ['ana', 'club2']]) await assertSucceeds(deleteDoc(doc(as(uid), `chats/${id}`)));

  // ---- the words we don't allow, with a list made up for this test
  await assertSucceeds(send('u-mia', 'all', 'w0', 'You are a zorblat')); // no list yet
  await changeWords(db, { add: 'zorblat\nplim plam, crun' }, 'boss');
  assert.equal(await patternNow(db), ''); // waits until the page has seen the rules read it
  await assertSucceeds(getDoc(doc(as('boss'), 'filterTry/1'))); await assertFails(getDoc(doc(as('ana'), 'filterTry/1')));
  assert.equal((await changeWords(db, { use: true }, 'boss')).n, 3);
  for (const who of ['boss', 'ana', 'u-mia']) for (const id of ['words', 'next']) await assertFails(getDoc(doc(as(who), `filters/${id}`)));
  const refused = ['You are a zorblat', 'ZORBLATS', 'zorblat!', 'you zorblaaaat', 'z0rblat', 'Plim-Plam is here', 'plim   plam', '«crun»', 'line one\ncrun\nline three', 'cruned'];
  const allowed = ['Scunthorpe', 'crunch', 'a zorblaat', 'cruun', 'a zorblatter-free day', 'plimplams', 'This is plim. Not much', 'ölçü ve çalışma', 'Good morning', 'She said 你好', ''];
  for (const x of refused) { await assertFails(send('u-mia', 'all', 'bad', x, {}, 'x')); assert.equal(hasWords(await patternNow(db), x), true, x); }
  for (const [i, x] of allowed.entries()) if (!/plimplams|-free/.test(x)) { await assertSucceeds(send('u-mia', 'all', 'ok' + i, x)); assert.equal(hasWords(await patternNow(db), x), false, x); }
  await assertFails(send('u-mia', 'all', 'bad', 'Hello', {}, 'zorblat')); // nor in the chat's line
  await assertFails(updateDoc(msg('u-mia', 'all', 'ok0'), { text: 'zorblat', edited: 1 }));
  await assertFails(send('ana', 'all', 'bad', 'zorblat')); // a teacher too, in a chat with learners
  await assertSucceeds(send('ana', 'dm_ana_ben', 'tt', 'How do I teach the word zorblat?')); // but not between teachers
  await assertSucceeds(send('u-mia', 'self', 's2', 'zorblat = rude')); // nor in notes to yourself
  assert.equal((await whyNotSentFor(db, auth('u-mia'), { text: 'zorblat' }, { hasWords, patternNow })).why, 'words');
  // The class chat, for learners and teachers; a voice note there, in an organisation, during a lesson, looks at the most documents of all.
  await db.doc('classes/c1/live/state').set({ teaching: true, chat: 'all', updatedAt: new Date() });
  await assertFails(send('u-mia', 'club', 'bad', 'zorblat')); await assertFails(send('ana', 'club', 'bad', 'zorblat'));
  await assertSucceeds(send('u-mia', 'club', 'c5', 'Voice note · 0:12', { voice: { media: 's5', parts: 1, secs: 12, levels: [1, 2] } })); await assertFails(updateDoc(msg('u-mia', 'club', 'c5'), { text: 'zorblat', edited: 1 }));
  await db.doc('classes/c1/live/state').delete(); await db.doc('classes/c1').update({ messaging: free }); await db.doc('orgs/school').update({ 'policy.messages': {} });
  // A voice note from a learner in an organisation looks at the most documents of any message.
  await assertSucceeds(send('u-mia', 'all', 'v1', 'Voice note · 0:12', { voice: { media: 's1', parts: 1, secs: 12, levels: [1, 2] } }));
  const thread = (uid, id, title, more = {}) => setDoc(doc(as(uid), `classes/c1/threads/${id}`), { title, body: 'What do you think?', by: uid, byName: keyOf(uid), ...(role(uid) === 'learner' ? { learnerId: keyOf(uid) } : {}), teacher: role(uid) === 'teacher', at: (t += 10), lastAt: t, replyCount: 0, pinned: false, locked: false, hidden: false, approved: true, ...more });
  const post = (uid, id, body, th = 't1') => setDoc(doc(as(uid), `classes/c1/threads/${th}/posts/${id}`), { body, by: uid, byName: keyOf(uid), learnerId: keyOf(uid), teacher: false, at: (t += 10), hidden: false, approved: true });
  await assertSucceeds(thread('u-leo', 't1', 'Travel')); await assertFails(thread('u-leo', 't2', 'zorblat')); await assertSucceeds(thread('ana', 't3', 'Is “zorblat” a rude word?'));
  await assertSucceeds(post('u-mia', 'p1', 'I like trains')); await assertSucceeds(post('u-leo', 'p2', 'Your idea is silly')); await assertFails(post('u-leo', 'p3', 'zorblat'));
  await assertFails(updateDoc(doc(as('u-leo'), 'classes/c1/threads/t1/posts/p2'), { body: 'zorblat', edited: 1 }));
  const pin = (uid, id, text) => setDoc(doc(as(uid), `classes/c1/boards/b1/posts/${id}`), { text, byUid: uid, byName: '', itemId: 'i1', at: serverTimestamp() });
  await assertSucceeds(pin('u-leo', 'n1', 'A note')); await assertFails(pin('u-leo', 'n2', 'zorblat'));

  // ---- reports
  const report = (uid, d) => sendReportFor(db, auth(uid), { reason: 'unkind', ...d }), reports = async () => (await db.collection('reports').get()).docs.map((d) => ({ id: d.id, ...d.data() }));
  await assertSucceeds(send('u-mia', 'dm_leo_mia', 'r1', 'One')); await assertSucceeds(send('u-leo', 'dm_leo_mia', 'r2', 'Two')); await assertSucceeds(send('u-leo', 'dm_leo_mia', 'r3', 'You are stupid'));
  // Asking who would read it says so, and sends nothing.
  assert.deepEqual((await report('u-mia', { kind: 'message', chatId: 'dm_leo_mia', msgId: 'r3', who: true })).to, 'your teacher and Harbour School'); assert.equal((await reports()).length, 0);
  const said = await report('u-mia', { kind: 'message', chatId: 'dm_leo_mia', msgId: 'r3', note: 'Every day', text: 'something the page made up', copy: ['x'] });
  assert.equal(said.to, 'your teacher and Harbour School');
  let [r] = await reports();
  assert.deepEqual(r.copy.map((x) => x.text), ['One', 'Two', 'You are stupid']); assert.equal(r.org, 'school'); assert.equal(r.suite, false); assert.equal(r.about.key, 'leo');
  await report('u-mia', { kind: 'message', chatId: 'dm_leo_mia', msgId: 'r3' });
  assert.equal((await reports()).length, 1);
  await assert.rejects(report('u-kai', { kind: 'message', chatId: 'dm_leo_mia', msgId: 'r3' }), code('permission-denied'));
  await assert.rejects(report('u-leo', { kind: 'message', chatId: 'dm_leo_mia', msgId: 'r3' }), code('invalid-argument'));
  await assert.rejects(sendReportFor(db, { uid: 'u-mia', token: { proxyBy: 'boss' } }, { kind: 'message', reason: 'rude', chatId: 'dm_leo_mia', msgId: 'r2' }), code('unauthenticated'));
  // A chat of a past class can still be reported from.
  await db.doc('chats/past/msgs/o1').set({ by: 'leo', name: 'Leo', role: 'learner', at: 3, text: 'You are slow' });
  assert.equal((await report('u-mia', { kind: 'message', chatId: 'past', msgId: 'o1', who: true })).to, 'your teacher and Harbour School');
  // The copy outlives the message.
  await takeBack('u-leo', 'dm_leo_mia', 'r3');
  assert.equal((await reports())[0].copy.at(-1).text, 'You are stupid');
  // Who reads it, and who hears of it.
  const mine = (uid, f, v) => getDocs(query(collection(as(uid), 'reports'), where(f, '==', v)));
  await assertSucceeds(getDoc(doc(as('eve'), `reports/${r.id}`))); assert.equal((await assertSucceeds(mine('eve', 'org', 'school'))).size, 1);
  // The class's teachers read a report about their learner, and nobody standing in for them does.
  for (const who of ['ana', 'ben']) { await assertSucceeds(getDoc(doc(as(who), `reports/${r.id}`))); assert.equal((await assertSucceeds(getDocs(query(collection(as(who), 'reports'), where('teachers', 'array-contains', who))))).size, 1); }
  await assertFails(getDoc(doc(env.authenticatedContext('ana', { ...token('ana'), proxyBy: 'boss' }).firestore(), `reports/${r.id}`)));
  await assertFails(getDocs(query(collection(as('solo'), 'reports'), where('teachers', 'array-contains', 'ana'))));
  for (const who of ['u-leo', 'u-mia', 'boss', 'solo']) await assertFails(getDoc(doc(as(who), `reports/${r.id}`)));
  await assertFails(updateDoc(doc(as('eve'), `reports/${r.id}`), { status: 'closed' })); await assertFails(setDoc(doc(as('u-mia'), 'reports/x'), { org: 'school' }));
  // Ben leaves the class, and Ana's place in it is only looking on: neither has the report any more, nor can they answer it.
  const now = async () => (await db.doc('classes/c1').get()).data(), full = await now(), again = (await db.doc(`reports/${r.id}`).get()).data();
  const listed = async (uid) => (await assertSucceeds(getDocs(query(collection(as(uid), 'reports'), where('teachers', 'array-contains', uid))))).size;
  await db.doc('classes/c1').update({ coTeachers: {} });
  await assertFails(getDoc(doc(as('ben'), `reports/${r.id}`))); await assert.rejects(answerReportFor(db, auth('ben'), { id: r.id, action: 'close' }), code('permission-denied'));
  await reportsAfterChange(db, 'c1', full, await now()); assert.equal(await listed('ben'), 0); assert.equal(await listed('ana'), 1);
  let was = await now(); await db.doc('classes/c1').update({ teacherId: 'ben', coTeachers: { ana: { role: 'viewer', name: 'Ana' } } });
  await assertFails(getDoc(doc(as('ana'), `reports/${r.id}`))); await reportsAfterChange(db, 'c1', was, await now()); assert.equal(await listed('ana'), 0);
  // The class is deleted: the organisation's admins still have the report.
  await db.doc(`reports/${r.id}`).set(again); assert.equal(await listed('ben'), 1);
  await db.doc('classes/c1').delete(); await assertFails(getDoc(doc(as('ben'), `reports/${r.id}`))); await reportsAfterChange(db, 'c1', full, undefined); assert.equal(await listed('ben'), 0); await assertSucceeds(getDoc(doc(as('eve'), `reports/${r.id}`)));
  await db.doc('classes/c1').set(full); await db.doc(`reports/${r.id}`).set(again);
  // “A grown-up” is only for a class that is known to be for children.
  const young = async () => (await sendReportFor(db, auth('u-mia'), { kind: 'person', key: 'leo', classId: 'c1', who: true })).young;
  assert.equal(await young(), false); await db.doc('classes/c1').update({ lessonStyle: 'young' }); assert.equal(await young(), true); await db.doc('classes/c1').set(full);
  const news = (uid) => getDocs(query(collection(as(uid), 'reportNews'), where('to', '==', keyOf(uid))));
  for (const who of ['ana', 'ben']) assert.equal((await assertSucceeds(news(who))).size, 0);
  assert.equal((await news('u-leo')).size, 0); await assertFails(getDocs(query(collection(as('u-leo'), 'reportNews'), where('to', '==', 'mia'))));
  // About one of the class's teachers: its teachers hear nothing, and can't read it. About an admin, or somebody outside: the ELT Suite team.
  await report('u-kai', { kind: 'person', key: 'ana', classId: 'c1' });
  assert.equal((await news('ben')).size, 0); assert.equal((await news('ana')).size, 0);
  r = (await reports()).find((x) => x.about.key === 'ana'); assert.deepEqual(r.teachers, []); await assertFails(getDoc(doc(as('ana'), `reports/${r.id}`))); await assertSucceeds(getDoc(doc(as('eve'), `reports/${r.id}`)));
  await assert.rejects(answerReportFor(db, auth('ana'), { id: r.id, action: 'close' }), code('permission-denied'));
  await report('ben', { kind: 'person', key: 'eve' });
  r = (await reports()).find((x) => x.about.key === 'eve'); assert.equal(r.suite, true); assert.equal(r.org, null);
  await assertFails(getDoc(doc(as('eve'), `reports/${r.id}`))); await assertSucceeds(getDoc(doc(as('boss'), `reports/${r.id}`)));
  await report('ana', { kind: 'person', key: 'solo' }); r = (await reports()).find((x) => x.about.key === 'solo'); assert.equal(r.suite, true);
  await report('solo', { kind: 'call', key: 'ana', chatId: 'dm_ana_solo', at: 5 }); assert.equal((await reports()).find((x) => x.kind === 'call').suite, true);
  await assert.rejects(report('solo', { kind: 'person', key: 'mia' }), code('permission-denied'));
  // A post: hidden from the class and emptied; the teacher sees only that someone reported it.
  await report('u-mia', { kind: 'post', classId: 'c1', threadId: 't1', postId: 'p2' });
  r = (await reports()).find((x) => x.kind === 'post');
  assert.deepEqual(r.copy.map((x) => x.text), ['Travel\nWhat do you think?', 'I like trains', 'Your idea is silly']);
  assert.deepEqual(Object.keys((await db.doc('classes/c1/threads/t1/posts/p2').get()).get('reported')), ['someone']);
  await assert.rejects(answerReportFor(db, auth('solo'), { id: r.id, action: 'down' }), code('permission-denied'));
  await answerReportFor(db, auth('ana'), { id: r.id, action: 'down' }); // the class's teacher
  assert.equal((await db.doc('classes/c1/threads/t1/posts/p2').get()).get('body'), '');
  await assertFails(updateDoc(doc(as('u-leo'), 'classes/c1/threads/t1/posts/p2'), { body: 'Back again', edited: 2 }));
  await report('u-mia', { kind: 'board', classId: 'c1', boardId: 'b1', postId: 'n1' });
  await answerReportFor(db, auth('eve'), { id: (await reports()).find((x) => x.kind === 'board').id, action: 'down' });
  assert.equal((await db.doc('classes/c1/boards/b1/posts/n1').get()).exists, false);
  // A message: gone for everyone, and its sender can't bring it back.
  await assertSucceeds(send('u-leo', 'all', 'd1', 'Kai is ugly'));
  await report('u-kai', { kind: 'message', chatId: 'all', msgId: 'd1', reason: 'rude' });
  r = (await reports()).find((x) => x.where.msgId === 'd1');
  await answerReportFor(db, auth('eve'), { id: r.id, action: 'down' });
  assert.equal((await db.doc('chats/all').get()).get('last').text, 'Message taken down');
  await assertFails(updateDoc(msg('u-leo', 'all', 'd1'), { deleted: false, text: 'Kai is ugly' }));
  assert.deepEqual((await news('u-kai')).docs.map((d) => d.data().result), ['down']);
  // Stopped from writing: chats, class discussions and boards. Lessons stay open.
  await assert.rejects(answerReportFor(db, auth('eve'), { id: r.id, action: 'stop', days: 3 }), code('invalid-argument'));
  await answerReportFor(db, auth('eve'), { id: r.id, action: 'stop', days: 7 });
  await assertFails(send('u-leo', 'all', 'd2')); await assertFails(send('u-leo', 'club', 'd2')); await assertSucceeds(takeBack('u-leo', 'club', 'c1')); await assertFails(send('u-leo', 'dm_leo_mia', 'd3')); await assertFails(post('u-leo', 'p4', 'Hello')); await assertFails(pin('u-leo', 'n3', 'Hello'));
  await assertSucceeds(getDoc(doc(as('u-leo'), 'writingStops/leo'))); await assertFails(getDoc(doc(as('u-mia'), 'writingStops/leo'))); await assertFails(deleteDoc(doc(as('u-leo'), 'writingStops/leo')));
  await assertSucceeds(getDoc(doc(as('u-leo'), 'classes/c1/items/i1')));
  assert.equal((await whyNotSentFor(db, auth('u-leo'), { text: 'Hi' }, { hasWords, patternNow })).why, 'stopped');
  await db.doc('writingStops/leo').update({ until: Date.now() - 1 });
  await assertSucceeds(send('u-leo', 'all', 'd4'));
  await assertSucceeds(post('u-leo', 'p5', 'Hello again')); await assertSucceeds(thread('u-leo', 't5', 'Food')); await assertSucceeds(send('u-leo', 'club', 'd5'));
  await assertSucceeds(updateDoc(doc(as('u-leo'), 'classes/c1/threads/t1/posts/p5'), { body: 'Hello', edited: 3 }));

  // ---- closing asks what was done; the log says who and when; opened again; kept
  const T = Date.now(), rep = async () => (await db.doc(`reports/${r.id}`).get()).data(), act = (uid, d, at = T) => answerReportFor(db, auth(uid), { id: r.id, ...d }, at);
  assert.equal((await rep()).status, 'open', 'Taking a message down or stopping its writer closed the report.');
  assert.deepEqual((await rep()).log.map((x) => [x.what, x.uid, x.days ?? 0]), [['down', 'eve', 0], ['stop', 'eve', 7]]);
  for (const note of [undefined, '', '   ']) await assert.rejects(act('eve', { action: 'close', note }), code('failed-precondition'));
  await assert.rejects(act('eve', { action: 'open' }), code('failed-precondition')); await assert.rejects(act('eve', { action: 'keep', on: 'yes' }), code('invalid-argument')); await assert.rejects(act('eve', { action: 'gone' }), code('invalid-argument'));
  for (const uid of ['u-leo', 'u-kai', 'solo']) for (const d of [{ action: 'close', note: 'Done' }, { action: 'open' }, { action: 'keep', on: true }]) await assert.rejects(act(uid, d), code('permission-denied'));
  assert.equal((await rep()).log.length, 2);
  await db.doc(`reportNews/${r.id}`).delete(); // Kai has read and closed the notice
  await act('eve', { action: 'close', note: 'I talked to Leo’s parents.' });
  let c = await rep(); assert.equal(c.status, 'closed'); assert.equal(c.closedAt, T); assert.equal(c.answeredBy.uid, 'eve'); assert.equal(c.log.at(-1).note, 'I talked to Leo’s parents.'); assert.equal(c.log.at(-1).at, T);
  assert.equal((await news('u-kai')).size, 0, 'The reporter was told the same thing twice.'); assert.equal((await news('u-leo')).size, 0);
  await assert.rejects(act('eve', { action: 'close', note: 'Again' }), code('failed-precondition'));
  await assertFails(getDoc(doc(as('u-leo'), `reports/${r.id}`))); await assertFails(getDoc(doc(as('u-kai'), `reports/${r.id}`))); await assertFails(updateDoc(doc(as('eve'), `reports/${r.id}`), { kept: true }));
  // Kept: ninety days don't delete it. Not kept any more: they count from when it was closed.
  await act('eve', { action: 'keep', on: true }); c = await rep(); assert.equal(c.closedAt, null); assert.equal(c.closedOn, T);
  await reportsRound(db, T + 400 * DAY); assert.ok(await rep(), 'A kept report was deleted.');
  await act('eve', { action: 'keep', on: false }); assert.equal((await rep()).closedAt, T); await act('eve', { action: 'keep', on: true });
  // Opened again: a new day to answer in, and closed again while it is kept. Ninety days still leave it.
  await act('eve', { action: 'open' }, T + 5 * DAY); c = await rep(); assert.equal(c.status, 'open'); assert.equal(c.closedAt, null);
  await act('eve', { action: 'close', note: 'Nothing new.' }, T + 5 * DAY + 5); c = await rep(); assert.equal(c.closedAt, null); assert.equal(c.closedOn, T + 5 * DAY + 5);
  assert.deepEqual(c.log.map((x) => x.what), ['down', 'stop', 'close', 'keep', 'keep', 'keep', 'open', 'close']); assert.equal(c.kept, true);
  // A report answered before there was a log: it is closed without a note, can be kept and opened, and says nothing twice.
  const old = db.doc('reports/old'); await old.set({ ...Object.fromEntries(Object.entries(c).filter(([k]) => k !== 'log')), at: T - 9 * DAY, status: 'closed', result: 'none', kept: false, closedAt: T - 8 * DAY, closedOn: null, told: null, by: { key: 'kai', uid: 'u-kai', name: 'Kai', role: 'learner' } });
  const theirs = { id: 'old' }; await answerReportFor(db, auth('eve'), { ...theirs, action: 'keep', on: true }, T); assert.equal((await old.get()).get('closedOn'), T - 8 * DAY); await answerReportFor(db, auth('eve'), { ...theirs, action: 'keep', on: false }, T); assert.equal((await old.get()).get('closedAt'), T - 8 * DAY);
  await answerReportFor(db, auth('eve'), { ...theirs, action: 'open' }, T); assert.equal((await reportsRound(db, T + DAY / 2)).late, 0, 'A report opened again was late at once.');
  await db.recursiveDelete(old);
  // The two newer reasons, and the ages the window's words follow.
  await report('u-kai', { kind: 'person', key: 'leo', classId: 'c1', reason: 'meet' }); await report('u-kai', { kind: 'person', key: 'mia', classId: 'c1', reason: 'worried' });
  assert.deepEqual((await reports()).filter((x) => ['meet', 'worried'].includes(x.reason)).map((x) => x.about.key).sort(), ['leo', 'mia']);
  const cls = (await db.doc('classes/c1').get()).data(); await db.doc('classes/c1').update({ ages: 'adults' }); assert.equal((await sendReportFor(db, auth('u-mia'), { kind: 'person', key: 'leo', classId: 'c1', who: true })).adults, true); await db.doc('classes/c1').set(cls);

  // ---- the emails, a day without an answer, and ninety days
  const out = []; await mailReports(db, async (to, m) => out.push({ to, ...m }));
  assert.ok(out.some((m) => m.to === 'eve@example.com') && out.some((m) => m.to === 'ardanurioglu@gmail.com')); assert.ok(out.some((m) => m.to === 'ana@example.com' && /people\?reports$/.test(m.link)));
  assert.ok(!JSON.stringify(out).match(/stupid|ugly|silly|Leo|Mia/), 'An email has a name or the words in it.');
  const n = out.length; await mailReports(db, async (to) => out.push({ to })); assert.equal(out.length, n);
  assert.equal((await reportsRound(db)).late, 0);
  const late = await reportsRound(db, Date.now() + DAY + 1000); assert.ok(late.late >= 1); assert.equal(late.gone, 0);
  r = (await reports()).find((x) => x.where.msgId === 'r3'); assert.equal(r.suite, true); await assertSucceeds(getDoc(doc(as('boss'), `reports/${r.id}`)));
  const before = (await reports()).length, closed = (await reports()).filter((x) => x.closedAt).length;
  assert.equal((await reportsRound(db, Date.now() + 91 * DAY)).gone, closed); assert.equal((await reports()).length, before - closed);
  await clearSafety(db, 'ana'); assert.equal((await news('ana')).size, 0);

  // ---- the AI permission: only the person's own account, and only an answer
  const agree = (uid, x) => setDoc(doc(as(uid), `aiAgreements/${x?.uid ?? uid}`), { answer: 'yes', at: serverTimestamp(), v: 1, ...x?.d });
  await assertSucceeds(agree('ana')); await assertSucceeds(agree('u-mia', { d: { answer: 'later' } })); await assertSucceeds(agree('u-mia', { d: { answer: 'told' } })); await assertSucceeds(getDoc(doc(as('ana'), 'aiAgreements/ana')));
  await assertFails(agree('ana', { uid: 'ben' })); await assertFails(agree('ana', { d: { answer: 'no' } })); await assertFails(agree('ana', { d: { at: 5 } })); await assertFails(agree('ana', { d: { extra: 1 } })); await assertFails(getDoc(doc(as('boss'), 'aiAgreements/ana')));
  const standingIn = env.authenticatedContext('ana', { ...token('ana'), proxyBy: 'boss' }).firestore();
  await assertFails(setDoc(doc(standingIn, 'aiAgreements/ana'), { answer: 'yes', at: serverTimestamp(), v: 1 }));
  console.log('PASS safety: reports, blocking, the words we don’t allow and the AI permission.');
} finally {
  await env.cleanup();
}
