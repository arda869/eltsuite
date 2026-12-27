// Who can see a learner's email address in the email window, and that nobody can read or write what the server
// keeps about emails teachers send.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const env = await initializeTestEnvironment({ projectId: 'demo-share-email', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
try {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const t of ['ana', 'ben', 'owner-like']) await setDoc(doc(db, 'users', t), { role: 'teacher' });
    await setDoc(doc(db, 'classes', 'c1'), { teacherId: 'ana', teacherIds: ['ana'], status: 'active' });
    for (const l of ['mia', 'leo']) {
      await setDoc(doc(db, 'users', 'u-' + l), { role: 'learner', classId: 'c1', learnerId: l, contactEmail: `${l}@home.example` });
      await setDoc(doc(db, 'classes', 'c1', 'learners', l), { displayName: l, authUid: 'u-' + l });
    }
    await setDoc(doc(db, 'materialEmails', 'ana_one'), { by: 'ana', to: {} });
    await setDoc(doc(db, 'materialEmailDays', 'ana_2026-12-27'), { by: 'ana', count: 1 });
  });
  const as = (who) => env.authenticatedContext(who, { email: `${who}@example.com`, email_verified: true }).firestore();
  const learnersOf = (db) => getDocs(query(collection(db, 'users'), where('role', '==', 'learner'), where('classId', '==', 'c1')));
  const seen = await assertSucceeds(learnersOf(as('ana')));
  if (seen.size !== 2) throw Error('The teacher does not see the addresses of their own learners.');
  await assertFails(learnersOf(as('ben')));
  await assertFails(learnersOf(as('u-mia')));
  for (const who of ['ana', 'ben', 'u-mia']) for (const [c, id] of [['materialEmails', 'ana_one'], ['materialEmailDays', 'ana_2026-12-27']]) {
    await assertFails(getDoc(doc(as(who), c, id)));
    await assertFails(setDoc(doc(as(who), c, id), { by: who, count: 0 }));
    await assertFails(deleteDoc(doc(as(who), c, id)));
  }
  console.log('Learners’ addresses are for their own teachers, and the notes about sent emails are for the server only.');
} finally { await env.cleanup(); }
