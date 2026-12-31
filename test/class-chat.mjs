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
await chat.update({ title: 'The night owls' }); await db.doc('classes/c1').update({ name: 'C1' }); await classChatFor(db, 'c1'); assert.equal((await chat.get()).get('title'), 'C1');

// ---- off and on again: the messages stay, and learners get the chat back
await db.doc('classes/c1').update({ messaging: { chat: false } }); await classChatFor(db, 'c1'); assert.equal(await who('c1'), 'cem,dee');
await db.doc('classes/c1/learners/tom').set(learner('Tom')); await classChatLearner(db, 'c1', 'tom'); assert.equal(await who('c1'), 'cem,dee', 'joining a class with its chat off');
await db.doc('classes/c1').update({ messaging: { chat: true } }); await classChatFor(db, 'c1', { make: true }); assert.equal(await who('c1'), 'cem,dee,mia,sara,tom'); assert.equal((await chat.collection('msgs').get()).size, 1);
await db.doc('classes/c1').update({ messaging: { mode: 'off' } }); await classChatFor(db, 'c1'); assert.equal(await who('c1'), 'cem,dee,mia,sara,tom', 'messages off: everybody can still read');
await db.doc('classes/c1').update({ messaging: {} });

// ---- a chat a teacher had already made for the whole class: that one, with its messages. Any other stays as it was, beside a new one
const when = (ms) => new Date(ms), MADE = 1000, old = (members, more) => ({ kind: 'group', title: 'Kids', classId: 'c2', createdBy: 'ana', at: MADE, members, names: Object.fromEntries(members.map((k) => [k, k])), roles: Object.fromEntries(members.map((k) => [k, ['ana', 'ben', 'vic', 'eve'].includes(k) ? 'teacher' : 'learner'])), lastAt: 9, seen: { ana: 9 }, ...more });
const KIDS = { pia: 500, rex: 500, zoe: 500, liv: 500 };
async function older(chats, kids = KIDS, more = {}) {
  for (const d of await chatsOf('c2')) await db.recursiveDelete(d.ref);
  await db.recursiveDelete(db.collection('classes/c2/learners'));
  await put({ 'classes/c2': cls({ name: 'Kids', ...more }), ...Object.fromEntries(Object.entries(kids).map(([k, at]) => [`classes/c2/learners/${k}`, { displayName: k, ...(at ? { createdAt: when(at) } : {}) }])), ...Object.fromEntries(Object.entries(chats).flatMap(([k, g]) => [[`chats/${k}`, g], [`chats/${k}/msgs/x`, { by: 'ana', text: 'Welcome' }]])) });
  return classChatFor(db, 'c2', { make: true });
}
const all4 = Object.keys(KIDS), whole = ['ana', 'ben', ...all4];
assert.equal(await older({ old: old(whole), trip: old(whole, { title: 'The trip' }), like: old(['eve', ...all4], { createdBy: 'eve' }) }), 'old'); assert.equal((await chatsOf('c2')).length, 3, 'nothing made, nothing deleted');
c = (await db.doc('chats/old').get()).data(); assert.deepEqual([c.createdBy, c.madeBy, await who('c2'), c.seen.ana], ['class', 'ana', [...whole].sort().join(), 9]); assert.equal((await db.doc('chats/old/msgs/x').get()).get('text'), 'Welcome');
assert.equal((await db.doc('chats/trip').get()).get('createdBy'), 'ana'); assert.equal((await db.doc('chats/like').get()).get('createdBy'), 'eve');
for (const [what, members, kids = KIDS, more = {}] of [
  ['only teachers', ['ana', 'ben']], ['three of the learners', ['ana', 'ben', 'pia', 'rex', 'zoe']], ['an outsider', [...whole, 'eve']], ['a learner who left the class', [...whole, 'gone']],
  ['a co-teacher who isn’t in it', ['ana', ...all4]], ['a learner whose joining time isn’t known', whole, { ...KIDS, new: 0 }], ['a learner who was there and isn’t in it', whole, { ...KIDS, new: MADE }],
  ['no time on the group', whole, { ...KIDS, new: 2000 }, { at: null }], ['a teacher who left it', whole, KIDS, { was: ['cem'] }],
]) {
  const g = old(members, more), got = await older({ old: g }, kids);
  assert.equal(got, 'class_c2', what); assert.deepEqual((await db.doc('chats/old').get()).data(), g, `${what}: the group is as it was`); assert.equal((await db.doc('chats/old/msgs/x').get()).get('text'), 'Welcome');
  assert.equal(await who('c2'), ['ana', 'ben', ...Object.keys(kids)].sort().join(), what); assert.equal((await db.collection('chats/class_c2/msgs').get()).size, 0, `${what}: nothing old in the new chat`);
  assert.equal(await classChatFor(db, 'c2', { make: true }), 'class_c2', `${what}: asked again`);
}
assert.equal(await older({ old: old(whole) }, { ...KIDS, new: 2000 }), 'old', 'a learner who joined later'); assert.equal(await who('c2'), [...whole, 'new'].sort().join());
assert.equal(await older({ old: old([...whole, 'vic']) }), 'old', 'one who only looks in, and was in it already'); assert.ok((await who('c2')).includes('vic'));
assert.equal(await older({ part: old(['ana', 'pia'], { lastAt: 99 }), old: old(whole) }), 'old', 'the whole class’s, not the newest');

// ---- nobody reads more than was meant for them: one who looks in, a learner from another class, and a chat that was off
const kids = db.doc('classes/c2'); await older({}); assert.ok(!(await who('c2')).includes('vic'), 'one who only looks in');
await kids.update({ 'coTeachers.ben.role': 'viewer' }); await classChatFor(db, 'c2'); assert.ok((await who('c2')).includes('ben'), 'they read it before');
await kids.update({ coTeachers: {} }); await classChatFor(db, 'c2'); await kids.update({ coTeachers: { ben: { role: 'viewer' } } }); await classChatFor(db, 'c2', { make: true }); assert.equal(await who('c2'), ['ana', ...all4].sort().join(), 'out, and back only to look in');
await put({ 'classes/c9': cls({ name: 'Other' }), 'classes/c9/learners/max': learner('Max'), 'chats/c2-group': old(['ana', 'pia'], { title: 'Club' }), 'chats/c2-dm': old(['ana', 'pia'], { kind: 'dm' }) }); const nine = await classChatFor(db, 'c9', { make: true });
await db.doc('classes/c9/learners/max').delete(); await db.doc('classes/c2/learners/max').set({ displayName: 'Max', createdAt: when(3000) }); await classChatLearner(db, 'c9', 'max'); await classChatLearner(db, 'c2', 'max');
assert.ok((await who('c2')).includes('max')); assert.ok(!(await db.doc('chats/' + nine).get()).get('members').includes('max')); for (const k of ['c2-group', 'c2-dm']) assert.equal((await db.doc('chats/' + k).get()).get('members').join(), 'ana,pia', 'only the class chat');
await kids.update({ messaging: { chat: false } }); await classChatFor(db, 'c2'); assert.equal((await one('c2')).get('off'), true, 'off: only to read'); await classChatFor(db, 'c2'); assert.equal((await one('c2')).get('off'), true);
await kids.update({ messaging: { mode: 'off' } }); await classChatFor(db, 'c2'); assert.equal((await one('c2')).get('off'), undefined, 'messages off, and everybody in it still reads');
await kids.update({ messaging: {} }); await classChatFor(db, 'c2'); assert.equal((await one('c2')).get('off'), undefined);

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
// ---- the class is archived, restored and deleted: its chats can only be read, and open again as they were
const { chatsFollowClass, eraseClassChats } = await import('../functions/messaging/class-shut.js'), { FieldValue } = require('firebase-admin/firestore'), { closeOldClassChats } = await import('../scripts/class-chats.mjs');
const { startChatFor } = await import('../functions/messaging/start.js'), { deleteConversationFor } = await import('../functions/messaging/delete.js');
const none = () => FieldValue.delete(), follow = (db, id, stopped) => chatsFollowClass(db, id, none(), stopped), get = async (i) => (await db.doc('chats/' + i).get()).data(), why = async (...ids) => Promise.all(ids.map(async (i) => (await get(i))?.shut?.why ?? ''));
const TEACHERS = ['ana', 'ben', 'dee'], kc = (more, ...m) => ({ kind: 'dm', classId: 'k1', createdBy: m[0], members: m, names: Object.fromEntries(m.map((k) => [k, k.toUpperCase()])), roles: Object.fromEntries(m.map((k) => [k, TEACHERS.includes(k) ? 'teacher' : 'learner'])), lastAt: 50, seen: { [m[0]]: 9 }, last: { text: 'Hi', by: m[1] ?? m[0] }, ...more });
await put({
  'classes/k1': cls({ name: 'Moving' }), 'classes/k2': cls({ name: 'Next' }), 'classes/k1/learners/una': learner('Una'), 'classes/k2/learners/max': learner('Max'),
  'users/u-una': { role: 'learner', learnerId: 'una', classId: 'k1' }, 'users/u-max': { role: 'learner', learnerId: 'max', classId: 'k2' }, 'users/dee': { role: 'teacher' }, 'users/ben': { role: 'teacher' },
  'chats/k-dm': kc({}, 'ana', 'una'), 'chats/k-ben': kc({}, 'ben', 'una'), 'chats/k-group': kc({ kind: 'group', title: 'Trip' }, 'ana', 'ben', 'una'), 'chats/k-bens': kc({ kind: 'group', title: 'Club' }, 'ben', 'una'),
  'chats/k-moved': kc({}, 'ana', 'max'), 'chats/k-mates': kc({ kind: 'group', title: 'Teachers' }, 'ana', 'ben'), 'chats/k-self': kc({}, 'una'), 'chats/k-dee': kc({ roles: { ana: 'teacher', dee: 'learner' } }, 'ana', 'dee'),
});
const room = await classChatFor(db, 'k1', { make: true }), all = ['k-dm', 'k-ben', 'k-group', room], before = JSON.stringify(await get('k-dm')), others = ['k-mates', 'k-self', 'k-moved', 'k-dee'];
assert.equal(await follow(db, 'k1'), 0, 'an active class changes nothing');
const deletedAt = new Date(1_800_000_000_000);
for (const status of ['archived', 'deleted']) {
  await db.doc('classes/k1').update({ status, deletedAt }); await follow(db, 'k1'); assert.deepEqual(await why(...all), all.map(() => status));
  assert.equal(await follow(db, 'k1'), 0, 'told twice, done once'); assert.deepEqual(await why(...others), ['', '', '', ''], 'colleagues, notes to self, and a learner in another class now');
  await put({ 'chats/dm_ana_una': kc({ shut: { why: status } }, 'ana', 'una') });
  await assert.rejects(startChatFor(db, { uid: 'ana', token: {} }, { people: [{ key: 'una', name: 'Una', classId: 'k1' }] }, 60), /only read/);
  await db.doc('chats/dm_ana_una').delete();
}
assert.deepEqual((await get('k-dm')).shut, { why: 'deleted', name: 'Moving', until: 1_800_000_000_000 + 30 * 86400_000 }); assert.equal((await get('k-moved')).classId, 'k2');
await db.doc('classes/k1').update({ status: 'active', deletedAt: null }); await follow(db, 'k1'); assert.deepEqual(await why(...all), ['', '', '', '']); assert.equal(JSON.stringify(await get('k-dm')), before, 'back as it was, unread too');

// ---- a teacher stops teaching the class: out of its chats, and back in them when they are added again
await db.doc('classes/k1').update({ coTeachers: {} }); await follow(db, 'k1', ['ana', 'ben']); await classChatFor(db, 'k1');
for (const i of all.concat('k-bens')) assert.ok(!(await get(i)).members.includes('ben'), i); assert.deepEqual(await why(...all), ['', 'left', '', '']); assert.deepEqual((await get('k-ben')).shut, { why: 'left', name: 'Moving', who: 'BEN' }); assert.deepEqual(await why('k-bens'), ['left']);
assert.ok((await get('k-mates')).members.includes('ben'), 'colleagues’ own group'); assert.equal(await follow(db, 'k1', ['ana', 'ben']), 0);
await assert.rejects(startChatFor(db, { uid: 'ben', token: {} }, { people: [{ key: 'una', name: 'Una', classId: 'k1' }] }, 60)); await assert.rejects(deleteConversationFor(db, { uid: 'ben' }, { chatId: 'k-ben' }), /Nobody can delete/); await assert.rejects(deleteConversationFor(db, { uid: 'u-una' }, { chatId: 'k-ben' }), /Nobody can delete/);
await db.doc('classes/k1').update({ status: 'archived' }); await follow(db, 'k1'); assert.deepEqual(await why('k-ben'), ['archived']); await db.doc('classes/k1').update({ status: 'active' }); await follow(db, 'k1'); assert.deepEqual(await why('k-ben'), ['left']);
await db.doc('classes/k1').update({ coTeachers: { ben: { role: 'co', name: 'Ben' } } }); await follow(db, 'k1', ['ana']); await classChatFor(db, 'k1');
for (const i of all.concat('k-bens')) { const g = await get(i); assert.equal(i === 'k-dm', !g.members.includes('ben'), i); assert.equal(g.was, undefined); assert.equal(g.shut, undefined); }
let g; await db.doc('classes/k1').update({ teacherIds: ['ben'] }); await put({ 'chats/dm_ben_una': kc({ shut: { why: 'left' }, was: ['ben'], members: ['una'] }, 'ben', 'una') }); await startChatFor(db, { uid: 'ben', token: {} }, { people: [{ key: 'una', name: 'Una', classId: 'k1' }] }, 60);
g = await get('dm_ben_una'); assert.deepEqual([g.shut, g.was, g.members.sort().join()], [undefined, undefined, 'ben,una'], 'open again for a teacher who teaches them again'); await db.doc('chats/dm_ben_una').delete();
// The class passes to somebody else.
await db.doc('classes/k1').update({ teacherId: 'dee', teacherName: 'Dee' }); await follow(db, 'k1', ['ana', 'ben']); await classChatFor(db, 'k1'); assert.deepEqual((await get('k-dm')).members, ['una']); assert.ok(!(await get(room)).members.includes('ana')); assert.ok((await get(room)).members.includes('dee'));
await db.doc('classes/k1').update({ teacherId: 'ana', teacherName: 'Ana' }); await follow(db, 'k1', ['dee', 'ben']); await classChatFor(db, 'k1'); assert.ok((await get('k-dm')).members.includes('ana'));
// The learner is in another class of that teacher now: the chat goes on there.
await db.doc('classes/k1').update({ coTeachers: {} }); await follow(db, 'k1', ['ben']); await db.doc('classes/k1/learners/una').delete(); await db.doc('classes/k2/learners/una').set(learner('Una')); await db.doc('users/u-una').update({ classId: 'k2' });
await follow(db, 'k1'); g = await get('k-ben'); assert.deepEqual([g.classId, g.shut, g.was, g.members.sort().join()], ['k2', undefined, undefined, 'ben,una']);
await db.doc('chats/k-ben').update({ classId: 'k1' }); await db.doc('users/u-una').update({ classId: 'k1' }); await db.doc('classes/k2/learners/una').delete(); await db.doc('classes/k1/learners/una').set(learner('Una'));

// ---- Delete for good, for one chat: a past class's group, by a teacher of the class. A teacher and a learner each keep theirs.
const inside = async (i) => (await Promise.all(['msgs', 'media', 'voice'].map(async (p) => (await db.collection(`chats/${i}/${p}`).get()).size))).join(), fill = (i) => put({ [`chats/${i}/msgs/a`]: { by: 'ana', voice: { media: 'v' } }, [`chats/${i}/msgs/a/answers/una`]: { by: 'una' }, [`chats/${i}/media/v_p0`]: {}, [`chats/${i}/voice/a`]: { w: ['hi'] } });
await put({ 'chats/x-one': kc({ kind: 'group' }, 'una', 'ana'), 'chats/x-pair': kc({}, 'ana', 'una'), 'chats/x-two': kc({ classId: 'k2' }, 'ana', 'max') }); await fill('x-one'); await fill('x-pair'); await fill('x-two'); await fill('k-dm'); await fill('k-mates');
await assert.rejects(deleteConversationFor(db, { uid: 'ana' }, { chatId: 'x-one' }), /started this chat/); await assert.rejects(deleteConversationFor(db, { uid: 'ana' }, { chatId: 'x-pair' }), /Nobody can delete/); await db.doc('classes/k1').update({ status: 'archived' }); await follow(db, 'k1');
await assert.rejects(deleteConversationFor(db, { uid: 'u-una' }, { chatId: 'x-one' }), /Only a teacher/, 'the learner who started the chat'); await assert.rejects(deleteConversationFor(db, { uid: 'dee' }, { chatId: 'x-one' }), /Only a teacher/);
await assert.rejects(deleteConversationFor(db, { uid: 'ana' }, { chatId: 'x-pair' }), /Nobody can delete/, 'also when the class is past'); assert.equal(await inside('x-pair'), '1,1,1');
await deleteConversationFor(db, { uid: 'ana' }, { chatId: 'x-one' }); assert.equal(await get('x-one'), undefined); assert.equal(await inside('x-one'), '0,0,0'); assert.equal((await db.doc('chats/x-one/msgs/a/answers/una').get()).exists, false);

// ---- the class is deleted for good: its chats and everything in them, nobody else's, and safe to run again
await db.doc('classes/k1').update({ status: 'deleted' }); await follow(db, 'k1');
await put(Object.fromEntries(Array.from({ length: 450 }, (_, i) => [`chats/${room}/msgs/n${i}`, { by: 'ana', text: 'x' }])));
assert.ok(await eraseClassChats(db, 'k1', none()) >= 4); for (const i of all.concat('k-bens', 'x-pair').filter((i) => i !== 'k-ben')) { assert.equal(await get(i), undefined, i); assert.equal(await inside(i), '0,0,0', i); }
for (const i of [...others, 'x-two']) assert.ok(await get(i), i); assert.equal(await inside('x-two'), '1,1,1'); assert.equal(await inside('k-mates'), '1,1,1'); assert.equal(await eraseClassChats(db, 'k1', none()), 0, 'run again');

// ---- older chats, once: a class archived long ago, one that can't be found any more, and one people are in
await put({ 'classes/k3': cls({ status: 'archived' }), 'classes/k3/learners/una': learner('Una'), 'chats/o1': kc({ classId: 'k3' }, 'ana', 'una'), 'chats/o2': kc({ classId: 'erased' }, 'ana', 'una'), 'chats/o3': kc({ classId: 'k2' }, 'ana', 'max') }); await db.doc('users/u-una').update({ classId: 'k3' });
// Teachers who had stopped before chats knew it: out of the class's chats. Admins, colleagues who may never have taught it, and teachers in step are not.
const T = (k) => Object.fromEntries(k.map((x) => [x, ['ana', 'ben', 'dee', 'adm', 'sup', 'own', 'guest'].includes(x) ? 'teacher' : 'learner']));
const o = (more, ...m) => kc({ classId: 'k4', roles: T(m), ...more }, ...m);
await put({
  'classes/k4': cls({ coTeachers: { dee: { role: 'viewer' } }, org: 'h' }), 'classes/k4/learners/kim': learner('Kim'), 'orgs/h': { adminEmails: ['adm@example.com'], teachers: { adm: { email: 'Adm@example.com' } } },
  'accounts/sup': { email: 'sup@example.com' }, 'accounts/own': { email: 'own@example.com' }, 'superAdmins/sup@example.com': { at: 1 }, 'users/u-kim': { role: 'learner', learnerId: 'kim', classId: 'k4' },
  'chats/p-dm': o({}, 'ben', 'kim'), 'chats/p-group': o({ kind: 'group', title: 'Trip' }, 'ana', 'ben', 'kim'), 'chats/p-dee': o({}, 'dee', 'kim'), 'chats/p-ana': o({}, 'ana', 'kim'),
  'chats/p-adm': o({}, 'adm', 'kim'), 'chats/p-sup': o({}, 'sup', 'kim'), 'chats/p-own': o({}, 'own', 'kim'), 'chats/p-guest': o({ kind: 'group', title: 'Visit' }, 'ana', 'guest', 'kim'), 'chats/p-mates': o({ kind: 'group', title: 'Staff' }, 'ben', 'guest'), 'chats/p-dm/msgs/a': { by: 'ben', text: 'Hi' },
});
const left = []; for (const d of (await db.collection('chats').get()).docs) if (d.get('kind') === 'group' && d.get('createdBy') !== 'class') left.push([d.id, d.get('classId'), d.get('createdBy'), d.get('members').join()].join(' '));
const did = await closeOldClassChats(db, follow, 'own@example.com'); assert.ok(did.closed >= 4); assert.equal(did.unsure, 1, 'the guest: ' + left.join(' | ')); assert.deepEqual(await why('o1', 'o2', 'o3'), ['archived', 'archived', '']); // o2: its learner is in the archived class now, with the same teacher
assert.deepEqual((await get('p-dm')).shut, { why: 'left', name: 'B1 Evening', who: 'BEN' }); assert.deepEqual([(await get('p-dm')).members, (await get('p-dm')).was], [['kim'], ['ben']]); assert.equal((await db.doc('chats/p-dm/msgs/a').get()).get('text'), 'Hi', 'access only');
assert.deepEqual([(await get('p-group')).members.join(), (await get('p-group')).shut], ['ana,kim', undefined]);
for (const [k, m] of Object.entries({ 'p-dee': 'dee,kim', 'p-ana': 'ana,kim', 'p-adm': 'adm,kim', 'p-sup': 'sup,kim', 'p-own': 'own,kim', 'p-guest': 'ana,guest,kim', 'p-mates': 'ben,guest' })) assert.deepEqual([(await get(k)).members.join(), (await get(k)).shut], [m, undefined], k);
assert.equal(await closeOldClassChats(db, follow), null, 'the older chats are done once');
console.log('class chat: made once, adopted, renamed, followed as people join and leave, off and on, for 200 learners, and messages checked');
process.exit(0);
