// The chat every class has, kept by our server (functions/messaging/class-chat.js), against a real database.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const projectId = 'demo-class-chat', require = createRequire(new URL('../functions/package.json', import.meta.url));
require('firebase-admin/app').initializeApp({ projectId });
const db = require('firebase-admin/firestore').getFirestore();
await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: 'DELETE' });
const { classChatFor, classChatLearner, classChatsOfOrg, openClassChatsFor } = await import('../functions/messaging/class-chat.js');
const { checkMessage } = await import('../functions/messaging/class-check.js');
const { clearFile } = await import('../functions/messaging/voice-notes.js');

const put = (o) => Promise.all(Object.entries(o).map(([k, v]) => db.doc(k).set(v)));
const chatsOf = async (id) => (await db.collection('chats').where('classId', '==', id).get()).docs, theirs = async (id) => (await chatsOf(id)).filter((d) => d.get('createdBy') === 'class');
const one = async (id) => { const l = await theirs(id); assert.equal(l.length, 1, `one class chat for ${id}, not ${l.length}`); return l[0]; };
const who = async (id) => (await one(id)).get('members').sort().join();
const cls = (more) => ({ name: 'B1 Evening', teacherId: 'ana', teacherName: 'Ana', status: 'active', coTeachers: { ben: { role: 'co', name: 'Ben' }, vic: { role: 'viewer', name: 'Vic' } }, ...more });
const learner = (n) => ({ displayName: n });

await put({
  'users/ana': { role: 'teacher' }, 'users/u-mia': { role: 'learner', learnerId: 'mia', classId: 'c1' }, 'users/eve': { role: 'teacher' },
  'classes/c1': cls(), 'classes/c1/learners/mia': learner('Mia'), 'classes/c1/learners/leo': learner('Leo'),
});
// ---- opened for the first time: made once, however many people open the class at the same moment
assert.deepEqual(await openClassChatsFor(db, { uid: 'eve' }, { classIds: ['c1'] }), { chats: {} }, 'somebody else’s class');
assert.equal((await chatsOf('c1')).length, 0);
const [a, b] = await Promise.all([openClassChatsFor(db, { uid: 'ana' }, { classIds: ['c1'] }), openClassChatsFor(db, { uid: 'u-mia' }, { classIds: ['c1'] })]);
assert.equal(a.chats.c1, b.chats.c1); assert.equal(await who('c1'), 'ana,ben,leo,mia');
let c = (await one('c1')).data();
assert.deepEqual([c.kind, c.title, c.roles.mia, c.roles.ben, c.names.leo], ['group', 'B1 Evening', 'learner', 'teacher', 'Leo']);
for (const bad of [{}, { classIds: [] }, { classIds: ['a/b'] }, { classIds: Array.from({ length: 31 }, (_, i) => 'x' + i) }]) await assert.rejects(openClassChatsFor(db, { uid: 'ana' }, bad));
await assert.rejects(openClassChatsFor(db, null, { classIds: ['c1'] }));

// ---- people come and go with the class
const id = a.chats.c1, chat = db.doc('chats/' + id);
await db.doc('chats/' + id + '/msgs/m1').set({ by: 'mia', role: 'learner', text: 'Hello', at: 5 });
await db.doc('classes/c1/learners/sara').set(learner('Sara')); await classChatLearner(db, 'c1', 'sara'); assert.equal(await who('c1'), 'ana,ben,leo,mia,sara');
assert.equal(await classChatLearner(db, 'c1', 'sara'), false, 'told twice, done once');
await db.doc('classes/c1/learners/sara').update({ displayName: 'Sara L' }); await classChatLearner(db, 'c1', 'sara'); assert.equal((await chat.get()).get('names').sara, 'Sara L');
await db.doc('classes/c1/learners/leo').delete(); await classChatLearner(db, 'c1', 'leo'); assert.equal(await who('c1'), 'ana,ben,mia,sara'); assert.equal((await chat.get()).get('names').leo, undefined);
await db.doc('classes/c1').update({ coTeachers: { cem: { role: 'co', name: 'Cem' } } }); await classChatFor(db, 'c1'); assert.equal(await who('c1'), 'ana,cem,mia,sara');
await db.doc('classes/c1').update({ teacherId: 'dee', teacherName: 'Dee' }); await classChatFor(db, 'c1'); assert.equal(await who('c1'), 'cem,dee,mia,sara', 'the class has a new teacher');

// ---- its name follows the class, until somebody gives it one of its own
await db.doc('classes/c1').update({ name: 'B2 Evening' }); await classChatFor(db, 'c1'); assert.equal((await chat.get()).get('title'), 'B2 Evening');
await chat.update({ title: 'The night owls' }); await db.doc('classes/c1').update({ name: 'C1' }); await classChatFor(db, 'c1'); assert.equal((await chat.get()).get('title'), 'The night owls');

// ---- off and on again: the messages stay, and learners get the chat back
await db.doc('classes/c1').update({ messaging: { chat: false } }); await classChatFor(db, 'c1'); assert.equal(await who('c1'), 'cem,dee');
await db.doc('classes/c1/learners/tom').set(learner('Tom')); await classChatLearner(db, 'c1', 'tom'); assert.equal(await who('c1'), 'cem,dee', 'joining a class with its chat off');
await db.doc('classes/c1').update({ messaging: { chat: true } }); await classChatFor(db, 'c1', { make: true }); assert.equal(await who('c1'), 'cem,dee,mia,sara,tom'); assert.equal((await chat.collection('msgs').get()).size, 1);
await db.doc('classes/c1').update({ messaging: { mode: 'off' } }); await classChatFor(db, 'c1'); assert.equal(await who('c1'), 'cem,dee,mia,sara,tom', 'messages off: everybody can still read');
await db.doc('classes/c1').update({ messaging: {} });

// ---- a chat a teacher had already made for the class: that one, with its messages
await put({
  'classes/c2': cls({ name: 'Kids' }), 'classes/c2/learners/pia': learner('Pia'),
  'chats/old': { kind: 'group', title: 'Kids', classId: 'c2', createdBy: 'ana', members: ['ana', 'pia', 'gone'], names: { ana: 'Ana', pia: 'Pia', gone: 'Gone' }, roles: { ana: 'teacher', pia: 'learner', gone: 'learner' }, lastAt: 9, seen: { ana: 9 } },
  'chats/old/msgs/x': { by: 'ana', text: 'Welcome' }, 'chats/trip': { kind: 'group', title: 'The trip', classId: 'c2', createdBy: 'ana', members: ['ana', 'pia'], names: {}, roles: {}, lastAt: 20 },
  'chats/like': { kind: 'group', title: 'Kids', classId: 'c2', createdBy: 'eve', members: ['eve', 'pia'], names: {}, roles: {}, lastAt: 30 },
});
assert.equal(await classChatFor(db, 'c2', { make: true }), 'old'); assert.equal((await chatsOf('c2')).length, 3, 'nothing made, nothing deleted');
c = (await db.doc('chats/old').get()).data(); assert.deepEqual([c.createdBy, c.madeBy, c.members.sort().join(), c.seen.ana], ['class', 'ana', 'ana,ben,pia', 9]);
assert.equal((await db.doc('chats/trip').get()).get('createdBy'), 'ana'); assert.equal((await db.doc('chats/like').get()).get('createdBy'), 'eve');

// ---- classes that get none
await put({ 'classes/s1': cls({ session: { code: 'X' } }), 'classes/s2': cls({ status: 'session' }), 'classes/s3': cls({ status: 'archived' }), 'classes/s4': cls({ messaging: { mode: 'off' } }), 'classes/s5': cls({ messaging: { chat: false } }) });
for (const s of ['s1', 's2', 's3', 's4', 's5', 'none']) { assert.equal(await classChatFor(db, s, { make: true }), '', s); assert.equal((await chatsOf(s)).length, 0); }
assert.equal(await classChatFor(db, 's5'), '', 'a class nobody has opened yet waits');

// ---- an organisation turns its class chats off, and on
await put({ 'orgs/o': { policy: {} }, 'classes/o1': cls({ org: 'o' }), 'classes/o1/learners/kai': learner('Kai') });
await classChatFor(db, 'o1', { make: true }); assert.equal(await who('o1'), 'ana,ben,kai');
await db.doc('orgs/o').set({ policy: { messages: { chats: false } } }); await classChatsOfOrg(db, 'o'); assert.equal(await who('o1'), 'ana,ben');
await db.doc('orgs/o').set({ policy: {} }); await classChatsOfOrg(db, 'o'); assert.equal(await who('o1'), 'ana,ben,kai');

// ---- a class of 200, and thirty joining in the same minute
await put({ 'classes/big': cls({ name: 'Big' }), ...Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`classes/big/learners/l${i}`, learner('Learner ' + i)])) });
await classChatFor(db, 'big', { make: true }); assert.equal((await one('big')).get('members').length, 202);
await put(Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`classes/big/learners/n${i}`, learner('New ' + i)])));
for (let i = 0; i < 30; i += 10) await Promise.all(Array.from({ length: 10 }, (_, k) => classChatLearner(db, 'big', 'n' + (i + k))));
c = (await one('big')).data(); assert.equal(c.members.length, 232); assert.equal(Object.keys(c.names).length, 232); assert.ok(JSON.stringify(c).length < 60_000, 'far below the most a chat can hold');

// ---- what the rules can't see inside a message
await put({ 'classes/c1': cls({ messaging: { no: ['pictures', 'links'] } }), [`chats/${id}/msgs/p1`]: {}, 'chats/dm': { kind: 'dm', members: ['ana', 'mia'], last: { id: 'p1', text: 'Picture', by: 'mia' } } });
const picture = { by: 'mia', role: 'learner', text: '', at: 1, has: [], content: { type: 'doc', content: [{ type: 'picture', attrs: { src: 'media:x' } }] } }, dm = db.doc('chats/dm');
await dm.collection('msgs').doc('p1').set(picture); assert.equal(await checkMessage(db, 'dm', 'p1', picture), true);
assert.equal((await dm.collection('msgs').doc('p1').get()).get('deleted'), true); assert.equal((await dm.get()).get('last').text, 'Message deleted');
const plain = { ...picture, content: null, text: 'Hello' }; await dm.collection('msgs').doc('p2').set(plain); assert.equal(await checkMessage(db, 'dm', 'p2', plain), false);
await db.doc('classes/c1').set(cls()); await dm.collection('msgs').doc('p3').set(picture); assert.equal(await checkMessage(db, 'dm', 'p3', picture), false, 'a class without limits');

// ---- a file taken back goes with its message
await put({ 'chats/dm/media/f1': { kind: 'file', parts: 2, msg: 'f' }, 'chats/dm/media/f1_p0': { part: 0 }, 'chats/dm/media/f1_p1': { part: 1 }, 'chats/dm/msgs/f': { att: { media: 'f1' } } });
assert.equal(await clearFile(db, 'dm', 'f', { media: 'f1' }, { wait: 0 }), false, 'back with Undo');
await db.doc('chats/dm/msgs/f').set({ deleted: true, att: null }); assert.equal(await clearFile(db, 'dm', 'other', { media: 'f1' }, { wait: 0 }), false); assert.equal(await clearFile(db, 'dm', 'f', { media: 'f1' }, { wait: 0 }), true);
assert.equal((await db.collection('chats/dm/media').get()).size, 0);
console.log('class chat: made once, adopted, renamed, followed as people join and leave, off and on, for 200 learners, and messages checked');
process.exit(0);
