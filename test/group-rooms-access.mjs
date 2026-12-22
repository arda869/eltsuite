// Groups in a live online lesson: a learner reads only their own room record and their own
// readiness, never another group's. Run only against a disposable Firestore emulator.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const env = await initializeTestEnvironment({ projectId: process.env.GROUPS_TEST_PROJECT || 'demo-group-rooms', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const room = (group, sheet) => ({ group, name: 'Group ' + group.slice(1), url: 'https://example.daily.co/r-' + group, itemId: 'i1', taskId: 't1', sheet, third: false, mates: [], listening: null, at: 1 });
const ready = (learnerId, more = {}) => ({ learnerId, voice: 'ok', mic: true, net: 'good', inCall: true, away: [], at: serverTimestamp(), ...more });
try {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const put = (path, d) => setDoc(doc(db, path), d);
    await put('classes/c1', { teacherId: 'teacher', coTeachers: { co: { role: 'co' }, viewer: { role: 'viewer' } } });
    await put('users/mia', { role: 'learner', learnerId: 'l-mia', classId: 'c1' });
    await put('users/ken', { role: 'learner', learnerId: 'l-ken', classId: 'c1' });
    await put('classes/c1/members/mia', { learnerId: 'l-mia' });
    await put('classes/c1/members/ken', { learnerId: 'l-ken' });
    await put('classes/c1/groupRooms/l-mia', room('g1', 0));
    await put('classes/c1/groupRooms/l-ken', { ...room('g2', 1), listening: { name: 'Arda', mode: 'listen' } });
    await put('classes/c1/ready/ken', ready('l-ken', { voice: 'blocked' }));
    await put('classes/c1/items/i1', { type: 'lesson', hidden: false, locked: false });
    await put('classes/c1/items/i1/tasks/t1', { kind: 'task', hidden: false, locked: false, restricted: true, allowed: ['l-mia'], content: null });
    await put('classes/c1/items/i1/tasks/t1/private/body', { content: { type: 'doc', content: [] } });
  });
  const learner = (uid) => env.authenticatedContext(uid, { email: `${uid}@learners.lesson-lit.firebaseapp.com` }).firestore();
  const teacher = (uid) => env.authenticatedContext(uid, { email: `${uid}@example.com` }).firestore();
  const mia = learner('mia'), ken = learner('ken'), outsider = learner('outsider'), owner = teacher('teacher'), co = teacher('co'), viewer = teacher('viewer'), stranger = teacher('stranger');
  const at = (db, path) => doc(db, 'classes/c1/' + path);

  // Where a learner is: their own, never another group's, and never the list.
  await assertSucceeds(getDoc(at(mia, 'groupRooms/l-mia')));
  await assertFails(getDoc(at(mia, 'groupRooms/l-ken')));
  await assertSucceeds(getDoc(at(ken, 'groupRooms/l-ken')));
  await assertFails(getDocs(collection(mia, 'classes/c1/groupRooms')));
  await assertFails(getDocs(query(collection(mia, 'classes/c1/groupRooms'), where('group', '==', 'g2'))));
  await assertSucceeds(getDocs(collection(owner, 'classes/c1/groupRooms')));
  await assertSucceeds(getDocs(collection(co, 'classes/c1/groupRooms')));
  for (const db of [outsider, stranger]) await assertFails(getDoc(at(db, 'groupRooms/l-mia')));
  // Only a teacher of the class moves anyone.
  await assertFails(setDoc(at(mia, 'groupRooms/l-mia'), room('g2', 1)));
  await assertFails(updateDoc(at(mia, 'groupRooms/l-mia'), { listening: null }));
  await assertFails(deleteDoc(at(mia, 'groupRooms/l-mia')));
  for (const db of [viewer, stranger]) await assertFails(setDoc(at(db, 'groupRooms/l-mia'), room('g2', 1)));
  await assertSucceeds(updateDoc(at(co, 'groupRooms/l-mia'), { listening: { name: 'Co', mode: 'join' } }));

  // Readiness: the learner writes facts about themselves; only their teachers read them.
  await assertSucceeds(setDoc(at(mia, 'ready/mia'), ready('l-mia')));
  await assertSucceeds(setDoc(at(mia, 'ready/mia'), ready('l-mia', { voice: 'listening', net: 'weak', mic: false })));
  await assertSucceeds(getDoc(at(mia, 'ready/mia')));
  await assertFails(getDoc(at(mia, 'ready/ken')));
  await assertFails(getDocs(collection(mia, 'classes/c1/ready')));
  await assertSucceeds(getDocs(collection(owner, 'classes/c1/ready')));
  for (const db of [viewer, stranger, outsider]) await assertFails(getDoc(at(db, 'ready/ken')));
  await assertFails(setDoc(at(mia, 'ready/ken'), ready('l-ken')));
  await assertFails(setDoc(at(mia, 'ready/mia'), ready('l-ken')));
  await assertFails(setDoc(at(mia, 'ready/mia'), ready('l-mia', { score: 3 })));
  await assertFails(setDoc(at(mia, 'ready/mia'), ready('l-mia', { away: Array.from({ length: 9 }, (_, i) => 'x' + i) })));
  await assertFails(setDoc(at(mia, 'ready/mia'), ready('l-mia', { at: new Date(0) })));
  await assertFails(setDoc(at(mia, 'ready/mia'), ready('l-mia', { voice: 'nervous' })));
  await assertFails(setDoc(at(outsider, 'ready/outsider'), ready('l-out')));
  await assertFails(deleteDoc(at(mia, 'ready/ken')));
  await assertSucceeds(deleteDoc(at(mia, 'ready/mia')));

  // The sheet itself: only the learner it was given to.
  await assertSucceeds(getDoc(at(mia, 'items/i1/tasks/t1/private/body')));
  await assertFails(getDoc(at(ken, 'items/i1/tasks/t1/private/body')));
  // Which call screen lessons use: everyone signed in reads it, only a super admin sets it.
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'superAdmins/boss@example.com'), { name: 'Boss' }));
  const as = (uid, email, verified) => env.authenticatedContext(uid, { email, email_verified: verified }).firestore();
  const boss = as('boss', 'boss@example.com', true), unproven = as('boss2', 'boss@example.com', false);
  const screen = (db, d = {}) => setDoc(doc(db, 'publicSettings/rooms'), { lessonScreen: false, at: serverTimestamp(), ...d });
  for (const db of [owner, co, mia, stranger, unproven]) await assertFails(screen(db));
  await assertFails(screen(boss, { lessonScreen: 'off' }));
  await assertFails(screen(boss, { more: 1 }));
  await assertSucceeds(screen(boss));
  await assertFails(deleteDoc(doc(owner, 'publicSettings/rooms')));
  for (const db of [owner, mia]) await assertSucceeds(getDoc(doc(db, 'publicSettings/rooms')));
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'publicSettings/rooms')));
  await assertSucceeds(screen(boss, { lessonScreen: true }));
  console.log('Group room rules: a learner reads only their own room, sheet and readiness; only teachers of the class write rooms.');
} finally {
  await env.cleanup();
}
