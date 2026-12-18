import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const env = await initializeTestEnvironment({ projectId: 'demo-survey-access', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
try {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'classes', 'class1'), { teacherId: 'teacher' });
    await setDoc(doc(db, 'classes', 'class1', 'members', 'learner'), { learnerId: 'L1' });
    await setDoc(doc(db, 'classes', 'class1', 'members', 'classmate'), { learnerId: 'L2' });
    await setDoc(doc(db, 'classes', 'class1', 'surveyResponses', 'random1'), { surveyId: 's1', answers: { q1: 2 } });
    await setDoc(doc(db, 'classes', 'class1', 'surveyDone', 's1_learner'), { surveyId: 's1', uid: 'learner' });
    await setDoc(doc(db, 'classes', 'class1', 'gameAttempts', 'run1_learner'), { learnerUid: 'learner', runId: 'run1', score: 1 });
  });
  const learner = env.authenticatedContext('learner').firestore();
  const teacher = env.authenticatedContext('teacher').firestore();
  const response = doc(learner, 'classes', 'class1', 'surveyResponses', 'anotherRandom');
  await assertFails(setDoc(response, { surveyId: 's1', answers: { q1: 1 } }));
  await assertSucceeds(getDoc(doc(teacher, 'classes', 'class1', 'surveyResponses', 'random1')));
  await assertFails(getDoc(doc(learner, 'classes', 'class1', 'surveyResponses', 'random1')));
  await assertSucceeds(getDoc(doc(learner, 'classes', 'class1', 'surveyDone', 's1_learner')));
  await assertFails(getDoc(doc(teacher, 'classes', 'class1', 'surveyDone', 's1_learner')));
  await assertSucceeds(getDoc(doc(learner, 'classes', 'class1', 'gameAttempts', 'run1_learner')));
  await assertSucceeds(getDoc(doc(teacher, 'classes', 'class1', 'gameAttempts', 'run1_learner')));
  await assertFails(setDoc(doc(learner, 'classes', 'class1', 'gameAttempts', 'forged_learner'), { learnerUid: 'learner', score: 999 }));
  // A scored questionnaire (4.18): after an anonymous answer the learner keeps their own total on their
  // receipt, so they can see their profile again. Only they can read it: not the teacher, not a classmate.
  const classmate = env.authenticatedContext('classmate').firestore();
  const receipt = (db) => doc(db, 'classes', 'class1', 'surveyDone', 's1_learner');
  await assertSucceeds(setDoc(receipt(learner), { surveyId: 's1', uid: 'learner', score: 14 }, { merge: true }));
  const mine = await assertSucceeds(getDoc(receipt(learner)));
  if (mine.data().score !== 14) throw Error('The learner’s own score was not kept on their receipt.');
  await assertFails(getDoc(receipt(teacher)));
  await assertFails(getDoc(receipt(classmate)));
  await assertFails(setDoc(receipt(classmate), { surveyId: 's1', uid: 'classmate', score: 1 }, { merge: true }));
  await assertFails(setDoc(receipt(classmate), { surveyId: 's1', uid: 'learner', score: 1 }, { merge: true }));
  await assertFails(setDoc(receipt(teacher), { surveyId: 's1', uid: 'learner', score: 1 }, { merge: true }));
  // The anonymous answer itself carries no score and no name, and a classmate cannot read it.
  const answer = await assertSucceeds(getDoc(doc(teacher, 'classes', 'class1', 'surveyResponses', 'random1')));
  if ('score' in answer.data() || 'uid' in answer.data() || 'name' in answer.data()) throw Error('An anonymous answer must not carry a score or a name.');
  await assertFails(getDoc(doc(classmate, 'classes', 'class1', 'surveyResponses', 'random1')));
  console.log('Anonymous survey responses are server-written and teacher-readable only. A learner’s questionnaire score is theirs alone.');
} finally {
  await env.cleanup();
}
