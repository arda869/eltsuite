// Send later against the real rules and the server's own work: who can write one, who can see that one waits, and what
// happens when its time comes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, collectionGroup, deleteDoc, deleteField, doc, getDoc, getDocs, orderBy, query, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const projectId = process.env.GCLOUD_PROJECT || 'demo-guides', require = createRequire(new URL('../functions/package.json', import.meta.url));
require('firebase-admin/app').initializeApp({ projectId });
const { getFirestore, Timestamp } = require('firebase-admin/firestore'), db = getFirestore();
const { sendDue, sendOne, WHY } = await import('../functions/messaging/later.js');
const { clearLater } = await import('../functions/messaging/later-clear.js');
const { eraseChat } = await import('../functions/messaging/class-shut.js');
const { patternOf } = await import('../functions/safety/words.js');
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
await env.clearFirestore();
const HOUR = 3600e3, say = (text) => ({ text, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] } });
try {
  const put = (o) => Promise.all(Object.entries(o).map(([k, v]) => db.doc(k).set(v)));
  await put({
    'users/ana': { role: 'teacher' }, 'users/ben': { role: 'teacher' }, 'users/eve': { role: 'teacher' }, 'accounts/ana': {}, 'accounts/ben': {}, 'accounts/eve': {},
    'users/u-mia': { role: 'learner', learnerId: 'mia', classId: 'c1' }, 'users/u-leo': { role: 'learner', learnerId: 'leo', classId: 'c1' },
    'classes/c1': { teacherId: 'ana', messaging: { mode: 'free' } },
    'chats/one': { kind: 'group', title: 'One', createdBy: 'ana', classId: 'c1', members: ['ana', 'ben', 'mia', 'leo'], names: { ana: 'Ana', ben: 'Ben', mia: 'Mia', leo: 'Leo' }, roles: { ana: 'teacher', ben: 'teacher', mia: 'learner', leo: 'learner' }, lastAt: 1 },
    'chats/dm_ana_ben': { kind: 'dm', createdBy: 'ana', members: ['ana', 'ben'], names: { ana: 'Ana', ben: 'Ben' }, roles: { ana: 'teacher', ben: 'teacher' }, lastAt: 1 },
  });
  const as = (uid) => env.authenticatedContext(uid, uid.startsWith('u-') ? { email: `${uid}@learners.lesson-lit.firebaseapp.com`, email_verified: true } : { email: `${uid}@example.com`, email_verified: true }).firestore();
  const wait = (by, at, more = {}) => { const learner = by === 'mia' || by === 'leo'; return { by, chat: 'one', title: 'One', name: by, role: learner ? 'learner' : 'teacher', made: Date.now(), at, due: at, mentions: [], replyTo: null, ...say('See you at three.'), ...(learner ? { has: [] } : {}), ...more }; };
  const later = (uid, id) => doc(as(uid), 'laterMessages/' + id), soon = Date.now() + HOUR;

  // ---- who may write one
  await assertSucceeds(setDoc(later('ana', 'a1'), wait('ana', soon)));
  await assertSucceeds(setDoc(later('u-mia', 'm1'), wait('mia', soon)));
  await assertFails(setDoc(later('eve', 'e1'), wait('eve', soon))); // not in the chat
  await assertFails(setDoc(later('ben', 'b1'), wait('ana', soon))); // as somebody else
  await assertFails(setDoc(later('u-mia', 'm2'), wait('mia', soon, { role: 'teacher' })));
  await assertFails(setDoc(later('u-mia', 'm2'), wait('mia', soon, { has: ['files'] })));
  for (const bad of [{ at: Date.now() - 1, due: Date.now() - 1 }, { at: Date.now() + 400 * 24 * HOUR, due: Date.now() + 400 * 24 * HOUR }, { due: Date.now() - 1 }, { text: '' }, { voice: {} }, { why: 'x' }]) await assertFails(setDoc(later('ana', 'a2'), wait('ana', soon, bad)));

  // ---- nobody else can read one, count one or find that one waits
  await assertSucceeds(getDoc(later('ana', 'a1')));
  await assertSucceeds(getDocs(query(collection(as('ana'), 'laterMessages'), where('by', '==', 'ana'))));
  for (const uid of ['ben', 'u-mia', 'u-leo', 'eve']) {
    const f = as(uid);
    await assertFails(getDoc(doc(f, 'laterMessages/a1')));
    await assertFails(getDocs(collection(f, 'laterMessages')));
    await assertFails(getDocs(query(collection(f, 'laterMessages'), where('by', '==', 'ana'))));
    await assertFails(getDocs(query(collection(f, 'laterMessages'), where('chat', '==', 'one'))));
    await assertFails(getDocs(query(collectionGroup(f, 'laterMessages'), where('chat', '==', 'one'))));
    await assertFails(updateDoc(doc(f, 'laterMessages/a1'), { text: 'x' }));
    await assertFails(deleteDoc(doc(f, 'laterMessages/a1')));
  }
  await assertFails(getDocs(query(collection(as('ana'), 'laterMessages'), where('chat', '==', 'one')))); // also not their own that way
  assert.deepEqual((await getDocs(collection(as('ben'), 'chats/one/msgs'))).size, 0);
  assert.equal((await db.doc('chats/one').get()).get('lastAt'), 1, 'the chat says nothing about it');

  // ---- changing it, and sending it now, by hand
  await assertSucceeds(updateDoc(later('ana', 'a1'), { ...say('See you at four.'), at: soon + 1000, due: soon + 1000, why: deleteField() }));
  await assertFails(updateDoc(later('ana', 'a1'), { chat: 'dm_ana_ben' }));
  const now = (uid, by, id, mid) => { const f = as(uid), b = writeBatch(f), at = Date.now(); b.delete(doc(f, 'laterMessages/' + id)); b.set(doc(f, 'chats/one/msgs/' + mid), { by, name: by, role: by === 'mia' ? 'learner' : 'teacher', at, ...say('See you at four.'), blocks: 0, mentions: [], ...(by === 'mia' ? { has: [] } : {}) }); b.update(doc(f, 'chats/one'), { lastAt: at, last: { id: mid, text: 'See you at four.', name: by, by, mentions: [] }, [`seen.${by}`]: at }); return b.commit(); };
  await assertSucceeds(now('ana', 'ana', 'a1', 'hand'));
  await assertFails(now('ana', 'ana', 'a1', 'hand2')); // it had gone already
  await db.doc('laterMessages/m3').set(wait('mia', soon));
  await assertSucceeds(now('u-mia', 'mia', 'm3', 'hand3'));

  // ---- its time comes
  const at = Date.now() + 2 * HOUR, msgs = async () => (await db.collection('chats/one/msgs').get()).docs.map((d) => d.id).sort();
  assert.equal(await sendDue(db, undefined, soon - 60e3), 0, 'nothing before its time');
  await db.doc('laterMessages/m1').update({ mentions: ['ana', 'gone'] });
  await db.doc('chats/one').update({ 'seen.mia': 7 });
  // Two runs at the same time: once.
  assert.equal((await Promise.all([sendDue(db, undefined, at), sendDue(db, undefined, at)])).reduce((a, b) => a + b), 1);
  assert.deepEqual(await msgs(), ['hand', 'hand3', 'm1']);
  const m = (await db.doc('chats/one/msgs/m1').get()).data(), c = (await db.doc('chats/one').get()).data();
  assert.deepEqual([m.by, m.name, m.role, m.at, m.text, m.mentions, m.has], ['mia', 'Mia', 'learner', at, 'See you at three.', ['ana'], []]);
  assert.deepEqual([c.lastAt, c.last.id, c.last.by, c.last.text, c.seen.mia], [at, 'm1', 'mia', 'See you at three.', 7], 'what the writer hasn’t read stays unread');
  assert.equal((await db.doc('laterMessages/m1').get()).exists, false);
  assert.equal(await sendOne(db, db.doc('laterMessages/m1'), at), null);
  await assertSucceeds(getDocs(query(collection(as('u-leo'), 'chats/one/msgs'), orderBy('at'))));

  // ---- it can't go now: the reason, and the words stay
  const told = [], tell = async (r) => void told.push(r);
  const refused = async (why, by, before, after, more = {}) => {
    await db.doc('laterMessages/x').set(wait(by, at - 1, more));
    await before();
    assert.equal(await sendDue(db, tell, at), 0, why);
    const l = (await db.doc('laterMessages/x').get()).data();
    assert.deepEqual([l.why, l.due, l.text], [WHY[why], undefined, more.text ?? 'See you at three.'], why);
    assert.deepEqual(told.pop(), { by, chat: more.chat ?? 'one', why: WHY[why] });
    assert.equal(await sendDue(db, tell, at + HOUR), 0, 'not tried again by itself');
    assert.equal(told.length, 0);
    await after();
  };
  const chat = db.doc('chats/one'), cls = db.doc('classes/c1'), { FieldValue } = require('firebase-admin/firestore'), none = () => {};
  await refused('gone', 'leo', () => chat.update({ members: ['ana', 'ben', 'mia'] }), () => chat.update({ members: ['ana', 'ben', 'mia', 'leo'] }));
  await refused('shut', 'ana', () => chat.update({ shut: { why: 'archived', name: 'B1' } }), () => chat.update({ shut: FieldValue.delete() }));
  await refused('off', 'mia', () => cls.update({ 'messaging.mode': 'off' }), () => cls.update({ 'messaging.mode': 'free' }));
  await refused('who', 'mia', () => cls.update({ 'messaging.mode': 'teacher' }), () => cls.update({ 'messaging.mode': 'free' }));
  await refused('stopped', 'mia', () => db.doc('writingStops/mia').set({ until: at + HOUR }), () => db.doc('writingStops/mia').delete());
  await refused('stopped', 'ben', () => db.doc('accounts/ben').set({ suspended: true }), () => db.doc('accounts/ben').set({}));
  await refused('reach', 'ana', () => db.doc('blockedPairs/ana_ben').set({ by: { ben: true } }), () => db.doc('blockedPairs/ana_ben').delete(), { chat: 'dm_ana_ben' });
  await refused('words', 'mia', () => db.doc('filters/words').set({ plain: patternOf(['zork']), pattern: `(?s).*${patternOf(['zork'])}.*` }), none, say('You zork.'));
  await refused('words', 'mia', none, () => db.doc('filters/words').delete(), { ...say('You zork.'), text: 'Hello.' });
  await refused('kinds', 'mia', () => cls.update({ 'messaging.no': ['links'] }), () => cls.update({ 'messaging.no': [] }), say('Look at https://example.com'));
  // The class chat, in a lesson where only the teacher writes.
  await db.doc('chats/class').set({ kind: 'group', createdBy: 'class', classId: 'c1', title: 'Class', members: ['ana', 'mia'], names: { ana: 'Ana', mia: 'Mia' }, roles: { ana: 'teacher', mia: 'learner' }, lastAt: 1 });
  await refused('teachers', 'mia', () => db.doc('classes/c1/live/state').set({ teaching: true, chat: 'teachers', updatedAt: Timestamp.fromMillis(at) }), () => db.doc('classes/c1/live/state').delete(), { chat: 'class' });

  // ---- its writer changes one that couldn't go, and it goes
  const again = Date.now() + HOUR;
  await assertSucceeds(updateDoc(later('u-mia', 'x'), { ...say('Hello again.'), has: [], at: again, due: again, why: deleteField() }));
  assert.equal(await sendDue(db, tell, again), 1);

  // ---- they go with the person's account, and with the chat
  await put({ 'laterMessages/p1': wait('mia', soon), 'laterMessages/p2': wait('ana', soon), 'laterMessages/p3': wait('ana', soon, { chat: 'dm_ana_ben' }) });
  await clearLater(db, 'by', 'mia');
  assert.deepEqual((await db.collection('laterMessages').get()).docs.map((d) => d.id).sort(), ['p2', 'p3']);
  await eraseChat(db, db.doc('chats/one'));
  assert.deepEqual((await db.collection('laterMessages').get()).docs.map((d) => d.id), ['p3']);
  await assertSucceeds(deleteDoc(later('ana', 'p3')));
  console.log('Send later: rules and the server’s work pass.');
} finally { await env.cleanup(); }
