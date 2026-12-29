// Run against a disposable Firestore emulator: a teacher's quick note to themselves is read by nobody else, whoever they are.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, Timestamp, updateDoc, where } from 'firebase/firestore';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('Firestore emulator required');
const rules = readFileSync('firestore.rules', 'utf8'), owner = /request\.auth\.token\.email\s*==\s*'([^']+)'/.exec(rules)?.[1];
const env = await initializeTestEnvironment({ projectId: 'demo-ai-access', firestore: { rules } });
const COL = 'classes/c1/privateNotes', NOTE = `${COL}/n1`;
try {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    for (const u of ['teacher', 'co', 'viewer', 'other', 'orgAdmin', 'super']) await setDoc(doc(db, 'users', u), { role: 'teacher', org: 'o1' });
    await setDoc(doc(db, 'users/learner'), { role: 'learner' });
    await setDoc(doc(db, 'orgs/o1'), { name: 'School', adminEmails: ['orgadmin@example.com'], teachers: { teacher: true, co: true, orgAdmin: true } });
    await setDoc(doc(db, 'superAdmins/super@example.com'), { by: 'x' });
    await setDoc(doc(db, 'classes/c1'), { teacherId: 'teacher', org: 'o1', coTeachers: { co: { role: 'co' }, viewer: { role: 'viewer' } }, teacherIds: ['teacher', 'co', 'viewer'] });
    await setDoc(doc(db, 'classes/c1/members/learner'), { name: 'Mia' });
    await setDoc(doc(db, NOTE), { uid: 'teacher', itemId: 'i1', text: 'Go over since and for', at: Timestamp.now() });
  });
  const as = (uid, email = `${uid.toLowerCase()}@example.com`) => env.authenticatedContext(uid, { email, email_verified: true }).firestore();
  const mine = (db, uid) => query(collection(db, COL), where('uid', '==', uid), where('itemId', '==', 'i1'));
  const note = (uid, more = {}) => ({ uid, itemId: 'i1', text: 'A note', at: serverTimestamp(), ...more });
  // The people who can open the class itself really can, so what fails below fails because of the note.
  for (const u of ['co', 'viewer', 'orgAdmin', 'super', 'learner']) await assertSucceeds(getDoc(doc(as(u), 'classes/c1')));
  const teacher = as('teacher');
  await assertSucceeds(getDoc(doc(teacher, NOTE))); assertSame((await assertSucceeds(getDocs(mine(teacher, 'teacher')))).size, 1);
  const others = [as('co'), as('viewer'), as('other'), as('orgAdmin'), as('super'), as('learner'), env.unauthenticatedContext().firestore(), ...(owner ? [as('ownerOfSite', owner)] : [])];
  for (const db of others) {
    await assertFails(getDoc(doc(db, NOTE))); await assertFails(getDocs(collection(db, COL))); await assertFails(getDocs(mine(db, 'teacher')));
    await assertFails(setDoc(doc(db, NOTE), { text: 'changed' }, { merge: true })); await assertFails(deleteDoc(doc(db, NOTE)));
  }
  // Written by a teacher of the class, for themselves, with the server's time and nothing more.
  await assertSucceeds(setDoc(doc(as('co'), `${COL}/co`), note('co'))); await assertFails(getDoc(doc(teacher, `${COL}/co`)));
  for (const u of ['learner', 'other', 'viewer', 'orgAdmin', 'super']) await assertFails(setDoc(doc(as(u), `${COL}/${u}`), note(u)));
  await assertFails(setDoc(doc(teacher, `${COL}/x`), note('co')));
  for (const wrong of [{ at: Timestamp.fromMillis(5) }, { text: '' }, { text: 'x'.repeat(501) }, { text: 5 }, { itemId: 5 }, { shared: true }]) await assertFails(setDoc(doc(teacher, `${COL}/x`), note('teacher', wrong)));
  await assertFails(updateDoc(doc(teacher, NOTE), { uid: 'co' }));
  await assertSucceeds(deleteDoc(doc(teacher, NOTE)));
  console.log(`PASS a note to yourself: only the teacher who wrote it reads or deletes it; not a co-teacher, viewer, organisation admin, super admin, learner or guest.${owner ? '' : ' (The site owner’s email was not found in the rules.)'}`);
} finally {
  await env.cleanup();
}
function assertSame(a, b) { if (a !== b) throw Error(`${a} is not ${b}`); }
