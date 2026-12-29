// Run against a disposable Firestore emulator: how often a learner has played a recording with a number of plays. The
// learner can only add one to their own; a teacher of the class can give one more; nobody else can change it.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, increment, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('Firestore emulator required');
const env = await initializeTestEnvironment({ projectId: 'demo-plays', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
try {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    for (const u of ['owner', 'viewer', 'other']) await setDoc(doc(db, 'users', u), { role: 'teacher' });
    for (const u of ['mia', 'leo', 'out']) { await setDoc(doc(db, 'users', u), { role: 'learner', classId: u === 'out' ? 'c2' : 'c1' }); await setDoc(doc(db, 'accounts', u), { suspended: false }); }
    await setDoc(doc(db, 'classes/c1'), { teacherId: 'owner', coTeachers: { viewer: { role: 'viewer' } }, coIds: ['viewer'], memberIds: ['mia', 'leo'] });
    for (const u of ['mia', 'leo']) await setDoc(doc(db, 'classes/c1/members', u), { name: u, learnerId: 'l-' + u });
  });
  const as = (uid) => env.authenticatedContext(uid, { email: `${uid}@example.com` }).firestore(), at = (uid, id = 't_m_mia') => doc(as(uid), 'classes/c1/plays', id);
  const play = (uid, id = `t_m_${uid}`, more = {}) => setDoc(at(uid, id), { uid, itemId: 'i', taskId: 't', media: 'm', n: increment(1), at: serverTimestamp(), ...more }, { merge: true });
  await assertSucceeds(getDoc(at('mia')));
  for (const bad of [{ n: 0 }, { n: 2 }, { n: -5 }, { more: 1 }, { uid: 'leo' }, { taskId: 'x' }, { at: new Date(0) }]) await assertFails(play('mia', 't_m_mia', bad));
  await assertFails(play('leo', 't_m_mia')); await assertFails(play('out')); await assertFails(play('owner'));
  await assertFails(updateDoc(at('owner'), { more: increment(1) })); // nothing played yet, so nothing to add to
  await assertSucceeds(play('mia')); await assertSucceeds(play('mia'));
  // Down, up by more than one, away, or a play given to themselves: never.
  for (const bad of [{ n: 1 }, { n: 0 }, { n: 2 }, { n: 4 }]) await assertFails(updateDoc(at('mia'), { ...bad, at: serverTimestamp() }));
  await assertFails(updateDoc(at('mia'), { more: increment(1) })); await assertFails(updateDoc(at('mia'), { n: increment(1), media: 'z', at: serverTimestamp() })); await assertFails(deleteDoc(at('mia')));
  await assertFails(getDoc(at('leo'))); await assertFails(updateDoc(at('leo'), { n: increment(1), at: serverTimestamp() })); await assertFails(getDoc(at('out'))); await assertFails(getDoc(at('other')));
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'classes/c1/plays/t_m_mia')));
  // The class's teachers. One who may only look can't give a play.
  await assertSucceeds(getDocs(collection(as('owner'), 'classes/c1/plays'))); await assertSucceeds(getDoc(at('viewer')));
  await assertSucceeds(updateDoc(at('owner'), { more: increment(1) })); await assertSucceeds(updateDoc(at('owner'), { more: increment(1) }));
  for (const bad of [{ more: 1 }, { more: 9 }, { n: 0 }, { more: increment(1), n: 0 }]) await assertFails(updateDoc(at('owner'), bad));
  await assertFails(updateDoc(at('viewer'), { more: increment(1) })); await assertFails(updateDoc(at('other'), { more: increment(1) }));
  await assertSucceeds(play('mia')); if ((await getDoc(at('mia'))).data().n !== 3) throw Error('three plays'); await assertSucceeds(deleteDoc(at('owner')));
  console.log('PASS plays go up one at a time, for the learner alone; a teacher gives one more.');
} finally { await env.cleanup(); }
