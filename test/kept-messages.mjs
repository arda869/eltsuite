// What a deleted or changed message said, kept for thirty days for a report (functions/messaging/kept.js), against the real
// rules and the server's own work.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, collectionGroup, deleteDoc, doc, getDoc, getDocs, increment, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import { changeKept } from './kept-copy.mjs';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const projectId = 'demo-kept', require = createRequire(new URL('../functions/package.json', import.meta.url));
require('firebase-admin/app').initializeApp({ projectId });
const { getFirestore, Timestamp } = require('firebase-admin/firestore'), db = getFirestore();
const { clearOldCopies, KEPT_FOR, movePictures } = await import('../functions/messaging/kept.js');
const { clearFile, clearVoice } = await import('../functions/messaging/voice-notes.js');
const { checkMessage } = await import('../functions/messaging/class-check.js');
const { eraseChat } = await import('../functions/messaging/class-shut.js');
const { answerReportFor, clearSafety, sendReportFor, takeDownMessage } = await import('../functions/safety/reports.js');
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
await env.clearFirestore();
const DAY = 24 * 3600e3;
try {
  const put = (o) => Promise.all(Object.entries(o).map(([k, v]) => db.doc(k).set(v)));
  const learner = (id) => ({ role: 'learner', learnerId: id, classId: 'c1', displayName: id });
  const chat = (kind, by, roles, more) => ({ kind, createdBy: by, classId: 'c1', members: Object.keys(roles), names: Object.fromEntries(Object.keys(roles).map((k) => [k, k])), roles, lastAt: 1, ...more });
  await put({
    'users/ana': { role: 'teacher' }, 'users/ben': { role: 'teacher' }, 'users/eve': { role: 'teacher' }, 'accounts/ana': { org: 'school' }, 'accounts/ben': { org: 'school' }, 'accounts/eve': { org: 'school' },
    'users/u-mia': learner('mia'), 'users/u-leo': learner('leo'), 'users/u-kai': learner('kai'),
    'classes/c1': { name: 'B1 Evening', teacherId: 'ana', coTeachers: { ben: { role: 'co', name: 'Ben' } }, org: 'school', status: 'active', messaging: { mode: 'free', classChat: true, no: [] } },
    ...Object.fromEntries(['mia', 'leo', 'kai'].flatMap((k) => [[`classes/c1/learners/${k}`, { name: k }], [`classes/c1/members/u-${k}`, { learnerId: k }]])),
    'orgs/school': { name: 'Harbour School', adminEmails: ['eve@example.com'], teachers: { ana: {}, ben: {}, eve: {} }, policy: {} }, 'orgs/school/shown/messages': { voiceNotes: true },
    'chats/dm': chat('dm', 'ana', { ana: 'teacher', mia: 'learner' }), 'chats/peers': chat('dm', 'leo', { leo: 'learner', mia: 'learner' }), 'chats/staff': chat('dm', 'ana', { ana: 'teacher', ben: 'teacher' }),
    'chats/all': chat('group', 'class', { ana: 'teacher', ben: 'teacher', mia: 'learner', leo: 'learner', kai: 'learner' }), 'chats/club': chat('group', 'ana', { ana: 'teacher', mia: 'learner', leo: 'learner' }),
  });
  const token = (uid) => (uid.startsWith('u-') ? { email: `${uid}@learners.lesson-lit.firebaseapp.com`, email_verified: true } : { email: uid === 'boss' ? 'ardanurioglu@gmail.com' : `${uid}@example.com`, email_verified: true });
  const as = (uid) => env.authenticatedContext(uid, token(uid)).firestore(), auth = (uid) => ({ uid, token: token(uid) }), keyOf = (uid) => uid.replace(/^u-/, '');
  let t = Date.now() - 1000;
  const words = (text) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });
  const send = (uid, c, id, text, more = {}) => { const f = as(uid), b = writeBatch(f), by = keyOf(uid), at = (t += 10); b.set(doc(f, `chats/${c}/msgs/${id}`), { by, name: by, role: uid.startsWith('u-') ? 'learner' : 'teacher', at, text, content: words(text), blocks: 0, mentions: [], ...more }); b.update(doc(f, `chats/${c}`), { lastAt: at, last: { id, text, name: by, by, mentions: [] }, [`seen.${by}`]: at }); return b.commit(); };
  const msg = (uid, c, id) => doc(as(uid), `chats/${c}/msgs/${id}`), GONE = { deleted: true, content: null, text: '', key: {}, share: null, blocks: 0 };
  const change = (uid, c, id, patch, copy) => { const m = msg(uid, c, id); return changeKept(m, patch, (b) => b.update(doc(m.firestore, `chats/${c}`), { searchRev: increment(1), last: { id, text: patch.text || 'Message deleted', name: keyOf(uid), by: keyOf(uid), mentions: [], ...(patch.deleted ? { deleted: true } : {}) } }), copy); };
  const kept = async (c) => (await db.collection(`chats/${c}/keptMsgs`).get()).docs, edit = (text) => ({ text, content: words(text), blocks: 0, key: {}, edited: Date.now(), has: [] });

  // ---- no delete or change without the copy, and it says exactly what the message said
  for (const [uid, c] of [['u-mia', 'dm'], ['ana', 'dm'], ['u-mia', 'all'], ['ana', 'club']]) {
    const id = `${keyOf(uid)}-${c}`; await assertSucceeds(send(uid, c, id, 'You are stupid'));
    await assertFails(updateDoc(msg(uid, c, id), GONE)); await assertFails(updateDoc(msg(uid, c, id), edit('Hello'))); await assertFails(updateDoc(msg(uid, c, id), { ...GONE, kept: 1 })); await assertFails(deleteDoc(msg(uid, c, id)));
    await assertFails(change(uid, c, id, GONE, (x) => ({ ...x, text: 'Something nice' }))); await assertFails(change(uid, c, id, GONE, (x) => ({ ...x, copy: { ...x.copy, gone: false } }))); await assertFails(change(uid, c, id, GONE, (x) => ({ ...x, copy: { ...x.copy, at: Timestamp.fromMillis(1).toDate() } })));
    await assertFails(change(uid, c, id, GONE, ({ content, ...x }) => x));
    await assertSucceeds(change(uid, c, id, edit('You are nice'))); await assertSucceeds(change(uid, c, id, GONE));
    const l = await kept(c); assert.deepEqual(l.filter((d) => d.get('copy.msg') === id).map((d) => [d.id, d.get('text'), d.get('copy.gone')]), [[`${id}_1`, 'You are stupid', false], [`${id}_2`, 'You are nice', true]]);
    // A copy alone, a second one, and one of somebody else's message.
    await assertFails(setDoc(doc(as(uid), `chats/${c}/keptMsgs/${id}_9`), { ...(await getDoc(msg(uid, c, id))).data(), copy: { msg: id, at: serverTimestamp(), gone: true } }));
  }
  // Undo brings a message back: nothing to keep then, and the next change is kept again.
  await assertSucceeds(updateDoc(msg('u-mia', 'dm', 'mia-dm'), { deleted: false, ...edit('You are nice') })); await assertFails(updateDoc(msg('u-mia', 'dm', 'mia-dm'), GONE)); await assertSucceeds(change('u-mia', 'dm', 'mia-dm', GONE));
  // Only the sender changes a message; reactions need no copy.
  await send('u-mia', 'dm', 'm2', 'Second'); await assertFails(change('ana', 'dm', 'm2', GONE)); await assertSucceeds(updateDoc(msg('ana', 'dm', 'm2'), { 'reactions.thumbsup': ['ana'] }));
  // Chats of teachers, and of learners, are as they were.
  await send('ana', 'staff', 's1', 'Hi'); await assertSucceeds(updateDoc(msg('ana', 'staff', 's1'), GONE)); await assertFails(change('ana', 'staff', 's1', edit('x')));
  await send('u-leo', 'peers', 'p1', 'Hi'); await assertSucceeds(updateDoc(msg('u-leo', 'peers', 'p1'), GONE)); assert.equal((await kept('staff')).length + (await kept('peers')).length, 0);

  // ---- nobody reads them
  await db.doc('chats/dm/keptMedia/x').set({ data: 'AAAA' });
  for (const uid of ['ana', 'u-mia', 'eve', 'boss', 'u-kai', 'ben']) {
    const f = as(uid); await assertFails(getDoc(doc(f, 'chats/dm/keptMsgs/mia-dm_1'))); await assertFails(getDocs(collection(f, 'chats/dm/keptMsgs'))); await assertFails(getDocs(query(collectionGroup(f, 'keptMsgs'), where('by', '==', keyOf(uid)))));
    await assertFails(getDoc(doc(f, 'chats/dm/keptMedia/x'))); await assertFails(deleteDoc(doc(f, 'chats/dm/keptMsgs/mia-dm_1'))); await assertFails(updateDoc(doc(f, 'chats/dm/keptMsgs/mia-dm_1'), { text: '' })); await assertFails(setDoc(doc(f, 'chats/dm/keptMedia/y'), { data: '' }));
  }

  // ---- a report carries the copies that belong to it
  const report = (uid, d) => sendReportFor(db, auth(uid), { reason: 'unkind', chatId: 'club', ...d }), reports = async () => (await db.collection('reports').get()).docs, about = async (id) => (await reports()).find((d) => d.get('where.msgId') === id);
  const picture = { type: 'doc', content: [{ type: 'picture', attrs: { src: 'media:pic1' } }, { type: 'picture', attrs: { src: 'https://media.giphy.com/a.gif' } }] };
  await put({ 'chats/club/media/pic1': { data: 'data:image/png;base64,AAAA' }, 'chats/club/media/f1': { kind: 'file', parts: 2, msg: 'file' }, 'chats/club/media/f1_p0': { data: 'AAAA' }, 'chats/club/media/f1_p1': { data: 'BBBB' }, 'chats/club/media/v1': { kind: 'audio', parts: 1, msg: 'voice' }, 'chats/club/media/v1_p0': { data: 'CCCC' } });
  await assertSucceeds(send('u-leo', 'club', 'before', 'Earlier words')); await assertSucceeds(change('u-leo', 'club', 'before', GONE));
  const at = () => (t += 10);
  await put({ 'chats/club/msgs/bad': { by: 'leo', name: 'Leo', role: 'learner', at: at(), text: 'Ugly picture', content: picture, blocks: 1 }, 'chats/club/msgs/file': { by: 'leo', name: 'Leo', role: 'learner', at: at(), text: 'a.pdf', content: null, blocks: 0, att: { media: 'f1', name: 'a.pdf', size: 6, parts: 2 } }, 'chats/club/msgs/voice': { by: 'leo', name: 'Leo', role: 'learner', at: at(), text: 'Voice note', content: null, blocks: 0, voice: { media: 'v1', parts: 1, secs: 3 } } });
  await assertSucceeds(change('u-leo', 'club', 'bad', edit('Milder'))); await assertSucceeds(change('u-leo', 'club', 'bad', GONE)); await assertSucceeds(change('u-leo', 'club', 'file', { ...GONE, att: null })); await assertSucceeds(change('u-leo', 'club', 'voice', { ...GONE, voice: null }));
  // The picture, the file and the sound leave everybody's reach once Undo has gone.
  assert.equal(await movePictures(db, 'club', 'bad', { content: picture }, { content: null }), true); await clearFile(db, 'club', 'file', { media: 'f1' }, { wait: 0 }); await clearVoice(db, 'club', 'voice', { media: 'v1', parts: 1 }, { wait: 0 });
  assert.equal((await db.collection('chats/club/media').get()).size, 0); assert.deepEqual((await db.collection('chats/club/keptMedia').get()).docs.map((d) => d.id).sort(), ['f1', 'f1_p0', 'f1_p1', 'pic1', 'v1', 'v1_p0']);
  await report('u-mia', { kind: 'message', msgId: 'bad' }); let r = await about('bad');
  assert.deepEqual(r.get('copy').map((l) => [l.text, l.was ?? '', !!l.target]).slice(-3), [['Earlier words', 'deleted', false], ['Ugly picture', 'changed', false], ['Milder', 'deleted', true]]);
  const first = r.get('copy').at(-2); assert.deepEqual(first.pictures, ['pic1']); assert.deepEqual(first.gifs, ['https://media.giphy.com/a.gif']); assert.ok(Date.now() - first.wasAt < 60e3);
  assert.equal((await r.ref.collection('media').doc('pic1').get()).get('data'), 'data:image/png;base64,AAAA'); await assertFails(getDoc(doc(as('u-mia'), r.ref.path))); await assertSucceeds(getDoc(doc(as('ana'), r.ref.path))); await assertSucceeds(getDoc(doc(as('eve'), `${r.ref.path}/media/pic1`)));
  await report('u-mia', { kind: 'message', msgId: 'file' }); r = await about('file'); assert.deepEqual(r.get('copy').at(-1).file, { name: 'a.pdf', size: 6, parts: ['f1_p0', 'f1_p1'] }); assert.equal((await r.ref.collection('media').doc('f1_p1').get()).get('data'), 'BBBB');
  await report('u-mia', { kind: 'message', msgId: 'voice' }); r = await about('voice'); assert.deepEqual(r.get('voice'), { secs: 3, parts: ['voice_p0'] });
  await report('u-mia', { kind: 'person', key: 'leo' }); r = (await reports()).find((d) => d.get('kind') === 'person'); assert.deepEqual(r.get('copy').map((l) => l.text), ['Earlier words', 'Ugly picture', 'Milder', 'a.pdf', 'Voice note']);

  // ---- what our server takes back is kept too, before a report comes
  await send('u-leo', 'club', 'down', 'Taken words'); await takeDownMessage(db, 'club', 'down'); assert.equal((await db.doc('chats/club/keptMsgs/down_1').get()).get('text'), 'Taken words');
  await db.doc('classes/c1').update({ 'messaging.no': ['pictures'] }); const now = { by: 'leo', name: 'Leo', role: 'learner', at: at(), text: 'P', content: picture, blocks: 1 }; await db.doc('chats/club/msgs/auto').set(now);
  if (await checkMessage(db, 'club', 'auto', now)) assert.equal((await db.doc('chats/club/keptMsgs/auto_1').get()).get('copy.taken'), true); else assert.fail('the picture wasn’t taken back');

  // ---- thirty days, then gone for good; a report keeps its own
  assert.deepEqual(await clearOldCopies(db, Date.now() + KEPT_FOR - DAY), { copies: 0, media: 0 }); assert.ok((await clearOldCopies(db, Date.now() + KEPT_FOR + DAY)).copies > 10);
  for (const g of ['keptMsgs']) assert.equal((await db.collectionGroup(g).get()).size, 0); assert.equal((await db.collection('chats/club/keptMedia').get()).size, 0);
  assert.equal((await about('bad')).get('copy').at(-1).text, 'Milder'); assert.equal((await (await about('file')).ref.collection('media').get()).size, 2);
  // A picture another message still shows stays with it.
  await put({ 'chats/club/media/pic2': { data: 'x' }, 'chats/club/msgs/a1': { by: 'leo', role: 'learner', at: 1, text: '', content: null, deleted: true, kept: 1 }, 'chats/club/msgs/a2': { by: 'leo', role: 'learner', at: 2, text: '', content: { attrs: { src: 'media:pic2' } } }, 'chats/club/keptMsgs/a1_1': { by: 'leo', content: { attrs: { src: 'media:pic2' } }, copy: { msg: 'a1', at: Timestamp.fromMillis(1), gone: true } } });
  await movePictures(db, 'club', 'a1', { content: { attrs: { src: 'media:pic2' } } }, { content: null }); await clearOldCopies(db); assert.ok((await db.doc('chats/club/media/pic2').get()).exists);

  // ---- they go with the account of who wrote them, and with the chat
  await send('u-kai', 'all', 'k1', 'Mine'); await change('u-kai', 'all', 'k1', GONE); await send('u-mia', 'all', 'k2', 'Hers'); await change('u-mia', 'all', 'k2', GONE);
  await clearSafety(db, 'kai'); assert.deepEqual((await kept('all')).map((d) => d.get('text')), ['Hers']); await eraseChat(db, db.doc('chats/all')); assert.equal((await kept('all')).length, 0);
  console.log('Kept messages: copies only with the change, read by nobody, carried by reports, gone after thirty days');
} finally { await env.cleanup(); }
