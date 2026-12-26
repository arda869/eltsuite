// Run against a disposable Firestore emulator: a lesson's plan is for its teachers. Learners can never read it.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('Firestore emulator required');
const env = await initializeTestEnvironment({ projectId: 'demo-lesson-plan', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const CLASS = 'classes/c1/items/i1/private/plan', FILE = 'sharedDocs/f1/private/plan';
try {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    for (const u of ['owner', 'co', 'viewer', 'other']) await setDoc(doc(db, 'users', u), { role: 'teacher' });
    await setDoc(doc(db, 'users/learner'), { role: 'learner' });
    await setDoc(doc(db, 'classes/c1'), { teacherId: 'owner', coTeachers: { co: { role: 'co' }, viewer: { role: 'viewer' } }, coIds: ['co', 'viewer'], memberIds: ['learner'] });
    await setDoc(doc(db, 'classes/c1/members/learner'), { name: 'Mia' });
    await setDoc(doc(db, 'classes/c1/items/i1'), { title: 'A lesson', kind: 'lesson', hidden: false, locked: false });
    await setDoc(doc(db, CLASS), { profile: 'Private' });
    await setDoc(doc(db, 'sharedDocs/f1'), { owner: 'owner', kind: 'lesson', memberIds: ['co', 'viewer', 'learner'], members: { co: { role: 'edit' }, viewer: { role: 'view' }, learner: { role: 'edit' } } });
    await setDoc(doc(db, FILE), { profile: 'Private' });
  });
  const as = (uid) => env.authenticatedContext(uid, { email: `${uid}@example.com` }).firestore();
  const nobody = env.unauthenticatedContext().firestore();
  // Beside the plan: who is changing which task, and what was marked again (src/lib/editingNow.ts, remarked.ts).
  const beside = (path) => ['editing', 'remarked'].map((k) => path.replace(/plan$/, k));
  await env.withSecurityRulesDisabled(async (context) => { for (const p of [CLASS, FILE].flatMap(beside)) await setDoc(doc(context.firestore(), p), { tab: { uid: 'owner', name: 'Ada', taskId: 't1' } }); });
  for (const path of [CLASS, FILE].flatMap((p) => [p, ...beside(p)])) {
    for (const u of ['owner', 'co']) { await assertSucceeds(getDoc(doc(as(u), path))); await assertSucceeds(setDoc(doc(as(u), path), { aim: u }, { merge: true })); }
    await assertSucceeds(getDoc(doc(as('viewer'), path)));
    await assertFails(setDoc(doc(as('viewer'), path), { aim: 'no' }, { merge: true }));
    for (const db of [as('learner'), as('other'), nobody]) {
      await assertFails(getDoc(doc(db, path)));
      await assertFails(getDocs(collection(db, path.replace(/\/\w+$/, ''))));
      await assertFails(setDoc(doc(db, path), { aim: 'no' }));
    }
  }
  console.log('PASS lesson plan, and who is changing the lesson: its teachers read and write it, a viewer reads it, learners, other teachers and guests cannot.');
} finally {
  await env.cleanup();
}
