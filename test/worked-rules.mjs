// When a lesson was last worked on (`worked`, src/lib/workedAt.ts), against a disposable Firestore: everyone who can write in
// the lesson can say so, and nobody else. Carry on with is made from it, so a learner can never put a lesson there.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const env = await initializeTestEnvironment({ projectId: 'demo-worked', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const as = (uid, role = 'teacher') => env.authenticatedContext(uid, { email: `${uid}@example.com`, role }).firestore();
const quietly = (fn) => env.withSecurityRulesDisabled((c) => fn(c.firestore()));
const LESSON = 'classes/c/items/one', now = Date.now();
/** The write as the page makes it. */
const works = (who, uid, path = LESSON) => updateDoc(doc(who, path), { worked: { at: now, by: uid } });
try {
  await quietly(async (db) => {
    await setDoc(doc(db, 'classes/c'), { teacherId: 'ann', status: 'active', coTeachers: { cem: { role: 'co' }, vic: { role: 'viewer' } } });
    for (const u of ['ann', 'cem', 'vic', 'dee', 'eve']) await setDoc(doc(db, `users/${u}`), { role: 'teacher' });
    await setDoc(doc(db, 'users/mia'), { role: 'learner', classId: 'c' }); await setDoc(doc(db, 'accounts/mia'), { suspended: false }); await setDoc(doc(db, 'classes/c/members/mia'), { learnerId: 'l-mia' });
    await setDoc(doc(db, LESSON), { title: 'One', type: 'lesson', hidden: false, locked: false, editors: { eve: true } });
    await setDoc(doc(db, 'classes/c/items/two'), { title: 'Two', type: 'lesson', hidden: false, locked: false });
  });
  const saved = () => quietly(async (db) => { got = (await getDoc(doc(db, LESSON))).data(); }).then(() => got); let got;

  // The class's teacher, a teacher who shares it, and a colleague the lesson is shared with.
  for (const u of ['ann', 'cem', 'eve']) { await assertSucceeds(works(as(u), u)); assert.deepEqual((await saved()).worked, { at: now, by: u }); }
  assert.equal(got.title, 'One', 'nothing else in the lesson changes');
  await assertFails(works(as('eve'), 'eve', 'classes/c/items/two')); // only in the lesson they were given

  // A learner of the class who can read the lesson, someone who may only look, a teacher of another class, and nobody signed in.
  await assertSucceeds(getDoc(doc(as('mia', 'learner'), LESSON)));
  await assertFails(works(as('mia', 'learner'), 'mia')); await assertFails(works(as('mia', 'learner'), 'ann'));
  for (const u of ['vic', 'dee']) await assertFails(works(as(u), u));
  await assertFails(works(env.unauthenticatedContext().firestore(), 'ann'));
  assert.deepEqual((await saved()).worked, { at: now, by: 'eve' }, 'a refused write changed the lesson');
  console.log('PASS who can say a lesson was worked on');
} finally { await env.cleanup(); }
