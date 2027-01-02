// Learners in a class of under 13s call only their teachers, whatever the teacher or the school chose: our server's own
// code and the real rules, for every way a call starts or is joined.
// npx firebase-tools@14 emulators:exec --only firestore --project demo-under13 "node test/under13-calls-access.mjs"
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const projectId = 'demo-under13', env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp } = require('firebase-admin/app'), { getFirestore } = require('firebase-admin/firestore');
initializeApp({ projectId }); const db = getFirestore();
const { reserveCallRoom } = await import('../functions/learning/call-rooms.js'), { joinOwnCall, reserveOwnCall } = await import('../functions/calls/own-core.js');
const as = (uid) => env.authenticatedContext(uid, { email: `${uid}@${uid.startsWith('u-') ? 'learners.lesson-lit.firebaseapp.com' : 'example.com'}`, email_verified: true }).firestore();
let n = 0; const yes = async (what, p) => { try { await assertSucceeds(p); } catch (e) { throw Error(`${what}: should be allowed. ${e.message.slice(0, 300)}`); } n++; };
const no = async (what, p) => { try { await assertFails(p); } catch (e) { throw Error(`${what}: should be refused.`); } n++; };
const refused = async (what, p) => { await assert.rejects(p, (e) => String(e.code).includes('permission-denied'), what); n++; };

// Kids is under 13, with more saved than it may have. Teens may call anyone. Una and Max are in Kids, Tia and Ted in Teens.
const MORE = { mode: 'free', chat: true, calls: 'free' }, CLASS = { una: 'kids', max: 'kids', tia: 'teens', ted: 'teens' }, role = (k) => (CLASS[k] ? 'learner' : 'teacher'), uid = (k) => (CLASS[k] ? 'u-' + k : k);
const chat = (kind, classId, createdBy, ...members) => ({ kind, classId, createdBy, members, names: Object.fromEntries(members.map((k) => [k, k])), roles: Object.fromEntries(members.map((k) => [k, role(k)])), at: 1, lastAt: 1 });
const CHATS = {
  teacher: chat('dm', 'kids', 'ana', 'ana', 'una'), mates: chat('dm', 'kids', 'una', 'una', 'max'), group: chat('group', 'kids', 'ana', 'ana', 'una', 'max'),
  teens: chat('dm', 'teens', 'tia', 'tia', 'ted'), teensGroup: chat('group', 'teens', 'ana', 'ana', 'tia', 'ted'),
  mixed: chat('group', 'teens', 'ana', 'ana', 'tia', 'una'), // one group, learners of two classes
  moved: chat('dm', 'teens', 'tia', 'tia', 'max'), // Max was in Teens when they wrote, and is in Kids today
  old: chat('dm', 'kids', 'ted', 'ted', 'tia'), // both were in Kids, and have moved up
};
const fresh = async () => {
  await env.clearFirestore();
  const W = {
    'classes/kids': { name: 'Kids', teacherId: 'ana', ages: 'under13', org: 'school', messaging: MORE }, 'classes/teens': { name: 'Teens', teacherId: 'ana', ages: 'teens', messaging: MORE },
    'orgs/school': { name: 'School', adminEmails: [], teachers: {}, policy: { messages: { who: 'free', calls: 'free' } } }, 'users/ana': { role: 'teacher' }, 'accounts/ana': {},
  };
  for (const [l, c] of Object.entries(CLASS)) Object.assign(W, { [`users/u-${l}`]: { role: 'learner', learnerId: l, classId: c }, [`classes/${c}/learners/${l}`]: { displayName: l, authUid: 'u-' + l }, [`classes/${c}/members/u-${l}`]: { learnerId: l } });
  for (const [id, c] of Object.entries(CHATS)) W['chats/' + id] = c;
  for (let i = 0; i < 30; i++) W['callRooms/r-' + i] = { name: 'r-' + i, url: 'https://rooms/' + i, state: 'free' };
  for (const [k, v] of Object.entries(W)) await db.doc(k).set(v);
};
const room = (who, id) => reserveCallRoom(db, uid(who), 'chat:' + id);
const put = (who, id, r, at = Date.now()) => updateDoc(doc(as(uid(who)), 'chats/' + id), { call: { url: r.url, room: r.name, kind: 'video', by: who, byName: who, at, ended: null, declined: [] } });
/** As the app does it: a room from the server, then the call in the chat. */
const ring = async (who, id) => { const r = await room(who, id); await db.doc('chats/' + id).update({ call: null }); await put(who, id, r); return r; };
/** A page that gives itself a room, as if the server had said yes. */
const forge = async (who, id) => { await db.doc('chats/' + id).update({ call: null }); await db.doc('callRooms/r-forged').set({ url: 'https://rooms/forged', state: 'used', by: uid(who), for: 'chat:' + id }); return put(who, id, { name: 'r-forged', url: 'https://rooms/forged' }); };
try {
  await fresh();
  // ---- starting, and calling back
  await yes('a learner under 13 rings the teacher', ring('una', 'teacher')); await yes('the teacher rings the learner', ring('ana', 'teacher')); await yes('the teacher rings the group', ring('ana', 'group'));
  for (const [id, what] of [['mates', 'a classmate'], ['group', 'the teacher’s group'], ['mixed', 'a group of two classes']]) { await refused(`under 13, ${what}: the server`, room('una', id)); await no(`under 13, ${what}: the rules`, forge('una', id)); }
  // ---- who is rung counts as well as who rings
  for (const [who, id, what] of [['tia', 'mixed', 'a group with a learner under 13'], ['tia', 'moved', 'somebody who moved to a class of under 13s'], ['tia', 'old', 'a chat that belongs to a class of under 13s']]) {
    await refused(`13 to 17, ${what}: the server`, room(who, id)); await no(`13 to 17, ${what}: no room from the server`, put(who, id, { name: 'r-5', url: 'https://rooms/5' })); await no(`13 to 17, ${what}: a room elsewhere`, put(who, id, { name: '', url: 'https://else.example/x' }));
  }
  await no('a chat that belongs to a class of under 13s: the rules by themselves', forge('tia', 'old'));
  const t = await ring('tia', 'teens'); await yes('13 to 17: their group', ring('tia', 'teensGroup')); await no('a room for another chat', put('tia', 'teens', { name: 'r-forged', url: 'https://rooms/forged' }, Date.now() + 1));
  await yes('turning a call down', updateDoc(doc(as('u-ted'), 'chats/teens'), { 'call.declined': ['ted'] })); await yes('ending it', updateDoc(doc(as('u-tia'), 'chats/teens'), { 'call.ended': Date.now() })); await no('opening an ended call again', updateDoc(doc(as('u-tia'), 'chats/teens'), { 'call.ended': null }));
  await yes('the teacher’s call ends', updateDoc(doc(as('u-una'), 'chats/group'), { 'call.ended': Date.now() })); await no('a learner under 13 opening the teacher’s ended call again', updateDoc(doc(as('u-una'), 'chats/group'), { 'call.ended': null })); await no('sending it somewhere else', updateDoc(doc(as('u-una'), 'chats/teacher'), { 'call.url': 'https://else.example/x' }));
  await no('a chat that starts with a call in it', setDoc(doc(as('u-una'), 'chats/new'), { ...chat('dm', 'kids', 'una', 'una', 'max'), call: { url: 'x', by: 'una', at: Date.now() } }));
  // ---- links to a call
  const link = (who, code, more) => setDoc(doc(as(uid(who)), 'callLinks/' + code), { url: 'https://rooms/1', title: 'Call', kind: 'video', by: uid(who), byName: who, at: Date.now(), ...more }), open = (who, code) => getDoc(doc(as(uid(who)), 'callLinks/' + code));
  await yes('a teacher’s link', link('ana', 'teachers')); await yes('the link of a call between 13 to 17s', link('tia', 'mates', { chatId: 'teens' })); await yes('the link of a call with the teacher', link('una', 'mine', { chatId: 'teacher' }));
  await no('under 13, a link to a call with a classmate', link('una', 'kids', { chatId: 'mates' })); await no('under 13, a link to nowhere we know', link('una', 'free')); await no('under 13, turning their link to another chat', updateDoc(doc(as('u-una'), 'callLinks/mine'), { chatId: 'mates' }));
  await yes('under 13 opens the teacher’s', open('una', 'teachers')); await yes('under 13 opens one of a call with their teacher', open('una', 'mine')); await no('under 13 opens another learner’s', open('una', 'mates')); await yes('a link that isn’t there', open('una', 'nothing'));
  await yes('13 to 17 opens another learner’s', open('ted', 'mates')); await yes('without an account', getDoc(doc(env.unauthenticatedContext().firestore(), 'callLinks/mates')));
  // ---- our own call tool, in the call itself
  await db.recursiveDelete(db.collection('callActiveReservations'));   await db.doc('admin/calls').set({ oneToOne: 'own' });
  const own = async (id, by) => (await reserveOwnCall(db, { uid: uid(by), key: by, learner: role(by) === 'learner', chatId: id, chat: CHATS[id], connected: true })).name, rtdb = { ref: () => ({ set: async () => {} }) }, turn = { servers: async () => ({ ice: [], user: 'x' }) };
  const join = (who, call, code) => joinOwnCall({ db, rtdb, turn, daily: async () => ({ url: 'https://rooms/moved', name: 'moved' }), uid: uid(who), data: { call, ...(code ? { code } : {}) } });
  const two = await own('teens', 'tia'), with1 = await own('teacher', 'ana'); await yes('13 to 17 rings on our own tool', put('tia', 'teens', { name: two, url: 'own:' + two })); await yes('and joins', join('ted', two)); await yes('under 13 joins the teacher', join('una', with1));
  await yes('its link', link('tia', 'own', { url: 'own:' + two, chatId: 'teens' })); await refused('under 13 comes by the link of a call between learners', join('una', two, 'own'));
  await db.doc('users/u-ted').update({ classId: 'kids' }); await refused('moved to a class of under 13s while the call is on', join('ted', two)); await db.doc('users/u-ted').update({ classId: 'teens' });
  // ---- a teacher who chose nobody: not even the teacher is rung, and the teacher still rings
  await db.recursiveDelete(db.collection('callActiveReservations')); await db.doc('admin/calls').delete(); await db.doc('classes/kids').update({ 'messaging.calls': 'off' });
  await refused('nobody, the teacher: the server', room('una', 'teacher')); await no('nobody, the teacher: the rules', forge('una', 'teacher')); await refused('nobody, a classmate: the server', room('una', 'mates')); await no('nobody, a classmate: the rules', forge('una', 'mates'));
  await yes('nobody: the teacher still rings the learner', ring('ana', 'teacher')); await db.doc('classes/kids').update({ 'messaging.calls': 'free' }); await yes('teachers again', ring('una', 'teacher'));
  // ---- another age: what was saved is back, and nothing was changed in between
  assert.deepEqual((await db.doc('classes/kids').get()).get('messaging'), MORE); await db.doc('classes/kids').update({ ages: 'teens' }); await db.doc('admin/calls').delete(); await db.recursiveDelete(db.collection('callActiveReservations'));
  await yes('13 to 17 now: a classmate', ring('una', 'mates')); await yes('and the group', ring('max', 'group')); await db.recursiveDelete(db.collection('callActiveReservations')); await db.doc('classes/kids').update({ ages: 'under13' }); await refused('under 13 again', room('una', 'mates'));
  void t; console.log(`under13-calls: ${n} tries, all as they should be`);
} finally { await env.cleanup(); }
process.exit(0);
