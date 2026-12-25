// Run only against a disposable Firestore emulator with this repository's rules.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { initializeApp, deleteApp } from 'firebase/app';
import { getFirestore, connectFirestoreEmulator, collection, doc, FieldPath, setDoc, updateDoc, getDoc, getDocs, query, where, terminate, increment, serverTimestamp, runTransaction, writeBatch, deleteDoc } from 'firebase/firestore';
import { assessCopyForLearner, assessTaskForLearner, resubmitCorrectionForLearner, runExamForLearner, settleExam } from '../functions/learning/assessment.js';
import { checkSubTaskForLearner } from '../functions/learning/check-subtask.js';
import { syncClassAccess } from '../functions/learning/class-access.js';
import { keepSharedAnswers } from '../functions/learning/shared-copy.js';
import { resolveLearner } from '../functions/learning/join.js';
import { createInvitationRequest } from '../functions/accounts/invitations.js';
import { reserveCallRoom, finishCallRoom } from '../functions/learning/call-rooms.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp: initializeAdmin } = require('firebase-admin/app');
const { getFirestore: adminFirestore } = require('firebase-admin/firestore');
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
  const edited = writeBatch(teacher);
  edited.update(doc(teacher, 'chats/group/msgs/owned'), { text: 'Edited private text' });
  edited.update(doc(teacher, 'chats/group'), { searchRev: increment(1) });
  await edited.commit();
  assert.equal((await getDoc(doc(teacher, 'chats/group'))).data().searchRev, 1, 'message edit and search invalidation commit together');
  await denied('a chat member cannot skip or reset the search revision', () => updateDoc(doc(learner, 'chats/group'), { searchRev: 50 }));
  await admin.doc('callRooms/r-test').set({ state: 'free', url: 'https://example.test/r-test' });
  await admin.doc('callRooms/r-second').set({ state: 'free', url: 'https://example.test/r-second' });
  await admin.doc('callRooms/r-third').set({ state: 'free', url: 'https://example.test/r-third' });
  await denied('learner cannot reserve a room directly', () => updateDoc(doc(learner, 'callRooms/r-test'), { state: 'used', by: 'learner', usedAt: Date.now(), for: 'chat:group' }));
  await denied('learner cannot list available room URLs', () => import('firebase/firestore').then(({ getDocs, collection }) => getDocs(collection(learner, 'callRooms'))));
  await assert.rejects(() => reserveCallRoom(admin, 'learner', 'instant:learner'), { code: 'permission-denied' });
  await assert.rejects(() => reserveCallRoom(admin, 'other', 'chat:group'), { code: 'permission-denied' });
  const room1 = await reserveCallRoom(admin, 'learner', 'chat:group');
  const room2 = await reserveCallRoom(admin, 'learner', 'chat:group');
  assert.notEqual(room1.name, room2.name);
  await assert.rejects(() => reserveCallRoom(admin, 'learner', 'chat:group'), { code: 'resource-exhausted' });
  await assert.rejects(() => finishCallRoom(admin, 'other', room1.name), { code: 'permission-denied' });
  await finishCallRoom(admin, 'learner', room1.name);
  const room3 = await reserveCallRoom(admin, 'learner', 'chat:group');
  assert.ok(room3.name !== room1.name && room3.name !== room2.name);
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
  console.log('Phase 2 Firestore security rules passed.');
} finally {
  for (const { app, db } of clients) { await terminate(db); await deleteApp(app); }
}
