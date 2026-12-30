// Run against a disposable Firestore emulator: “I didn’t catch that”. A learner reads, changes and clears only their own
// marks; the class's teachers read everybody's; no other learner, and nobody outside the class, can.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, deleteField, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('Firestore emulator required');
const env = await initializeTestEnvironment({ projectId: 'demo-caught', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
try {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    for (const u of ['owner', 'other']) await setDoc(doc(db, 'users', u), { role: 'teacher' });
    for (const u of ['mia', 'leo', 'out']) { await setDoc(doc(db, 'users', u), { role: 'learner', classId: u === 'out' ? 'c2' : 'c1' }); await setDoc(doc(db, 'accounts', u), { suspended: false }); }
    await setDoc(doc(db, 'classes/c1'), { teacherId: 'owner' });
    for (const u of ['mia', 'leo']) await setDoc(doc(db, 'classes/c1/members', u), { name: u, learnerId: 'l-' + u });
  });
  const as = (uid) => env.authenticatedContext(uid, { email: `${uid}@example.com` }).firestore(), at = (uid, id = 't_m_mia') => doc(as(uid), 'classes/c1/caught', id);
  const mark = (uid, id = `t_m_${uid}`, more = {}) => setDoc(at(uid, id), { uid, itemId: 'i', taskId: 't', media: 'm', m: { 93: 1 }, at: serverTimestamp(), ...more }, { merge: true });
  await assertSucceeds(getDoc(at('mia')));
  await assertFails(mark('leo', 't_m_mia')); await assertFails(mark('leo', 't_m_mia', { uid: 'mia' })); await assertFails(mark('out')); await assertFails(mark('owner'));
  for (const bad of [{ m: 'x' }, { m: Object.fromEntries(Array.from({ length: 61 }, (_, i) => [i, 1])) }, { score: 1 }, { taskId: 'x' }, { at: new Date(0) }]) await assertFails(mark('mia', 't_m_mia', bad));
  await assertSucceeds(mark('mia')); await assertSucceeds(mark('mia', 't_m_mia', { m: { 200: 2 } })); await assertSucceeds(mark('leo'));
  await assertFails(updateDoc(at('mia'), { itemId: 'z', at: serverTimestamp() }));
  // Another learner sees none of it: not the record, not the list, not a search.
  for (const u of ['leo', 'out', 'other']) { await assertFails(getDoc(at(u))); await assertFails(getDocs(collection(as(u), 'classes/c1/caught'))); await assertFails(deleteDoc(at(u))); await assertFails(updateDoc(at(u), { m: {}, at: serverTimestamp() })); }
  await assertFails(getDocs(query(collection(as('leo'), 'classes/c1/caught'), where('taskId', '==', 't')))); await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'classes/c1/caught/t_m_mia')));
  const all = await assertSucceeds(getDocs(query(collection(as('owner'), 'classes/c1/caught'), where('taskId', '==', 't'), where('media', '==', 'm'))));
  if (all.size !== 2) throw Error('the teacher sees both');
  await assertFails(updateDoc(at('owner'), { m: {}, at: serverTimestamp() }));
  // “Got it”.
  await assertSucceeds(updateDoc(at('mia'), { 'm.93': deleteField(), at: serverTimestamp() })); if (Object.keys((await getDoc(at('mia'))).data().m).join() !== '200') throw Error('one left');
  await assertSucceeds(deleteDoc(at('mia'))); await assertSucceeds(deleteDoc(at('owner', 't_m_leo')));
  console.log('PASS a learner’s marks are read by them and their teachers, and by nobody else.');
} finally { await env.cleanup(); }
