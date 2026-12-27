// Questions Schwa had no answer for: our server writes them, super admins read them, and no browser changes them. A
// teacher's own choices and seen tips are theirs.
// Run: npx firebase-tools@14 emulators:exec --only firestore --project demo-guides "node test/schwa-rules.mjs"
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, limit, orderBy, query, setDoc, updateDoc } from 'firebase/firestore';

const env = await initializeTestEnvironment({ projectId: 'demo-guides', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
await env.withSecurityRulesDisabled(async (c) => {
  const db = c.firestore();
  for (const id of ['ana', 'ben', 'sam']) await setDoc(doc(db, 'users', id), { role: 'teacher', displayName: id, email: `${id}@test.example` });
  await setDoc(doc(db, 'users', 'mia'), { role: 'learner', displayName: 'Mia', classId: 'c1' });
  await setDoc(doc(db, 'superAdmins', 'sam@test.example'), { at: 1 });
  await setDoc(doc(db, 'schwaQuestions', 'q'), { question: 'Can I export my lessons?', count: 2, first: 1, last: 2 });
  await setDoc(doc(db, 'schwaBudgets', '2027-01'), { committedMicroUsd: 1 });
});
const as = (id) => env.authenticatedContext(id, { email: `${id}@test.example`, email_verified: true }).firestore();
const sam = as('sam'), ana = as('ana'), ben = as('ben'), mia = env.authenticatedContext('mia').firestore(), nobody = env.unauthenticatedContext().firestore();
let n = 0;
const ok = async (p, what) => { await assertSucceeds(p).catch((e) => { throw Error(what + ': ' + e.message); }); n += 1; };
const no = async (p, what) => { await assertFails(p).catch(() => { throw Error(what); }); n += 1; };

await ok(getDocs(query(collection(sam, 'schwaQuestions'), orderBy('count', 'desc'), limit(200))), 'A super admin reads the list');
for (const [who, db] of [['A teacher', ana], ['A learner', mia], ['A visitor', nobody]]) {
  await no(getDoc(doc(db, 'schwaQuestions', 'q')), `${who} read a question`);
  await no(getDocs(query(collection(db, 'schwaQuestions'), limit(5))), `${who} read the list`);
  await no(getDoc(doc(db, 'schwaBudgets', '2027-01')), `${who} read what it costs`);
}
for (const [who, db] of [['A super admin', sam], ['A teacher', ana], ['A learner', mia], ['A visitor', nobody]]) {
  await no(setDoc(doc(db, 'schwaQuestions', 'new'), { question: 'x', count: 1 }), `${who} wrote a question`);
  await no(updateDoc(doc(db, 'schwaQuestions', 'q'), { count: 9 }), `${who} changed one`);
  await no(deleteDoc(doc(db, 'schwaQuestions', 'q')), `${who} deleted one`);
  await no(setDoc(doc(db, 'schwaBudgets', '2027-01'), { committedMicroUsd: 0 }), `${who} changed what it costs`);
}
await ok(updateDoc(doc(ana, 'users', 'ana'), { 'schwa.first': false, 'schwa.tips.dense': { no: 1 } }), 'A teacher keeps their own choices');
await no(updateDoc(doc(ben, 'users', 'ana'), { 'schwa.first': true }), 'Another teacher changed them');
await env.cleanup();
console.log(`${n} Schwa rules hold.`);
