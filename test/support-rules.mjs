// Run against a disposable Firestore emulator: support for one learner. The class's teachers who can edit it set it and
// read it, the learner reads only their own, and nobody else sees that it is there. It holds choices, never words.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, collectionGroup, deleteDoc, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('Firestore emulator required');
const env = await initializeTestEnvironment({ projectId: 'demo-support', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
try {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    for (const u of ['owner', 'helper', 'looker', 'admin', 'other']) await setDoc(doc(db, 'users', u), { role: 'teacher' });
    for (const u of ['mia', 'leo', 'out']) { await setDoc(doc(db, 'users', u), { role: 'learner', classId: u === 'out' ? 'c2' : 'c1', learnerId: 'l-' + u }); await setDoc(doc(db, 'accounts', u), { suspended: false }); }
    await setDoc(doc(db, 'orgs/o'), { name: 'School', admins: { admin: true }, teachers: { owner: true, admin: true } });
    await setDoc(doc(db, 'accounts/admin'), { org: 'o', orgRole: 'admin' });
    await setDoc(doc(db, 'classes/c1'), { teacherId: 'owner', org: 'o', coTeachers: { helper: { role: 'co' }, looker: { role: 'viewer' } } });
    await setDoc(doc(db, 'classes/c2'), { teacherId: 'other' });
    for (const u of ['mia', 'leo']) { await setDoc(doc(db, 'classes/c1/members', u), { name: u, learnerId: 'l-' + u }); await setDoc(doc(db, 'classes/c1/learners', 'l-' + u), { displayName: u, authUid: u }); }
    await setDoc(doc(db, 'classes/c2/members/out'), { learnerId: 'l-mia' });
  });
  const as = (uid) => env.authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: true }).firestore(), at = (uid, id = 'l-mia') => doc(as(uid), 'classes/c1/support', id);
  const all = { font: 'clear', size: 'XL', script: true, simple: true, extra: 25 };
  await assertSucceeds(setDoc(at('owner'), all)); await assertSucceeds(setDoc(at('helper'), { size: 'L' })); await assertSucceeds(setDoc(at('owner'), all));
  // Nobody else sets it: not the learner, a teacher who only looks, an admin or another class's teacher.
  for (const u of ['mia', 'leo', 'out', 'looker', 'admin', 'other']) { await assertFails(setDoc(at(u), { size: 'L' })); await assertFails(deleteDoc(at(u))); }
  // There is nowhere to write a reason.
  for (const bad of [{ note: 'x' }, { reason: 'x' }, { ...all, why: 'x' }, { font: 'x' }, { size: 'x' }, { size: 'S' }, { script: 'x' }, { simple: 'x' }, { script: false }, { extra: 30 }, { extra: 'x' }, { font: { a: 1 } }]) await assertFails(setDoc(at('owner'), bad));
  await assertFails(setDoc(at('owner', 'nobody'), all));
  // The learner reads their own, one record at a time.
  await assertSucceeds(getDoc(at('mia'))); await assertSucceeds(getDoc(at('leo', 'l-leo'))); await assertSucceeds(getDoc(at('helper'))); await assertSucceeds(getDocs(collection(as('owner'), 'classes/c1/support')));
  for (const u of ['leo', 'out', 'looker', 'admin', 'other']) await assertFails(getDoc(at(u)));
  for (const u of ['mia', 'leo', 'out', 'looker', 'admin', 'other']) { await assertFails(getDocs(collection(as(u), 'classes/c1/support'))); await assertFails(getDocs(collectionGroup(as(u), 'support'))); }
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'classes/c1/support/l-mia')));
  await assertSucceeds(deleteDoc(at('helper')));
  console.log('PASS support for a learner is read by them and set by their teachers, and by nobody else.');
} finally { await env.cleanup(); }
