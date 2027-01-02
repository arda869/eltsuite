// Run only against a disposable Firestore emulator with this repository's rules.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { likeTheRealDatabase } from './emulator-collision.mjs';
import { initializeApp, deleteApp } from 'firebase/app';
import { getFirestore, arrayUnion, connectFirestoreEmulator, collection, doc, FieldPath, setDoc, updateDoc, getDoc, getDocs, query, where, terminate, increment, serverTimestamp, runTransaction, writeBatch, deleteDoc } from 'firebase/firestore';
import { changeKept } from './kept-copy.mjs';
import { assessCopyForLearner, assessTaskForLearner, resubmitCorrectionForLearner, reopenExam, runExamForLearner, settleExam } from '../functions/learning/assessment.js';
import { placeGiven } from '../functions/learning/exam-given.js';
import { examAnswerGiven } from '../functions/learning/exam-given-triggers.js';
import { moveExamMarks } from '../scripts/exam-marks-apart.mjs';
import { checkSubTaskForLearner } from '../functions/learning/check-subtask.js';
import { syncClassAccess } from '../functions/learning/class-access.js';
import { keepSharedAnswers } from '../functions/learning/shared-copy.js';
import { resolveLearner } from '../functions/learning/join.js';
import { createInvitationRequest } from '../functions/accounts/invitations.js';
import { reserveCallRoom, reserveCallRooms, finishCallRoom } from '../functions/learning/call-rooms.js';
import { recordingAction } from '../functions/learning/recording-core.js';
import { deleteLearnerIdentityForClass } from '../functions/learners/delete.js';
import { deleteConversationFor } from '../functions/messaging/delete.js';
import { quizService } from '../functions/quiz/service.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp: initializeAdmin } = require('firebase-admin/app');
const { getFirestore: adminFirestore, FieldValue } = require('firebase-admin/firestore');
const projectId = 'demo-phase2-security';
initializeAdmin({ projectId });
const admin = adminFirestore();
const clients = [];
const [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
function as(uid, learner = false) {
  const app = initializeApp({ projectId }, `phase2-${uid}`);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, host, Number(port), { mockUserToken: { sub: uid, email: learner ? `${uid}@learners.lesson-lit.firebaseapp.com` : `${uid}@example.test` } });
  clients.push({ app, db });
  return db;
}
const denied = async (name, action) => {
  await assert.rejects(action, error => error.code === 'permission-denied', name);
  console.log('DENIED', name);
};
try {
  await admin.doc('users/teacher').set({ role: 'teacher', displayName: 'Teacher' });
  await admin.doc('users/learner').set({ role: 'learner', learnerId: 'one', classId: 'c1', displayName: 'One' });
  await admin.doc('users/other').set({ role: 'learner', learnerId: 'two', classId: 'c1', displayName: 'Two' });
  await admin.doc('users/viewer').set({ role: 'teacher', displayName: 'Viewer' });
  await admin.doc('classes/c1').set({ teacherId: 'teacher', coTeachers: { viewer: { role: 'viewer' } }, classCode: 'CLS-234', status: 'active' });
  await admin.doc('classCodes/CLS-234').set({ classId: 'c1', teacherId: 'teacher', className: 'Demo', roster: [{ id: 'one', name: 'One Learner' }] });
  assert.equal((await resolveLearner(admin, { code: 'CLS-234', name: ' One Learner ', address: 'test-a' })).learnerId, 'one');
  await assert.rejects(() => resolveLearner(admin, { code: 'CLS-234', name: 'Other Learner', address: 'test-a' }), { code: 'not-found' });
  const writes = [];
  const realtime = { ref: () => ({ update: patch => { writes.push(patch); return Promise.resolve(); } }) };
  await assert.rejects(() => syncClassAccess(admin, realtime, 'c1', 'other'), { code: 'permission-denied' });
  await syncClassAccess(admin, realtime, 'c1', 'teacher');
  assert.deepEqual(writes.at(-1), { 'classOwners/c1': 'teacher', 'classTeachers/c1': {} });
  await admin.doc('classes/c1/members/learner').set({ learnerId: 'one', displayName: 'One' });
  await admin.doc('classes/c1/members/other').set({ learnerId: 'two', displayName: 'Two' });
  await admin.doc('classes/c1/learners/one').set({ displayName: 'One', authUid: 'learner' });
  await admin.doc('classes/c1/learners/two').set({ displayName: 'Two', authUid: 'other' });
  await admin.doc('classes/c1/items/i1').set({ type: 'lesson', hidden: false, locked: false });
  await admin.doc('classes/c1/topics/shown').set({ name: 'Shown topic', order: 0, hidden: false });
  await admin.doc('classes/c1/topics/secret').set({ name: 'Hidden topic', order: 1, hidden: true });
  await admin.doc('classes/c1/items/iHidden').set({ type: 'lesson', hidden: true, locked: false,
    boardPages: [{ text: 'Unreleased teacher material' }] });
  await admin.doc('classes/c1/items/i1/tasks/t1').set({ kind: 'task', hidden: false, locked: false, content: { type: 'doc', content: [] } });
  const learner = as('learner', true), other = as('other', true), teacher = as('teacher'), viewer = as('viewer'), outsider = as('outsider');
  const unusedCode = doc(teacher, 'classCodes/CLS-567');
  assert.equal((await getDoc(unusedCode)).exists(), false, 'teacher can check an unused class code');
  await denied('learner cannot probe unused class codes', () => getDoc(doc(learner, 'classCodes/CLS-567')));
  await denied('unrelated teacher cannot read an occupied class code', () => getDoc(doc(viewer, 'classCodes/CLS-234')));
  const newClass = doc(teacher, 'classes/created-with-blank-options');
  await runTransaction(teacher, async tx => {
    assert.equal((await tx.get(unusedCode)).exists(), false);
    // The optional class fields are absent, as in the ordinary create flow.
    tx.set(newClass, { teacherId: 'teacher', name: 'New class', level: 'B1', themeColor: 'teal',
      kind: 'language', classCode: 'CLS-567', status: 'active', learnerCount: 0,
      meeting: null, lessonStyle: 'adult', createdAt: serverTimestamp() });
    tx.set(unusedCode, { classId: newClass.id, teacherId: 'teacher', className: 'New class',
      roster: [], createdAt: serverTimestamp() });
  });
  assert.equal((await getDoc(newClass)).data()?.name, 'New class');
  assert.equal((await getDoc(unusedCode)).data()?.classId, newClass.id);
  await admin.doc('orgs/test-pilots').set({ name: 'Test Pilots', teachers: { teacher: {} },
    adminEmails: [], usage: { classes: 4 }, policy: {} });
  const orgCode = doc(teacher, 'classCodes/ORG-567');
  const orgClass = doc(teacher, 'classes/created-in-org-with-blank-options');
  await runTransaction(teacher, async tx => {
    assert.equal((await tx.get(orgCode)).exists(), false);
    const org = await tx.get(doc(teacher, 'orgs/test-pilots'));
    assert.equal(org.data()?.name, 'Test Pilots');
    tx.set(orgClass, { teacherId: 'teacher', name: 'Organisation class', level: 'B1',
      themeColor: 'teal', kind: 'language', classCode: 'ORG-567', status: 'active',
      learnerCount: 0, meeting: null, org: 'test-pilots', lessonStyle: 'adult', createdAt: serverTimestamp() });
    tx.set(orgCode, { classId: orgClass.id, teacherId: 'teacher', className: 'Organisation class',
      roster: [], org: 'test-pilots', createdAt: serverTimestamp() });
  });
  assert.equal((await getDoc(orgClass)).data()?.org, 'test-pilots');
  const nextCode = doc(viewer, 'classCodes/VIE-567');
  const nextClass = doc(viewer, 'classes/created-after-occupied-code');
  let attempts = 0;
  for (const code of [doc(viewer, 'classCodes/CLS-234'), nextCode]) {
    const available = await runTransaction(viewer, async tx => {
      let existing;
      try {
        existing = await tx.get(code);
      } catch (error) {
        if (error.code === 'permission-denied') return false;
        throw error;
      }
      if (existing.exists()) return false;
      tx.set(nextClass, { teacherId: 'viewer', name: 'Collision recovery', level: 'B1',
        themeColor: 'teal', kind: 'language', classCode: code.id, status: 'active',
        learnerCount: 0, meeting: null, lessonStyle: 'adult', createdAt: serverTimestamp() });
      tx.set(code, { classId: nextClass.id, teacherId: 'viewer', className: 'Collision recovery',
        roster: [], createdAt: serverTimestamp() });
      return true;
    });
    attempts += 1;
    if (available) break;
  }
  assert.equal(attempts, 2, 'an occupied private code must not stop the next candidate');
  assert.equal((await getDoc(nextClass)).data()?.classCode, 'VIE-567');
  const shownTopics = await getDocs(query(collection(learner, 'classes/c1/topics'), where('hidden', '==', false)));
  assert.deepEqual(shownTopics.docs.map(d => d.id), ['shown']);
  await denied('learner cannot read hidden topic metadata', () => getDoc(doc(learner, 'classes/c1/topics/secret')));
  await denied('learner topic lists must filter hidden metadata', () => getDocs(collection(learner, 'classes/c1/topics')));
  await getDoc(doc(teacher, 'classes/c1/topics/secret'));
  const visibleItems = await getDocs(query(collection(learner, 'classes/c1/items'), where('hidden', '==', false)));
  assert.deepEqual(visibleItems.docs.map(d => d.id), ['i1']);
  await denied('learner cannot read a hidden lesson and its board pages', () => getDoc(doc(learner, 'classes/c1/items/iHidden')));
  await denied('learner item lists must filter hidden lessons', () => getDocs(collection(learner, 'classes/c1/items')));
  await getDoc(doc(teacher, 'classes/c1/items/iHidden'));
  const taskPath = 'classes/c1/items/i1/tasks/t1';
  const bodyPath = `${taskPath}/private/body`;
  await admin.doc('classes/c1/items/i1/tasks/tHidden').set({ kind: 'task', hidden: true, locked: false, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Not released' }] }] } });
  await admin.doc('classes/c1/items/i1/tasks/tLocked').set({ kind: 'task', hidden: false, locked: true, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Locked material' }] }] } });
  await admin.doc(taskPath).update({ allowed: ['one'] });
  await admin.doc(bodyPath).set({ content: { type: 'doc', content: [] } });
  const visible = await getDocs(query(collection(learner, 'classes/c1/items/i1/tasks'), where('hidden', '==', false), where('locked', '==', false)));
  assert.deepEqual(visible.docs.map(d => d.id), ['t1']);
  await denied('teacher-hidden task cannot be opened directly', () => getDoc(doc(learner, 'classes/c1/items/i1/tasks/tHidden')));
  await denied('teacher-locked task cannot be opened directly', () => getDoc(doc(learner, 'classes/c1/items/i1/tasks/tLocked')));
  await denied('learner task lists must include the visibility filter', () => getDocs(collection(learner, 'classes/c1/items/i1/tasks')));
  await denied('learner task lists must include the lock filter', () => getDocs(query(collection(learner, 'classes/c1/items/i1/tasks'), where('hidden', '==', false))));
  await admin.doc('classes/c1/items/i1/tasks/tLocked').update({ locked: false });
  const unlocked = await getDocs(query(collection(learner, 'classes/c1/items/i1/tasks'), where('hidden', '==', false), where('locked', '==', false)));
  assert.deepEqual(new Set(unlocked.docs.map(d => d.id)), new Set(['t1', 'tLocked']));
  await admin.doc('classes/c1/items/i1/tasks/tLocked').update({ locked: true });
  await getDoc(doc(learner, bodyPath));
  await admin.doc(taskPath).update({ hidden: true });
  await denied('hidden task content is unavailable to its learner', () => getDoc(doc(learner, taskPath)));
  await denied('hidden task body is unavailable to its learner', () => getDoc(doc(learner, bodyPath)));
  await getDoc(doc(teacher, taskPath));
  await admin.doc(taskPath).update({ hidden: false });
  await admin.doc('classes/c1/items/i1').update({ locked: true });
  await denied('locked lesson task content is unavailable to its learner', () => getDoc(doc(learner, taskPath)));
  await denied('locked lesson task body is unavailable to its learner', () => getDoc(doc(learner, bodyPath)));
  await admin.doc('classes/c1/items/i1').update({ locked: false, hidden: true });
  await denied('hidden lesson task content is unavailable to its learner', () => getDoc(doc(learner, taskPath)));
  await admin.doc('classes/c1/items/i1').update({ hidden: false });
  await getDoc(doc(learner, taskPath));
  await admin.doc('classes/c1/video/host').set({ token: 'emulator-only-host-token' });
  await getDoc(doc(teacher, 'classes/c1/video/host'));
  await denied('view-only co-teacher cannot read the video host token', () => getDoc(doc(viewer, 'classes/c1/video/host')));
  await denied('learner cannot read the video host token', () => getDoc(doc(learner, 'classes/c1/video/host')));
  await denied('unrelated account cannot download class roster', () => getDoc(doc(outsider, 'classCodes/CLS-234')));
  await getDoc(doc(learner, 'classCodes/CLS-234'));
  await denied('client cannot write an invitation request directly', () => setDoc(doc(outsider, 'invitationRequests/forged'), { name: 'Spam', email: 'spam@example.test', at: new Date() }));
  for (let n = 0; n < 3; n++) await createInvitationRequest(admin, { name: 'Sam', email: 'sam@example.test' }, '127.0.0.1', 1000000);
  await assert.rejects(() => createInvitationRequest(admin, { name: 'Sam', email: 'sam@example.test' }, '127.0.0.1', 1000000), { code: 'resource-exhausted' });
  await denied('learner cannot assume another learner identity', () => updateDoc(doc(learner, 'users/learner'), { learnerId: 'two' }));
  await updateDoc(doc(learner, 'users/learner'), { displayName: 'One Updated' });
  const chat = { members: ['teacher', 'one'], names: { teacher: 'Teacher', one: 'One' }, roles: { teacher: 'teacher', one: 'learner' }, kind: 'group', title: 'Class', classId: 'c1', createdBy: 'teacher', at: 1, lastAt: 1 };
  await setDoc(doc(teacher, 'chats/group'), chat);
  await setDoc(doc(teacher, 'chats/group/msgs/owned'), { by: 'teacher', text: 'Initial private text', at: 1 });
  const newWords = { text: 'Edited private text' }, alsoSearch = (b) => b.update(doc(teacher, 'chats/group'), { searchRev: increment(1) });
  await denied('a change without the copy of what a message said', () => { const b = writeBatch(teacher); b.update(doc(teacher, 'chats/group/msgs/owned'), newWords); alsoSearch(b); return b.commit(); });
  await changeKept(doc(teacher, 'chats/group/msgs/owned'), newWords, alsoSearch);
  assert.equal((await getDoc(doc(teacher, 'chats/group'))).data().searchRev, 1, 'message edit and search invalidation commit together');
  await denied('a chat member cannot skip or reset the search revision', () => updateDoc(doc(learner, 'chats/group'), { searchRev: 50 }));
  await admin.doc('callRooms/r-test').set({ state: 'free', url: 'https://example.test/r-test' });
  await admin.doc('callRooms/r-second').set({ state: 'free', url: 'https://example.test/r-second' });
  await admin.doc('callRooms/r-third').set({ state: 'free', url: 'https://example.test/r-third' });
  await denied('learner cannot reserve a room directly', () => updateDoc(doc(learner, 'callRooms/r-test'), { state: 'used', by: 'learner', usedAt: Date.now(), for: 'chat:group' }));
  await denied('learner cannot list available room URLs', () => import('firebase/firestore').then(({ getDocs, collection }) => getDocs(collection(learner, 'callRooms'))));
  await assert.rejects(() => reserveCallRoom(admin, 'learner', 'instant:learner'), { code: 'permission-denied' });
  await assert.rejects(() => reserveCallRoom(admin, 'other', 'chat:group'), { code: 'permission-denied' });
  // A learner rings where their class allows it, and nobody rings in a chat of a past class.
  const theirClass = admin.doc(`classes/${(await admin.doc('users/learner').get()).get('classId')}`), before = (await theirClass.get()).get('messaging') ?? {};
  for (const messaging of [{ calls: 'off' }, { calls: 'teachers' }, { mode: 'off' }]) { await theirClass.set({ messaging }, { mergeFields: ['messaging'] }); await assert.rejects(() => reserveCallRoom(admin, 'learner', 'chat:group'), { code: 'permission-denied' }, JSON.stringify(messaging)); }
  await theirClass.set({ messaging: before }, { mergeFields: ['messaging'] });
  await admin.doc('chats/group').update({ shut: { why: 'archived', name: 'B1' } });
  for (const who of ['learner', 'teacher']) await assert.rejects(() => reserveCallRoom(admin, who, 'chat:group'), { code: 'failed-precondition' }, who);
  await admin.doc('chats/group').update({ shut: FieldValue.delete() });
  const room1 = await reserveCallRoom(admin, 'learner', 'chat:group');
  const room2 = await reserveCallRoom(admin, 'learner', 'chat:group');
  assert.notEqual(room1.name, room2.name);
  await assert.rejects(() => reserveCallRoom(admin, 'learner', 'chat:group'), { code: 'resource-exhausted' });
  await assert.rejects(() => finishCallRoom(admin, 'other', room1.name), { code: 'permission-denied' });
  await finishCallRoom(admin, 'learner', room1.name);
  const room3 = await reserveCallRoom(admin, 'learner', 'chat:group');
  assert.ok(room3.name !== room1.name && room3.name !== room2.name);
  // The groups of a lesson are given their rooms together: all or none, within the same limits.
  await admin.doc('classes/c-groups').set({ teacherId: 'grouper', name: 'Groups' }); await admin.doc('users/grouper').set({ role: 'teacher' });
  for (let i = 0; i < 3; i++) await admin.doc(`callRooms/r-group${i}`).set({ state: 'free', url: `https://example.test/r-group${i}` });
  const groups = n => Array.from({ length: n }, (_, i) => `breakout:c-groups:g${i}`);
  const freeNow = async () => (await admin.collection('callRooms').where('state', '==', 'free').get()).size;
  const had = await freeNow();
  await assert.rejects(() => reserveCallRooms(admin, 'grouper', groups(had + 1)), { code: 'resource-exhausted' });
  assert.equal(await freeNow(), had, 'no room is taken when there are not enough for every group');
  await assert.rejects(() => reserveCallRooms(admin, 'learner', groups(2)), { code: 'permission-denied' });
  for (const bad of [['breakout:c-groups:g0', 'breakout:c1:g1'], ['breakout:c-groups:g0', 'breakout:c-groups:g0'], ['breakout:c-groups:g0', 'instant:grouper'], []]) await assert.rejects(() => reserveCallRooms(admin, 'grouper', bad), { code: 'invalid-argument' });
  await assert.rejects(() => reserveCallRooms(admin, 'grouper', groups(13)), { code: 'resource-exhausted' });
  for (const status of ['archived', 'deleted']) { await admin.doc('classes/c-groups').update({ status }); await assert.rejects(() => reserveCallRooms(admin, 'grouper', groups(1)), { code: 'failed-precondition' }, status); }
  await admin.doc('classes/c-groups').update({ status: 'active' });
  const together = await reserveCallRooms(admin, 'grouper', groups(3));
  assert.equal(new Set(together.map(r => r.name)).size, 3);
  for (const [i, r] of together.entries()) assert.equal((await admin.doc(`callRooms/${r.name}`).get()).get('for'), groups(3)[i]);
  assert.equal(Object.keys((await admin.doc('callActiveReservations/grouper').get()).get('rooms')).length, 3);
  const hourNow = (await admin.collection('callReservationLimits').get()).docs.find(d => d.id.startsWith('grouper_'));
  assert.equal(hourNow.get('count'), 3, 'each room counts towards the hour');
  await hourNow.ref.update({ count: 29 }); for (const n of [1, 2]) await admin.doc(`callRooms/r-more${n}`).set({ state: 'free', url: `https://example.test/r-more${n}` });
  await assert.rejects(() => reserveCallRooms(admin, 'grouper', groups(2)), { code: 'resource-exhausted' });
  await denied('learner cannot add a chat member', () => updateDoc(doc(learner, 'chats/group'), { members: ['teacher', 'one', 'two'] }));
  await denied('learner cannot change a chat role', () => updateDoc(doc(learner, 'chats/group'), { 'roles.one': 'teacher' }));
  await denied('learner cannot change class membership metadata', () => updateDoc(doc(learner, 'chats/group'), { classId: 'other-class' }));
  await updateDoc(doc(learner, 'chats/group'), { 'seen.one': 2 });
  await denied('learner cannot change another read receipt', () => updateDoc(doc(learner, 'chats/group'), { 'seen.teacher': 3 }));
  await denied('unrelated learner cannot read chat', () => getDoc(doc(other, 'chats/group')));
  const answer = { learnerUid: 'learner', learnerId: 'one', itemId: 'i1', taskId: 't1', responses: {}, checked: false };
  await setDoc(doc(learner, 'classes/c1/answers/t1_learner'), answer);
  await updateDoc(doc(learner, 'classes/c1/answers/t1_learner'), { responses: { q1: 'answer' } });
  await admin.doc('classes/c1/items/i1/tasks/t1-timed').set({ kind: 'task', hidden: false, locked: false, content: { type: 'doc', content: [] } });
  const timedAnswer = doc(learner, 'classes/c1/answers/t1-timed_learner');
  const timedBase = { learnerUid: 'learner', learnerId: 'one', itemId: 'i1', taskId: 't1-timed' };
  await setDoc(timedAnswer, { ...timedBase, engagement: { version: 1, activeMs: increment(1200), questions: {} }, updatedAt: serverTimestamp() }, { merge: true });
  await setDoc(timedAnswer, { ...timedBase, responses: { q1: 'saved after timing' }, updatedAt: serverTimestamp() }, { merge: true });
  assert.equal((await getDoc(timedAnswer)).data()?.responses?.q1, 'saved after timing');
  await setDoc(timedAnswer, { ...timedBase, engagement: { version: 1, activeMs: increment(600), questions: {} }, updatedAt: serverTimestamp() }, { merge: true });
  await denied('learner cannot forge a checked timed answer', () => updateDoc(timedAnswer, { checked: true }));
  await denied('learner cannot forge a score on timed answer', () => updateDoc(timedAnswer, { score: 100, total: 100 }));
  await denied('learner cannot forge a score', () => updateDoc(doc(learner, 'classes/c1/answers/t1_learner'), { score: 100, total: 100 }));
  await denied('learner cannot submit without server grading', () => updateDoc(doc(learner, 'classes/c1/answers/t1_learner'), { checked: true }));
  await denied('learner cannot create a checked answer', () => setDoc(doc(learner, 'classes/c1/answers/t2_learner'), { ...answer, taskId: 't2', checked: true }));
  await admin.doc('classes/c1/answers/t1_learner').update({ checked: true, score: 1, total: 1 });
  await denied('learner cannot alter answers after grading', () => updateDoc(doc(learner, 'classes/c1/answers/t1_learner'), { responses: { q1: 'changed after checking' } }));
  await denied('learner cannot forge an exam start', () => setDoc(doc(learner, 'classes/c1/examRuns/i_i1_learner'), { scope: 'i_i1', uid: 'learner', startMs: 1, submittedMs: null }));
  await admin.doc('classes/c1/items/i1/tasks/t1').update({ content: { type: 'doc', content: [{ type: 'gap', attrs: { id: 'q1' } }] } });
  await admin.doc('classes/c1/items/i1/tasks/t1/private/key').set({ q1: { kind: 'gap', answers: ['correct'] } });
  await admin.doc('classes/c1/answers/t1_learner').update({ checked: false, score: 0, total: 0, responses: { q1: 'correct' } });
  await assert.rejects(() => assessTaskForLearner(admin, { uid: 'other' }, { classId: 'c1', itemId: 'i1', taskId: 't1' }), { code: 'permission-denied' });
  await assert.rejects(() => assessTaskForLearner(admin, { uid: 'learner', token: { proxyBy: 'teacher' } }, { classId: 'c1', itemId: 'i1', taskId: 't1' }), { code: 'permission-denied' });
  // A group's shared copy: only its people check it, only a group copy has a check, and the key comes after.
  const rt = {};
  const copyDb = { ref: (path) => ({
    child: (c) => copyDb.ref(`${path}/${c}`), get: async () => ({ val: () => rt[path] ?? null }), set: async (v) => { rt[path] = v; },
    update: async (v) => { for (const [k, x] of Object.entries(v)) { if (x === null) for (const at of Object.keys(rt)) { if (at === `${path}/${k}`) delete rt[at]; } else rt[`${path}/${k}`] = x; } },
  }) };
  const copyCheck = (uid, action, token = {}) => assessCopyForLearner(admin, copyDb, { uid, token }, { classId: 'c1', itemId: 'i1', taskId: 't1', action });
  await assert.rejects(() => copyCheck('learner', 'check'), { code: 'permission-denied' });
  for (const place of ['class', 'l-learner']) { rt['copies/c1/t1/who/learner'] = place; await assert.rejects(() => copyCheck('learner', 'check'), { code: 'permission-denied' }); }
  rt['copies/c1/t1/who/learner'] = 'g-p1';
  await assert.rejects(() => copyCheck('other', 'check'), { code: 'permission-denied' });
  await assert.rejects(() => copyCheck('learner', 'check', { proxyBy: 'teacher' }), { code: 'permission-denied' });
  assert.deepEqual(await copyCheck('learner', 'read'), { key: null, checked: false }, 'no key before the group has checked');
  const copyDone = await copyCheck('learner', 'check');
  assert.equal(copyDone.checked, true); assert.equal(copyDone.key.q1.answers[0], 'correct');
  assert.equal(rt['copies/c1/t1/c/g-p1/done/t1'].by, 'learner');
  assert.equal((await copyCheck('learner', 'read')).checked, true);
  await assert.rejects(() => copyCheck('learner', 'reset'), { code: 'permission-denied' });
  const checked = await assessTaskForLearner(admin, { uid: 'learner' }, { classId: 'c1', itemId: 'i1', taskId: 't1' });
  assert.equal(checked.checked, true);
  assert.equal((await admin.doc('classes/c1/answers/t1_learner').get()).get('score'), 1);
  await admin.doc('classes/c1/answers/t1_learner').update({ checked: false, attempts: 0 });
  await Promise.all([
    assessTaskForLearner(admin, { uid: 'learner' }, { classId: 'c1', itemId: 'i1', taskId: 't1' }),
    assessTaskForLearner(admin, { uid: 'learner' }, { classId: 'c1', itemId: 'i1', taskId: 't1' }),
  ]);
  assert.equal((await admin.doc('classes/c1/answers/t1_learner').get()).get('attempts'), 1, 'concurrent checks must count once');
  // Work done in a group's copy becomes each one's own, and a learner's save puts whole answers in place (saveResponses).
  await admin.doc('classes/c1/items/i1/tasks/tkeep').set({ kind: 'task', content: { type: 'doc', content: [{ type: 'gap', attrs: { id: 'a.1' } }, { type: 'pq', attrs: { id: 'odd', kind: 'odd' } }] } });
  await admin.doc('classes/c1/items/i1/tasks/tkeep/private/key').set({ 'a.1': { kind: 'gap', answers: ['went'] } });
  const made = [{ v: JSON.stringify('went'), b: 'learner', t: 1 }, { v: JSON.stringify({ pick: 1, reason: 'Yes' }), b: 'other', t: 2 }];
  const live = { 'copies/c1/tkeep/who': { learner: 'g-1', other: 'g-1' }, 'copies/c1/tkeep/c/g-1/r': { tkeep: { 'a%2E1': made[0], odd: made[1] } } };
  const liveDb = { ref: (path) => ({ child: (c) => liveDb.ref(`${path}/${c}`), get: async () => ({ val: () => live[path] ?? null }) }) };
  assert.equal(await keepSharedAnswers(admin, liveDb, 'c1', 'i1', ['tkeep']), 2);
  const keptRef = doc(learner, 'classes/c1/answers/tkeep_learner'), kept = async () => (await admin.doc('classes/c1/answers/tkeep_learner').get()).data();
  await setDoc(keptRef, { learnerUid: 'learner', learnerId: 'one', itemId: 'i1', taskId: 'tkeep', responses: { odd: { reason: 'No' } }, updatedAt: serverTimestamp() },
    { mergeFields: ['learnerUid', 'learnerId', 'itemId', 'taskId', 'updatedAt', new FieldPath('responses', 'odd')] });
  assert.deepEqual((await kept()).responses, { 'a.1': 'went', odd: { reason: 'No' } });
  await denied('learner cannot say their work came from a group', () => updateDoc(keptRef, { shared: { copy: 'g-9', print: 'x' } }));
  live['copies/c1/tkeep/c/g-1/done'] = { tkeep: { by: 'other', at: 9 } };
  await keepSharedAnswers(admin, liveDb, 'c1', 'i1');
  assert.equal((await kept()).checked, false, 'changed by the learner, so it stays theirs');
  const both = (await admin.doc('classes/c1/answers/tkeep_other').get()).data();
  assert.deepEqual([both.checked, both.score, both.submittedAt, both.responses['a.1']], [true, 1, 9, 'went']);
  await admin.doc('classes/c1/items/i1/tasks/tunknown').set({
    kind: 'task', hidden: false, locked: false, afterCheck: 'retry',
    content: { type: 'doc', content: [{ type: 'gap', attrs: { id: 'known' } }, { type: 'gap', attrs: { id: 'unknown' } }] },
  });
  await admin.doc('classes/c1/items/i1/tasks/tunknown/private/key').set({
    known: { kind: 'gap', answers: ['Saturday'] }, unknown: { kind: 'gap', answers: [] },
  });
  await admin.doc('classes/c1/answers/tunknown_learner').set({
    learnerUid: 'learner', learnerId: 'one', itemId: 'i1', taskId: 'tunknown',
    responses: { known: 'Saturday', unknown: 'Tuesday' }, checked: false,
  });
  await assessTaskForLearner(admin, { uid: 'learner' }, { classId: 'c1', itemId: 'i1', taskId: 'tunknown' });
  const unknownChecked = (await admin.doc('classes/c1/answers/tunknown_learner').get()).data();
  assert.equal(unknownChecked.score, 1);
  assert.equal(unknownChecked.total, 1, 'a blank key must not count against the learner');
  const unknownReset = await assessTaskForLearner(admin, { uid: 'learner' }, { classId: 'c1', itemId: 'i1', taskId: 'tunknown', action: 'reset' });
  assert.deepEqual(unknownReset.responses, { known: 'Saturday', unknown: 'Tuesday' }, 'retrying wrong answers must preserve unmarked responses');
  await admin.doc('classes/c1/items/i1/tasks/tparts').set({
    kind: 'task', hidden: false, locked: false,
    content: { type: 'doc', content: [
      { type: 'subTask', attrs: { id: 'part1' }, content: [{ type: 'gap', attrs: { id: 'q1' } }] },
      { type: 'subTask', attrs: { id: 'part2' }, content: [{ type: 'gap', attrs: { id: 'q2' } }] },
    ] },
  });
  await admin.doc('classes/c1/items/i1/tasks/tparts/private/key').set({
    q1: { kind: 'gap', answers: ['one'] }, q2: { kind: 'gap', answers: ['two'] },
  });
  await admin.doc('classes/c1/answers/tparts_learner').set({
    learnerUid: 'learner', learnerId: 'one', itemId: 'i1', taskId: 'tparts',
    responses: { q1: 'one', q2: 'two' }, checked: false, checkedParts: [],
  });
  await assert.rejects(() => assessTaskForLearner(admin, { uid: 'learner' }, {
    classId: 'c1', itemId: 'i1', taskId: 'tparts',
  }), { code: 'failed-precondition' }, 'fully assessable parts must be checked separately');
  await Promise.all(['part1', 'part2'].map(partId => checkSubTaskForLearner(admin, { uid: 'learner' }, {
    classId: 'c1', itemId: 'i1', taskId: 'tparts', partId, action: 'check',
  })));
  const checkedParts = (await admin.doc('classes/c1/answers/tparts_learner').get()).data();
  assert.deepEqual(new Set(checkedParts.checkedParts), new Set(['part1', 'part2']), 'concurrent part checks must preserve both parts');
  assert.equal(checkedParts.score, 2);
  assert.equal(checkedParts.total, 2);
  assert.equal(checkedParts.attempts, 1);
  await admin.doc('classes/c1/items/i1/tasks/tmixed').set({
    kind: 'task', hidden: false, locked: false,
    content: { type: 'doc', content: [
      { type: 'subTask', attrs: { id: 'part1' }, content: [{ type: 'gap', attrs: { id: 'q1' } }] },
      { type: 'subTask', attrs: { id: 'part2' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Discuss your answer.' }] }] },
    ] },
  });
  await admin.doc('classes/c1/items/i1/tasks/tmixed/private/key').set({ q1: { kind: 'gap', answers: ['one'] } });
  await admin.doc('classes/c1/answers/tmixed_learner').set({
    learnerUid: 'learner', learnerId: 'one', itemId: 'i1', taskId: 'tmixed',
    responses: { q1: 'one' }, checked: false,
  });
  await assert.rejects(() => assessTaskForLearner(admin, { uid: 'learner' }, {
    classId: 'c1', itemId: 'i1', taskId: 'tmixed',
  }), { code: 'failed-precondition' }, 'a discussion-only part must not expose answers through whole-task checking');
  const mixed = await checkSubTaskForLearner(admin, { uid: 'learner' }, {
    classId: 'c1', itemId: 'i1', taskId: 'tmixed', partId: 'part1', action: 'check',
  });
  assert.equal(mixed.complete, true, 'the answered part completes a task with a discussion-only part');
  assert.equal((await admin.doc('classes/c1/answers/tmixed_learner').get()).get('score'), 1);
  await admin.doc('classes/c1/items/exam').set({ type: 'exam', exam: { minutes: 5 }, hidden: false, locked: false });
  const started = await runExamForLearner(admin, { uid: 'learner' }, { classId: 'c1', scope: 'i_exam', action: 'start' }, 1000);
  assert.equal(started.startMs, 1000);
  const repeated = await runExamForLearner(admin, { uid: 'learner' }, { classId: 'c1', scope: 'i_exam', action: 'start' }, 2000);
  assert.equal(repeated.startMs, 1000);
  const submitted = await runExamForLearner(admin, { uid: 'learner' }, { classId: 'c1', scope: 'i_exam', action: 'submit' }, 3000);
  assert.equal(submitted.submittedMs, 3000);
  const handIn = await admin.doc('classes/c1/answers/__exam_exam_learner').get();
  assert.equal(handIn.get('examSubmittedMs'), 3000, 'an exam hand-in is visible to progress screens before marking');
  assert.equal(handIn.get('checked'), false, 'hand-in does not release an answer key');
  assert.equal(handIn.get('waiting'), true, 'a handed-in exam waits for the teacher');
  console.log('Server assessment and exam ownership checks passed.');

  // An exam with a time limit, against the real rules: the last words are taken for a minute after the end and
  // no longer, the exam always closes, and its scores wait for the teacher where the learner can't read them.
  {
    const E = 'classes/c1/items/timed', MIN = 60_000, me = { learnerUid: 'learner', learnerId: 'one', itemId: 'timed' };
    const text = (id, answers) => ({ [id]: { kind: 'gap', answers } }), gapDoc = (...ids) => ({ type: 'doc', content: ids.map(id => ({ type: 'gap', attrs: { id } })) });
    await admin.doc(E).set({ type: 'exam', exam: { minutes: 5 }, hidden: false, locked: false, due: 1000, examReleased: false });
    const task = async (id, content, key) => { await admin.doc(`${E}/tasks/${id}`).set({ kind: 'task', hidden: false, locked: false, content }); await admin.doc(`${E}/tasks/${id}/private/key`).set(key); };
    await task('xa', gapDoc('a1', 'a2'), { ...text('a1', ['one']), ...text('a2', ['two']) });
    await task('xb', gapDoc('b1', 'b2', 'b3'), { ...text('b1', ['x']), ...text('b2', ['y']), ...text('b3', ['z']) });
    await task('xw', { type: 'doc', content: [{ type: 'writing', attrs: { id: 'w', points: 20 } }] }, { w: { kind: 'writing', model: '' } });
    const runDoc = admin.doc('classes/c1/examRuns/i_timed_learner'), learnerAnswer = id => doc(learner, `classes/c1/answers/${id}_learner`);
    const started = ago => runDoc.set({ scope: 'i_timed', uid: 'learner', learnerId: 'one', startMs: Date.now() - ago, submittedMs: null });
    const say = (id, responses) => setDoc(learnerAnswer(id), { ...me, taskId: id, responses, updatedAt: serverTimestamp() }, { merge: true });
    await started(4 * MIN); await say('xa', { a1: 'one' });
    assert.equal((await runExamForLearner(admin, { uid: 'learner' }, { classId: 'c1', scope: 'i_timed', action: 'submit', ifOver: true })).submittedMs, null, 'a device whose clock is fast can’t end the exam early');
    assert.ok(Math.abs((await runExamForLearner(admin, { uid: 'learner' }, { classId: 'c1', scope: 'i_timed', action: 'submit', ifOver: true })).now - Date.now()) < MIN, 'and it hears the right time');
    await started(5 * MIN + 20_000); await say('xa', { a1: 'one', a2: 'to' });
    await started(6 * MIN + 5_000); await denied('words written long after the end', () => say('xa', { a1: 'one', a2: 'two' }));
    // A mark a teacher is still writing on any task waits there too (src/lib/markDrafts.ts): only teachers read or write it.
    const draft = (by, uid = 'teacher') => doc(by, `classes/c1/examMarks/t_lesson~${uid}_learner`), writes = (comment, uid = 'teacher') => ({ scope: `t_lesson~${uid}`, learnerUid: 'learner', learnerId: 'one', itemId: 'lesson', given: { w: { mark: { score: null, comment }, was: null, version: 0 } } });
    await setDoc(draft(teacher), writes('Half a comm')); await setDoc(draft(teacher), writes('Half a comment.'), { mergeFields: ['scope', 'learnerUid', 'learnerId', 'itemId', 'given'] });
    await denied('learner cannot read a mark being written', () => getDoc(draft(learner)));
    await denied('learner cannot write one', () => setDoc(draft(learner, 'learner'), writes('Mine', 'learner')));
    // The notes and codes on the writing wait in the same record (src/lib/noteKeeping.ts), until Done puts them with the learner's.
    {
      const note = { id: 'n', qid: 'w', start: 0, end: 4, quote: 'goed', kind: 'code', code: 'T', replies: [], version: 0 }, given = { 'the notes': { notes: [note], asks: { w: { status: 'open', before: 'goed', at: 1 } } } };
      await setDoc(draft(teacher), { ...writes(''), given }, { mergeFields: ['scope', 'learnerUid', 'learnerId', 'itemId', 'given'] });
      assert.equal((await getDoc(draft(teacher))).data().given['the notes'].notes[0].code, 'T');
      await denied('learner cannot read notes being written', () => getDoc(draft(learner)));
      await denied('learner cannot find them by asking for their own', () => getDocs(query(collection(learner, 'classes/c1/examMarks'), where('learnerUid', '==', 'learner'))));
      await denied('learner cannot change them', () => updateDoc(draft(learner), { given: {} }));
      const sent = by => doc(by, 'classes/c1/annotations/n-learner'), { id: _, version: __, ...rest } = note;
      await writeBatch(teacher).set(sent(teacher), { ...rest, taskId: 'lesson', target: 'answer', visibility: 'private', learnerUid: 'learner', at: serverTimestamp() }).commit();
      assert.equal((await getDoc(sent(learner))).data().code, 'T', 'after Done the learner reads it');
      await admin.doc('classes/c1/annotations/n-learner').delete();
    }
    await setDoc(draft(teacher), { ...writes(''), given: {} }, { mergeFields: ['scope', 'learnerUid', 'learnerId', 'itemId', 'given'] });
    await admin.doc('classes/c1/examMarks/t_lesson~teacher_learner').delete();
    // The trainer's part of a training form (src/training/whoFills.ts): private until Done, then the trainee's to read only.
    {
      const theirs = { score: null, comment: '', given: true, fields: { strengths: 'Calm', 'r.p1': '1' } }, form = { ...writes(''), given: { f1: { mark: { ...theirs, fields: { strengths: 'Cal' } }, was: null, version: 0 } } };
      await setDoc(draft(teacher), form);
      assert.equal((await getDoc(draft(teacher))).data().given.f1.mark.fields.strengths, 'Cal');
      await denied('trainee cannot read what the trainer has not finished', () => getDoc(draft(learner)));
      await denied('trainee cannot find it by asking for their own', () => getDocs(query(collection(learner, 'classes/c1/examMarks'), where('learnerUid', '==', 'learner'))));
      await denied('trainee cannot change it', () => updateDoc(draft(learner), { 'given.f1.mark.fields.strengths': 'Perfect' }));
      await denied('trainee cannot remove it', () => deleteDoc(draft(learner)));
      const own = 'classes/c1/answers/form1_learner', made = { learnerUid: 'learner', learnerId: 'one', itemId: 'lesson', taskId: 'form1', responses: { f1: { fields: { who: 'Mia' } } } };
      await admin.doc(own).set(made);
      await denied('trainee cannot write the trainer’s part', () => updateDoc(doc(learner, own), { marks: { f1: theirs } }));
      await updateDoc(doc(teacher, own), { 'marks.f1': theirs });
      assert.deepEqual((await getDoc(doc(learner, own))).data().marks.f1.fields, theirs.fields, 'after Done the trainee reads it');
      await denied('trainee cannot change it after Done', () => updateDoc(doc(learner, own), { 'marks.f1.fields.strengths': 'Perfect' }));
      await denied('trainee cannot take it out', () => updateDoc(doc(learner, own), { marks: {} }));
      await denied('a teacher who may only look fills in nothing', () => updateDoc(doc(viewer, own), { 'marks.f1.fields.strengths': 'Mine' }));
      await Promise.all([admin.doc(own).delete(), admin.doc('classes/c1/examMarks/t_lesson~teacher_learner').delete()]);
    }
    await denied('learner cannot mark their own exam', () => setDoc(doc(learner, 'classes/c1/examMarks/i_timed_learner'), { tasks: {} }));
    // The learner never came back: opening the class hands the exam in with what is saved, and marks it.
    await assert.rejects(() => settleExam(admin, { uid: 'learner' }, { classId: 'c1', scope: 'i_timed' }), { code: 'permission-denied' });
    await assert.rejects(() => settleExam(admin, { uid: 'viewer' }, { classId: 'c1', scope: 'i_timed' }), { code: 'permission-denied' });
    assert.deepEqual(await settleExam(admin, { uid: 'teacher' }, { classId: 'c1', scope: 'i_timed' }), { closed: 1, marked: 1 });
    const run = (await runDoc.get()).data();
    assert.equal(run.submittedMs, run.startMs + 5 * MIN);
    assert.deepEqual(await settleExam(admin, { uid: 'teacher' }, { classId: 'c1', scope: 'i_timed' }), { closed: 0, marked: 0 }, 'nothing is done twice');
    const kept = await getDoc(doc(teacher, 'classes/c1/examMarks/i_timed_learner'));
    assert.deepEqual(Object.fromEntries(Object.entries(kept.data().tasks).map(([id, r]) => [id, [r.score, r.total, r.blank ?? null]])), { xa: [1, 2, null], xb: [0, 3, null], xw: [0, 0, { w: 20 }] }, 'parts left empty count');
    await denied('learner cannot read the scores before the results', () => getDoc(doc(learner, 'classes/c1/examMarks/i_timed_learner')));
    assert.equal((await getDoc(learnerAnswer('xa'))).data().score, undefined, 'and nothing on their own answer says it');
    // Handed in while the time runs, it is marked at once.
    await runDoc.delete(); await admin.doc('classes/c1/examMarks/i_timed_learner').delete(); await admin.doc('classes/c1/answers/__exam_timed_learner').delete();
    await started(MIN); await say('xw', { w: 'My report.' });
    await runExamForLearner(admin, { uid: 'learner' }, { classId: 'c1', scope: 'i_timed', action: 'submit' });
    assert.deepEqual((await admin.doc('classes/c1/examMarks/i_timed_learner').get()).data().tasks.xw.toMark, ['w']);
    await denied('nothing is written after handing in', () => say('xa', { a1: 'changed' }));
    // Released: the scores are on the learner's answers, without the learner opening anything.
    await admin.doc(E).update({ examReleased: true });
    await settleExam(admin, { uid: 'teacher' }, { classId: 'c1', scope: 'i_timed', again: true });
    const theirs = async id => (await getDoc(learnerAnswer(id))).data();
    assert.deepEqual([(await theirs('xa')).score, (await theirs('xb')).total, (await theirs('xb')).checked, (await theirs('xw')).waiting], [1, 3, true, true]);
    assert.equal((await assessTaskForLearner(admin, { uid: 'learner' }, { classId: 'c1', itemId: 'timed', taskId: 'xb' })).checked, true, 'a part left empty opens with its answers');
    // What a teacher gives by hand on an exam waits where the learner can't read it, and comes with the results.
    {
      const R = 'classes/c1/examMarks/i_timed_learner', mark = (score, comment) => ({ w: { score, max: 20, comment } });
      const teacherMark = async (id, fields) => updateDoc(doc(teacher, R), { [`given.${id}`]: fields });
      const settle = (again) => settleExam(admin, { uid: 'teacher' }, { classId: 'c1', scope: 'i_timed', again });
      const kept = async () => (await admin.doc(R).get()).data();
      await denied('learner cannot write marks beside an exam', () => updateDoc(doc(learner, R), { given: { xw: { marks: mark(20, '') } } }));
      await denied('a teacher who may only look gives no marks', () => updateDoc(doc(viewer, R), { given: { xw: { marks: mark(20, '') } } }));
      await denied('teacher cannot change the scores the server gave', () => updateDoc(doc(teacher, R), { 'tasks.xa.score': 2 }));
      await denied('teacher cannot say the results are out', () => updateDoc(doc(teacher, R), { released: false, given: {} }));
      await denied('a record is one learner’s and one exam’s', () => setDoc(doc(teacher, 'classes/c1/examMarks/i_timed_other'), { scope: 'i_timed', learnerUid: 'learner', learnerId: 'one', itemId: 'timed', given: {} }));
      await denied('teacher cannot make scores of their own', () => setDoc(doc(teacher, 'classes/c1/examMarks/i_timed_other'), { scope: 'i_timed', learnerUid: 'other', learnerId: 'two', itemId: 'timed', given: {}, tasks: {} }));
      await setDoc(doc(teacher, 'classes/c1/examMarks/i_timed_other'), { scope: 'i_timed', learnerUid: 'other', learnerId: 'two', itemId: 'timed', given: { xw: { marks: mark(3, 'Early') } } });
      await admin.doc('classes/c1/examMarks/i_timed_other').delete();
      // Marked after the release, then taken back: the marks leave the learner's answer and are kept.
      await updateDoc(doc(teacher, 'classes/c1/answers/xw_learner'), { marks: mark(12, 'Good start') });
      await admin.doc('classes/c1/annotations/n1').set({ taskId: 'xw', target: 'answer', learnerUid: 'learner', visibility: 'private', code: 'sp', replies: [] });
      assert.equal(await placeGiven(admin, admin.doc('classes/c1'), admin.doc('classes/c1/answers/xw_learner')), false, 'released: they stay where the learner reads them');
      await admin.doc(E).update({ examReleased: false }); await settle(false);
      assert.deepEqual([(await theirs('xw')).marks, (await theirs('xw')).corrections, (await kept()).given.xw.marks.w.score, (await kept()).released], [undefined, undefined, 12, false]);
      await denied('learner cannot read a note on their exam before the results', () => getDoc(doc(learner, 'classes/c1/annotations/n1')));
      assert.equal((await getDoc(doc(teacher, 'classes/c1/annotations/n1'))).data().heldFor, 'learner');
      assert.deepEqual(await settle(false), { closed: 0, marked: 0 }, 'and it is settled once');
      // Changed while they wait, and one more from a page opened before: both arrive with the results.
      await teacherMark('xw', { marks: mark(14, 'Better'), corrections: {} });
      const old = admin.doc('classes/c1/answers/xw_learner'), before = await old.get();
      await updateDoc(doc(teacher, 'classes/c1/answers/xw_learner'), { marks: mark(null, 'Look at the ending') });
      assert.equal(await examAnswerGiven(admin, { params: { classId: 'c1' }, data: { before, after: await old.get() } }), true);
      assert.deepEqual([(await theirs('xw')).marks, (await kept()).given.xw.marks.w], [undefined, { score: 14, max: 20, comment: 'Look at the ending' }]);
      await admin.doc(E).update({ examReleased: true }); await settle(true);
      assert.deepEqual([(await theirs('xw')).marks.w.score, (await theirs('xw')).waiting, (await kept()).given.xw], [14, false, undefined]);
      assert.equal((await getDoc(doc(learner, 'classes/c1/annotations/n1'))).data().visibility, 'private');
      await settle(true); assert.equal((await theirs('xw')).marks.w.score, 14, 'releasing twice changes nothing');
      // A part nobody wrote in, marked by hand, and the learner opening the results before the server put them there.
      await admin.doc(E).update({ examReleased: false }); await settle(false);
      await admin.doc('classes/c1/answers/xw_learner').delete(); await admin.doc(E).update({ examReleased: true });
      await assessTaskForLearner(admin, { uid: 'learner' }, { classId: 'c1', itemId: 'timed', taskId: 'xw' });
      assert.deepEqual([(await theirs('xw')).marks.w.score, (await kept()).given.xw], [14, undefined]);
      // Marks saved before this was so: the release moves them once, and leaves lessons and shared results alone.
      await admin.doc(E).update({ examReleased: false });
      await admin.doc('classes/c1/answers/t1_learner').update({ marks: { q1: { score: 1, comment: 'Kept' } } });
      assert.equal((await moveExamMarks(admin)).answers, 1); assert.equal((await theirs('xw')).marks.w.score, 14, 'looking writes nothing');
      await moveExamMarks(admin, { write: true });
      assert.deepEqual([(await theirs('xw')).marks, (await kept()).given.xw.marks.w.score, (await moveExamMarks(admin)).answers], [undefined, 14, 0]);
      assert.equal((await theirs('t1')).marks.q1.comment, 'Kept', 'a lesson’s marks are read as before');
      await admin.doc('classes/c1/answers/t1_learner').update({ marks: FieldValue.delete() });
      // Handed in again: the marks given stay with the exam until its results are out.
      await admin.doc(R).update({ submittedMs: 1 }); await settle(false);
      assert.equal((await kept()).given.xw.marks.w.score, 14);
      // A task that is no exam any more gives its learners what was kept.
      await admin.doc('classes/c1/items/plain').set({ type: 'lesson' }); await admin.doc('classes/c1/items/plain/tasks/xt').set({ kind: 'task', content: gapDoc('q'), exam: { minutes: 5 } });
      await admin.doc('classes/c1/answers/xt_learner').set({ ...me, itemId: 'plain', taskId: 'xt', responses: {}, checked: false, marks: { q: { score: 2, comment: 'Fine' } } });
      const alone = admin.doc('classes/c1/answers/xt_learner'), side = admin.doc('classes/c1/examMarks/t_xt_learner');
      assert.equal(await placeGiven(admin, admin.doc('classes/c1'), alone), true); assert.equal((await alone.get()).get('marks'), undefined);
      await admin.doc('classes/c1/items/plain/tasks/xt').update({ exam: null });
      await settleExam(admin, { uid: 'teacher' }, { classId: 'c1', scope: 't_xt', itemId: 'plain' });
      assert.deepEqual([(await alone.get()).get('marks').q.score, (await side.get()).get('given')], [2, {}]);
      await alone.delete(); await side.delete();
      // One learner's exam opened again, after its results were released: the answers come back, the rest waits.
      await admin.doc(E).update({ examReleased: true }); await settle(true);
      const again = (who, more) => reopenExam(admin, { uid: who }, { classId: 'c1', scope: 'i_timed', learnerUid: 'learner', minutes: 12, why: 'Fire alarm', ...more });
      const runNow = async () => (await runDoc.get()).data(), handed = (await runNow()).submittedMs, keyOf = () => getDoc(doc(learner, `${E}/tasks/xw/private/key`));
      assert.ok((await keyOf()).exists(), 'the answers are there with the results');
      for (const who of ['learner', 'viewer', 'outsider']) await assert.rejects(() => again(who, { submittedMs: handed }), { code: 'permission-denied' }, who);
      await assert.rejects(() => again('teacher', { submittedMs: handed, minutes: 0 }), { code: 'invalid-argument' });
      await assert.rejects(() => again('teacher', { submittedMs: handed - 1 }), { code: 'failed-precondition' }, 'handed in again since the teacher looked');
      const [one, two] = await Promise.all([1, 2].map(() => likeTheRealDatabase(() => again('teacher', { submittedMs: handed }))));
      assert.deepEqual([one, two].map(x => !!x.opened).sort(), [false, true], 'two teachers open it once');
      let open = await runNow();
      assert.deepEqual([open.submittedMs, open.held, open.reopened.length, open.reopened[0].handedInMs, open.reopened[0].why, open.reopened[0].name], [null, true, 1, handed, 'Fire alarm', 'Teacher']);
      assert.deepEqual([open.startMs, open.waits], [0, 12], 'the time waits for the learner');
      assert.deepEqual([(await theirs('xw')).marks, (await theirs('xw')).checked, (await theirs('xw')).score, (await kept()).given.xw.marks.w.score, (await kept()).tasks], [undefined, false, undefined, 14, undefined]);
      assert.deepEqual([(await theirs('__exam_timed')).examSubmittedMs, !!(await theirs('__exam_timed')).examOpenAgain], [undefined, true]);
      await denied('the right answers while an exam is open again', keyOf);
      await denied('a note on an exam that is open again', () => getDoc(doc(learner, 'classes/c1/annotations/n1')));
      await denied('learner cannot give themselves more time', () => updateDoc(doc(learner, 'classes/c1/examRuns/i_timed_learner'), { startMs: Date.now() }));
      await denied('an answer before the learner starts it again', () => say('xa', { a1: 'one', a2: 'two' }));
      assert.equal((await settle(false)).closed, 0, 'its time isn’t over: it has not begun');
      const asLearner = (action, more) => runExamForLearner(admin, { uid: 'learner' }, { classId: 'c1', scope: 'i_timed', action, ...more });
      assert.equal((await asLearner('submit', { ifOver: true })).submittedMs, null); assert.equal((await runNow()).submittedMs, null, 'not handed in before it is started');
      await admin.doc(E).update({ locked: true }); await asLearner('start'); await admin.doc(E).update({ locked: false });
      open = await runNow(); assert.equal(open.waits, undefined);
      assert.ok(Math.abs(open.startMs + 5 * MIN - Date.now() - 12 * MIN) < MIN, 'twelve minutes from Start by the server’s clock');
      assert.equal((await asLearner('start')).startMs, open.startMs, 'Start moves the time once');
      await say('xa', { a1: 'one', a2: 'two' });
      assert.equal((await settle(true)).marked, 0, 'releasing meanwhile leaves the open one alone');
      await runExamForLearner(admin, { uid: 'learner' }, { classId: 'c1', scope: 'i_timed', action: 'submit' });
      assert.deepEqual([(await kept()).tasks.xa.score, (await kept()).released, (await theirs('xa')).checked, (await theirs('__exam_timed')).examHeld], [2, false, false, true], 'marked again, and not shared by itself');
      await assert.rejects(() => assessTaskForLearner(admin, { uid: 'learner' }, { classId: 'c1', itemId: 'timed', taskId: 'xa' }), { code: 'permission-denied' });
      await denied('the right answers before the second release', keyOf);
      await settle(false); assert.equal((await theirs('xa')).checked, false, 'opening the class doesn’t release it');
      await settle(true);
      assert.deepEqual([(await theirs('xa')).score, (await theirs('xw')).marks.w.score, (await runNow()).held, (await theirs('__exam_timed')).examHeld], [2, 14, false, undefined]);
      assert.ok((await keyOf()).exists());
      // The most a key asks about: a task for some learners only, in a hidden topic whose lesson was just taught.
      await admin.doc('classes/c1/topics/shut').set({ hidden: true }); await admin.doc(E).update({ topicId: 'shut' });
      const live = await admin.doc('classes/c1/live/state').get(); await admin.doc('classes/c1/live/state').set({ itemId: 'timed', updatedAt: FieldValue.serverTimestamp() });
      await admin.doc(`${E}/tasks/xw`).update({ restricted: true, allowed: ['one'] });
      assert.ok((await keyOf()).exists(), 'within what one rule may look at');
      await admin.doc(`${E}/tasks/xw`).update({ restricted: FieldValue.delete(), allowed: FieldValue.delete() }); await admin.doc(E).update({ topicId: FieldValue.delete() });
      if (live.exists) await admin.doc('classes/c1/live/state').set(live.data()); else await admin.doc('classes/c1/live/state').delete();
      await admin.doc('classes/c1/topics/shut').delete();
      // Time ran out: it is closed at its end as any exam, and can be opened once more.
      await again('teacher', { submittedMs: (await runNow()).submittedMs });
      await asLearner('start'); await runDoc.update({ startMs: Date.now() - 7 * MIN });
      assert.equal((await settle(false)).closed, 1);
      open = await runNow(); assert.equal(open.submittedMs, open.startMs + 5 * MIN);
      await again('teacher', { submittedMs: open.submittedMs }); assert.equal((await runNow()).reopened.length, 3);
      await admin.doc('classes/c1/annotations/n1').delete();
      console.log('One learner’s exam can be opened again.');
      await admin.doc(E).update({ examReleased: true });
      console.log('Marks given by hand on an exam wait for its results.');
    }
    for (const id of ['xa', 'xb', 'xw', '__exam_timed']) await admin.doc(`classes/c1/answers/${id}_learner`).delete();
    // Self-practice can be done again whatever the task's Checking says; a lesson's task only when the teacher chose it.
    const tryIt = async (type, afterCheck) => {
      await admin.doc('classes/c1/items/again').set({ type, hidden: false, locked: false });
      await admin.doc('classes/c1/items/again/tasks/xr').set({ kind: 'task', hidden: false, locked: false, content: gapDoc('r1'), ...(afterCheck ? { afterCheck } : {}) });
      await admin.doc('classes/c1/items/again/tasks/xr/private/key').set(text('r1', ['go']));
      await admin.doc('classes/c1/answers/xr_learner').set({ ...me, itemId: 'again', taskId: 'xr', responses: { r1: 'went' }, checked: false });
      const at = { classId: 'c1', itemId: 'again', taskId: 'xr' };
      await assessTaskForLearner(admin, { uid: 'learner' }, at);
      return assessTaskForLearner(admin, { uid: 'learner' }, { ...at, action: 'reset', all: true });
    };
    assert.deepEqual(await tryIt('practice'), { responses: {}, checked: false, key: null });
    await assert.rejects(() => tryIt('lesson'), { code: 'permission-denied' });
    // After mistakes only the wrong answers go. The first try and how often it was checked are kept.
    const at = { classId: 'c1', itemId: 'again', taskId: 'xr' }, xr = admin.doc('classes/c1/answers/xr_learner');
    await admin.doc('classes/c1/items/again').set({ type: 'practice', hidden: false, locked: false });
    await admin.doc('classes/c1/items/again/tasks/xr').set({ kind: 'task', hidden: false, locked: false, content: { type: 'doc', content: [...gapDoc('r1').content, ...gapDoc('r2').content] } });
    await admin.doc('classes/c1/items/again/tasks/xr/private/key').set({ ...text('r1', ['go']), ...text('r2', ['went']) });
    await xr.set({ ...me, itemId: 'again', taskId: 'xr', responses: { r1: 'go', r2: 'goed' }, checked: false });
    await assessTaskForLearner(admin, { uid: 'learner' }, at);
    assert.deepEqual(await assessTaskForLearner(admin, { uid: 'learner' }, { ...at, action: 'reset' }), { responses: { r1: 'go' }, checked: false, key: null });
    await xr.update({ 'responses.r2': 'went' }); await assessTaskForLearner(admin, { uid: 'learner' }, at);
    const tried = (await xr.get()).data(); assert.deepEqual([tried.score, tried.total, tried.attempts, tried.first.score, tried.first.total], [2, 2, 2, 1, 2]);
    await admin.doc('classes/c1/items/again').update({ type: 'lesson' }); await assert.rejects(() => assessTaskForLearner(admin, { uid: 'learner' }, { ...at, action: 'reset' }), { code: 'permission-denied' });
    // What a learner has read of a teacher's feedback is kept with their own profile, and the notes on their work are one list.
    await updateDoc(doc(learner, 'users/learner'), { 'workSeen.xr': { m: ['a1'], n: 5 } }); await denied('nobody else says what a learner has read', () => updateDoc(doc(outsider, 'users/learner'), { 'workSeen.xr': { m: [], n: 0 } }));
    await getDocs(query(collection(learner, 'classes/c1/annotations'), where('learnerUid', '==', 'learner')));
    await admin.doc('classes/c1/answers/xr_learner').delete();
    console.log('Exam time, marking and trying again checks passed.');
  }

  // Work that waits for the teacher carries a flag the Classes list can ask for (SOW-004).
  await admin.doc('classes/c1/items/i1/tasks/twrite').set({ kind: 'task', hidden: false, locked: false,
    content: { type: 'doc', content: [{ type: 'writing', attrs: { id: 'w1' } }, { type: 'gap', attrs: { id: 'g1' } }] } });
  await admin.doc('classes/c1/items/i1/tasks/twrite/private/key').set({ w1: { kind: 'writing', model: '' }, g1: { kind: 'gap', answers: ['went'] } });
  await admin.doc('classes/c1/answers/twrite_learner').set({ learnerUid: 'learner', learnerId: 'one', itemId: 'i1', taskId: 'twrite',
    responses: { w1: 'I went to the park.', g1: 'go' }, checked: false });
  await assessTaskForLearner(admin, { uid: 'learner' }, { classId: 'c1', itemId: 'i1', taskId: 'twrite' });
  const toRead = (await admin.doc('classes/c1/answers/twrite_learner').get()).data();
  assert.deepEqual(toRead.toMark, ['w1'], 'checking keeps the long answers to read');
  assert.equal(toRead.waiting, true);
  const waitingNow = await getDocs(query(collection(teacher, 'classes/c1/answers'), where('waiting', '==', true)));
  assert.deepEqual(new Set(waitingNow.docs.map(d => d.id)), new Set(['twrite_learner', '__exam_exam_learner']));
  await denied('learner cannot set the waiting flag', () => updateDoc(timedAnswer, { waiting: true }));
  await denied('learner cannot add long answers to read', () => updateDoc(timedAnswer, { toMark: ['w1'] }));
  await denied('view-only co-teacher cannot change the waiting flag', () => updateDoc(doc(viewer, 'classes/c1/answers/twrite_learner'), { waiting: false }));
  await denied('the waiting flag is true or false', () => updateDoc(doc(teacher, 'classes/c1/answers/twrite_learner'), { waiting: 'later' }));
  await denied('teacher still cannot change a score', () => updateDoc(doc(teacher, 'classes/c1/answers/twrite_learner'), { score: 10, waiting: false }));
  await updateDoc(doc(teacher, 'classes/c1/answers/twrite_learner'), { 'marks.w1': { score: 4, comment: 'Good' }, waiting: false });
  await updateDoc(doc(teacher, 'classes/c1/answers/twrite_learner'), { 'corrections.g1': { status: 'open', at: 1 } });
  await resubmitCorrectionForLearner(admin, { uid: 'learner' }, { classId: 'c1', taskId: 'twrite', questionId: 'g1' });
  assert.equal((await admin.doc('classes/c1/answers/twrite_learner').get()).get('waiting'), true, 'a correction sent back waits');
  await updateDoc(doc(teacher, 'classes/c1/answers/__exam_exam_learner'), { waiting: false });
  await updateDoc(doc(teacher, 'classes/c1/answers/t1_learner'), { toMark: [], waiting: false });

  // Learners print the answer key only when their class allows it, and never for an exam (SOW-004).
  await admin.doc('classes/c1/items/i1/tasks/tprint').set({ kind: 'task', hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'gap', attrs: { id: 'p1' } }] } });
  await admin.doc('classes/c1/items/i1/tasks/tprint/private/key').set({ p1: { kind: 'gap', answers: ['printed'] } });
  await admin.doc('classes/c1/items/exam/tasks/tprint').set({ kind: 'task', hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'gap', attrs: { id: 'p1' } }] } });
  await admin.doc('classes/c1/items/exam/tasks/tprint/private/key').set({ p1: { kind: 'gap', answers: ['exam answer'] } });
  await admin.doc('classes/c1/items/i1/tasks/texam').set({ kind: 'task', hidden: false, locked: false, exam: { minutes: 10 }, content: { type: 'doc', content: [] } });
  await admin.doc('classes/c1/items/i1/tasks/texam/private/key').set({ p1: { kind: 'gap', answers: ['exam task answer'] } });
  const printKey = doc(learner, 'classes/c1/items/i1/tasks/tprint/private/key');
  await denied('learner cannot read an unchecked key by default', () => getDoc(printKey));
  await admin.doc('classes/c1').update({ printing: { learners: true, key: false } });
  await denied('printing lessons does not open the answer key', () => getDoc(printKey));
  await admin.doc('classes/c1').update({ printing: { learners: false, key: true } });
  await denied('the key setting needs printing turned on', () => getDoc(printKey));
  await admin.doc('classes/c1').update({ printing: { learners: true, key: true } });
  assert.equal((await getDoc(printKey)).data()?.p1?.answers?.[0], 'printed', 'learner can print the key when the class allows it');
  await denied('an exam key never prints for learners', () => getDoc(doc(learner, 'classes/c1/items/exam/tasks/tprint/private/key')));
  await denied('an exam task key never prints for learners', () => getDoc(doc(learner, 'classes/c1/items/i1/tasks/texam/private/key')));
  await denied('another class cannot read the key', () => getDoc(doc(outsider, 'classes/c1/items/i1/tasks/tprint/private/key')));
  await admin.doc('classes/c1/items/i1/tasks/tprint').update({ hidden: true });
  await denied('a hidden task key stays closed', () => getDoc(printKey));
  await admin.doc('classes/c1/items/i1/tasks/tprint').update({ hidden: false });
  await admin.doc('classes/c1').update({ printing: { learners: false, key: false } });
  await denied('turning printing off closes the key again', () => getDoc(printKey));
  console.log('Waiting work and learner printing checks passed.');
  // The retired Teacher's Companion: what a teacher saved is theirs to read and delete, and nobody can add to it.
  for (const path of ['teachingCoach/teacher/conversations/c1', 'teachingCoach/teacher/conversations/c1/turns/t1', 'teachingCoach/teacher/reflections/r1', 'teachingCoach/teacher/inquiries/q1', 'teachingCoach/teacher/goals/g1', 'teachingCoach/teacher/settings/context'])
    await admin.doc(path).set({ text: 'private' });
  await admin.doc('classroomObservations/o1').set({ owner: 'teacher', title: 'Mine' });
  await admin.doc('classroomObservations/o1/notes/n1').set({ text: 'private' });
  for (const path of ['teachingCoach/teacher/conversations/c1/turns/t1', 'teachingCoach/teacher/conversations/c1', 'teachingCoach/teacher/reflections/r1', 'teachingCoach/teacher/inquiries/q1', 'teachingCoach/teacher/goals/g1', 'teachingCoach/teacher/settings/context', 'classroomObservations/o1/notes/n1', 'classroomObservations/o1']) {
    await denied(`another teacher cannot read ${path}`, () => getDoc(doc(viewer, path)));
    await denied(`another teacher cannot delete ${path}`, () => deleteDoc(doc(viewer, path)));
    await denied(`its owner cannot change ${path}`, () => updateDoc(doc(teacher, path), { text: 'changed' }));
    assert.equal((await getDoc(doc(teacher, path))).exists(), true, `its owner can read ${path}`);
    await deleteDoc(doc(teacher, path));
    assert.equal((await admin.doc(path).get()).exists, false, `its owner can delete ${path}`);
  }
  await denied('nobody can add a Companion entry', () => setDoc(doc(teacher, 'teachingCoach/teacher/reflections/new'), { text: 'new' }));
  await denied('nobody can add an observation', () => setDoc(doc(teacher, 'classroomObservations/new'), { owner: 'teacher', title: 'New' }));
  console.log('Retired Companion data checks passed.');
  // What a learner writes about themselves carries their own learner id, and what somebody else wrote stays theirs.
  const inClass = (db, path) => doc(db, 'classes/c1/' + path);
  await admin.doc('classes/c1').update({ org: 'test-pilots', 'coTeachers.co': { role: 'co' } });
  await admin.doc('users/co').set({ role: 'teacher', displayName: 'Co' });
  const co = as('co');
  await denied('a co-teacher cannot move a class to another organisation', () => updateDoc(doc(co, 'classes/c1'), { org: 'another-org' }));
  await denied('a class teacher cannot move a class to another organisation', () => updateDoc(doc(teacher, 'classes/c1'), { org: 'another-org' }));
  await updateDoc(doc(co, 'classes/c1'), { spelling: 'British', updatedAt: serverTimestamp() });
  const given = { taskId: 't1', blockId: 'b', from: 'one', fromName: 'One', fromUid: 'learner', to: 'two', ratings: { r: 3 } };
  await setDoc(inClass(learner, 'feedback/t1_b_one'), { ...given, at: serverTimestamp() });
  await setDoc(inClass(learner, 'feedback/t1_b_one'), { ...given, ratings: { r: 4 }, at: serverTimestamp() });
  await denied('peer feedback is changed only by who gave it', () => setDoc(inClass(other, 'feedback/t1_b_one'), { ...given, from: 'two', fromUid: 'other', to: 'one' }));
  await denied('peer feedback carries the giver’s own learner id', () => setDoc(inClass(other, 'feedback/t1_b2_one'), { ...given, blockId: 'b2', fromUid: 'other' }));
  const mistake = { learnerUid: 'learner', learnerId: 'one', itemId: 'i1', taskId: 't1', qid: 'q', wrongCount: 1 };
  await setDoc(inClass(learner, 'mistakes/t1_q_learner'), mistake, { merge: true });
  await setDoc(inClass(learner, 'mistakes/t1_q_learner'), { wrongCount: 2 }, { merge: true });
  await denied('a mistake is changed only by its learner', () => setDoc(inClass(other, 'mistakes/t1_q_learner'), { ...mistake, learnerUid: 'other', learnerId: 'two' }));
  await denied('a mistake carries its learner’s own learner id', () => setDoc(inClass(other, 'mistakes/t1_q_other'), { ...mistake, learnerUid: 'other' }));
  const minutes = { itemId: 'i1', learnerId: 'one', uid: 'learner', name: 'One', day: '2026-12-25', firstAt: 1, lastAt: 2, minutes: increment(0.5) };
  for (let n = 0; n < 2; n++) await setDoc(inClass(learner, 'attendance/i1_learner'), minutes, { merge: true });
  await denied('attendance carries the learner’s own learner id', () => setDoc(inClass(learner, 'attendance/i1_learner'), { ...minutes, learnerId: 'two' }, { merge: true }));
  await denied('new attendance carries the learner’s own learner id', () => setDoc(inClass(learner, 'attendance/i2_learner'), { ...minutes, itemId: 'i2', learnerId: 'two' }));
  const here = { name: 'One', learnerId: 'one', itemId: 'i1', taskId: 't1', avatar: '', at: serverTimestamp() };
  await setDoc(inClass(learner, 'presence/learner'), here);
  await denied('presence carries the learner’s own learner id', () => setDoc(inClass(learner, 'presence/learner'), { ...here, learnerId: 'two' }));
  await admin.doc('classes/c1/annotations/shared').set({ visibility: 'class', taskId: 't1', replies: [] });
  const thread = db => inClass(db, 'annotations/shared'), said = (by, more) => ({ by, name: by, text: 'A reply', at: 1, ...more });
  await updateDoc(thread(learner), { replies: arrayUnion(said('learner')) });
  await updateDoc(thread(teacher), { replies: arrayUnion(said('teacher', { teacher: true })) });
  await updateDoc(thread(other), { replies: arrayUnion(said('other')) });
  assert.equal((await getDoc(thread(learner))).data().replies.length, 3);
  await denied('a learner cannot take replies out', () => updateDoc(thread(learner), { replies: [] }));
  await denied('a learner cannot change an earlier reply', () => updateDoc(thread(learner), { replies: [said('learner'), said('teacher', { teacher: true, text: 'Changed' }), said('other'), said('learner', { at: 2 })] }));
  await denied('a learner’s reply is in their own name', () => updateDoc(thread(learner), { replies: arrayUnion(said('teacher', { at: 3 })) }));
  await denied('a learner’s reply is not marked as a teacher’s', () => updateDoc(thread(learner), { replies: arrayUnion(said('learner', { at: 3, teacher: true })) }));

  // A message keeps who sent it, and a sound or picture in a chat keeps its own data.
  const inChat = (db, path) => doc(db, 'chats/group/' + path);
  await setDoc(inChat(learner, 'msgs/mine'), { by: 'one', name: 'One', role: 'learner', text: 'Hello', at: 5 });
  await changeKept(inChat(learner, 'msgs/mine'), { text: 'Hello again', edited: 6 });
  await updateDoc(inChat(teacher, 'msgs/mine'), { 'reactions.love': arrayUnion('teacher') });
  for (const patch of [{ by: 'teacher' }, { name: 'Teacher' }, { role: 'teacher' }, { at: 9 }])
    await denied(`a message keeps its ${Object.keys(patch)[0]}`, () => changeKept(inChat(learner, 'msgs/mine'), patch));
  await denied('a learner’s message says it is from a learner', () => setDoc(inChat(learner, 'msgs/other'), { by: 'one', name: 'One', role: 'teacher', text: 'Hello', at: 5 }));
  const sound = { data: 'data:audio/mpeg;base64,AA', type: 'audio/mpeg', size: 2, createdAt: serverTimestamp() };
  for (let n = 0; n < 2; n++) await setDoc(inChat(teacher, 'media/sound'), sound);
  await denied('a sound in a chat cannot be replaced', () => setDoc(inChat(learner, 'media/sound'), { ...sound, data: 'data:audio/mpeg;base64,BB' }));
  await denied('a sound in a chat cannot be deleted by a member', () => deleteDoc(inChat(learner, 'media/sound')));

  // Profile pictures are looked up one at a time, and each person puts up their own.
  await setDoc(doc(learner, 'faces/one'), { avatar: 'icon:cat', by: 'learner' });
  await setDoc(doc(teacher, 'faces/teacher'), { avatar: 'icon:owl', by: 'teacher' });
  assert.equal((await getDoc(doc(other, 'faces/one'))).data().avatar, 'icon:cat');
  assert.equal((await getDoc(doc(other, 'photos/teacher'))).exists(), false);
  await denied('a profile picture is put up by its own person', () => setDoc(doc(learner, 'faces/two'), { avatar: 'icon:cat', by: 'learner' }));
  for (const all of ['faces', 'photos']) await denied(`${all} cannot be listed`, () => getDocs(collection(learner, all)));

  // A recap's private link opens once the recap is shared.
  await setDoc(doc(teacher, 'recapShares/link'), { classId: 'c1', open: false, comment: 'Draft' });
  await denied('a recap that is not shared yet stays closed', () => getDoc(doc(outsider, 'recapShares/link')));
  await setDoc(doc(teacher, 'recapShares/link'), { classId: 'c1', open: true, comment: 'Ready' });
  assert.equal((await getDoc(doc(outsider, 'recapShares/link'))).data().comment, 'Ready');
  assert.equal((await getDoc(doc(outsider, 'recapShares/none'))).exists(), false);

  // A session keeps its owner, and goes only into a class its teacher teaches.
  await admin.doc('classes/c2').set({ teacherId: 'teacher', name: 'Two', classCode: 'TWO-234', status: 'active' });
  await setDoc(doc(teacher, 'sessions/s1'), { owner: 'teacher', ownerName: 'Teacher', kind: 'class', title: 'Lesson', classId: 'c1', start: 1, mins: 60, weeks: 1 });
  await updateDoc(doc(co, 'sessions/s1'), { title: 'Lesson two' });
  await denied('a co-teacher cannot put a session into a class they do not teach', () => updateDoc(doc(co, 'sessions/s1'), { classId: 'c2' }));
  await denied('a session keeps its owner', () => updateDoc(doc(co, 'sessions/s1'), { owner: 'co' }));
  // “Tell the class” without a class chat: an announcement by any of the class's teachers, never by a learner or a teacher of another class.
  const news = (by, id) => setDoc(doc(by, `classes/c1/announcements/${id}`), { text: 'There is no class on Wednesday.', to: 'all', chime: true, byName: 'T', sendAt: Date.now() - 240000, acks: {}, at: serverTimestamp() });
  await news(teacher, 'n1'); await news(co, 'n2'); await getDoc(doc(learner, 'classes/c1/announcements/n2'));
  await denied('a learner cannot announce anything to the class', () => news(learner, 'n3'));
  await denied('nor can a teacher of another class', () => news(outsider, 'n3'));
  // “This one and the ones after”: the series ends and the rest starts as a session of whoever did it, in one write.
  const weekly = { freq: 'week', every: 1, days: [1], end: 'count' };
  const cut = (by, owner, id, more = {}) => { const b = writeBatch(by); b.update(doc(by, 'sessions/s1'), { repeat: { ...weekly, count: 3 }, skip: [] }); b.set(doc(by, `sessions/${id}`), { owner, ownerName: owner, kind: 'class', title: 'Lesson two', classId: 'c1', from: 's1', start: 2, mins: 60, weeks: 1, repeat: { ...weekly, count: 9 }, skip: [], ...more }); return b.commit(); };
  await cut(teacher, 'teacher', 's1b'); await cut(co, 'co', 's1c');
  await denied('the rest of a series cannot be made in somebody else’s name', () => cut(co, 'teacher', 's1d'));
  await denied('the rest of a series cannot go into a class they do not teach', () => cut(co, 'co', 's1d', { classId: 'c2' }));
  await denied('a learner cannot cut a series in two', () => cut(learner, 'learner', 's1d'));
  await deleteDoc(doc(teacher, 'sessions/s1c'));
  // A cancelled lesson is a change like any other: for the class's teachers, never its learners.
  await updateDoc(doc(co, 'sessions/s1'), { skip: [1], off: [{ weeks: [1], name: 'Spring holiday' }] });
  await denied('a learner cannot cancel a lesson', () => updateDoc(doc(learner, 'sessions/s1'), { skip: [0], off: [{ weeks: [0] }] }));
  {
    // Days without lessons: the teacher's own list, saved in one write with the sessions they cancel.
    const spring = { name: 'Spring holiday', from: '2027-03-22', to: '2027-04-02', classes: 'all', at: 1 }, days = (who, id = 'h1') => doc(who, `users/teacher/holidays/${id}`);
    const both = writeBatch(teacher); both.set(days(teacher), spring); both.update(doc(teacher, 'sessions/s1'), { skip: [1, 2], off: [{ weeks: [1, 2], name: 'Spring holiday', holiday: 'h1' }] }); await both.commit();
    assert.equal((await getDoc(days(teacher))).data().name, 'Spring holiday');
    const moved = writeBatch(teacher); moved.update(days(teacher), { ...spring, name: 'Half-term', to: '2027-03-26' }); moved.update(doc(teacher, 'sessions/s1'), { skip: [1], off: [{ weeks: [1], name: 'Half-term', holiday: 'h1' }] }); await moved.commit();
    await denied('a co-teacher cannot change another teacher’s days off', () => updateDoc(days(co), { to: '2027-03-25' }));
    await denied('days off cannot be changed to end before they start', () => updateDoc(days(teacher), { to: '2027-03-01' }));
    await denied('a co-teacher cannot read another teacher’s days off', () => getDoc(days(co)));
    await denied('nobody saves days off for another teacher', () => setDoc(days(co, 'h2'), spring));
    await denied('a learner keeps no days off', () => setDoc(doc(learner, 'users/learner/holidays/h1'), spring));
    for (const [why, more] of [['end before they start', { to: '2027-03-21' }], ['have no name', { name: '' }], ['have no real date', { from: 'soon' }], ['are for no class', { classes: [] }], ['hold anything else', { extra: 1 }]]) await denied(`days off cannot ${why}`, () => setDoc(days(teacher, 'h3'), { ...spring, ...more }));
    await deleteDoc(days(teacher));
  }
  await updateDoc(doc(teacher, 'sessions/s1'), { classId: 'c2' });
  await updateDoc(doc(teacher, 'sessions/s1'), { classId: null });

  // A lesson in a hidden or locked topic isn't checked or started, unless it is being taught.
  await admin.doc('classes/c1/items/inTopic').set({ type: 'lesson', hidden: false, locked: false, topicId: 'secret' });
  const gapTask = { kind: 'task', hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'subTask', attrs: { id: 'p1' }, content: [{ type: 'paragraph', content: [{ type: 'gap', attrs: { id: 'g1' } }] }] }] } };
  await admin.doc('classes/c1/items/inTopic/tasks/tTopic').set(gapTask);
  await admin.doc('classes/c1/items/inTopic/tasks/tTopic/private/key').set({ g1: { kind: 'gap', answers: ['x'], caseSensitive: false } });
  await admin.doc('classes/c1/answers/tTopic_learner').set({ learnerUid: 'learner', learnerId: 'one', itemId: 'inTopic', taskId: 'tTopic', responses: { g1: 'x' }, checked: false });
  await admin.doc('classes/c1/items/examInTopic').set({ type: 'exam', hidden: false, locked: false, topicId: 'secret', exam: { minutes: 10 } });
  const inTopic = { classId: 'c1', itemId: 'inTopic', taskId: 'tTopic' }, me = { uid: 'learner' };
  await admin.doc('classes/c1/live/state').set({ teaching: false });
  await assert.rejects(() => checkSubTaskForLearner(admin, me, { ...inTopic, partId: 'p1', action: 'check' }), { code: 'permission-denied' });
  await assert.rejects(() => assessTaskForLearner(admin, me, inTopic), { code: 'permission-denied' });
  await assert.rejects(() => runExamForLearner(admin, me, { classId: 'c1', scope: 'i_examInTopic', action: 'start' }), { code: 'permission-denied' });
  await admin.doc('classes/c1/live/state').set({ teaching: true, itemId: 'inTopic', updatedAt: new Date() });
  await checkSubTaskForLearner(admin, me, { ...inTopic, partId: 'p1', action: 'check' });
  await assessTaskForLearner(admin, me, inTopic);
  await admin.doc('classes/c1/live/state').set({ teaching: true, itemId: 'examInTopic', updatedAt: new Date() });
  await runExamForLearner(admin, me, { classId: 'c1', scope: 'i_examInTopic', action: 'start' });
  await admin.doc('classes/c1/live/state').set({ teaching: false });
  await runExamForLearner(admin, me, { classId: 'c1', scope: 'i_examInTopic', action: 'submit' });

  // A paused teacher's account changes nothing through the server either.
  await admin.doc('accounts/co').set({ suspended: true });
  await admin.doc('chats/paused').set({ members: ['co'], createdBy: 'co', kind: 'dm' });
  const paused = { uid: 'co' }, noIdentities = { deleteUser: () => assert.fail('the learner’s account must stay') };
  for (const [name, action] of Object.entries({
    'remove a learner': () => deleteLearnerIdentityForClass(admin, noIdentities, paused, { classId: 'c1', learnerId: 'one' }),
    'delete a chat': () => deleteConversationFor(admin, paused, { chatId: 'paused' }),
    'start a call': () => reserveCallRoom(admin, 'co', 'instant:co'),
    'hand in exams': () => settleExam(admin, paused, { classId: 'c1', scope: 'i_examInTopic' }),
    'teach live': () => syncClassAccess(admin, realtime, 'c1', 'co'),
    'host a game': () => quizService(admin, null, paused, { action: 'host', source: { kind: 'class', classId: 'c1', itemId: 'i1', taskId: 't1' } }),
    'record a lesson': () => recordingAction({ db: admin, api: null, uid: 'co', data: { action: 'check', classId: 'c1' } }),
  })) await assert.rejects(action, { code: 'permission-denied' }, `a paused teacher cannot ${name}`);
  await admin.doc('accounts/co').set({ suspended: false });
  assert.deepEqual(await deleteConversationFor(admin, paused, { chatId: 'paused' }), { deleted: true });
  assert.deepEqual(await recordingAction({ db: admin, api: null, uid: 'co', data: { action: 'check', classId: 'c1' } }), { checked: 0 });
  await syncClassAccess(admin, realtime, 'c1', 'co');
  console.log('Own work, own name and paused account checks passed.');
  console.log('Phase 2 Firestore security rules passed.');
} finally {
  for (const { app, db } of clients) { await terminate(db); await deleteApp(app); }
}
